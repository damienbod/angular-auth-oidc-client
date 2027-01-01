type Handler = (() => void) | null;

class FakeRequest {
  result: unknown;
  error: unknown = null;
  onsuccess: Handler = null;
  onerror: Handler = null;
  onupgradeneeded: Handler = null;
}

class FakeTransaction {
  error: unknown = null;
  oncomplete: Handler = null;
  onerror: Handler = null;
  onabort: Handler = null;
  private readonly pending: (() => void)[] = [];

  constructor(private readonly records: Map<string, unknown>) {}

  objectStore(): unknown {
    return {
      get: (key: string) => this.request(() => this.records.get(key)),
      put: (value: unknown, key: string) =>
        this.request(() => this.records.set(key, value)),
      add: (value: unknown, key: string) =>
        this.request(() => this.records.set(key, value)),
      delete: (key: string) => this.request(() => this.records.delete(key)),
      openCursor: () => this.openCursor(),
    };
  }

  async run(): Promise<void> {
    // the requests are made after the transaction is created
    await Promise.resolve();

    while (this.pending.length > 0) {
      this.pending.shift()?.();
      await Promise.resolve();
    }

    this.oncomplete?.();
  }

  private request(action: () => unknown): FakeRequest {
    const request = new FakeRequest();

    this.pending.push(() => {
      request.result = action();
      request.onsuccess?.();
    });

    return request;
  }

  private openCursor(): FakeRequest {
    const keys = [...this.records.keys()];
    const request = new FakeRequest();
    const next = (): void => {
      const key = keys.shift();

      request.result =
        key === undefined
          ? null
          : {
              value: this.records.get(key),
              delete: (): boolean => this.records.delete(key),
              continue: (): number => this.pending.push(next),
            };
      request.onsuccess?.();
    };

    this.pending.push(next);

    return request;
  }
}

/**
 * The part of IndexedDB that the library uses, which jsdom does not have: one database with one object store.
 * As in the browser, the transactions run one after the other, also those of different connections (tabs).
 */
export class FakeIndexedDB {
  /** While set, the database cannot be opened: the open requests fail with this error. */
  openError: unknown = null;
  private readonly records = new Map<string, unknown>();
  private readonly connections: { closed: boolean }[] = [];
  private lastTransaction = Promise.resolve();

  open(): FakeRequest {
    const request = new FakeRequest();
    const connection = { closed: false };

    if (this.openError) {
      request.error = this.openError;
      queueMicrotask(() => request.onerror?.());

      return request;
    }

    this.connections.push(connection);
    request.result = {
      createObjectStore: (): void => undefined,
      transaction: (): FakeTransaction => {
        if (connection.closed) {
          throw new DOMException('connection closed', 'InvalidStateError');
        }

        const transaction = new FakeTransaction(this.records);

        this.lastTransaction = this.lastTransaction.then(() =>
          transaction.run()
        );

        return transaction;
      },
    };
    queueMicrotask(() => {
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });

    return request;
  }

  /** Closes the open connections, as a browser that loses its storage does: they fail from then on. */
  closeConnections(): void {
    this.connections.forEach((connection) => (connection.closed = true));
  }
}

/** Sets what `window.indexedDB` gives, or throws. Returns a function that restores the window. */
export function stubIndexedDB(get: () => unknown): () => void {
  const view = document.defaultView as Window;

  Object.defineProperty(view, 'indexedDB', { configurable: true, get });

  return () => Reflect.deleteProperty(view, 'indexedDB');
}
