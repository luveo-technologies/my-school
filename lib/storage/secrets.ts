/**
 * API keys typed in Settings are encrypted before they are stored.
 * The key that locks them lives in this browser and cannot be exported.
 */
import { db } from './db';

const PREFIX = 'my-school-secret:';
async function lock(): Promise<CryptoKey> {
  const saved = await db.keys.get('main');
  if (saved) return saved.key;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await db.keys.put({ id: 'main', key });
  return key;
}
const pack = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unpack = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function saveSecret(name: string, value: string): Promise<void> {
  if (!value) return localStorage.removeItem(PREFIX + name);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lock(), new TextEncoder().encode(value));
  localStorage.setItem(PREFIX + name, `${pack(iv)}.${pack(new Uint8Array(data))}`);
}
/** Also keep a copy on the server when its private data folder is available. */
export async function saveSecretOnServer(name: string, value: string): Promise<boolean> {
  const [service, provider] = name.split(':');
  if (!service || !provider) return false;
  try {
    const response = await fetch('/api/secrets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ service, provider, key: value }),
      cache: 'no-store',
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function readSecret(name: string): Promise<string> {
  const stored = localStorage.getItem(PREFIX + name);
  if (!stored) return '';
  try {
    const [iv, data] = stored.split('.').map(unpack);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await lock(), data));
  } catch {
    return '';
  }
}
/** A key belongs to one provider, so that changing the provider never sends it to another company. */
export const secretName = (service: string, provider: string) => `${service}:${provider}`;
/** Keys saved before that rule had only the name of the service. They go to the provider that was chosen then. */
export function sortOldKeys(services: Record<string, { provider: string }>) {
  for (const [service, { provider }] of Object.entries(services)) {
    const old = localStorage.getItem(PREFIX + service);
    if (old === null) continue;
    if (provider !== 'server') localStorage.setItem(PREFIX + secretName(service, provider), old);
    localStorage.removeItem(PREFIX + service);
  }
}
