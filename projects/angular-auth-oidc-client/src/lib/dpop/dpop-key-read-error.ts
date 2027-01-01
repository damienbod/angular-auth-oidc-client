/**
 * The DPoP key could not be read from the key store. The key may still be there, with tokens bound to it, so this
 * is not a reason to replace the key or to end the session: the read can be tried again.
 */
export class DPoPKeyReadError extends Error {
  constructor(cause: unknown) {
    super('DPoP: could not read the key', { cause });
    this.name = 'DPoPKeyReadError';
  }
}
