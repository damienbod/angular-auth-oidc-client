import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import {
  HttpErrorResponse,
  HttpHeaders,
  HttpResponse,
} from '@angular/common/http';
import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { defer, firstValueFrom, Observable, of, throwError } from 'rxjs';
import { base64url } from 'rfc4648';
import { mockProvider } from '../../test/auto-mock';
import { FakeIndexedDB, stubIndexedDB } from '../../test/fake-indexed-db';
import { DataService } from '../api/data.service';
import { AuthStateService } from '../auth-state/auth-state.service';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { LoggerService } from '../logging/services/logger.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { CryptoService } from '../utils/crypto/crypto.service';
import { DPoPKeyReadError } from './dpop-key-read-error';
import { DPoPKeyStoreService } from './dpop-key-store.service';
import { DPoPService } from './dpop.service';

const subtle = globalThis.crypto.subtle;
const config: OpenIdConfiguration = { configId: 'configId1', useDPoP: true };
const tokenEndpoint = 'https://sts.test/connect/token';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

interface DecodedProof {
  header: { typ: string; alg: string; jwk: JsonWebKey };
  payload: {
    jti: string;
    htm: string;
    htu: string;
    iat: number;
    ath?: string;
    nonce?: string;
  };
}

const decodeText = (part: string): string =>
  new TextDecoder().decode(base64url.parse(part, { loose: true }));

async function decodeAndVerify(proof: string): Promise<DecodedProof> {
  const [header, payload, signature] = proof.split('.');
  const decoded: DecodedProof = {
    header: JSON.parse(decodeText(header)),
    payload: JSON.parse(decodeText(payload)),
  };
  const publicKey = await subtle.importKey(
    'jwk',
    decoded.header.jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );
  const valid = await subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    publicKey,
    new Uint8Array(base64url.parse(signature, { loose: true })),
    new TextEncoder().encode(`${header}.${payload}`)
  );

  expect(valid).toBe(true);

  return decoded;
}

async function sha256(value: string): Promise<string> {
  const digest = await subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value)
  );

  return base64url.stringify(new Uint8Array(digest), { pad: false });
}

const nonceError = (status: 400 | 401, nonce: string): HttpErrorResponse =>
  new HttpErrorResponse({
    status,
    url: status === 400 ? tokenEndpoint : 'https://api.test/values',
    error: status === 400 ? { error: 'use_dpop_nonce' } : null,
    headers: new HttpHeaders(
      status === 400
        ? { 'DPoP-Nonce': nonce }
        : {
            'DPoP-Nonce': nonce,
            'WWW-Authenticate': 'DPoP error="use_dpop_nonce"',
          }
    ),
  });

