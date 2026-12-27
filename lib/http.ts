/** Read a text response without allowing an unbounded upstream body into memory. */
export async function limitedText(response: Response, maxBytes: number, label: string): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error(`${label} was too large.`);
  if (!response.body) {
    const text = await response.text();
    if (text.length > maxBytes) throw new Error(`${label} was too large.`);
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let bytes = 0;
  let chars = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    bytes += value.length;
    const text = decoder.decode(value, { stream: true });
    chars += text.length;
    if (bytes > maxBytes || chars > maxBytes) {
      void reader.cancel().catch(() => {});
      throw new Error(`${label} was too large.`);
    }
    chunks.push(text);
  }
  chunks.push(decoder.decode());
  const text = chunks.join('');
  if (text.length > maxBytes) throw new Error(`${label} was too large.`);
  return text;
}
