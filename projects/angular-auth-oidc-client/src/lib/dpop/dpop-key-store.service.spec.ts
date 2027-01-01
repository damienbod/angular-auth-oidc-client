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
  let indexedDB: FakeIndexedDB;
  let store: DPoPKeyStoreService;
  let restoreIndexedDB: () => void;
  const createStore = (): DPoPKeyStoreService =>
    TestBed.runInInjectionContext(() => new DPoPKeyStoreService());

  beforeEach(async () => {
    keyPair = await generateKeyPair();
    indexedDB = new FakeIndexedDB();
    restoreIndexedDB = stubIndexedDB(() => indexedDB);
    store = createStore();
  });

  afterEach(() => {
    restoreIndexedDB();
  });

  it('should give back a stored key', async () => {
    // Arrange
    await store.getOrAdd('id1', { keyPair, lastUsedAt: 1 });

    // Act
    const record = await store.get('id1');

    // Assert
    expect(record?.keyPair).toBe(keyPair);
  });

  it('should give back no key when there is none', async () => {
    // Act
    const record = await store.get('id1');

    // Assert
    expect(record).toBeUndefined();
  });

  it('should not give back a deleted key', async () => {
    // Arrange
    await store.getOrAdd('id1', { keyPair, lastUsedAt: 1 });

    // Act
    await store.delete('id1');

    // Assert
    expect(await store.get('id1')).toBeUndefined();
  });

  it('should delete only the keys unused since the given time', async () => {
    // Arrange
    await store.getOrAdd('old', { keyPair, lastUsedAt: 100 });
    await store.getOrAdd('recent', { keyPair, lastUsedAt: 200 });

    // Act
    await store.deleteUnusedSince(150);

    // Assert
    expect(await store.get('old')).toBeUndefined();
    expect(await store.get('recent')).toBeDefined();
  });

  describe('getOrAdd', () => {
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

      await store.getOrAdd('id1', { keyPair, lastUsedAt: 1 });

      // Act
      const record = await store.getOrAdd('id1', {
        keyPair: other,
        lastUsedAt: 2,
      });

      // Assert
      expect(record.keyPair).toBe(keyPair);
      expect((await store.get('id1'))?.keyPair).toBe(keyPair);
    });

    it('should give the same key to two tabs that add one at the same time', async () => {
      // Arrange
      const other = await generateKeyPair();
      // Act
      const [first, second] = await Promise.all([
        createStore().getOrAdd('id1', { keyPair, lastUsedAt: 1 }),
        createStore().getOrAdd('id1', { keyPair: other, lastUsedAt: 1 }),
      ]);

      // Assert
      expect(second.keyPair).toBe(first.keyPair);
    });
  });

  describe('touch', () => {
    it('should give back the stored key with the new time of its last use', async () => {
      // Arrange
      await store.getOrAdd('id1', { keyPair, lastUsedAt: 100 });

      // Act
      const record = await store.touch('id1', 200);

      // Assert
      expect(record).toEqual({ keyPair, lastUsedAt: 200 });
      expect(await store.get('id1')).toEqual({ keyPair, lastUsedAt: 200 });
    });

    it('should keep the key from being deleted as unused', async () => {
      // Arrange
      await store.getOrAdd('id1', { keyPair, lastUsedAt: 100 });

      // Act
      await store.touch('id1', 200);
      await store.deleteUnusedSince(150);

      // Assert
      expect((await store.get('id1'))?.keyPair).toBe(keyPair);
    });

    it('should not store a key when there is none', async () => {
      // Act
      const record = await store.touch('id1', 200);

      // Assert
      expect(record).toBeUndefined();
      expect(await store.get('id1')).toBeUndefined();
    });

    it('should not bring back a key that another tab deleted', async () => {
      // Arrange
      await store.getOrAdd('id1', { keyPair, lastUsedAt: 100 });
      await createStore().delete('id1');

      // Act
      const record = await store.touch('id1', 200);

      // Assert
      expect(record).toBeUndefined();
      expect(await store.get('id1')).toBeUndefined();
    });
  });

  describe.each([
    {
      name: 'without IndexedDB',
      errorName: 'Error',
      getIndexedDB: (): unknown => undefined,
    },
    {
      name: 'when the access to IndexedDB is denied',
      errorName: 'SecurityError',
      getIndexedDB: (): unknown => {
        throw new DOMException('denied', 'SecurityError');
      },
    },
    {
      name: 'when the database cannot be opened',
      errorName: 'UnknownError',
      getIndexedDB: (): unknown => {
        const failing = new FakeIndexedDB();

        failing.openError = new DOMException('failed', 'UnknownError');

        return failing;
      },
    },
  ])('$name', ({ errorName, getIndexedDB }) => {
    beforeEach(() => {
      restoreIndexedDB();
      restoreIndexedDB = stubIndexedDB(getIndexedDB);
      store = createStore();
    });

    it('should fail to read a key, instead of telling that there is none', async () => {
      // Act
      const reads = [store.get('id1'), store.touch('id1', 1)];

      // Assert
      for (const read of reads) {
        await expect(read).rejects.toHaveProperty('name', errorName);
      }
    });

    it('should fail to store a key', async () => {
      // Act
      const result = store.getOrAdd('id1', { keyPair, lastUsedAt: 1 });

      // Assert
      await expect(result).rejects.toHaveProperty('name', errorName);
    });

    it('should fail to delete keys', async () => {
      // Act
      const results = [store.delete('id1'), store.deleteUnusedSince(1)];

      // Assert
      for (const result of results) {
        await expect(result).rejects.toHaveProperty('name', errorName);
      }
    });
  });

  it('should read the stored key once the database can be opened again', async () => {
    // Arrange
    await createStore().getOrAdd('id1', { keyPair, lastUsedAt: 1 });
    indexedDB.openError = new DOMException('failed', 'UnknownError');
    await store.get('id1').catch(() => undefined);

    // Act
    indexedDB.openError = null;
    const record = await store.get('id1');

    // Assert
    expect(record?.keyPair).toBe(keyPair);
  });

  it('should open a new connection after the browser closed the one in use', async () => {
    // Arrange
    await store.getOrAdd('id1', { keyPair, lastUsedAt: 1 });
    indexedDB.closeConnections();

    // Act
    const failed = await store.get('id1').catch((error: unknown) => error);
    const record = await store.get('id1');

    // Assert
    expect(failed).toHaveProperty('name', 'InvalidStateError');
    expect(record?.keyPair).toBe(keyPair);
  });
});
