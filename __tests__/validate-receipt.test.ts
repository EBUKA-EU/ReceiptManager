// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APICallError, RetryError } from 'ai';
import {
  BedrockDailyQuotaError,
  BedrockNotConfiguredError,
  isAiServiceUnavailable,
} from '@/lib/ai/bedrock';
import { MAX_RECEIPT_PDF_PAGES, shortReason, validateReceiptFile } from '@/lib/ai/validate-receipt';

// The real AI SDK and Bedrock provider run here; only the network is faked.
const fetchMock = vi.fn();

function modelAnswers(input: Record<string, unknown>) {
  fetchMock.mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          output: {
            message: {
              role: 'assistant',
              content: [{ toolUse: { toolUseId: 't1', name: 'json', input } }],
            },
          },
          stopReason: 'tool_use',
          usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
  );
}

/** A minimal PDF with the given number of blank pages. */
function pdf(pages: number) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ')}] >>`,
    ...Array.from(
      { length: pages },
      () => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>'
    ),
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function sentRequest() {
  const [url, init] = fetchMock.mock.calls[0];
  return {
    url: decodeURIComponent(String(url)),
    body: JSON.parse(String(init.body)),
    headers: new Headers(init.headers),
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('BEDROCK_ACCESS_KEY_ID', 'AKIATEST');
  vi.stubEnv('BEDROCK_SECRET_ACCESS_KEY', 'secret');
  vi.stubEnv('AWS_BEARER_TOKEN_BEDROCK', '');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('validateReceiptFile', () => {
  it('sends an image to the configured model and returns what it found', async () => {
    modelAnswers({
      is_valid_receipt: true,
      reason: 'Has a total and a date.',
      merchant_name: 'Corner Bakery',
      amount: 12.5,
      currency: 'USD',
      date: null,
    });

    await expect(validateReceiptFile(PNG, 'image/png')).resolves.toEqual({
      isValid: true,
      status: 'valid',
      reason: 'Has a total and a date.',
      extractedData: { merchant_name: 'Corner Bakery', amount: 12.5, currency: 'USD' },
    });

    const { url, body, headers } = sentRequest();
    expect(url).toBe(
      'https://bedrock-runtime.us-east-2.amazonaws.com/model/us.amazon.nova-2-lite-v1:0/converse'
    );
    expect(headers.get('authorization')).toContain('Credential=AKIATEST/');
    expect(body.messages[0].content[0].image).toEqual({
      format: 'png',
      source: { bytes: PNG.toString('base64') },
    });
    // The answer is forced through a tool, which Nova supports.
    expect(body.toolConfig.toolChoice).toEqual({ any: {} });
  });

  it('sends a PDF as a document so scanned pages are read too', async () => {
    modelAnswers({ is_valid_receipt: false, reason: 'Blank page.' });

    const result = await validateReceiptFile(pdf(1), 'application/pdf');

    expect(result).toMatchObject({ isValid: false, status: 'invalid', reason: 'Blank page.' });
    const { document } = sentRequest().body.messages[0].content[0];
    expect(document.format).toBe('pdf');
    expect(document.name).toMatch(/^[A-Za-z0-9 ()[\]-]+$/);
  });

  it('rejects long or unreadable PDFs without paying for a check', async () => {
    const long = await validateReceiptFile(pdf(MAX_RECEIPT_PDF_PAGES + 1), 'application/pdf');
    expect(long.isValid).toBe(false);
    expect(long.reason).toContain(`${MAX_RECEIPT_PDF_PAGES + 1} pages`);

    const broken = await validateReceiptFile(Buffer.from('not a pdf'), 'application/pdf');
    expect(broken.isValid).toBe(false);
    expect(broken.reason).toContain('could not be opened');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a used-up daily limit once, as an error and not a rejection', async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            message: 'Too many tokens per day, please wait before trying again.',
          }),
          { status: 429, headers: { 'content-type': 'application/json' } }
        )
    );

    await expect(validateReceiptFile(PNG, 'image/png')).rejects.toBeInstanceOf(
      BedrockDailyQuotaError
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports missing keys without making a request', async () => {
    vi.stubEnv('BEDROCK_SECRET_ACCESS_KEY', '');

    await expect(validateReceiptFile(PNG, 'image/png')).rejects.toBeInstanceOf(
      BedrockNotConfiguredError
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('isAiServiceUnavailable', () => {
  const apiError = (statusCode?: number) =>
    new APICallError({
      message: 'aws',
      url: 'https://bedrock',
      requestBodyValues: {},
      statusCode,
    });

  it('treats AWS, key, limit and network problems as unavailable', () => {
    for (const error of [
      new BedrockNotConfiguredError(),
      new BedrockDailyQuotaError(null),
      apiError(undefined),
      apiError(403),
      apiError(429),
      apiError(503),
      new RetryError({ message: 'gave up', reason: 'maxRetriesExceeded', errors: [apiError(500)] }),
      new DOMException('timed out', 'TimeoutError'),
    ]) {
      expect(isAiServiceUnavailable(error)).toBe(true);
    }
  });

  it('does not excuse problems with the request or the model answer', () => {
    expect(isAiServiceUnavailable(apiError(400))).toBe(false);
    expect(isAiServiceUnavailable(new Error('No object generated'))).toBe(false);
  });
});

describe('shortReason', () => {
  it('keeps only the first sentence', () => {
    expect(
      shortReason(
        'This is a repair quote, not a receipt. It states "No payment received". There is no payment.'
      )
    ).toBe('This is a repair quote, not a receipt.');
  });

  it('keeps decimals and caps very long text', () => {
    expect(shortReason('Paid 12.50 at Corner Bakery.')).toBe('Paid 12.50 at Corner Bakery.');
    const long = shortReason('word '.repeat(100));
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith('...')).toBe(true);
  });
});
