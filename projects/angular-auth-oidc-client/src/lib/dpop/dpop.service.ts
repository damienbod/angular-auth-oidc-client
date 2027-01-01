import {
  HttpErrorResponse,
  HttpHeaders,
  HttpResponseBase,
} from '@angular/common/http';
import { DOCUMENT, inject, Injectable } from '@angular/core';
import { defer, from, Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { base64url } from 'rfc4648';
import { DataService } from '../api/data.service';
import { AuthStateService } from '../auth-state/auth-state.service';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { LoggerService } from '../logging/services/logger.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { CryptoService } from '../utils/crypto/crypto.service';
import { DPoPKeyReadError } from './dpop-key-read-error';
import { DPoPKeyRecord, DPoPKeyStoreService } from './dpop-key-store.service';

export const DPOP_TOKEN_TYPE = 'DPoP';
export const DPOP_PROOF_HEADER = 'DPoP';
export const DPOP_NONCE_HEADER = 'DPoP-Nonce';
const NONCE_ERROR = 'use_dpop_nonce';
const PROOF_TYPE = 'dpop+jwt';
// The keys of the sessions that end without a logoff are deleted once unused for this long.
const KEY_MAX_IDLE_IN_MILLISECONDS = 30 * 24 * 60 * 60 * 1000;
// While a key signs proofs, the time of its last use is written this often only: not with every request.
const KEY_USE_WRITE_INTERVAL_IN_MILLISECONDS = 60 * 60 * 1000;

export interface DPoPProofOptions {
  /** The access token sent with the proof: the proof then carries its hash (`ath`). */
  accessToken?: string;
  /** The nonce the server asked for. */
  nonce?: string;
}

interface DPoPKey {
  /** The id of the key, in the storage of the configuration and in the key store. */
  id: string;
  keyPair: CryptoKeyPair;
  jwk: { crv: string; kty: string; x: string; y: string };
  thumbprint: string;
  /** Whether the key is stored, and so survives the redirect to the authorization server. */
  persisted: boolean;
}

/**
 * DPoP, RFC 9449: binds the tokens to a key pair of the browser. The private key is created
 * non-extractable with the Web Crypto API, so a token taken out of the application cannot be used
 * without the browser that holds the key: every request also needs a proof signed by that key.
 */
@Injectable({ providedIn: 'root' })
export class DPoPService {
  private readonly document = inject(DOCUMENT);
  private readonly cryptoService = inject(CryptoService);
  private readonly keyStore = inject(DPoPKeyStoreService);
  private readonly storagePersistenceService = inject(
    StoragePersistenceService
  );
  private readonly authStateService = inject(AuthStateService);
  private readonly dataService = inject(DataService);
  private readonly loggerService = inject(LoggerService);

  // Also the keys that could not be stored, e.g. where IndexedDB is not available: they are lost on reload.
  private readonly keys = new Map<string, Promise<DPoPKey>>();
  // When this page last wrote the time of the last use of each stored key, by key id.
  private readonly keyUseWrites = new Map<string, number>();
  // The nonces are given by each server: the authorization server for the token requests ("as:" + origin),
  // the resource servers for their resources ("rs:" + origin).
  private readonly nonces = new Map<string, string>();
  private readonly unsupportedWarnings = new Set<string>();

  /** Whether DPoP is configured, and the browser can sign proofs: Web Crypto is available in secure contexts only. */
  isEnabled(configuration: OpenIdConfiguration | null): boolean {
    if (!configuration?.useDPoP) {
      return false;
    }

    if (!this.cryptoService.getCrypto()?.subtle) {
      const configId = configuration.configId ?? '';

      if (!this.unsupportedWarnings.has(configId)) {
        this.unsupportedWarnings.add(configId);
        this.loggerService.logWarning(
          configuration,
          'DPoP needs the Web Crypto API, only available in secure contexts (HTTPS): tokens are requested without DPoP'
        );
      }

      return false;
    }

    return true;
  }

  /**
   * Whether the stored access token is bound to the DPoP key: it is sent with the DPoP scheme and a proof. The token
   * stays bound when `useDPoP` is turned off, or when the browser can no longer sign: it is then still sent with a
   * proof, or not at all, never as a bearer token. Only a configuration that never used DPoP, and so has no key,
   * sends its tokens as before.
   */
  isAccessTokenBound(configuration: OpenIdConfiguration | null): boolean {
    if (!configuration) {
      return false;
    }

    const tokenType =
      this.storagePersistenceService.getAuthenticationResult(
        configuration
      )?.token_type;

    if (tokenType?.toLowerCase() !== DPOP_TOKEN_TYPE.toLowerCase()) {
      return false;
    }

    return (
      !!configuration.useDPoP ||
      !!this.storagePersistenceService.read('dpopKeyId', configuration)
    );
  }

  /**
   * The JWK SHA-256 thumbprint of the DPoP public key, sent as `dpop_jkt` to bind the authorization code to the key,
   * or `null` when DPoP is not used. Also `null` when the key could not be stored: it would be lost in the redirect
   * of the login, and the code bound to it could not be redeemed. The tokens are then bound by the token request only.
   * The stored key is marked as used, so that it is still there when the redirect comes back.
   */
  getKeyThumbprint(
    configuration: OpenIdConfiguration
  ): Observable<string | null> {
    if (!this.isEnabled(configuration)) {
      return of(null);
    }

    return defer(() => from(this.getStoredKeyThumbprint(configuration)));
  }

  /** Creates a DPoP proof, a JWT signed by the DPoP key, for a request. */
  createProof(
    configuration: OpenIdConfiguration,
    method: string,
    url: string,
    options: DPoPProofOptions = {}
  ): Observable<string> {
    return defer(() =>
      from(this.createProofAsync(configuration, method, url, options))
    );
  }

  /**
   * Posts a token request. With DPoP, the request carries a proof, so that the server binds the tokens to the key,
   * and is sent a second time if the server asks for a nonce.
   */
  postToTokenEndpoint<T>(
    url: string,
    body: unknown,
    configuration: OpenIdConfiguration,
    headers: HttpHeaders
  ): Observable<T> {
    if (!this.isEnabled(configuration)) {
      return this.dataService.post<T>(url, body, configuration, headers);
    }

    const nonceKey = `as:${this.getOrigin(url)}`;
    const post = (): Observable<T> =>
      // deferred, so that a retry reads the last nonce
      defer(() =>
        this.createProof(configuration, 'POST', url, {
          nonce: this.nonces.get(nonceKey),
        })
      ).pipe(
        switchMap((proof) =>
          this.dataService.postForResponse<T>(
            url,
            body,
            configuration,
            headers.set(DPOP_PROOF_HEADER, proof)
          )
        ),
        tap({
          next: (response) => this.rememberNonce(nonceKey, response),
          error: (error: unknown) => {
            if (error instanceof HttpErrorResponse) {
              this.rememberNonce(nonceKey, error);
            }
          },
        }),
        map((response) => response.body as T)
      );

    return post().pipe(
      catchError((error: unknown) => {
        const nonce = this.readNonceChallenge(error, 400);

        if (!nonce) {
          return throwError(() => error);
        }

        this.loggerService.logDebug(
          configuration,
          'DPoP: the token endpoint asks for a nonce, sending the request again'
        );
        this.nonces.set(nonceKey, nonce);

        return post();
      })
    );
  }

  /**
   * The headers that authorize a request with the access token: `Authorization: Bearer <token>`, or, for a token
   * bound to the DPoP key, `Authorization: DPoP <token>` and the `DPoP` proof for the method and URL. Empty without
   * an access token. Fails when the proof of a bound token cannot be created: that token is not sent as a bearer token.
   */
  getAuthorizationHeaders(
    configuration: OpenIdConfiguration | null,
    method: string,
    url: string,
    accessToken = this.authStateService.getAccessToken(configuration)
  ): Observable<{ [name: string]: string }> {
    if (!configuration || !accessToken) {
      return of({});
    }

    if (!this.isAccessTokenBound(configuration)) {
      return of({ Authorization: `Bearer ${accessToken}` });
    }

    // deferred, so that a retry reads the last nonce
    return defer(() =>
      this.createProof(configuration, method, url, {
        accessToken,
        nonce: this.nonces.get(`rs:${this.getOrigin(url)}`),
      })
    ).pipe(
      map((proof) => ({
        Authorization: `${DPOP_TOKEN_TYPE} ${accessToken}`,
        [DPOP_PROOF_HEADER]: proof,
      }))
    );
  }

  /**
   * Sends a request to a resource server with the headers of `getAuthorizationHeaders`. With a DPoP-bound token,
   * keeps the nonces the server gives, and sends the request a second time if the server asks for a nonce.
   */
  sendToResource<T>(
    configuration: OpenIdConfiguration,
    method: string,
    url: string,
    send: (headers: { [name: string]: string }) => Observable<T>,
    accessToken?: string
  ): Observable<T> {
    const attempt = (): Observable<T> =>
      this.getAuthorizationHeaders(
        configuration,
        method,
        url,
        accessToken
      ).pipe(switchMap((headers) => send(headers)));

    if (!this.isAccessTokenBound(configuration)) {
      return attempt();
    }

    const keepNonce = (response: unknown): void => {
      if (response instanceof HttpResponseBase) {
        this.handleResourceNonce(response);
      }
    };

    return attempt().pipe(
      catchError((error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          this.handleResourceNonce(error) &&
          // the session may have ended in the meantime: its token is then not sent again, and not as a bearer token
          this.isAccessTokenBound(configuration)
        ) {
          this.loggerService.logDebug(
            configuration,
            `DPoP: '${url}' asks for a nonce, sending the request again`
          );

          return attempt();
        }

        return throwError(() => error);
      }),
      // after catchError, to also keep the nonce of the response, or error, of the second request
      tap<T>({ next: keepNonce, error: keepNonce })
    );
  }

  /**
   * Keeps the `DPoP-Nonce` of a response of a resource server for the next proofs to that server. Returns `true` when
   * the response is a `use_dpop_nonce` error: the request is to be sent again with a new proof.
   */
  handleResourceNonce(response: HttpResponseBase): boolean {
    if (!response.url) {
      return false;
    }

    const nonceKey = `rs:${this.getOrigin(response.url)}`;
    const challenge = this.readNonceChallenge(response, 401);

    if (challenge) {
      this.nonces.set(nonceKey, challenge);

      return true;
    }

    this.rememberNonce(nonceKey, response);

    return false;
  }

  /** Deletes the DPoP key of the configuration: the tokens bound to it can no longer be used. */
  deleteKey(configuration: OpenIdConfiguration): void {
    const id = this.storagePersistenceService.read('dpopKeyId', configuration);

    if (!id) {
      return;
    }

    const stored = this.isKeyStored(configuration, id);

    this.storagePersistenceService.remove('dpopKeyId', configuration);
    this.storagePersistenceService.remove('dpopStoredKeyId', configuration);
    this.keys.delete(id);
    this.keyUseWrites.delete(id);
    this.keyStore.delete(id).catch((error) => {
      // a key that could not be stored is not in the key store either
      if (stored) {
        this.loggerService.logWarning(
          configuration,
          'DPoP: could not delete the key',
          error
        );
      }
    });
  }

  private getKey(configuration: OpenIdConfiguration): Promise<DPoPKey> {
    let id: string = this.storagePersistenceService.read(
      'dpopKeyId',
      configuration
    );

    if (!id) {
      id = this.createRandomId();
      this.storagePersistenceService.write('dpopKeyId', id, configuration);
    }

    let key = this.keys.get(id);

    if (!key) {
      key = this.loadOrCreateKey(configuration, id);
      key.catch(() => this.keys.delete(id));
      this.keys.set(id, key);
    }

    return key;
  }

  private async loadOrCreateKey(
    configuration: OpenIdConfiguration,
    id: string
  ): Promise<DPoPKey> {
    const stored = await this.readKey(configuration, id);

    if (stored) {
      this.rememberKeyIsStored(configuration, id);

      return this.describeKey(id, stored.keyPair, true);
    }

    this.loggerService.logDebug(configuration, 'DPoP: creating a new key');

    const keyPair: CryptoKeyPair = await this.getSubtle().generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign', 'verify']
    );
    const now = Date.now();
    let record: DPoPKeyRecord;

    try {
      // another tab may have stored its key in the meantime: that one is then used
      record = await this.keyStore.getOrAdd(id, { keyPair, lastUsedAt: now });
    } catch (error) {
      this.loggerService.logWarning(
        configuration,
        'DPoP: could not store the key, it is lost on reload',
        error
      );

      return this.describeKey(id, keyPair, false);
    }

    this.keyUseWrites.set(id, now);
    this.rememberKeyIsStored(configuration, id);
    await this.keyStore
      .deleteUnusedSince(now - KEY_MAX_IDLE_IN_MILLISECONDS)
      .catch((error) =>
        this.loggerService.logWarning(
          configuration,
          'DPoP: could not delete the unused keys',
          error
        )
      );

    return this.describeKey(id, record.keyPair, true);
  }

  /**
   * Reads the key from the key store and marks it as used, in one step: another tab then does not delete it as
   * unused. Fails when the key store cannot be read while it holds the key.
   */
  private async readKey(
    configuration: OpenIdConfiguration,
    id: string
  ): Promise<DPoPKeyRecord | undefined> {
    const now = Date.now();

    try {
      const record = await this.keyStore.touch(id, now);

      if (record) {
        this.keyUseWrites.set(id, now);
      }

      return record;
    } catch {
      // the time of the last use could not be written, which does not keep the key from being read
    }

    try {
      return await this.keyStore.get(id);
    } catch (error) {
      if (!this.isKeyStored(configuration, id)) {
        // No key was stored under the id, so there is none to replace: e.g. IndexedDB is not available
        this.loggerService.logDebug(
          configuration,
          'DPoP: could not read the key store, which holds no key yet',
          error
        );

        return undefined;
      }

      // A failed read does not mean that there is no key: a new one would replace the key the tokens are bound to
      this.loggerService.logError(
        configuration,
        'DPoP: could not read the key',
        error
      );

      throw new DPoPKeyReadError(error);
    }
  }

  private async getStoredKeyThumbprint(
    configuration: OpenIdConfiguration
  ): Promise<string | null> {
    const key = await this.getKey(configuration);

    if (!key.persisted) {
      return null;
    }

    const now = Date.now();
    let record: DPoPKeyRecord;

    try {
      // Without this, another tab could delete a key unused for long while the login is at the authorization server
      record = await this.storeKeyUse(key, now);
    } catch (error) {
      this.loggerService.logWarning(
        configuration,
        'DPoP: could not check that the key is stored, dpop_jkt is not sent',
        error
      );

      return null;
    }

    this.keyUseWrites.set(key.id, now);

    const stored = await this.describeKey(key.id, record.keyPair, true);

    if (stored.thumbprint !== key.thumbprint) {
      // another tab stored its key under the id after this one was deleted: the redirect comes back to that key
      this.keys.set(key.id, Promise.resolve(stored));
    }

    return stored.thumbprint;
  }

  /**
   * Keeps the stored key from being deleted as unused while it signs proofs. Also proofs for resources: an access
   * token can be used for longer than the keys are kept, without a token request in between.
   */
  private keepKeyAlive(configuration: OpenIdConfiguration, key: DPoPKey): void {
    const now = Date.now();
    const lastWrite = this.keyUseWrites.get(key.id) ?? 0;

    // a key that is not stored must not replace the one another tab stored under the same id
    if (
      !key.persisted ||
      now - lastWrite < KEY_USE_WRITE_INTERVAL_IN_MILLISECONDS
    ) {
      return;
    }

    // the key of a session that ended in the meantime is not stored again
    if (
      this.storagePersistenceService.read('dpopKeyId', configuration) !== key.id
    ) {
      return;
    }

    this.keyUseWrites.set(key.id, now);
    this.storeKeyUse(key, now).catch((error) =>
      this.loggerService.logDebug(
        configuration,
        'DPoP: could not write the time of the last use of the key',
        error
      )
    );
  }

  /** Marks the stored key as used, and stores it again when another tab deleted it as unused. Gives the stored key. */
  private async storeKeyUse(key: DPoPKey, now: number): Promise<DPoPKeyRecord> {
    const record = await this.keyStore.touch(key.id, now);

    return (
      record ??
      this.keyStore.getOrAdd(key.id, { keyPair: key.keyPair, lastUsedAt: now })
    );
  }

  // The id is kept a second time once its key is in the key store. From then on, a key store that cannot be read
  // is an error: it no longer means that there is no key, as it does where IndexedDB is not available.
  private isKeyStored(configuration: OpenIdConfiguration, id: string): boolean {
    return (
      this.storagePersistenceService.read('dpopStoredKeyId', configuration) ===
      id
    );
  }

  private rememberKeyIsStored(
    configuration: OpenIdConfiguration,
    id: string
  ): void {
    if (!this.isKeyStored(configuration, id)) {
      this.storagePersistenceService.write(
        'dpopStoredKeyId',
        id,
        configuration
      );
    }
  }

  private async describeKey(
    id: string,
    keyPair: CryptoKeyPair,
    persisted: boolean
  ): Promise<DPoPKey> {
    const { crv, kty, x, y } = await this.getSubtle().exportKey(
      'jwk',
      keyPair.publicKey
    );
    // RFC 7638: the required members only, in lexicographic order
    const jwk = { crv: crv ?? '', kty: kty ?? '', x: x ?? '', y: y ?? '' };

    return {
      id,
      keyPair,
      jwk,
      thumbprint: await this.hash(JSON.stringify(jwk)),
      persisted,
    };
  }

  private async createProofAsync(
    configuration: OpenIdConfiguration,
    method: string,
    url: string,
    { accessToken, nonce }: DPoPProofOptions
  ): Promise<string> {
    const subtle = this.getSubtle();
    const key = await this.getKey(configuration);
    const header = { typ: PROOF_TYPE, alg: 'ES256', jwk: key.jwk };
    const payload: { [claim: string]: string | number } = {
      jti: this.createRandomId(),
      htm: method.toUpperCase(),
      htu: this.getTargetUri(url),
      iat: Math.floor(Date.now() / 1000),
    };

    if (accessToken) {
      payload['ath'] = await this.hash(accessToken);
    }

    if (nonce) {
      payload['nonce'] = nonce;
    }

    const signingInput = `${this.encode(JSON.stringify(header))}.${this.encode(
      JSON.stringify(payload)
    )}`;
    // Web Crypto signs ECDSA as r || s, the JWS format
    const signature = await subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      key.keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );

    this.keepKeyAlive(configuration, key);

    return `${signingInput}.${base64url.stringify(new Uint8Array(signature), {
      pad: false,
    })}`;
  }

  // RFC 9449: the URI of the request without the query and the fragment
  private getTargetUri(url: string): string {
    const uri = new URL(url, this.document.baseURI);

    uri.search = '';
    uri.hash = '';

    return uri.href;
  }

  private getOrigin(url: string): string {
    return new URL(url, this.document.baseURI).origin;
  }

  private rememberNonce(nonceKey: string, response: HttpResponseBase): void {
    const nonce = response.headers?.get(DPOP_NONCE_HEADER);

    if (nonce) {
      this.nonces.set(nonceKey, nonce);
    }
  }

  // The nonce of a `use_dpop_nonce` error: a 400 response with the error in the body from the authorization server,
  // a 401 response with the error in WWW-Authenticate from a resource server.
  private readNonceChallenge(error: unknown, status: 400 | 401): string | null {
    if (!(error instanceof HttpResponseBase) || error.status !== status) {
      return null;
    }

    const nonce = error.headers?.get(DPOP_NONCE_HEADER);

    if (!nonce) {
      return null;
    }

    if (status === 400) {
      return this.readErrorCode(error) === NONCE_ERROR ? nonce : null;
    }

    const challenge = error.headers.get('WWW-Authenticate');

    // Without CORS access to WWW-Authenticate, a 401 that gives a nonce is taken as the nonce error
    return !challenge || challenge.includes(NONCE_ERROR) ? nonce : null;
  }

  private readErrorCode(response: HttpResponseBase): string | undefined {
    const body = (response as HttpErrorResponse).error;

    if (typeof body === 'string') {
      try {
        return JSON.parse(body)?.error;
      } catch {
        return undefined;
      }
    }

    return body?.error;
  }

  private async hash(value: string): Promise<string> {
    const digest = await this.getSubtle().digest(
      'SHA-256',
      new TextEncoder().encode(value)
    );

    return base64url.stringify(new Uint8Array(digest), { pad: false });
  }

  private encode(value: string): string {
    return base64url.stringify(new TextEncoder().encode(value), { pad: false });
  }

  private createRandomId(): string {
    const bytes = new Uint8Array(16);

    this.cryptoService.getCrypto().getRandomValues(bytes);

    return base64url.stringify(bytes, { pad: false });
  }

  private getSubtle(): SubtleCrypto {
    const subtle: SubtleCrypto | undefined =
      this.cryptoService.getCrypto()?.subtle;

    if (!subtle) {
      // an error, and never a reason to send a token bound to the key without a proof
      throw new Error(
        'DPoP: the Web Crypto API is not available, no proof can be signed'
      );
    }

    return subtle;
  }
}
