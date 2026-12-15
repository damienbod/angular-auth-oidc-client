import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DPoPKeyStoreService } from './dpop-key-store.service';

describe('DPoPKeyStoreService', () => {
  let store: DPoPKeyStoreService;
  let keyPair: CryptoKeyPair;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [DPoPKeyStoreService] });
    store = TestBed.inject(DPoPKeyStoreService);
    keyPair = await globalThis.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign', 'verify']
    );
  });

  it('keeps, gives back and deletes a key', async () => {
    await store.set('id1', { keyPair, lastUsedAt: 1 });

    expect((await store.get('id1'))?.keyPair).toBe(keyPair);

    await store.delete('id1');

    expect(await store.get('id1')).toBeUndefined();
  });

  it('deletes the keys unused since a time', async () => {
    await store.set('old', { keyPair, lastUsedAt: 100 });
    await store.set('recent', { keyPair, lastUsedAt: 200 });

    await store.deleteUnusedSince(150);

    expect(await store.get('old')).toBeUndefined();
    expect(await store.get('recent')).toBeDefined();
  });
});
