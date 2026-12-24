/**
 * Opt-in protection for the SOURCE device's links across a page reload.
 * The write capabilities are encrypted with a key derived from a local passphrase.
 * Nothing here is a wallet key: the worst a thief with the passphrase could do is
 * publish or revoke wallet views until the links expire (30 minutes).
 */
import { invitation, parseInvitation, type Primary } from './protocol.js';
import { MAX_LINKS } from './reliability.js';
export const SOURCE_KEY = 'fc.sync.encrypted-source.v1';
const ITERATIONS = 600_000;
const enc = new TextEncoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export type SavedLink = { session: Primary; label: string };
export type SourceState = { address: string; links: SavedLink[] };
type Stored = { v: 1; salt: string; iv: string; data: string };
const aad = (origin: string) => enc.encode('fc-source-vault:v1:' + origin);

function inspect(raw: string): Stored {
  if (raw.length > 16_384) throw Error('Saved links are invalid.');
  const s = JSON.parse(raw) as Stored;
  if (!s || s.v !== 1 || typeof s.salt !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(s.salt) ||
      typeof s.iv !== 'string' || !/^[A-Za-z0-9+/]{16}$/.test(s.iv) ||
      typeof s.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(s.data)) throw Error('Saved links are invalid.');
  return s;
}
function check(value: unknown): SourceState {
  const s = value as SourceState;
  if (!s || typeof s.address !== 'string' || (s.address !== '' && !/^ckt1[a-z0-9]{1,1019}$/.test(s.address)) ||
      !Array.isArray(s.links) || s.links.length > MAX_LINKS) throw Error('Saved links are invalid.');
  return { address: s.address, links: s.links.map(({ session: p, label }) => {
    parseInvitation(new URL(invitation(p, 'https://check.invalid')).hash);
    if (!/^[a-f0-9]{64}$/.test(p.writeToken) || !Number.isSafeInteger(p.expiresAt) || typeof label !== 'string') throw Error('Saved links are invalid.');
    return { label: label.slice(0, 40), session: { id: p.id, readToken: p.readToken, key: p.key, writeToken: p.writeToken, expiresAt: p.expiresAt, seq: 0 } };
  }) };
}
/** Holds the derived, non-extractable key in memory so later changes need no new passphrase entry. */
export class SourceVault {
  private constructor(private readonly key: CryptoKey, private readonly salt: Uint8Array<ArrayBuffer>, private readonly origin: string) {}
  static async open(passphrase: string, origin: string, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<SourceVault> {
    if (passphrase.length < 12 || passphrase.length > 128) throw Error('Use a local passphrase of 12–128 characters.');
    const material = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, material,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return new SourceVault(key, salt, origin);
  }
  async seal(state: SourceState): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(this.origin) }, this.key, enc.encode(JSON.stringify(check(state))));
    return JSON.stringify({ v: 1, salt: b64(this.salt), iv: b64(iv), data: b64(new Uint8Array(data)) } satisfies Stored);
  }
  static async unlock(raw: string, passphrase: string, origin: string): Promise<{ vault: SourceVault; state: SourceState }> {
    const s = inspect(raw);
    const vault = await SourceVault.open(passphrase, origin, bytes(s.salt));
    let plain: ArrayBuffer;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(s.iv), additionalData: aad(origin) }, vault.key, bytes(s.data)); }
    catch { throw Error('Could not unlock the saved links. Check the passphrase.'); }
    return { vault, state: check(JSON.parse(new TextDecoder().decode(plain))) };
  }
}
