export const ACCESS_COOKIE = 'my-school-access';
/** The cookie holds a hash, never the code itself. */
export async function accessToken(code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`my-school:${code}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
