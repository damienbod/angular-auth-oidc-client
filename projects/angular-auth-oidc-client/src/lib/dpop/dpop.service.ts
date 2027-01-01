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

export interface DPoPProofOptions {
  /** The access token sent with the proof: the proof then carries its hash (`ath`). */
  accessToken?: string;
  /** The nonce the server asked for. */
  nonce?: string;
}

interface DPoPKey {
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

  private readonly keys = new Map<string, Promise<DPoPKey>>();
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

  /** Whether the stored access token is bound to the DPoP key: it is sent with the DPoP scheme and a proof. */
  isAccessTokenBound(configuration: OpenIdConfiguration | null): boolean {
    if (!configuration || !this.isEnabled(configuration)) {
      return false;
    }

    const tokenType =
      this.storagePersistenceService.getAuthenticationResult(
        configuration
      )?.token_type;

    return tokenType?.toLowerCase() === DPOP_TOKEN_TYPE.toLowerCase();
  }

  /**
   * The JWK SHA-256 thumbprint of the DPoP public key, sent as `dpop_jkt` to bind the authorization code to the key,
   * or `null` when DPoP is not used. Also `null` when the key could not be stored: it would be lost in the redirect
   * of the login, and the code bound to it could not be redeemed. The tokens are then bound by the token request only.
   */
  getKeyThumbprint(
    configuration: OpenIdConfiguration
  ): Observable<string | null> {
    if (!this.isEnabled(configuration)) {
      return of(null);
    }

    return defer(() => from(this.getKey(configuration))).pipe(
      map((key) => (key.persisted ? key.thumbprint : null))
    );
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
      }),
      tap(() => this.keepKeyAlive(configuration))
    );
  }

  /**
   * The headers that authorize a request with the access token: `Authorization: Bearer <token>`, or, for a token
   * bound to the DPoP key, `Authorization: DPoP <token>` and the `DPoP` proof for the method and URL. Empty without
   * an access token.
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
          this.handleResourceNonce(error)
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

    this.storagePersistenceService.remove('dpopKeyId', configuration);
    this.keys.delete(id);
    this.keyStore
      .delete(id)
      .catch((error) =>
        this.loggerService.logWarning(
          configuration,
          'DPoP: could not delete the key',
          error
        )
      );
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
    // A failed read does not mean that there is no key: a new one would replace the key the tokens are bound to
    const stored = await this.keyStore.get(id).catch((error) => {
      this.loggerService.logError(
        configuration,
        'DPoP: could not read the key',
        error
      );

      throw new DPoPKeyReadError(error);
    });

    if (stored) {
      return this.describeKey(
        stored.keyPair,
        await this.keyStore.isPersistent()
      );
    }

    this.loggerService.logDebug(configuration, 'DPoP: creating a new key');

    const keyPair: CryptoKeyPair = await this.getSubtle().generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign', 'verify']
    );
    const now = Date.now();

    await this.keyStore
      .deleteUnusedSince(now - KEY_MAX_IDLE_IN_MILLISECONDS)
      .catch((error) =>
        this.loggerService.logWarning(
          configuration,
          'DPoP: could not delete the unused keys',
          error
        )
      );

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

      return this.describeKey(keyPair, false);
    }

    return this.describeKey(record.keyPair, await this.keyStore.isPersistent());
  }

  private keepKeyAlive(configuration: OpenIdConfiguration): void {
    const id = this.storagePersistenceService.read('dpopKeyId', configuration);
    const key = id ? this.keys.get(id) : undefined;

    // a key that is not stored must not replace the one another tab stored under the same id
    key
      ?.then((k) =>
        k.persisted
          ? this.keyStore.set(id, {
              keyPair: k.keyPair,
              lastUsedAt: Date.now(),
            })
          : undefined
      )
      .catch(() => undefined);
  }

  private async describeKey(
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
    const signature = await this.getSubtle().sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      key.keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );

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
    return this.cryptoService.getCrypto().subtle;
  }
}
