import { DOCUMENT, inject, Injectable } from '@angular/core';

export interface DPoPKeyRecord {
  keyPair: CryptoKeyPair;
  /** Unix time in milliseconds when the key last signed a token request. */
  lastUsedAt: number;
}

const DATABASE_NAME = 'angular-auth-oidc-client-dpop';
const STORE_NAME = 'keys';

/**
 * Keeps the DPoP key pairs. A private key is created non-extractable: IndexedDB stores the key object
 * itself, so the key survives reloads while its bytes never leave the browser. Falls back to memory
 * where IndexedDB is not available (the key is then lost on reload, and the session with it).
 */
@Injectable({ providedIn: 'root' })
export class DPoPKeyStoreService {
  private readonly document = inject(DOCUMENT);
  private readonly memory = new Map<string, DPoPKeyRecord>();
  private database: Promise<IDBDatabase | null> | null = null;

  async get(id: string): Promise<DPoPKeyRecord | undefined> {
    const database = await this.open();

    if (!database) {
      return this.memory.get(id);
    }

    return this.run<DPoPKeyRecord | undefined>(database, 'readonly', (store) =>
      store.get(id)
    );
  }

  /** Whether the keys survive a reload, or a redirect to the authorization server: not when they are in memory. */
  async isPersistent(): Promise<boolean> {
    return !!(await this.open());
  }

  /**
   * Stores the record unless there is one for the id, and returns the stored one. The check and the write share one
   * transaction, which IndexedDB serializes across tabs: tabs that create a key at the same time get the same key.
   */
  async getOrAdd(id: string, record: DPoPKeyRecord): Promise<DPoPKeyRecord> {
    const database = await this.open();

    if (!database) {
      const existing = this.memory.get(id) ?? record;

      this.memory.set(id, existing);

      return existing;
    }

    return new Promise<DPoPKeyRecord>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = (): void => {
        if (!request.result) {
          store.add(record, id);
        }
      };
      transaction.oncomplete = (): void => resolve(request.result ?? record);
      transaction.onerror = (): void => reject(transaction.error);
      transaction.onabort = (): void => reject(transaction.error);
    });
  }

  async set(id: string, record: DPoPKeyRecord): Promise<void> {
    const database = await this.open();

    if (!database) {
      this.memory.set(id, record);

      return;
    }

    await this.run(database, 'readwrite', (store) => store.put(record, id));
  }

  async delete(id: string): Promise<void> {
    const database = await this.open();

    if (!database) {
      this.memory.delete(id);

      return;
    }

    await this.run(database, 'readwrite', (store) => store.delete(id));
  }

  /** Deletes the keys of the sessions that ended without a logoff: the keys unused since the given time. */
  async deleteUnusedSince(time: number): Promise<void> {
    const database = await this.open();

    if (!database) {
      this.memory.forEach((record, id) => {
        if (record.lastUsedAt < time) {
          this.memory.delete(id);
        }
      });

      return;
    }

    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const request = transaction.objectStore(STORE_NAME).openCursor();

      request.onsuccess = (): void => {
        const cursor = request.result;

        if (!cursor) {
          return;
        }

        if ((cursor.value as DPoPKeyRecord).lastUsedAt < time) {
          cursor.delete();
        }

        cursor.continue();
      };
      transaction.oncomplete = (): void => resolve();
      transaction.onerror = (): void => reject(transaction.error);
      transaction.onabort = (): void => reject(transaction.error);
    });
  }

  private open(): Promise<IDBDatabase | null> {
    if (!this.database) {
      this.database = new Promise((resolve) => {
        try {
          // the property itself throws where storage is denied, e.g. in a sandboxed frame
          const indexedDB = this.document.defaultView?.indexedDB;

          if (!indexedDB) {
            resolve(null);

            return;
          }

          const request = indexedDB.open(DATABASE_NAME, 1);

          request.onupgradeneeded = (): void => {
            request.result.createObjectStore(STORE_NAME);
          };
          request.onsuccess = (): void => resolve(request.result);
          // e.g. private browsing in some browsers: keep the keys in memory
          request.onerror = (): void => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }

    return this.database;
  }

  private run<T>(
    database: IDBDatabase,
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = action(transaction.objectStore(STORE_NAME));

      transaction.oncomplete = (): void => resolve(request.result as T);
      transaction.onerror = (): void => reject(transaction.error);
      transaction.onabort = (): void => reject(transaction.error);
    });
  }
}
