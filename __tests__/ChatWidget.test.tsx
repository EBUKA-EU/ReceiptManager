import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ChatWidget from '@/components/chat/ChatWidget';

function renderWidget() {
  render(
    <ChatWidget
      title="Test Assistant"
      endpoint="/api/test"
      welcome="Hi there."
      starterPrompts={['First prompt', 'Second prompt']}
      placeholder="Ask..."
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open Test Assistant' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ChatWidget', () => {
  it('shows suggestions only until the first question, and a thinking indicator', async () => {
    let answer: (value: Response) => void = () => {};
    const fetchMock = vi.fn(
      (_url: string, _init?: RequestInit) => new Promise<Response>((resolve) => (answer = resolve))
    );
    vi.stubGlobal('fetch', fetchMock);

    renderWidget();
    expect(screen.getByText('Hi there.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'First prompt' }));

    expect(screen.queryByRole('button', { name: 'Second prompt' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Thinking');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      message: 'First prompt',
    });

    answer(new Response(JSON.stringify({ answer: 'Short answer.' }), { status: 200 }));
    expect(await screen.findByText('Short answer.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('sends with Enter and shows server errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ message: 'Too many questions.' }), { status: 429 })
      )
    );

    renderWidget();
    const box = screen.getByLabelText('Your question');
    fireEvent.change(box, { target: { value: 'Hello' } });
    fireEvent.keyDown(box, { key: 'Enter' });

    expect(await screen.findByText('Too many questions.')).toBeInTheDocument();
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });
});
