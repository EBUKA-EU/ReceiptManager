/**
 * Reads a request body that should be a JSON object. Returns null for anything
 * else (broken JSON, an empty body, `null`, a list or plain text), so a badly
 * formed request can be answered with a 400 instead of crashing the route.
 */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
