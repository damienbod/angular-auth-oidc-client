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

  it('should give back a stored key', async () => {
    // Arrange
    await store.set('id1', { keyPair, lastUsedAt: 1 });

    // Act
    const record = await store.get('id1');

    // Assert
    expect(record?.keyPair).toBe(keyPair);
  });

  it('should not give back a deleted key', async () => {
    // Arrange
    await store.set('id1', { keyPair, lastUsedAt: 1 });

    // Act
    await store.delete('id1');

    // Assert
    expect(await store.get('id1')).toBeUndefined();
  });

  it('should delete only the keys unused since the given time', async () => {
    // Arrange
    await store.set('old', { keyPair, lastUsedAt: 100 });
    await store.set('recent', { keyPair, lastUsedAt: 200 });

    // Act
    await store.deleteUnusedSince(150);

    // Assert
    expect(await store.get('old')).toBeUndefined();
    expect(await store.get('recent')).toBeDefined();
  });
});
