import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { FakeIndexedDB, stubIndexedDB } from '../../test/fake-indexed-db';
import { DPoPKeyStoreService } from './dpop-key-store.service';

const generateKeyPair = (): Promise<CryptoKeyPair> =>
  globalThis.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify']
  );

describe('DPoPKeyStoreService', () => {
  let keyPair: CryptoKeyPair;
  let restoreIndexedDB: () => void;
  const createStore = (): DPoPKeyStoreService =>
    TestBed.runInInjectionContext(() => new DPoPKeyStoreService());

  beforeEach(async () => {
    keyPair = await generateKeyPair();
  });

  afterEach(() => {
    restoreIndexedDB();
  });

  describe.each([
    {
      name: 'with IndexedDB',
      persistent: true,
      createGetter: (): (() => unknown) => {
        const indexedDB = new FakeIndexedDB();

        return () => indexedDB;
      },
    },
    {
      name: 'without IndexedDB',
      persistent: false,
      createGetter: () => (): unknown => undefined,
    },
    {
      name: 'when the access to IndexedDB is denied',
      persistent: false,
      createGetter: () => (): unknown => {
        throw new DOMException('denied', 'SecurityError');
      },
    },
  ])('$name', ({ persistent, createGetter }) => {
    let store: DPoPKeyStoreService;

    beforeEach(() => {
      restoreIndexedDB = stubIndexedDB(createGetter());
      store = createStore();
    });

    it(`should ${persistent ? '' : 'not '}be persistent`, async () => {
      // Act
      const result = await store.isPersistent();

      // Assert
      expect(result).toBe(persistent);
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

    it('should add a key when there is none', async () => {
      // Act
      const record = await store.getOrAdd('id1', { keyPair, lastUsedAt: 1 });

      // Assert
      expect(record.keyPair).toBe(keyPair);
      expect((await store.get('id1'))?.keyPair).toBe(keyPair);
    });

    it('should keep the existing key instead of adding another one', async () => {
      // Arrange
      const other = await generateKeyPair();

      await store.set('id1', { keyPair, lastUsedAt: 1 });

      // Act
      const record = await store.getOrAdd('id1', {
        keyPair: other,
        lastUsedAt: 2,
      });

      // Assert
      expect(record.keyPair).toBe(keyPair);
      expect((await store.get('id1'))?.keyPair).toBe(keyPair);
    });
  });

  it('should give the same key to two tabs that add one at the same time', async () => {
    // Arrange
    const indexedDB = new FakeIndexedDB();
    const other = await generateKeyPair();

    restoreIndexedDB = stubIndexedDB(() => indexedDB);

    // Act
    const [first, second] = await Promise.all([
      createStore().getOrAdd('id1', { keyPair, lastUsedAt: 1 }),
      createStore().getOrAdd('id1', { keyPair: other, lastUsedAt: 1 }),
    ]);

    // Assert
    expect(second.keyPair).toBe(first.keyPair);
  });
});
