import { DOCUMENT, inject, Injectable } from '@angular/core';

export interface DPoPKeyRecord {
  keyPair: CryptoKeyPair;
  /**
   * Unix time in milliseconds when the key was last used: to sign a proof, for a token request or for a request to
   * a resource, or to bind an authorization request. While the key signs proofs, the time is written about once per
   * hour, not with every proof.
   */
  lastUsedAt: number;
}

const DATABASE_NAME = 'angular-auth-oidc-client-dpop';
const STORE_NAME = 'keys';

/**
 * Keeps the DPoP key pairs in IndexedDB. A private key is created non-extractable: IndexedDB stores the key object
 * itself, so the key survives reloads while its bytes never leave the browser. Every method fails where IndexedDB is
 * not available, or does not work: the caller knows whether a key is stored, and so whether it can do without one.
 */
@Injectable({ providedIn: 'root' })
export class DPoPKeyStoreService {
  private readonly document = inject(DOCUMENT);
  private database: Promise<IDBDatabase> | null = null;

  get(id: string): Promise<DPoPKeyRecord | undefined> {
    return this.run('readonly', (store) => {
      const request = store.get(id);

      return () => request.result;
    });
  }

  /**
   * Gives the record of the id, if there is one, and sets the time of its last use. The read and the write share one
   * transaction, which IndexedDB serializes across tabs: no tab deletes the key as unused between the two.
   */
  touch(id: string, lastUsedAt: number): Promise<DPoPKeyRecord | undefined> {
    return this.run('readwrite', (store) => {
      const request = store.get(id);
      let stored: DPoPKeyRecord | undefined;

      request.onsuccess = (): void => {
        const existing: DPoPKeyRecord | undefined = request.result;

        if (existing) {
          stored = { keyPair: existing.keyPair, lastUsedAt };
          store.put(stored, id);
        }
      };

      return () => stored;
    });
  }

  /**
   * Stores the record unless there is one for the id, and returns the stored one. The check and the write share one
   * transaction, which IndexedDB serializes across tabs: tabs that create a key at the same time get the same key,
   * and a stored key is never replaced.
   */
  getOrAdd(id: string, record: DPoPKeyRecord): Promise<DPoPKeyRecord> {
    return this.run('readwrite', (store) => {
      const request = store.get(id);

      request.onsuccess = (): void => {
        if (!request.result) {
          store.add(record, id);
        }
      };

      return () => request.result ?? record;
    });
  }

  delete(id: string): Promise<void> {
    return this.run('readwrite', (store) => {
      store.delete(id);

      return () => undefined;
    });
  }

  /** Deletes the keys of the sessions that ended without a logoff: the keys unused since the given time. */
  deleteUnusedSince(time: number): Promise<void> {
    return this.run('readwrite', (store) => {
      const request = store.openCursor();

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

      return () => undefined;
    });
  }

  private open(): Promise<IDBDatabase> {
    if (!this.database) {
      const opening = new Promise<IDBDatabase>((resolve, reject) => {
        // the property itself throws where storage is denied, e.g. in a sandboxed frame
        const indexedDB = this.document.defaultView?.indexedDB;

        if (!indexedDB) {
          reject(new Error('IndexedDB is not available'));

          return;
        }

        const request = indexedDB.open(DATABASE_NAME, 1);

        request.onupgradeneeded = (): void => {
          request.result.createObjectStore(STORE_NAME);
        };
        request.onsuccess = (): void => resolve(request.result);
        // e.g. private browsing in some browsers
        request.onerror = (): void => reject(request.error);
      });

      this.database = opening;
      // A failed open is not kept: the failure may not last, and the next call then finds the stored keys
      opening.catch(() => this.forget(opening));
    }

    return this.database;
  }

  /**
   * Runs the requests of the action in one transaction, and resolves to the result of the action once the
   * transaction is complete: only then are the writes kept.
   */
  private async run<T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => () => T
  ): Promise<T> {
    const opening = this.open();
    const database = await opening;

    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, mode);
        const getResult = action(transaction.objectStore(STORE_NAME));

        transaction.oncomplete = (): void => resolve(getResult());
        transaction.onerror = (): void => reject(transaction.error);
        transaction.onabort = (): void => reject(transaction.error);
      });
    } catch (error) {
      // The browser may have closed the connection, which then fails for good: the next call opens a new one
      this.forget(opening);

      throw error;
    }
  }

  private forget(opening: Promise<IDBDatabase>): void {
    if (this.database === opening) {
      this.database = null;
    }
  }
}
