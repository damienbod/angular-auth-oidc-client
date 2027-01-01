---
sidebar_label: DPoP
sidebar_position: 14
---

# DPoP

[DPoP, RFC 9449](https://www.rfc-editor.org/rfc/rfc9449), binds the tokens to a key pair of the browser. Each request then carries, with the token, a proof: a JWT signed by the private key for this request only. A token copied out of the application, from the storage or from the network, cannot be used without the key.

The library creates the key pair with the Web Crypto API, as _non-extractable_: the browser signs with the private key but never gives it out, not even to the application. The key pair is kept in IndexedDB, so that it survives reloads, and is deleted on logoff. Where IndexedDB is not available, the key is kept in memory: the session ends with a reload, and the authorization requests are sent without `dpop_jkt`, because the redirect of the login loses the key. The token requests still bind the tokens.

DPoP does not protect against script running in the page while it is open (cross-site scripting, a browser extension): that script can ask the browser to sign proofs. It protects against the use of a token elsewhere, and later.

## Configuration

```ts
provideAuth({
  config: {
    authority: 'https://sts.example.com',
    redirectUrl: window.location.origin,
    clientId: 'spa',
    responseType: 'code',
    scope: 'openid profile api offline_access',
    useRefreshToken: true,
    silentRenew: true,
    secureRoutes: ['https://api.example.com/'],
    useDPoP: true,
  },
});
```

With `useDPoP`, the library:

- sends `dpop_jkt`, the thumbprint of the public key, with the authorization requests (also with PAR and the silent renew), so that the authorization code can only be exchanged with the key ([RFC 9449 section 10](https://www.rfc-editor.org/rfc/rfc9449#section-10));
- sends a DPoP proof with the token requests (code and refresh token), so that the server binds the tokens to the key; the server then answers with `token_type` `DPoP`;
- sends a DPoP-bound access token with the `DPoP` scheme and a proof for each request: in the [interceptor](./interceptors.md) and to the userinfo endpoint;
- answers the `use_dpop_nonce` errors of the servers: it sends the request again, once, with the nonce the server asks for, and uses the last nonce of each server for the next proofs.

A token the server did not bind (`token_type` `Bearer`) is still sent as a bearer token.

DPoP needs the code flow: the tokens of the implicit flow come from the authorization endpoint, which cannot bind them. DPoP also needs the Web Crypto API, available in [secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) only (HTTPS, or `localhost`); elsewhere the library logs a warning and requests the tokens without DPoP.

## Server

The Security Token Service must support DPoP for the client, as must every resource server in `secureRoutes`. Once the Security Token Service binds the tokens (`token_type` `DPoP`), the library sends them only with the `DPoP` scheme and a proof, never with the `Bearer` scheme, so a resource server that does not support DPoP rejects the requests.

The browser can only read the response headers that CORS exposes: when the Security Token Service or a resource server is on another origin, it must expose the `DPoP-Nonce` header (and `WWW-Authenticate` for the resource servers), with `Access-Control-Expose-Headers`, for the nonces to work.

## Your own interceptor

The interceptor of the library sends the token to the `secureRoutes`. If you have your own interceptor, use `getAuthorizationHeaders` for the headers of a request, and `handleDPoPNonce` for the nonces. `getAuthorizationHeaders` does not check the `secureRoutes`: call it only for the requests to your API, otherwise the access token is sent to other servers too.

```ts
import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { catchError, switchMap, tap, throwError } from 'rxjs';

const apiUrl = 'https://api.example.com/';

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(apiUrl)) {
    return next(req);
  }

  const oidcSecurityService = inject(OidcSecurityService);
  const send = () => oidcSecurityService.getAuthorizationHeaders(req.method, req.urlWithParams).pipe(switchMap((headers) => next(req.clone({ setHeaders: headers }))));
  const keepNonce = (response: unknown) => {
    if (response instanceof HttpResponse || response instanceof HttpErrorResponse) {
      oidcSecurityService.handleDPoPNonce(response);
    }
  };

  return send().pipe(
    catchError((error: unknown) => (error instanceof HttpErrorResponse && oidcSecurityService.handleDPoPNonce(error) ? send() : throwError(() => error))),
    // after catchError, to also keep the nonce of the response, or error, of the second request
    tap<HttpEvent<unknown>>({ next: keepNonce, error: keepNonce })
  );
};
```

Each call to `getAuthorizationHeaders` creates a new proof: a proof is for one request only.
