import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HttpErrorResponse,
  HttpHeaders,
  HttpResponse,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable, of, throwError } from 'rxjs';
import { base64url } from 'rfc4648';
import { mockProvider } from '../../test/auto-mock';
import { DataService } from '../api/data.service';
import { AuthStateService } from '../auth-state/auth-state.service';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { LoggerService } from '../logging/services/logger.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { CryptoService } from '../utils/crypto/crypto.service';
import { DPoPService } from './dpop.service';

const subtle = globalThis.crypto.subtle;
const config: OpenIdConfiguration = { configId: 'configId1', useDPoP: true };
const tokenEndpoint = 'https://sts.test/connect/token';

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

  beforeEach(() => {
    storage = new Map();
    tokenType = 'DPoP';
    cryptoAvailable = true;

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

  describe('isEnabled', () => {
    it('is false without useDPoP', () => {
      expect(service.isEnabled({ configId: 'configId1' })).toBe(false);
      expect(service.isEnabled(null)).toBe(false);
    });

    it('is false, with a single warning, without Web Crypto', () => {
      const logWarningSpy = vi.spyOn(
        TestBed.inject(LoggerService),
        'logWarning'
      );

      cryptoAvailable = false;

      expect(service.isEnabled(config)).toBe(false);
      expect(service.isEnabled(config)).toBe(false);
      expect(logWarningSpy).toHaveBeenCalledTimes(1);
    });

    it('is true with useDPoP and Web Crypto', () => {
      expect(service.isEnabled(config)).toBe(true);
    });
  });

  describe('createProof', () => {
    it('creates a proof signed by the public key it carries', async () => {
      const proof = await firstValueFrom(
        service.createProof(config, 'post', 'https://api.test/values?id=1#top')
      );
      const { header, payload } = await decodeAndVerify(proof);
      const now = Math.floor(Date.now() / 1000);

      expect(header.typ).toBe('dpop+jwt');
      expect(header.alg).toBe('ES256');
      expect(Object.keys(header.jwk)).toEqual(['crv', 'kty', 'x', 'y']);
      expect(payload.htm).toBe('POST');
      expect(payload.htu).toBe('https://api.test/values');
      expect(payload.iat).toBeGreaterThanOrEqual(now - 1);
      expect(payload.iat).toBeLessThanOrEqual(now + 1);
      expect(payload.jti.length).toBeGreaterThanOrEqual(16);
      expect(payload.ath).toBeUndefined();
      expect(payload.nonce).toBeUndefined();
    });

    it('carries the hash of the access token and the nonce', async () => {
      const proof = await firstValueFrom(
        service.createProof(config, 'GET', 'https://api.test/values', {
          accessToken: 'access.token.jwt',
          nonce: 'nonce-1',
        })
      );
      const { payload } = await decodeAndVerify(proof);

      expect(payload.ath).toBe(await sha256('access.token.jwt'));
      expect(payload.nonce).toBe('nonce-1');
    });

    it('signs every proof with the same key, each with its own jti', async () => {
      const first = await decodeAndVerify(
        await firstValueFrom(
          service.createProof(config, 'GET', 'https://api.test/a')
        )
      );
      const second = await decodeAndVerify(
        await firstValueFrom(
          service.createProof(config, 'GET', 'https://api.test/a')
        )
      );

      expect(second.header.jwk).toEqual(first.header.jwk);
      expect(second.payload.jti).not.toBe(first.payload.jti);
    });

    it('creates the proof on subscription, so that a retry gets a new proof', async () => {
      const proof$ = service.createProof(config, 'GET', 'https://api.test/a');
      const first = await decodeAndVerify(await firstValueFrom(proof$));
      const second = await decodeAndVerify(await firstValueFrom(proof$));

      expect(second.payload.jti).not.toBe(first.payload.jti);
    });
  });

  describe('getKeyThumbprint', () => {
    it('is null without DPoP', async () => {
      expect(
        await firstValueFrom(service.getKeyThumbprint({ configId: 'c' }))
      ).toBeNull();
    });

    it('is the RFC 7638 thumbprint of the key of the proofs', async () => {
      const thumbprint = await firstValueFrom(service.getKeyThumbprint(config));
      const { header } = await decodeAndVerify(
        await firstValueFrom(service.createProof(config, 'GET', '/a'))
      );
      const { crv, kty, x, y } = header.jwk;

      expect(thumbprint).toBe(await sha256(JSON.stringify({ crv, kty, x, y })));
      expect(thumbprint).toMatch(/^[A-Za-z0-9_-]{43}$/);
    });

    it('keeps the key across instances, like a reload', async () => {
      const thumbprint = await firstValueFrom(service.getKeyThumbprint(config));
      const reloaded = TestBed.runInInjectionContext(() => new DPoPService());

      expect(await firstValueFrom(reloaded.getKeyThumbprint(config))).toBe(
        thumbprint
      );
    });

    it('keeps one key per configuration', async () => {
      const thumbprint = await firstValueFrom(service.getKeyThumbprint(config));

      storage.clear(); // the storage is per configuration

      expect(
        await firstValueFrom(
          service.getKeyThumbprint({ configId: 'configId2', useDPoP: true })
        )
      ).not.toBe(thumbprint);
    });
  });

  describe('deleteKey', () => {
    it('makes the next proofs use a new key', async () => {
      const thumbprint = await firstValueFrom(service.getKeyThumbprint(config));

      service.deleteKey(config);

      expect(storage.has('dpopKeyId')).toBe(false);
      expect(await firstValueFrom(service.getKeyThumbprint(config))).not.toBe(
        thumbprint
      );
    });

    it('does nothing without a key', () => {
      expect(() => service.deleteKey(config)).not.toThrow();
    });
  });

  describe('postToTokenEndpoint', () => {
    const body = 'grant_type=refresh_token';
    const headers = new HttpHeaders({
      'Content-Type': 'application/x-www-form-urlencoded',
    });

    it('posts as before without DPoP', async () => {
      const postSpy = vi
        .spyOn(dataService, 'post')
        .mockReturnValue(of({ access_token: 'a' }));
      const plain = { configId: 'configId1' };

      expect(
        await firstValueFrom(
          service.postToTokenEndpoint(tokenEndpoint, body, plain, headers)
        )
      ).toEqual({ access_token: 'a' });
      expect(postSpy).toHaveBeenCalledExactlyOnceWith(
        tokenEndpoint,
        body,
        plain,
        headers
      );
    });

    it('adds a proof for the token endpoint', async () => {
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValue(
          of(new HttpResponse({ body: { token_type: 'DPoP' } }))
        );

      expect(
        await firstValueFrom(
          service.postToTokenEndpoint(tokenEndpoint, body, config, headers)
        )
      ).toEqual({ token_type: 'DPoP' });

      const sentHeaders = postSpy.mock.calls[0][3] as HttpHeaders;
      const { payload } = await decodeAndVerify(sentHeaders.get('DPoP') ?? '');

      expect(sentHeaders.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded'
      );
      expect(payload.htm).toBe('POST');
      expect(payload.htu).toBe(tokenEndpoint);
      expect(payload.ath).toBeUndefined();
    });

    it('sends the request again with the nonce the server asks for', async () => {
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(throwError(() => nonceError(400, 'as-nonce')))
        .mockReturnValueOnce(of(new HttpResponse({ body: { ok: true } })));

      expect(
        await firstValueFrom(
          service.postToTokenEndpoint(tokenEndpoint, body, config, headers)
        )
      ).toEqual({ ok: true });
      expect(postSpy).toHaveBeenCalledTimes(2);

      const retried = await decodeAndVerify(
        (postSpy.mock.calls[1][3] as HttpHeaders).get('DPoP') ?? ''
      );

      expect(retried.payload.nonce).toBe('as-nonce');
    });

    it('sends the request again only once', async () => {
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValue(throwError(() => nonceError(400, 'as-nonce')));

      await expect(
        firstValueFrom(
          service.postToTokenEndpoint(tokenEndpoint, body, config, headers)
        )
      ).rejects.toBeInstanceOf(HttpErrorResponse);
      expect(postSpy).toHaveBeenCalledTimes(2);
    });

    it('does not send again on other errors', async () => {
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

      await expect(
        firstValueFrom(
          service.postToTokenEndpoint(tokenEndpoint, body, config, headers)
        )
      ).rejects.toBeInstanceOf(HttpErrorResponse);
      expect(postSpy).toHaveBeenCalledTimes(1);
    });

    it('uses the nonce of the last response in the next request', async () => {
      const postSpy = vi
        .spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(
          of(
            new HttpResponse({
              body: {},
              headers: new HttpHeaders({ 'DPoP-Nonce': 'next-nonce' }),
            })
          )
        )
        .mockReturnValueOnce(of(new HttpResponse({ body: {} })));

      await firstValueFrom(
        service.postToTokenEndpoint(tokenEndpoint, body, config, headers)
      );
      await firstValueFrom(
        service.postToTokenEndpoint(tokenEndpoint, body, config, headers)
      );

      const second = await decodeAndVerify(
        (postSpy.mock.calls[1][3] as HttpHeaders).get('DPoP') ?? ''
      );

      expect(second.payload.nonce).toBe('next-nonce');
    });
  });

  describe('getAuthorizationHeaders', () => {
    it('is empty without an access token', async () => {
      expect(
        await firstValueFrom(
          service.getAuthorizationHeaders(config, 'GET', '/a', '')
        )
      ).toEqual({});
    });

    it('uses the stored access token by default', async () => {
      vi.spyOn(authStateService, 'getAccessToken').mockReturnValue('stored');
      tokenType = 'Bearer';

      expect(
        await firstValueFrom(
          service.getAuthorizationHeaders(config, 'GET', '/a')
        )
      ).toEqual({ Authorization: 'Bearer stored' });
    });

    it('sends a token the server did not bind as a bearer token', async () => {
      tokenType = 'Bearer';

      expect(
        await firstValueFrom(
          service.getAuthorizationHeaders(config, 'GET', '/a', 'token')
        )
      ).toEqual({ Authorization: 'Bearer token' });
    });

    it('sends a bound token with the DPoP scheme and a proof for the request', async () => {
      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(
          config,
          'delete',
          'https://api.test/values/1?force=true',
          'token'
        )
      );
      const { payload } = await decodeAndVerify(headers['DPoP']);

      expect(headers['Authorization']).toBe('DPoP token');
      expect(payload.htm).toBe('DELETE');
      expect(payload.htu).toBe('https://api.test/values/1');
      expect(payload.ath).toBe(await sha256('token'));
    });

    it('uses no DPoP when the configuration does not', async () => {
      expect(
        await firstValueFrom(
          service.getAuthorizationHeaders(
            { configId: 'configId1' },
            'GET',
            '/a',
            'token'
          )
        )
      ).toEqual({ Authorization: 'Bearer token' });
    });
  });

  describe('sendToResource', () => {
    const url = 'https://api.test/values';

    it('sends the request again with the nonce the resource server asks for, then keeps it for that server', async () => {
      const sent: { [name: string]: string }[] = [];
      let calls = 0;
      const send = (headers: {
        [name: string]: string;
      }): Observable<string> => {
        sent.push(headers);
        calls++;

        return calls === 1
          ? throwError(() => nonceError(401, 'rs-nonce'))
          : of('ok');
      };

      expect(
        await firstValueFrom(
          service.sendToResource(config, 'GET', url, send, 'token')
        )
      ).toBe('ok');
      expect(
        await firstValueFrom(
          service.sendToResource(config, 'GET', `${url}/2`, send, 'token')
        )
      ).toBe('ok');

      const proofs = await Promise.all(
        sent.map((headers) => decodeAndVerify(headers['DPoP']))
      );

      expect(proofs.map((p) => p.payload.nonce)).toEqual([
        undefined,
        'rs-nonce',
        'rs-nonce',
      ]);

      const otherServer = await firstValueFrom(
        service.getAuthorizationHeaders(
          config,
          'GET',
          'https://other.test/a',
          'token'
        )
      );

      expect(
        (await decodeAndVerify(otherServer['DPoP'])).payload.nonce
      ).toBeUndefined();
    });

    it('keeps the nonces of the resource servers apart from the one of the authorization server', async () => {
      vi.spyOn(dataService, 'postForResponse')
        .mockReturnValueOnce(throwError(() => nonceError(400, 'as-nonce')))
        .mockReturnValueOnce(of(new HttpResponse({ body: {} })));
      await firstValueFrom(
        service.postToTokenEndpoint(
          'https://api.test/connect/token',
          '',
          config,
          new HttpHeaders()
        )
      );

      const headers = await firstValueFrom(
        service.getAuthorizationHeaders(config, 'GET', url, 'token')
      );

      expect(
        (await decodeAndVerify(headers['DPoP'])).payload.nonce
      ).toBeUndefined();
    });

    it('does not send again on other errors', async () => {
      const send = vi.fn(() =>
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

      await expect(
        firstValueFrom(
          service.sendToResource(config, 'GET', url, send, 'token')
        )
      ).rejects.toBeInstanceOf(HttpErrorResponse);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('sends bearer tokens once, as they are', async () => {
      tokenType = 'Bearer';
      const send = vi.fn(() => throwError(() => nonceError(401, 'n')));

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
    it('is true for a use_dpop_nonce error', () => {
      expect(service.handleResourceNonce(nonceError(401, 'n'))).toBe(true);
    });

    it('takes a 401 that gives a nonce as the nonce error when WWW-Authenticate cannot be read', () => {
      expect(
        service.handleResourceNonce(
          new HttpErrorResponse({
            status: 401,
            url: 'https://api.test/a',
            headers: new HttpHeaders({ 'DPoP-Nonce': 'n' }),
          })
        )
      ).toBe(true);
    });

    it('is false for other responses', () => {
      expect(
        service.handleResourceNonce(
          new HttpResponse({
            url: 'https://api.test/a',
            headers: new HttpHeaders({ 'DPoP-Nonce': 'n' }),
          })
        )
      ).toBe(false);
      expect(
        service.handleResourceNonce(
          new HttpErrorResponse({ status: 401, url: 'https://api.test/a' })
        )
      ).toBe(false);
    });
  });
});