describe('DPoPService', () => {
  let service: DPoPService;
  let dataService: DataService;
  let authStateService: AuthStateService;
  let storage: Map<string, unknown>;
  let tokenType: string | undefined;
  let cryptoAvailable: boolean;
  let indexedDB: FakeIndexedDB | undefined;
  let restoreIndexedDB: () => void;

  beforeEach(() => {
    storage = new Map();
    tokenType = 'DPoP';
    cryptoAvailable = true;
    indexedDB = new FakeIndexedDB();
    restoreIndexedDB = stubIndexedDB(() => indexedDB);

    TestBed.configureTestingModule({
      providers: [
        DPoPService,
        mockProvider(DataService),
        mockProvider(LoggerService),
        mockProvider(AuthStateService),
        mockProvider(StoragePersistenceService),
        {
          provide: CryptoService,
          useValue: {
            getCrypto: (): Crypto | undefined =>
              cryptoAvailable ? globalThis.crypto : undefined,
          },
        },
      ],
    });

    const storagePersistenceService = TestBed.inject(StoragePersistenceService);

    vi.spyOn(storagePersistenceService, 'read').mockImplementation((key) =>
      storage.get(key)
    );
    vi.spyOn(storagePersistenceService, 'write').mockImplementation(
      (key, value) => {
        storage.set(key, value);

        return true;
      }
    );
    vi.spyOn(storagePersistenceService, 'remove').mockImplementation((key) =>
      storage.delete(key)
    );
    vi.spyOn(
      storagePersistenceService,
      'getAuthenticationResult'
    ).mockImplementation(() => ({ token_type: tokenType }));

    service = TestBed.inject(DPoPService);
    dataService = TestBed.inject(DataService);
    authStateService = TestBed.inject(AuthStateService);
  });

  afterEach(() => {
    restoreIndexedDB();
  });

  // Another tab, or the page after a reload: new instances, with the same storage and IndexedDB
  const openTab = (): DPoPService =>
    Injector.create({
      providers: [DPoPKeyStoreService, DPoPService],
      parent: TestBed.inject(Injector),
    }).get(DPoPService);
  const getThumbprint = (
    configuration = config,
    from = service
  ): Promise<string | null> =>
    firstValueFrom(from.getKeyThumbprint(configuration));
  const getProof = (url: string): Promise<DecodedProof> =>
    firstValueFrom(service.createProof(config, 'GET', url)).then(
      decodeAndVerify
    );
  const setTime = (time: number): unknown =>
    vi.spyOn(Date, 'now').mockReturnValue(time);
  // lets the writes that the service does not wait for reach the key store
  const flushKeyStore = (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve));
  // Another tab creates the key of another configuration, which deletes the keys unused for 30 days
  const createKeyOfAnotherConfiguration = async (): Promise<void> => {
    const stored = new Map(storage);

    storage.clear(); // the storage is per configuration
    await getThumbprint({ configId: 'configId2', useDPoP: true }, openTab());
    storage.clear();
    stored.forEach((value, key) => storage.set(key, value));
  };

  describe('isEnabled', () => {
    it.each([{ configId: 'configId1' }, null])(
      'should be false without useDPoP (%o)',
      (configuration) => {
        // Act
        const result = service.isEnabled(configuration);

        // Assert
        expect(result).toBe(false);
      }
    );

    it('should be false, with a single warning, without Web Crypto', () => {
      // Arrange
      const logWarningSpy = vi.spyOn(
        TestBed.inject(LoggerService),
        'logWarning'
      );

      cryptoAvailable = false;

      // Act
      const results = [service.isEnabled(config), service.isEnabled(config)];

      // Assert
      expect(results).toEqual([false, false]);
      expect(logWarningSpy).toHaveBeenCalledTimes(1);
    });

    it('should be true with useDPoP and Web Crypto', () => {
      // Act
      const result = service.isEnabled(config);

      // Assert
      expect(result).toBe(true);
    });
  });

  describe('isAccessTokenBound', () => {
    it('should be false without a configuration', () => {
      // Act
      const result = service.isAccessTokenBound(null);

      // Assert
      expect(result).toBe(false);
    });

    it('should be false for a token the server did not bind', () => {
      // Arrange
      tokenType = 'Bearer';

      // Act
      const result = service.isAccessTokenBound(config);

      // Assert
      expect(result).toBe(false);
    });

    it.each(['DPoP', 'dpop'])(
      'should be true for a token of type %s',
      (type) => {
        // Arrange
        tokenType = type;

        // Act
        const result = service.isAccessTokenBound(config);

        // Assert
        expect(result).toBe(true);
      }
    );

    it('should stay true when DPoP is turned off after the token was bound to the key', async () => {
      // Arrange
      await getProof('/a');

      // Act
      const result = service.isAccessTokenBound({ configId: 'configId1' });

      // Assert
      expect(result).toBe(true);
    });

    it('should stay true when Web Crypto is no longer available', () => {
      // Arrange
      cryptoAvailable = false;

      // Act
      const result = service.isAccessTokenBound(config);

      // Assert
      expect(result).toBe(true);
    });

    it('should be false for a configuration that never used DPoP, and so has no key', () => {
      // Act
      const result = service.isAccessTokenBound({ configId: 'configId1' });

      // Assert
      expect(result).toBe(false);
    });
  });

  describe('createProof', () => {
    it('should create a proof signed by the public key it carries', async () => {
      // Arrange
      const now = Math.floor(Date.now() / 1000);
      // Act
      const proof = await firstValueFrom(
        service.createProof(config, 'post', 'https://api.test/values?id=1#top')
      );
      // Assert
      const { header, payload } = await decodeAndVerify(proof);

      expect(header.typ).toBe('dpop+jwt');
      expect(header.alg).toBe('ES256');
      expect(Object.keys(header.jwk)).toEqual(['crv', 'kty', 'x', 'y']);
      expect(payload.htm).toBe('POST');
      expect(payload.htu).toBe('https://api.test/values');
      expect(payload.iat).toBeGreaterThanOrEqual(now);
      expect(payload.iat).toBeLessThanOrEqual(now + 2);
      expect(payload.jti.length).toBeGreaterThanOrEqual(16);
      expect(payload.ath).toBeUndefined();
      expect(payload.nonce).toBeUndefined();
    });

    it('should carry the hash of the access token and the nonce', async () => {
      // Act
      const proof = await firstValueFrom(
        service.createProof(config, 'GET', 'https://api.test/values', {
          accessToken: 'access.token.jwt',
          nonce: 'nonce-1',
        })
      );
      // Assert
      const { payload } = await decodeAndVerify(proof);

      expect(payload.ath).toBe(await sha256('access.token.jwt'));
      expect(payload.nonce).toBe('nonce-1');
    });

    it('should sign every proof with the same key, each with its own jti', async () => {
      // Act
      const first = await getProof('https://api.test/a');
      const second = await getProof('https://api.test/a');

      // Assert
      expect(second.header.jwk).toEqual(first.header.jwk);
      expect(second.payload.jti).not.toBe(first.payload.jti);
    });

    it('should create the proof on subscription, so that a retry gets a new proof', async () => {
      // Arrange
      const proof$ = service.createProof(config, 'GET', 'https://api.test/a');
      // Act
      const first = await decodeAndVerify(await firstValueFrom(proof$));
      const second = await decodeAndVerify(await firstValueFrom(proof$));

      // Assert
      expect(second.payload.jti).not.toBe(first.payload.jti);
    });

    it('should fail with a clear error when Web Crypto is not available', async () => {
      // Arrange
      cryptoAvailable = false;

      // Act
      const proof = firstValueFrom(service.createProof(config, 'GET', '/a'));

      // Assert
      await expect(proof).rejects.toThrow('Web Crypto API is not available');
    });

    it('should write the time of the last use of the key once per hour only', async () => {
      // Arrange
      const touchSpy = vi.spyOn(TestBed.inject(DPoPKeyStoreService), 'touch');

      setTime(100 * DAY);
      await getProof('/a');
      touchSpy.mockClear();

      // Act
      setTime(100 * DAY + HOUR - 1);
      await getProof('/a');
      await flushKeyStore();
      const callsWithinTheHour = touchSpy.mock.calls.length;

      setTime(100 * DAY + HOUR);
      await getProof('/a');
      await getProof('/a');
      await flushKeyStore();

      // Assert
      expect(callsWithinTheHour).toBe(0);
      expect(touchSpy).toHaveBeenCalledExactlyOnceWith(
        storage.get('dpopKeyId'),
        100 * DAY + HOUR
      );
    });

    it('should not store again the key of a session that ended while the proof was signed', async () => {
      // Arrange
      const keyStore = TestBed.inject(DPoPKeyStoreService);

      setTime(100 * DAY);
      await getProof('/a');
      const id = storage.get('dpopKeyId') as string;

      setTime(101 * DAY);

      // Act
      const proof = getProof('/a');

      service.deleteKey(config);
      await proof;
      await flushKeyStore();

      // Assert
      expect(await keyStore.get(id)).toBeUndefined();
    });

    it('should sign with a key kept in memory when the key store cannot be opened and holds no key yet', async () => {
      // Arrange
      (indexedDB as FakeIndexedDB).openError = new DOMException(
        'failed',
        'UnknownError'
      );

      // Act
      const first = await getProof('/a');
      const second = await getProof('/a');

      // Assert
      expect(second.header.jwk).toEqual(first.header.jwk);
    });
  });

  describe('getKeyThumbprint', () => {
    it('should be null without DPoP', async () => {
      // Act
      const thumbprint = await getThumbprint({ configId: 'c' });

      // Assert
      expect(thumbprint).toBeNull();
    });

    it('should be the RFC 7638 thumbprint of the key of the proofs', async () => {
      // Arrange
      const { header } = await getProof('/a');
      const { crv, kty, x, y } = header.jwk;
      // Act
      const thumbprint = await getThumbprint();

      // Assert
      expect(thumbprint).toBe(await sha256(JSON.stringify({ crv, kty, x, y })));
      expect(thumbprint).toMatch(/^[A-Za-z0-9_-]{43}$/);
    });

    it('should keep the key after a reload', async () => {
      // Arrange
      const thumbprint = await getThumbprint();
      // Act
      const result = await getThumbprint(config, openTab());

      // Assert
      expect(result).toBe(thumbprint);
    });

    it('should be the same in two tabs that create the key at the same time', async () => {
      // Arrange
      storage.set('dpopKeyId', 'id1');

      // Act
      const [first, second] = await Promise.all([
        getThumbprint(config, openTab()),
        getThumbprint(config, openTab()),
      ]);

      // Assert
      expect(first).not.toBeNull();
      expect(second).toBe(first);
    });

    it('should be null when the key is in memory only, since the redirect of the login loses it', async () => {
      // Arrange
      indexedDB = undefined;

      // Act
      const thumbprint = await getThumbprint();

      // Assert
      expect(thumbprint).toBeNull();
    });

    it('should be null when the key could not be stored', async () => {
      // Arrange
      vi.spyOn(
        TestBed.inject(DPoPKeyStoreService),
        'getOrAdd'
      ).mockRejectedValue(new Error('quota'));

      // Act
      const thumbprint = await getThumbprint();

      // Assert
      expect(thumbprint).toBeNull();
    });

    it('should fail when the key cannot be read, and give the same key once it can', async () => {
      // Arrange
      const thumbprint = await getThumbprint();
      const keyStore = TestBed.inject(DPoPKeyStoreService);
      const reloaded = TestBed.runInInjectionContext(() => new DPoPService());

      vi.spyOn(keyStore, 'touch').mockRejectedValueOnce(new Error('write'));
      vi.spyOn(keyStore, 'get').mockRejectedValueOnce(new Error('read'));

      // Act & Assert
      await expect(getThumbprint(config, reloaded)).rejects.toBeInstanceOf(
        DPoPKeyReadError
      );
      expect(await getThumbprint(config, reloaded)).toBe(thumbprint);
    });

    it('should fail when the key store cannot be opened after a reload, and give the same key once it can', async () => {
      // Arrange
      const thumbprint = await getThumbprint();
      const reloaded = openTab();

      (indexedDB as FakeIndexedDB).openError = new DOMException(
        'failed',
        'UnknownError'
      );

      // Act
      const failed = getThumbprint(config, reloaded);

      // Assert
      await expect(failed).rejects.toBeInstanceOf(DPoPKeyReadError);
      (indexedDB as FakeIndexedDB).openError = null;
      expect(await getThumbprint(config, reloaded)).toBe(thumbprint);
    });

    it('should read the key when the time of its last use cannot be written', async () => {
      // Arrange
      const thumbprint = await getThumbprint();
      const keyStore = TestBed.inject(DPoPKeyStoreService);
      const reloaded = TestBed.runInInjectionContext(() => new DPoPService());

      vi.spyOn(keyStore, 'touch').mockRejectedValue(new Error('quota'));

      // Act
      const proof = await firstValueFrom(
        reloaded.createProof(config, 'GET', '/a')
      ).then(decodeAndVerify);
      // Assert
      const { crv, kty, x, y } = proof.header.jwk;

      expect(await sha256(JSON.stringify({ crv, kty, x, y }))).toBe(thumbprint);
    });

    it('should be null when the key cannot be marked as used before the login', async () => {
      // Arrange
      await getThumbprint();
      vi.spyOn(TestBed.inject(DPoPKeyStoreService), 'touch').mockRejectedValue(
        new Error('quota')
      );

      // Act
      const thumbprint = await getThumbprint();

      // Assert
      expect(thumbprint).toBeNull();
    });

    it('should use the stored key when the unused keys cannot be deleted', async () => {
      // Arrange
      vi.spyOn(
        TestBed.inject(DPoPKeyStoreService),
        'deleteUnusedSince'
      ).mockRejectedValue(new Error('failed'));

      // Act
      const thumbprint = await getThumbprint();

      // Assert
      expect(thumbprint).not.toBeNull();
      expect(await getThumbprint(config, openTab())).toBe(thumbprint);
    });

    it('should keep the key of a login that starts after a reload, long after the last use', async () => {
      // Arrange
      setTime(100 * DAY);
      const thumbprint = await getThumbprint();

      setTime(131 * DAY);

      // Act
      const result = await getThumbprint(config, openTab());

      await createKeyOfAnotherConfiguration();

      // Assert
      expect(result).toBe(thumbprint);
      expect(await getThumbprint(config, openTab())).toBe(thumbprint);
    });

    it('should keep the key of a login that starts in a page open since long before', async () => {
      // Arrange
      setTime(100 * DAY);
      const thumbprint = await getThumbprint();

      setTime(131 * DAY);

      // Act
      const result = await getThumbprint();

      await createKeyOfAnotherConfiguration();

      // Assert
      expect(result).toBe(thumbprint);
      expect(await getThumbprint(config, openTab())).toBe(thumbprint);
    });

    it('should store the key again when another tab deleted it as unused while the page was open', async () => {
      // Arrange
      setTime(100 * DAY);
      const thumbprint = await getThumbprint();

      setTime(131 * DAY);
      await createKeyOfAnotherConfiguration();

      // Act
      const result = await getThumbprint();

      // Assert
      expect(result).toBe(thumbprint);
      expect(await getThumbprint(config, openTab())).toBe(thumbprint);
    });

    it('should be the key another tab stored under the same id after this one was deleted as unused', async () => {
      // Arrange
      setTime(100 * DAY);
      const thumbprint = await getThumbprint();

      setTime(131 * DAY);
      await createKeyOfAnotherConfiguration();
      const otherTab = await getThumbprint(config, openTab());
      // Act
      const result = await getThumbprint();
      const proof = await getProof('/a');
      // Assert
      const { crv, kty, x, y } = proof.header.jwk;

      expect(otherTab).not.toBe(thumbprint);
      expect(result).toBe(otherTab);
      expect(await sha256(JSON.stringify({ crv, kty, x, y }))).toBe(otherTab);
    });

    it('should keep one key per configuration', async () => {
      // Arrange
      const thumbprint = await getThumbprint();

      storage.clear(); // the storage is per configuration

      // Act
      const result = await getThumbprint({
        configId: 'configId2',
        useDPoP: true,
      });

      // Assert
      expect(result).not.toBe(thumbprint);
    });
  });

  describe('deleteKey', () => {
    it('should make the next proofs use a new key', async () => {
      // Arrange
      const first = await getProof('/a');

      // Act
      service.deleteKey(config);

      // Assert
      expect(storage.has('dpopKeyId')).toBe(false);
      expect(storage.has('dpopStoredKeyId')).toBe(false);
      expect((await getProof('/a')).header.jwk).not.toEqual(first.header.jwk);
    });

    it('should delete the key from the key store', async () => {
      // Arrange
      await getProof('/a');
      const id = storage.get('dpopKeyId') as string;

      // Act
      service.deleteKey(config);
      await flushKeyStore();

      // Assert
      expect(await TestBed.inject(DPoPKeyStoreService).get(id)).toBeUndefined();
    });

    it('should warn when the stored key cannot be deleted', async () => {
      // Arrange
      const logWarningSpy = vi.spyOn(
        TestBed.inject(LoggerService),
        'logWarning'
      );
      const error = new Error('failed');

      await getProof('/a');
      vi.spyOn(TestBed.inject(DPoPKeyStoreService), 'delete').mockRejectedValue(
        error
      );

      // Act
      service.deleteKey(config);
      await flushKeyStore();

      // Assert
      expect(logWarningSpy).toHaveBeenCalledExactlyOnceWith(
        config,
        'DPoP: could not delete the key',
        error
      );
    });

    it('should not warn about the key store for a key that was kept in memory', async () => {
      // Arrange
      const logWarningSpy = vi.spyOn(
        TestBed.inject(LoggerService),
        'logWarning'
      );

      indexedDB = undefined;
      await getProof('/a');
      logWarningSpy.mockClear();

      // Act
      service.deleteKey(config);
      await flushKeyStore();

      // Assert
      expect(logWarningSpy).not.toHaveBeenCalled();
    });

    it('should do nothing without a key', () => {
      // Act & Assert
      expect(() => service.deleteKey(config)).not.toThrow();
    });
  });

  describe('postToTokenEndpoint', () => {
    const body = 'grant_type=refresh_token';
    const headers = new HttpHeaders({
      'Content-Type': 'application/x-www-form-urlencoded',
    });
    const post = (): Observable<unknown> =>
      service.postToTokenEndpoint(tokenEndpoint, body, config, headers);
    const tokenResponse = (nonce?: string): Observable<HttpResponse<unknown>> =>
      of(
        new HttpResponse<unknown>({
          body: { token_type: 'DPoP' },
          headers: new HttpHeaders(nonce ? { 'DPoP-Nonce': nonce } : {}),
        })
      );
    const readProof = (sentHeaders?: HttpHeaders): Promise<DecodedProof> =>
      decodeAndVerify(sentHeaders?.get('DPoP') ?? '');

    it('should post without a proof when the config does not use DPoP', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(dataService, 'post')
        .mockReturnValue(of({ access_token: 'a' }));
      const plain = { configId: 'configId1' };
      // Act
      const result = await firstValueFrom(
        service.postToTokenEndpoint(tokenEndpoint, body, plain, headers)
      );

      // Assert
      expect(result).toEqual({ access_token: 'a' });
      expect(postSpy).toHaveBeenCalledExactlyOnceWith(
        tokenEndpoint,
        body,
        plain,
        headers
      );
    });

    it('should add a proof for the token endpoint', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValue(tokenResponse());
      // Act
      const result = await firstValueFrom(post());
      // Assert
      const sentHeaders = postSpy.mock.calls[0][3];
      const { payload } = await readProof(sentHeaders);

      expect(result).toEqual({ token_type: 'DPoP' });
      expect(sentHeaders?.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded'
      );
      expect(payload.htm).toBe('POST');
      expect(payload.htu).toBe(tokenEndpoint);
      expect(payload.ath).toBeUndefined();
    });

    it('should send the request again with the nonce the server asks for', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(throwError(() => nonceError(400, 'as-nonce')))
        .mockReturnValueOnce(tokenResponse());
      // Act
      const result = await firstValueFrom(post());
      // Assert
      const retried = await readProof(postSpy.mock.calls[1][3]);

      expect(result).toEqual({ token_type: 'DPoP' });
      expect(postSpy).toHaveBeenCalledTimes(2);
      expect(retried.payload.nonce).toBe('as-nonce');
    });

    it('should use the last nonce when the same request is subscribed again', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(tokenResponse('next-nonce'))
        .mockReturnValueOnce(tokenResponse());
      const request$ = post();

      // Act
      await firstValueFrom(request$);
      await firstValueFrom(request$);

      // Assert
      const second = await readProof(postSpy.mock.calls[1][3]);

      expect(second.payload.nonce).toBe('next-nonce');
    });

    it('should keep the nonce of the error of the second request', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(throwError(() => nonceError(400, 'n1')))
        .mockReturnValueOnce(throwError(() => nonceError(400, 'n2')))
        .mockReturnValueOnce(tokenResponse());

      await firstValueFrom(post()).catch(() => undefined);

      // Act
      await firstValueFrom(post());

      // Assert
      const next = await readProof(postSpy.mock.calls[2][3]);

      expect(next.payload.nonce).toBe('n2');
    });

    it('should keep the key of a session that requests tokens from being deleted as unused', async () => {
      // Arrange
      vi.spyOn(dataService, 'postForResponse').mockReturnValue(tokenResponse());
      setTime(100 * DAY);
      const thumbprint = await getThumbprint();

      // Act
      setTime(120 * DAY);
      await firstValueFrom(post());
      await flushKeyStore();

      // Assert
      setTime(140 * DAY);
      await createKeyOfAnotherConfiguration();
      expect(await getThumbprint(config, openTab())).toBe(thumbprint);
    });

    it('should not replace the key of another tab with a key that could not be stored', async () => {
      // Arrange
      const keyStore = TestBed.inject(DPoPKeyStoreService);

      storage.set('dpopKeyId', 'id1');
      const otherTab = await getThumbprint(config, openTab());

      vi.spyOn(keyStore, 'touch').mockResolvedValueOnce(undefined);
      vi.spyOn(keyStore, 'getOrAdd').mockRejectedValueOnce(new Error('quota'));
      vi.spyOn(dataService, 'postForResponse').mockReturnValue(tokenResponse());

      // Act
      await firstValueFrom(post());
      await flushKeyStore();

      // Assert
      expect(await getThumbprint(config, openTab())).toBe(otherTab);
    });

    it('should send the request again only once', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValue(throwError(() => nonceError(400, 'as-nonce')));

      // Act & Assert
      await expect(firstValueFrom(post())).rejects.toBeInstanceOf(
        HttpErrorResponse
      );
      expect(postSpy).toHaveBeenCalledTimes(2);
    });

    it('should not send again on other errors', async () => {
      // Arrange
      const postSpy = vi.spyOn(dataService, 'postForResponse').mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: { error: 'invalid_dpop_proof' },
              headers: new HttpHeaders({ 'DPoP-Nonce': 'n' }),
            })
        )
      );

      // Act & Assert
      await expect(firstValueFrom(post())).rejects.toBeInstanceOf(
        HttpErrorResponse
      );
      expect(postSpy).toHaveBeenCalledTimes(1);
    });

    it('should use the nonce of the last response in the next request', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(tokenResponse('next-nonce'))
        .mockReturnValueOnce(tokenResponse());

      // Act
      await firstValueFrom(post());
      await firstValueFrom(post());

      // Assert
      const second = await readProof(postSpy.mock.calls[1][3]);

      expect(second.payload.nonce).toBe('next-nonce');
    });
  });

  describe('getAuthorizationHeaders', () => {
    it('should be empty without an access token', async () => {
      // Act
      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(config, 'GET', '/a', '')
      );

      // Assert
      expect(headers).toEqual({});
    });

    it('should use the stored access token by default', async () => {
      // Arrange
      vi.spyOn(authStateService, 'getAccessToken').mockReturnValue('stored');
      tokenType = 'Bearer';

      // Act
      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(config, 'GET', '/a')
      );

      // Assert
      expect(headers).toEqual({ Authorization: 'Bearer stored' });
    });

    it('should send a token the server did not bind as a bearer token', async () => {
      // Arrange
      tokenType = 'Bearer';

      // Act
      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(config, 'GET', '/a', 'token')
      );

      // Assert
      expect(headers).toEqual({ Authorization: 'Bearer token' });
    });

    it('should send a bound token with the DPoP scheme and a proof for the request', async () => {
      // Act
      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(
          config,
          'delete',
          'https://api.test/values/1?force=true',
          'token'
        )
      );
      // Assert
      const { payload } = await decodeAndVerify(headers['DPoP']);

      expect(headers['Authorization']).toBe('DPoP token');
      expect(payload.htm).toBe('DELETE');
      expect(payload.htu).toBe('https://api.test/values/1');
      expect(payload.ath).toBe(await sha256('token'));
    });

    it('should use the last nonce when the headers are subscribed again', async () => {
      // Arrange
      const headers$ = service.getAuthorizationHeaders(
        config,
        'GET',
        'https://api.test/values',
        'token'
      );

      await firstValueFrom(headers$);
      service.handleResourceNonce(nonceError(401, 'rs-nonce'));

      // Act
      const headers = await firstValueFrom(headers$);
      // Assert
      const { payload } = await decodeAndVerify(headers['DPoP']);

      expect(payload.nonce).toBe('rs-nonce');
    });

    it('should use no DPoP when the configuration never did', async () => {
      // Act
      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(
          { configId: 'configId1' },
          'GET',
          '/a',
          'token'
        )
      );

      // Assert
      expect(headers).toEqual({ Authorization: 'Bearer token' });
      expect(storage.has('dpopKeyId')).toBe(false);
    });

    it('should still send a bound token with a proof of its key when DPoP is turned off', async () => {
      // Arrange
      const bound = await getProof('/a');
      // Act
      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(
          { configId: 'configId1' },
          'GET',
          'https://api.test/values',
          'token'
        )
      );
      // Assert
      const { header, payload } = await decodeAndVerify(headers['DPoP']);

      expect(headers['Authorization']).toBe('DPoP token');
      expect(header.jwk).toEqual(bound.header.jwk);
      expect(payload.ath).toBe(await sha256('token'));
    });

    it('should fail, and not send a bound token as a bearer token, when the proof cannot be signed', async () => {
      // Arrange
      cryptoAvailable = false;

      // Act
      const headers = firstValueFrom(
        service.getAuthorizationHeaders(config, 'GET', '/a', 'token')
      );

      // Assert
      await expect(headers).rejects.toThrow('Web Crypto API is not available');
    });

    it('should keep the key of a session that only sends requests to resources from being deleted as unused', async () => {
      // Arrange
      setTime(100 * DAY);
      const thumbprint = await getThumbprint();

      // Act
      setTime(120 * DAY);
      await firstValueFrom(
        service.getAuthorizationHeaders(config, 'GET', '/a', 'token')
      );
      await flushKeyStore();

      // Assert
      setTime(140 * DAY);
      await createKeyOfAnotherConfiguration();
      expect(await getThumbprint(config, openTab())).toBe(thumbprint);
    });
  });

  describe('sendToResource', () => {
    const url = 'https://api.test/values';
    const readNonce = async (
      headers: { [name: string]: string } | undefined
    ): Promise<string | undefined> =>
      (await decodeAndVerify(headers?.['DPoP'] ?? '')).payload.nonce;
    const getNextNonce = async (target: string): Promise<string | undefined> =>
      readNonce(
        await firstValueFrom(
          service.getAuthorizationHeaders(config, 'GET', target, 'token')
        )
      );
    const createSend = (
      ...responses: Observable<unknown>[]
    ): Mock<(headers: { [name: string]: string }) => Observable<unknown>> => {
      const send =
        vi.fn<(headers: { [name: string]: string }) => Observable<unknown>>();

      responses.forEach((response) => send.mockReturnValueOnce(response));

      return send;
    };

    it('should send the request again with the nonce the resource server asks for', async () => {
      // Arrange
      const send = createSend(
        throwError(() => nonceError(401, 'rs-nonce')),
        of('ok')
      );
      // Act
      const result = await firstValueFrom(
        service.sendToResource(config, 'GET', url, send, 'token')
      );

      // Assert
      expect(result).toBe('ok');
      expect(send).toHaveBeenCalledTimes(2);
      expect(await readNonce(send.mock.calls[0][0])).toBeUndefined();
      expect(await readNonce(send.mock.calls[1][0])).toBe('rs-nonce');
    });

    it('should keep the nonce for that resource server only', async () => {
      // Arrange
      const send = createSend(
        throwError(() => nonceError(401, 'rs-nonce')),
        of('ok')
      );

      // Act
      await firstValueFrom(
        service.sendToResource(config, 'GET', url, send, 'token')
      );

      // Assert
      expect(await getNextNonce(`${url}/2`)).toBe('rs-nonce');
      expect(await getNextNonce('https://other.test/a')).toBeUndefined();
    });

    it('should keep the nonce of the response to the second request', async () => {
      // Arrange
      const send = createSend(
        throwError(() => nonceError(401, 'n1')),
        of(
          new HttpResponse({
            url,
            headers: new HttpHeaders({ 'DPoP-Nonce': 'n2' }),
          })
        )
      );

      // Act
      await firstValueFrom(
        service.sendToResource(config, 'GET', url, send, 'token')
      );

      // Assert
      expect(await getNextNonce(url)).toBe('n2');
    });

    it('should keep the nonce of the error of the second request', async () => {
      // Arrange
      const send = createSend(
        throwError(() => nonceError(401, 'n1')),
        throwError(() => nonceError(401, 'n2'))
      );

      // Act
      await firstValueFrom(
        service.sendToResource(config, 'GET', url, send, 'token')
      ).catch(() => undefined);

      // Assert
      expect(send).toHaveBeenCalledTimes(2);
      expect(await getNextNonce(url)).toBe('n2');
    });

    it('should keep the nonces of the resource servers apart from the one of the authorization server', async () => {
      // Arrange
      vi.spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(throwError(() => nonceError(400, 'as-nonce')))
        .mockReturnValueOnce(of(new HttpResponse({ body: {} })));

      // Act
      await firstValueFrom(
        service.postToTokenEndpoint(
          'https://api.test/connect/token',
          '',
          config,
          new HttpHeaders()
        )
      );

      // Assert
      expect(await getNextNonce(url)).toBeUndefined();
    });

    it('should not send again on other errors', async () => {
      // Arrange
      const send = createSend(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 401,
              url,
              headers: new HttpHeaders({
                'WWW-Authenticate': 'DPoP error="invalid_token"',
                'DPoP-Nonce': 'n',
              }),
            })
        )
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.sendToResource(config, 'GET', url, send, 'token')
        )
      ).rejects.toBeInstanceOf(HttpErrorResponse);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('should not send the token again, as a bearer token, when the session ended before the server asked for a nonce', async () => {
      // Arrange
      const send = createSend(
        defer(() => {
          tokenType = undefined; // the session ended while the request was on its way

          return throwError(() => nonceError(401, 'rs-nonce'));
        }),
        of('ok')
      );
      // Act
      const result = firstValueFrom(
        service.sendToResource(config, 'GET', url, send, 'token')
      );

      // Assert
      await expect(result).rejects.toBeInstanceOf(HttpErrorResponse);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('should not send a bound token when the proof cannot be signed', async () => {
      // Arrange
      const send = createSend(of('ok'));

      cryptoAvailable = false;

      // Act
      const result = firstValueFrom(
        service.sendToResource(config, 'GET', url, send, 'token')
      );

      // Assert
      await expect(result).rejects.toThrow('Web Crypto API is not available');
      expect(send).not.toHaveBeenCalled();
    });

    it('should send bearer tokens once, as they are', async () => {
      // Arrange
      const send = createSend(throwError(() => nonceError(401, 'n')));

      tokenType = 'Bearer';

      // Act & Assert
      await expect(
        firstValueFrom(
          service.sendToResource(config, 'GET', url, send, 'token')
        )
      ).rejects.toBeInstanceOf(HttpErrorResponse);
      expect(send).toHaveBeenCalledExactlyOnceWith({
        Authorization: 'Bearer token',
      });
    });
  });

  describe('handleResourceNonce', () => {
    const url = 'https://api.test/a';
    const headers = new HttpHeaders({ 'DPoP-Nonce': 'n' });

    it('should be true for a use_dpop_nonce error', () => {
      // Act
      const result = service.handleResourceNonce(nonceError(401, 'n'));

      // Assert
      expect(result).toBe(true);
    });

    it('should take a 401 that gives a nonce as the nonce error when WWW-Authenticate cannot be read', () => {
      // Arrange
      const response = new HttpErrorResponse({ status: 401, url, headers });
      // Act
      const result = service.handleResourceNonce(response);

      // Assert
      expect(result).toBe(true);
    });

    it.each([
      {
        name: 'a successful response',
        response: new HttpResponse({ url, headers }),
      },
      {
        name: 'a 401 without a nonce',
        response: new HttpErrorResponse({ status: 401, url }),
      },
    ])('should be false for $name', ({ response }) => {
      // Act
      const result = service.handleResourceNonce(response);

      // Assert
      expect(result).toBe(false);
    });
  });
});
