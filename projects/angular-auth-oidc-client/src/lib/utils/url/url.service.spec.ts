import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { AuthOptions } from '../../auth-options';
import { OpenIdConfiguration } from '../../config/openid-configuration';
import { DPoPService } from '../../dpop/dpop.service';
import { FlowsDataService } from '../../flows/flows-data.service';
import { LoggerService } from '../../logging/services/logger.service';
import { StoragePersistenceService } from '../../storage/storage-persistence.service';
import { JwtWindowCryptoService } from '../../validation/jwt-window-crypto.service';
import { FlowHelper } from '../flowHelper/flow-helper.service';
import { UrlService } from './url.service';

const googleClientId =
  '188968487735-b1hh7k87nkkh6vv84548sinju2kpr7gn.apps.googleusercontent.com';
const encodedLocalhostRedirect = 'https%3A%2F%2Flocalhost%3A44386';
const encodedCustomParams =
  '&t4=ABC%20abc%20123&t3=%23&t2=-_.!~*()&t1=%3B%2C%2F%3F%3A%40%26%3D%2B%24';
const customParamsAuthRequest = {
  t4: 'ABC abc 123',
  t3: '#',
  t2: '-_.!~*()',
  t1: ';,/?:@&=+$',
};
const defaultIdTokenConfig: OpenIdConfiguration = {
  authority: 'https://localhost:5001',
  redirectUrl: 'https://localhost:44386',
  clientId: googleClientId,
  responseType: 'id_token token',
  scope: 'openid email profile',
  configId: 'configId1',
};
const defaultIdTokenUrl =
  `http://example?client_id=${googleClientId}` +
  `&redirect_uri=${encodedLocalhostRedirect}` +
  '&response_type=id_token%20token' +
  '&scope=openid%20email%20profile' +
  '&nonce=nonce' +
  '&state=state';

describe('UrlService Tests', () => {
  let service: UrlService;
  let flowHelper: FlowHelper;
  let flowsDataService: FlowsDataService;
  let jwtWindowCryptoService: JwtWindowCryptoService;
  let storagePersistenceService: StoragePersistenceService;
  let loggerService: LoggerService;
  const mockAuthWellKnownEndpoints = (
    endpoints: Record<string, unknown> | null
  ): void => {
    vi.spyOn(storagePersistenceService, 'read').mockImplementation(
      (key: string) =>
        key === 'authWellKnownEndPoints' ? endpoints : undefined
    );
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UrlService,
        mockProvider(LoggerService),
        mockProvider(FlowsDataService),
        FlowHelper,
        mockProvider(StoragePersistenceService),
        mockProvider(JwtWindowCryptoService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(UrlService);
    loggerService = TestBed.inject(LoggerService);
    flowHelper = TestBed.inject(FlowHelper);
    flowsDataService = TestBed.inject(FlowsDataService);
    jwtWindowCryptoService = TestBed.inject(JwtWindowCryptoService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('getUrlWithoutQueryParameters', () => {
    it('should return a new instance of the passed URL without any query parameters', () => {
      // Arrange
      const url = new URL('https://any.url');
      const params = [
        { key: 'doot', value: 'boop' },
        { key: 'blep', value: 'blep' },
      ];

      params.forEach((p) => {
        url.searchParams.set(p.key, p.value);
      });

      // Act
      const sut = service.getUrlWithoutQueryParameters(url);

      // Assert
      params.forEach((p) => {
        expect(sut.searchParams.has(p.key)).toBe(false);
      });
    });
  });

  describe('queryParametersExist', () => {
    const expected = new URLSearchParams();
    const params = [
      { key: 'doot', value: 'boop' },
      { key: 'blep', value: 'blep' },
    ];

    params.forEach((p) => {
      expected.set(p.key, p.value);
    });

    it.each([
      { query: 'doot=boop&blep=blep', exists: true },
      { query: 'doot=boop&blep=blep&woop=doot', exists: true },
      { query: 'doot=boop', exists: false },
      { query: 'blep=blep&woop=doot', exists: false },
    ])('should return $exists for the query $query', ({ query, exists }) => {
      // Arrange
      const actual = new URL(`https://any.url?${query}`).searchParams;
      // Act
      const result = service.queryParametersExist(expected, actual);

      // Assert
      expect(result).toBe(exists);
    });
  });

  describe('isCallbackFromSts', () => {
    it.each([
      {
        case: 'the redirect url without its parameter',
        url: 'https://the-redirect.url?code=anycode',
        redirectUrl: 'https://the-redirect.url?with=parameter',
      },
      {
        case: 'the redirect url with a wrong parameter',
        url: 'https://the-redirect.url?wrong=parameter&code=anycode',
        redirectUrl: 'https://the-redirect.url?with=parameter',
      },
      {
        case: 'a different host',
        url: 'https://not-the-redirect.url?code=anycode',
        redirectUrl: 'https://the-redirect.url',
      },
    ])(
      `should return false for $case if config says to check redirect URI, and it doesn't match`,
      ({ url, redirectUrl }) => {
        // Arrange
        const config = {
          redirectUrl,
          checkRedirectUrlWhenCheckingIfIsCallback: true,
        };
        // Act
        const resultWithoutCheck = service.isCallbackFromSts(url);
        const resultWithCheck = service.isCallbackFromSts(url, config);

        // Assert
        // sanity check: without the redirect check the url is a callback
        expect(resultWithoutCheck).toBe(true);
        expect(resultWithCheck).toBe(false);
      }
    );

    it.each([
      { param: 'code', isCallbackFromSts: true },
      { param: 'state', isCallbackFromSts: true },
      { param: 'token', isCallbackFromSts: true },
      { param: 'id_token', isCallbackFromSts: true },
      { param: 'some_param', isCallbackFromSts: false },
    ])(
      'should return $isCallbackFromSts when param is $param',
      ({ param, isCallbackFromSts }) => {
        // Act
        const result = service.isCallbackFromSts(
          `https://any.url/?${param}=anyvalue`
        );

        // Assert
        expect(result).toBe(isCallbackFromSts);
      }
    );

    it('should return true for an implicit flow callback with the tokens in the fragment', () => {
      // Act
      const result = service.isCallbackFromSts(
        'https://the-redirect.url/#id_token=anyvalue&access_token=anyvalue&state=anystate',
        {
          redirectUrl: 'https://the-redirect.url',
          checkRedirectUrlWhenCheckingIfIsCallback: true,
        }
      );

      // Assert
      expect(result).toBe(true);
    });

    it('should return false and log an error when the redirect check is enabled but no redirectUrl is configured', () => {
      // Arrange
      const config = {
        configId: 'configId1',
        checkRedirectUrlWhenCheckingIfIsCallback: true,
      };
      const logErrorSpy = vi.spyOn(loggerService, 'logError');
      // Act
      const result = service.isCallbackFromSts(
        'https://the-redirect.url?code=anycode',
        config
      );

      // Assert
      expect(result).toBe(false);
      expect(logErrorSpy).toHaveBeenCalledWith(
        config,
        'UrlService.isCallbackFromSts: could not get redirectUrl from config, was: ',
        null
      );
    });
  });

  describe('getUrlParameter', () => {
    it.each([
      { description: 'there is no urlToCheck', url: '', name: 'code' },
      { description: 'there is no name', url: 'url', name: '' },
      { description: 'name is not a uri', url: 'url', name: 'anything' },
    ])('should return empty string when $description', ({ url, name }) => {
      // Act
      const result = service.getUrlParameter(url, name);

      // Assert
      expect(result).toBe('');
    });

    it.each([
      {
        description: 'with hash in the end',
        url: 'https://www.example.com/signin?code=thisisacode&state=0000.1234.000#',
        code: 'thisisacode',
      },
      {
        description: 'with special chars and hash in the end',
        url: 'https://www.example.com/signin?code=thisisa$-_.+!*(),code&state=0000.1234.000#',
        code: 'thisisa$-_.+!*(),code',
      },
      {
        description: 'with number&delimiter in params',
        url: 'https://www.example.com/signin?code=thisisacode&state=0000.1234.000',
        code: 'thisisacode',
      },
      {
        description: 'when params are divided with a slash',
        url: 'https://www.example.com/signin?state=0000.1234.000&ui_locales=de&code=thisisacode#lang=de',
        code: 'thisisacode',
      },
    ])('should parse code and state $description', ({ url, code }) => {
      // Act
      const codeResult = service.getUrlParameter(url, 'code');
      const stateResult = service.getUrlParameter(url, 'state');

      // Assert
      expect(codeResult).toBe(code);
      expect(stateResult).toBe('0000.1234.000');
    });

    it('should get correct params when response_mode=fragment', () => {
      // Arrange
      // Test url taken from an example in the RFC: https://datatracker.ietf.org/doc/html/rfc6749#section-4.2.2
      const urlToCheck =
        'http://example.com/cb#access_token=2YotnFZFEjr1zCsicMWpAA&state=xyz&token_type=example&expires_in=3600';
      // Act
      const accessToken = service.getUrlParameter(urlToCheck, 'access_token');
      const state = service.getUrlParameter(urlToCheck, 'state');
      const tokenType = service.getUrlParameter(urlToCheck, 'token_type');
      const expiresIn = service.getUrlParameter(urlToCheck, 'expires_in');

      // Assert
      expect(accessToken).toBe('2YotnFZFEjr1zCsicMWpAA');
      expect(state).toBe('xyz');
      expect(tokenType).toBe('example');
      expect(expiresIn).toBe('3600');
    });

    it('should get correct params when square brackets are present', () => {
      // Arrange
      const urlToCheck =
        'http://example.com/cb#state=abc[&code=abc&arr[]=1&some_param=abc]&arr[]=2&arr[]=3';
      // Act
      const state = service.getUrlParameter(urlToCheck, 'state');
      const code = service.getUrlParameter(urlToCheck, 'code');
      const someParam = service.getUrlParameter(urlToCheck, 'some_param');
      const array = service.getUrlParameter(urlToCheck, 'arr[]');

      // Assert
      expect(state).toBe('abc[');
      expect(code).toBe('abc');
      expect(someParam).toBe('abc]');
      expect(['1', '2', '3']).toContain(array);
    });
  });

  describe('getAuthorizeUrl url composition', async () => {
    beforeEach(() => {
      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('state');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('nonce');
      vi.spyOn(flowsDataService, 'createCodeVerifier').mockReturnValue(
        'codeVerifier'
      );
      vi.spyOn(jwtWindowCryptoService, 'generateCodeChallenge').mockReturnValue(
        of('codeChallenge')
      );
    });

    it('should return empty string and log an error when the well-known endpoints have no authorizationEndpoint', async () => {
      // Arrange
      const config = {
        configId: 'configId1',
        clientId: 'something',
        responseType: 'id_token token',
        scope: 'openid',
        redirectUrl: 'https://localhost:44386',
      };

      mockAuthWellKnownEndpoints({});
      const logErrorSpy = vi.spyOn(loggerService, 'logError');
      // Act
      const value = await firstValueFrom(service.getAuthorizeUrl(config));

      // Assert
      expect(value).toEqual('');
      expect(logErrorSpy).toHaveBeenCalledWith(
        config,
        `Can not create an authorize URL when authorizationEndpoint is 'undefined'`
      );
    });

    it.each<{
      field: string;
      config: OpenIdConfiguration;
      loggedValue: string | undefined;
    }>([
      {
        field: 'clientId',
        config: {
          configId: 'configId1',
          clientId: '',
          redirectUrl: 'https://localhost:44386',
        },
        loggedValue: '',
      },
      {
        field: 'responseType',
        config: {
          configId: 'configId1',
          clientId: 'something',
          responseType: undefined,
          redirectUrl: 'https://localhost:44386',
        },
        loggedValue: undefined,
      },
      {
        field: 'scope',
        config: {
          configId: 'configId1',
          clientId: 'something',
          responseType: 'responsetype',
          scope: undefined,
          redirectUrl: 'https://localhost:44386',
        },
        loggedValue: undefined,
      },
    ])(
      'should return empty string when $field is null',
      async ({ field, config, loggedValue }) => {
        // Arrange
        mockAuthWellKnownEndpoints({
          authorizationEndpoint: 'authorizationEndpoint',
        });
        const logErrorSpy = vi.spyOn(loggerService, 'logError');
        // Act
        const value = await firstValueFrom(service.getAuthorizeUrl(config));

        // Assert
        expect(value).toEqual('');
        expect(logErrorSpy).toHaveBeenCalledWith(
          config,
          `createAuthorizeUrl could not add ${field} because it was: `,
          loggedValue
        );
      }
    );

    it.each<{
      description: string;
      config: OpenIdConfiguration;
      authorizationEndpoint: string;
      authOptions?: AuthOptions;
      expected: string;
    }>([
      {
        description: 'with PKCE params for code flow',
        config: {
          authority: 'https://localhost:5001',
          clientId: googleClientId,
          responseType: 'code',
          scope: 'openid email profile',
          redirectUrl: 'https://localhost:44386',
          customParamsAuthRequest: { testcustom: 'customvalue' },
        },
        authorizationEndpoint: 'http://example',
        expected:
          `http://example?client_id=${googleClientId}` +
          `&redirect_uri=${encodedLocalhostRedirect}` +
          '&response_type=code' +
          '&scope=openid%20email%20profile' +
          '&nonce=nonce' +
          '&state=state' +
          '&code_challenge=codeChallenge&code_challenge_method=S256' +
          '&testcustom=customvalue',
      },
      {
        description: 'with the hd_param value',
        config: { ...defaultIdTokenConfig, hdParam: 'myHdParam' },
        authorizationEndpoint: 'http://example',
        expected: defaultIdTokenUrl + '&hd=myHdParam',
      },
      {
        description: 'with a custom value',
        config: {
          ...defaultIdTokenConfig,
          customParamsAuthRequest: { testcustom: 'customvalue' },
        },
        authorizationEndpoint: 'http://example',
        expected: defaultIdTokenUrl + '&testcustom=customvalue',
      },
      {
        description: 'with custom values',
        config: { ...defaultIdTokenConfig, customParamsAuthRequest },
        authorizationEndpoint: 'http://example',
        expected: defaultIdTokenUrl + encodedCustomParams,
      },
      {
        description: 'with custom and dynamic custom values',
        config: { ...defaultIdTokenConfig, customParamsAuthRequest },
        authorizationEndpoint: 'http://example',
        authOptions: { customParams: { to: 'add', as: 'well' } },
        expected: defaultIdTokenUrl + encodedCustomParams + '&to=add&as=well',
      },
      {
        description: 'with null custom and dynamic values',
        config: {
          ...defaultIdTokenConfig,
          customParamsAuthRequest: undefined,
        },
        authorizationEndpoint: 'http://example',
        authOptions: { customParams: { to: 'add', as: 'well' } },
        expected: defaultIdTokenUrl + '&to=add&as=well',
      },
      {
        description: 'with dynamic but without custom values',
        config: defaultIdTokenConfig,
        authorizationEndpoint: 'http://example',
        authOptions: { customParams: { to: 'add', as: 'well' } },
        expected: defaultIdTokenUrl + '&to=add&as=well',
      },
      {
        // https://docs.microsoft.com/en-us/azure/active-directory-b2c/active-directory-b2c-reference-oidc
        description: 'for active-directory-b2c',
        config: {
          authority: 'https://localhost:5001',
          redirectUrl: 'https://localhost:44386',
          clientId: 'myid',
          responseType: 'id_token token',
          scope: 'openid email profile',
        },
        authorizationEndpoint:
          'https://login.microsoftonline.com/fabrikamb2c.onmicrosoft.com/oauth2/v2.0/authorize?p=b2c_1_sign_in',
        expected:
          'https://login.microsoftonline.com/fabrikamb2c.onmicrosoft.com/oauth2/v2.0/authorize?p=b2c_1_sign_in' +
          '&client_id=myid' +
          `&redirect_uri=${encodedLocalhostRedirect}` +
          '&response_type=id_token%20token' +
          '&scope=openid%20email%20profile' +
          '&nonce=nonce' +
          '&state=state',
      },
      {
        description: 'with default values',
        config: defaultIdTokenConfig,
        authorizationEndpoint: 'http://example',
        expected: defaultIdTokenUrl,
      },
    ])(
      'should create an authorize url $description',
      async ({ config, authorizationEndpoint, authOptions, expected }) => {
        // Arrange
        mockAuthWellKnownEndpoints({ authorizationEndpoint });

        // Act
        const value = await firstValueFrom(
          service.getAuthorizeUrl(config, authOptions)
        );

        // Assert
        expect(value).toEqual(expected);
      }
    );

    it.each<{
      description: string;
      config: OpenIdConfiguration;
      customParams?: { [key: string]: string | number | boolean };
      expected: string;
    }>([
      {
        description: 'with prompt=none',
        config: {
          authority: 'https://localhost:5001',
          silentRenewUrl: 'https://localhost:44386',
          clientId: googleClientId,
          responseType: 'id_token token',
          scope: 'openid email profile',
          configId: 'configId1',
        },
        expected: defaultIdTokenUrl + '&prompt=none',
      },
      {
        description: 'with prompt=none and custom values',
        config: {
          authority: 'https://localhost:5001',
          silentRenewUrl: 'https://localhost:44386',
          clientId: googleClientId,
          responseType: 'id_token token',
          scope: 'openid email profile',
          configId: 'configId1',
        },
        customParams: { to: 'add', as: 'well' },
        expected: defaultIdTokenUrl + '&to=add&as=well' + '&prompt=none',
      },
      {
        description: 'replacing a configured prompt with none',
        config: {
          authority: 'https://localhost:5001',
          clientId: googleClientId,
          responseType: 'code',
          scope: 'openid email profile',
          silentRenewUrl: 'https://localhost:44386',
          customParamsAuthRequest: { prompt: 'select_account' },
        },
        expected:
          `http://example?client_id=${googleClientId}` +
          `&redirect_uri=${encodedLocalhostRedirect}` +
          '&response_type=code' +
          '&scope=openid%20email%20profile' +
          '&nonce=nonce' +
          '&state=state' +
          '&code_challenge=codeChallenge' +
          '&code_challenge_method=S256' +
          '&prompt=none',
      },
    ])(
      'should create a silent renew url $description',
      async ({ config, customParams, expected }) => {
        // Arrange
        mockAuthWellKnownEndpoints({ authorizationEndpoint: 'http://example' });

        // Act
        const value = await firstValueFrom(
          service.getRefreshSessionSilentRenewUrl(config, customParams)
        );

        // Assert
        expect(value).toEqual(expected);
      }
    );
  });

  describe('createRevocationEndpointBodyAccessToken', () => {
    it('should create a default access_token revocation body', () => {
      // Arrange
      const config = {
        authority: 'https://localhost:5001',
        redirectUrl: 'https://localhost:44386',
        clientId: googleClientId,
        responseType: 'id_token token',
        scope: 'openid email profile',
        postLogoutRedirectUri: 'https://localhost:44386/Unauthorized',
      };

      mockAuthWellKnownEndpoints({
        revocationEndpoint: 'http://example?cod=ddd',
      });

      // Act
      const value = service.createRevocationEndpointBodyAccessToken(
        'mytoken',
        config
      );

      // Assert
      expect(value).toEqual(
        `client_id=${googleClientId}&token=mytoken&token_type_hint=access_token`
      );
    });

    it('should return null for the access_token revocation body when no clientId is given', () => {
      // Arrange
      const config = {
        authority: 'https://localhost:5001',
        clientId: '',
      } as OpenIdConfiguration;
      // Act
      const value = service.createRevocationEndpointBodyAccessToken(
        'mytoken',
        config
      );

      // Assert
      expect(value).toBeNull();
    });
  });

  describe('createRevocationEndpointBodyRefreshToken', () => {
    it('should create a default refresh_token revocation body', () => {
      // Arrange
      const config = {
        authority: 'https://localhost:5001',
        redirectUrl: 'https://localhost:44386',
        clientId: googleClientId,
        responseType: 'id_token token',
        scope: 'openid email profile',
        postLogoutRedirectUri: 'https://localhost:44386/Unauthorized',
      };

      mockAuthWellKnownEndpoints({
        revocationEndpoint: 'http://example?cod=ddd',
      });

      // Act
      const value = service.createRevocationEndpointBodyRefreshToken(
        'mytoken',
        config
      );

      // Assert
      expect(value).toEqual(
        `client_id=${googleClientId}&token=mytoken&token_type_hint=refresh_token`
      );
    });

    it('should return null for the refresh_token revocation body when no clientId is given', () => {
      // Arrange
      const config = {
        authority: 'https://localhost:5001',
        clientId: undefined,
      } as OpenIdConfiguration;
      // Act
      const value = service.createRevocationEndpointBodyRefreshToken(
        'mytoken',
        config
      );

      // Assert
      expect(value).toBeNull();
    });
  });

  describe('getRevocationEndpointUrl', () => {
    it.each([
      {
        description: 'the revocation endpoint url with params',
        revocationEndpoint: 'http://example?cod=ddd',
      },
      {
        description: 'the default revocation endpoint url',
        revocationEndpoint: 'http://example',
      },
    ])(
      'should return $description ($revocationEndpoint)',
      ({ revocationEndpoint }) => {
        // Arrange
        const config = {
          authority: 'https://localhost:5001',
          redirectUrl: 'https://localhost:44386',
          clientId: googleClientId,
          responseType: 'id_token token',
          scope: 'openid email profile',
          postLogoutRedirectUri: 'https://localhost:44386/Unauthorized',
        };

        mockAuthWellKnownEndpoints({ revocationEndpoint });

        // Act
        const value = service.getRevocationEndpointUrl(config);

        // Assert
        expect(value).toEqual('http://example');
      }
    );

    it('should return null for the revocation endpoint url when no revocation endpoint is given', () => {
      // Arrange
      mockAuthWellKnownEndpoints({ revocationEndpoint: null });

      // Act
      const value = service.getRevocationEndpointUrl({});

      // Assert
      expect(value).toBeNull();
    });

    it('should return null for the revocation endpoint url when no well-known endpoints are given', () => {
      // Act
      const value = service.getRevocationEndpointUrl({});

      // Assert
      expect(value).toBeNull();
    });
  });

  describe('getAuthorizeUrl redirect url', () => {
    const config = {
      configId: 'configId1',
      redirectUrl: 'one-url',
      clientId: 'clientId',
      responseType: 'id_token token',
      scope: 'openid',
    };

    beforeEach(() => {
      mockAuthWellKnownEndpoints({ authorizationEndpoint: 'http://example' });
    });

    it.each<{
      description: string;
      authOptions?: AuthOptions;
      expected: string;
    }>([
      {
        description: 'the configured redirectUrl',
        expected: 'redirect_uri=one-url&',
      },
      {
        description: 'the redirectUrl redefined in AuthOptions',
        authOptions: { redirectUrl: 'other-url' },
        expected: 'redirect_uri=other-url&',
      },
    ])('should use $description', async ({ authOptions, expected }) => {
      // Act
      const url = await firstValueFrom(
        service.getAuthorizeUrl(config, authOptions)
      );

      // Assert
      expect(url).toContain(expected);
    });
  });

  describe('getAuthorizeUrl', () => {
    it('should return null if no config is given', async () => {
      // Act
      const url = await firstValueFrom(service.getAuthorizeUrl(null));

      // Assert
      expect(url).toBeNull();
    });

    it('should return null if current flow is code flow and no redirect url is defined', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);

      // Act
      const result = await firstValueFrom(
        service.getAuthorizeUrl({ configId: 'configId1' })
      );

      // Assert
      expect(result).toBeNull();
    });

    it('should return empty string if current flow is code flow, config disabled pkce and there is a redirecturl', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);
      const config = {
        configId: 'configId1',
        disablePkce: true,
        redirectUrl: 'some-redirectUrl',
      } as OpenIdConfiguration;
      // Act
      const result = await firstValueFrom(service.getAuthorizeUrl(config));

      // Assert
      expect(result).toBe('');
    });

    it('should return url if current flow is code flow, pkce enabled, there is a redirecturl and awkep are given', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);
      const config = {
        configId: 'configId1',
        disablePkce: false,
        redirectUrl: 'some-redirectUrl',
        clientId: 'some-clientId',
        responseType: 'testResponseType',
        scope: 'testScope',
        hdParam: undefined,
        customParamsAuthRequest: undefined,
      } as OpenIdConfiguration;

      vi.spyOn(jwtWindowCryptoService, 'generateCodeChallenge').mockReturnValue(
        of('some-code-challenge')
      );
      mockAuthWellKnownEndpoints({
        authorizationEndpoint: 'authorizationEndpoint',
      });

      // Act
      const result = await firstValueFrom(service.getAuthorizeUrl(config));

      // Assert
      expect(result).toBe(
        'authorizationEndpoint?client_id=some-clientId&redirect_uri=some-redirectUrl&response_type=testResponseType&scope=testScope&nonce=undefined&state=undefined&code_challenge=some-code-challenge&code_challenge_method=S256'
      );
    });

    it('should bind the code to the DPoP key with dpop_jkt if the config uses DPoP', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);
      vi.spyOn(TestBed.inject(DPoPService), 'getKeyThumbprint').mockReturnValue(
        of('key-thumbprint')
      );
      vi.spyOn(jwtWindowCryptoService, 'generateCodeChallenge').mockReturnValue(
        of('some-code-challenge')
      );
      mockAuthWellKnownEndpoints({
        authorizationEndpoint: 'authorizationEndpoint',
      });

      // Act
      const result = await firstValueFrom(
        service.getAuthorizeUrl({
          configId: 'configId1',
          redirectUrl: 'some-redirectUrl',
          clientId: 'some-clientId',
          responseType: 'code',
          scope: 'testScope',
          useDPoP: true,
          customParamsAuthRequest: { any: 'thing' },
        })
      );

      // Assert
      expect(result).toBe(
        'authorizationEndpoint?client_id=some-clientId&redirect_uri=some-redirectUrl&response_type=code&scope=testScope&nonce=undefined&state=undefined&code_challenge=some-code-challenge&code_challenge_method=S256&dpop_jkt=key-thumbprint&any=thing'
      );
    });

    it('should create an implicit flow url without code challenge if current flow is NOT code flow', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(false);
      mockAuthWellKnownEndpoints({
        authorizationEndpoint: 'authorizationEndpoint',
      });
      const generateCodeChallengeSpy = vi.spyOn(
        jwtWindowCryptoService,
        'generateCodeChallenge'
      );
      // Act
      const result = await firstValueFrom(
        service.getAuthorizeUrl({
          configId: 'configId1',
          redirectUrl: 'some-redirectUrl',
          clientId: 'some-clientId',
          responseType: 'id_token token',
          scope: 'testScope',
        })
      );

      // Assert
      expect(generateCodeChallengeSpy).not.toHaveBeenCalled();
      expect(result).toBe(
        'authorizationEndpoint?client_id=some-clientId&redirect_uri=some-redirectUrl&response_type=id_token%20token&scope=testScope&nonce=undefined&state=undefined'
      );
    });

    it('should return empty string if flow is not code flow and no redirect url is defined', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(false);

      // Act
      const result = await firstValueFrom(
        service.getAuthorizeUrl({ configId: 'configId1' })
      );

      // Assert
      expect(result).toBe('');
    });
  });

  describe('getRefreshSessionSilentRenewUrl', () => {
    const silentRenewConfig = {
      configId: 'configId1',
      silentRenewUrl: 'http://any-url.com',
      clientId: 'clientId',
      responseType: 'responseType',
      scope: 'testScope',
    };

    beforeEach(() => {
      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
      mockAuthWellKnownEndpoints({
        authorizationEndpoint: 'authorizationEndpoint',
      });
    });

    it('should create a silent renew url with code challenge if current flow is code flow', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);
      const createCodeVerifierSpy = vi
        .spyOn(flowsDataService, 'createCodeVerifier')
        .mockReturnValue('codeVerifier');
      const generateCodeChallengeSpy = vi
        .spyOn(jwtWindowCryptoService, 'generateCodeChallenge')
        .mockReturnValue(of('codeChallenge'));
      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(silentRenewConfig)
      );

      // Assert
      expect(createCodeVerifierSpy).toHaveBeenCalledWith(silentRenewConfig);
      expect(generateCodeChallengeSpy).toHaveBeenCalledWith('codeVerifier');
      expect(result).toBe(
        'authorizationEndpoint?client_id=clientId&redirect_uri=http%3A%2F%2Fany-url.com&response_type=responseType&scope=testScope&nonce=testNonce&state=testState&code_challenge=codeChallenge&code_challenge_method=S256&prompt=none'
      );
    });

    it('should bind the code of a silent renew to the DPoP key with dpop_jkt', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);
      vi.spyOn(flowsDataService, 'createCodeVerifier').mockReturnValue(
        'codeVerifier'
      );
      vi.spyOn(jwtWindowCryptoService, 'generateCodeChallenge').mockReturnValue(
        of('codeChallenge')
      );
      vi.spyOn(TestBed.inject(DPoPService), 'getKeyThumbprint').mockReturnValue(
        of('key-thumbprint')
      );

      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl({
          ...silentRenewConfig,
          useDPoP: true,
        })
      );

      // Assert
      expect(result).toBe(
        'authorizationEndpoint?client_id=clientId&redirect_uri=http%3A%2F%2Fany-url.com&response_type=responseType&scope=testScope&nonce=testNonce&state=testState&code_challenge=codeChallenge&code_challenge_method=S256&dpop_jkt=key-thumbprint&prompt=none'
      );
    });

    it('should create a silent renew url without code challenge if current flow is NOT code flow', async () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(false);
      const generateCodeChallengeSpy = vi.spyOn(
        jwtWindowCryptoService,
        'generateCodeChallenge'
      );
      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(silentRenewConfig)
      );

      // Assert
      expect(generateCodeChallengeSpy).not.toHaveBeenCalled();
      expect(result).toBe(
        'authorizationEndpoint?client_id=clientId&redirect_uri=http%3A%2F%2Fany-url.com&response_type=responseType&scope=testScope&nonce=testNonce&state=testState&prompt=none'
      );
    });
  });

  describe('createBodyForCodeFlowCodeRequest', () => {
    it('should return null if no code verifier is set', () => {
      // Arrange
      vi.spyOn(flowsDataService, 'getCodeVerifier').mockReturnValue(null);

      // Act
      const result = service.createBodyForCodeFlowCodeRequest(
        'notRelevantParam',
        { configId: 'configId1', clientId: 'clientId' }
      );

      // Assert
      expect(result).toBeNull();
    });

    it('should return null if no clientId is set', () => {
      // Arrange
      vi.spyOn(flowsDataService, 'getCodeVerifier').mockReturnValue(
        'codeverifier'
      );

      // Act
      const result = service.createBodyForCodeFlowCodeRequest(
        'notRelevantParam',
        { clientId: '' }
      );

      // Assert
      expect(result).toBeNull();
    });

    it('should return null if silentrenewRunning is false and redirectUrl is falsy', () => {
      // Arrange
      vi.spyOn(flowsDataService, 'getCodeVerifier').mockReturnValue(
        'codeverifier'
      );
      vi.spyOn(flowsDataService, 'isSilentRenewRunning').mockReturnValue(false);

      // Act
      const result = service.createBodyForCodeFlowCodeRequest('code', {
        clientId: 'clientId',
        redirectUrl: '',
      });

      // Assert
      expect(result).toBeNull();
    });

    it.each<{
      description: string;
      silentRenewRunning: boolean;
      config: OpenIdConfiguration;
      customTokenParams?: { [p: string]: string | number | boolean };
      expected: string;
    }>([
      {
        description: 'with silentrenewRunning is false',
        silentRenewRunning: false,
        config: { clientId: 'clientId', redirectUrl: 'redirectUrl' },
        expected:
          'grant_type=authorization_code&client_id=clientId&code_verifier=codeverifier&code=code&redirect_uri=redirectUrl',
      },
      {
        description: 'with silentrenewRunning is true',
        silentRenewRunning: true,
        config: { clientId: 'clientId', silentRenewUrl: 'silentRenewUrl' },
        expected:
          'grant_type=authorization_code&client_id=clientId&code_verifier=codeverifier&code=code&redirect_uri=silentRenewUrl',
      },
      {
        description: 'when customTokenParams are provided',
        silentRenewRunning: true,
        config: { clientId: 'clientId', silentRenewUrl: 'silentRenewUrl' },
        customTokenParams: { foo: 'bar' },
        expected:
          'grant_type=authorization_code&client_id=clientId&code_verifier=codeverifier&code=code&foo=bar&redirect_uri=silentRenewUrl',
      },
    ])(
      'should return correctUrl $description',
      ({ silentRenewRunning, config, customTokenParams, expected }) => {
        // Arrange
        vi.spyOn(flowsDataService, 'getCodeVerifier').mockReturnValue(
          'codeverifier'
        );
        vi.spyOn(flowsDataService, 'isSilentRenewRunning').mockReturnValue(
          silentRenewRunning
        );

        // Act
        const result = service.createBodyForCodeFlowCodeRequest(
          'code',
          config,
          customTokenParams
        );

        // Assert
        expect(result).toBe(expected);
      }
    );

    it('should return null if pkce is enabled and no code verifier is given', () => {
      // Arrange
      const customTokenParams = { foo: 'bar' };
      const config = {
        clientId: 'clientId',
        disablePkce: false,
      };

      vi.spyOn(flowsDataService, 'getCodeVerifier').mockReturnValue(null);
      const loggerspy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      // Act
      const result = service.createBodyForCodeFlowCodeRequest(
        'code',
        config,
        customTokenParams
      );

      // Assert
      expect(result).toBe(null);
      expect(loggerspy).toHaveBeenCalledTimes(1);
      expect(loggerspy).toHaveBeenCalledWith(
        config,
        'CodeVerifier is not set ',
        null
      );
    });

    it('should omit code_verifier and not read it when disablePkce is true', () => {
      // Arrange
      const code = 'code';
      const redirectUrl = 'redirectUrl';
      const clientId = 'clientId';
      const getCodeVerifierSpy = vi.spyOn(flowsDataService, 'getCodeVerifier');

      vi.spyOn(flowsDataService, 'isSilentRenewRunning').mockReturnValue(false);

      // Act
      const result = service.createBodyForCodeFlowCodeRequest(code, {
        clientId,
        redirectUrl,
        disablePkce: true,
      });

      // Assert
      expect(result).toBe(
        `grant_type=authorization_code&client_id=${clientId}&code=${code}&redirect_uri=${redirectUrl}`
      );
      expect(getCodeVerifierSpy).not.toHaveBeenCalled();
    });
  });

  describe('createBodyForCodeFlowRefreshTokensRequest', () => {
    it.each<{
      description: string;
      clientId: string;
      customParams?: { [key: string]: string | number | boolean };
      expected: string | null;
    }>([
      {
        description: 'correct URL',
        clientId: 'clientId',
        expected:
          'grant_type=refresh_token&client_id=clientId&refresh_token=refreshToken',
      },
      {
        description: 'correct URL with passed custom params',
        clientId: 'clientId',
        customParams: { any: 'thing' },
        expected:
          'grant_type=refresh_token&client_id=clientId&refresh_token=refreshToken&any=thing',
      },
      {
        description: 'null if clientId is falsy',
        clientId: '',
        expected: null,
      },
    ])('should return $description', ({ clientId, customParams, expected }) => {
      // Act
      const result = service.createBodyForCodeFlowRefreshTokensRequest(
        'refreshToken',
        { clientId },
        customParams
      );

      // Assert
      expect(result).toBe(expected);
    });
  });

  describe('createBodyForParCodeFlowRequest', () => {
    const basicParBody =
      'client_id=testClientId&redirect_uri=testRedirectUrl&response_type=testResponseType&scope=testScope&nonce=testNonce&state=testState';

    it('should return null redirectUrl is falsy', async () => {
      // Act
      const result = await firstValueFrom(
        service.createBodyForParCodeFlowRequest({ redirectUrl: '' })
      );

      // Assert
      expect(result).toBe(null);
    });

    it.each<{
      description: string;
      hdParam?: string;
      configCustomParams?: { [key: string]: string | number | boolean };
      authOptions?: AuthOptions;
      expectedSuffix: string;
    }>([
      {
        description: 'with no extras',
        expectedSuffix: '',
      },
      {
        description: 'with hdParam',
        hdParam: 'testHdParam',
        expectedSuffix: '&hd=testHdParam',
      },
      {
        description: 'with hdParam and custom params',
        hdParam: 'testHdParam',
        configCustomParams: { any: 'thing' },
        expectedSuffix: '&hd=testHdParam&any=thing',
      },
      {
        description: 'with hdParam, custom and passed params',
        hdParam: 'testHdParam',
        configCustomParams: { any: 'thing' },
        authOptions: { customParams: { any: 'otherThing' } },
        expectedSuffix: '&hd=testHdParam&any=otherThing',
      },
    ])(
      'should return basic URL $description if properties are given',
      async ({ hdParam, configCustomParams, authOptions, expectedSuffix }) => {
        // Arrange
        const config = {
          clientId: 'testClientId',
          responseType: 'testResponseType',
          scope: 'testScope',
          hdParam,
          customParamsAuthRequest: configCustomParams,
          redirectUrl: 'testRedirectUrl',
        };

        vi.spyOn(
          flowsDataService,
          'getExistingOrCreateAuthStateControl'
        ).mockReturnValue('testState');
        vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
        vi.spyOn(flowsDataService, 'createCodeVerifier').mockReturnValue(
          'testCodeVerifier'
        );
        vi.spyOn(
          jwtWindowCryptoService,
          'generateCodeChallenge'
        ).mockReturnValue(of('testCodeChallenge'));

        // Act
        const result = await firstValueFrom(
          service.createBodyForParCodeFlowRequest(config, authOptions)
        );

        // Assert
        expect(result).toBe(
          basicParBody +
            '&code_challenge=testCodeChallenge&code_challenge_method=S256' +
            expectedSuffix
        );
      }
    );

    it('should bind the code to the DPoP key with dpop_jkt if the config uses DPoP', async () => {
      // Arrange
      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
      vi.spyOn(flowsDataService, 'createCodeVerifier').mockReturnValue(
        'testCodeVerifier'
      );
      vi.spyOn(jwtWindowCryptoService, 'generateCodeChallenge').mockReturnValue(
        of('testCodeChallenge')
      );
      vi.spyOn(TestBed.inject(DPoPService), 'getKeyThumbprint').mockReturnValue(
        of('key-thumbprint')
      );

      // Act
      const result = await firstValueFrom(
        service.createBodyForParCodeFlowRequest({
          clientId: 'testClientId',
          responseType: 'testResponseType',
          scope: 'testScope',
          redirectUrl: 'testRedirectUrl',
          useDPoP: true,
        })
      );

      // Assert
      expect(result).toBe(
        basicParBody +
          '&code_challenge=testCodeChallenge&code_challenge_method=S256&dpop_jkt=key-thumbprint'
      );
    });

    it('should omit code_challenge and code_challenge_method when disablePkce is true', async () => {
      // Arrange
      const config = {
        clientId: 'testClientId',
        responseType: 'testResponseType',
        scope: 'testScope',
        hdParam: undefined,
        customParamsAuthRequest: undefined,
        redirectUrl: 'testRedirectUrl',
        disablePkce: true,
      };

      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
      const createCodeVerifierSpy = vi
        .spyOn(flowsDataService, 'createCodeVerifier')
        .mockReturnValue('testCodeVerifier');
      const generateCodeChallengeSpy = vi
        .spyOn(jwtWindowCryptoService, 'generateCodeChallenge')
        .mockReturnValue(of('testCodeChallenge'));
      // Act
      const result = await firstValueFrom(
        service.createBodyForParCodeFlowRequest(config)
      );

      // Assert
      expect(result).toBe(basicParBody);
      expect(result).not.toContain('code_challenge');
      expect(result).not.toContain('code_challenge_method');
      expect(createCodeVerifierSpy).not.toHaveBeenCalled();
      expect(generateCodeChallengeSpy).not.toHaveBeenCalled();
    });

    it('should use empty values for client_id, response_type and scope when they are not configured', async () => {
      // Arrange
      const config = {
        redirectUrl: 'testRedirectUrl',
        disablePkce: true,
      };

      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');

      // Act
      const result = await firstValueFrom(
        service.createBodyForParCodeFlowRequest(config)
      );

      // Assert
      expect(result).toBe(
        `client_id=&redirect_uri=testRedirectUrl&response_type=&scope=&nonce=testNonce&state=testState`
      );
    });
  });

  describe('getRefreshSessionSilentRenewUrl for implicit flow', () => {
    beforeEach(() => {
      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
    });

    it('should return null if silentrenewUrl is falsy', async () => {
      // Arrange
      const config = { silentRenewUrl: undefined };
      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(config)
      );

      // Assert
      expect(result).toBeNull();
    });

    it('should return correct URL if wellknownendpoints are given', async () => {
      // Arrange
      const config = {
        silentRenewUrl: 'http://any-url.com',
        clientId: 'clientId',
        responseType: 'responseType',
        scope: 'testScope',
      };

      mockAuthWellKnownEndpoints({
        authorizationEndpoint: 'authorizationEndpoint',
      });

      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(config)
      );

      // Assert
      expect(result).toBe(
        `authorizationEndpoint?client_id=clientId&redirect_uri=http%3A%2F%2Fany-url.com&response_type=responseType&scope=testScope&nonce=testNonce&state=testState&prompt=none`
      );
    });

    it('should return null if wellknownendpoints are not given', async () => {
      // Arrange
      const config = {
        silentRenewUrl: 'http://any-url.com',
        clientId: 'clientId',
        responseType: 'responseType',
      };

      mockAuthWellKnownEndpoints(null);

      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(config)
      );

      // Assert
      expect(result).toBe(null);
    });
  });

  describe('getRefreshSessionSilentRenewUrl for code flow', () => {
    beforeEach(() => {
      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
      vi.spyOn(flowsDataService, 'createCodeVerifier').mockReturnValue(
        'codeVerifier'
      );
      vi.spyOn(jwtWindowCryptoService, 'generateCodeChallenge').mockReturnValue(
        of('codeChallenge')
      );
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);
    });

    it('should return empty string if silentrenewUrl is falsy', async () => {
      // Arrange
      const config = { silentRenewUrl: undefined };
      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(config)
      );

      // Assert
      expect(result).toBe('');
    });

    it('should return correct URL if wellknownendpoints are given', async () => {
      // Arrange
      const config = {
        silentRenewUrl: 'http://any-url.com',
        clientId: 'clientId',
        responseType: 'responseType',
        scope: 'testScope',
      };

      mockAuthWellKnownEndpoints({
        authorizationEndpoint: 'authorizationEndpoint',
      });

      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(config)
      );

      // Assert
      expect(result).toBe(
        `authorizationEndpoint?client_id=clientId&redirect_uri=http%3A%2F%2Fany-url.com&response_type=responseType&scope=testScope&nonce=testNonce&state=testState&code_challenge=codeChallenge&code_challenge_method=S256&prompt=none`
      );
    });

    it('should return empty string if no wellknownendpoints are given', async () => {
      // Arrange
      const config = {
        silentRenewUrl: 'http://any-url.com',
        clientId: 'clientId',
        responseType: 'responseType',
      };

      mockAuthWellKnownEndpoints(null);

      // Act
      const result = await firstValueFrom(
        service.getRefreshSessionSilentRenewUrl(config)
      );

      // Assert
      expect(result).toBe('');
    });
  });

  describe('getAuthorizeUrl for implicit flow', () => {
    beforeEach(() => {
      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
    });

    it('should return correct URL if wellknownendpoints are given', async () => {
      // Arrange
      const config = {
        redirectUrl: 'http://any-url.com',
        clientId: 'clientId',
        responseType: 'responseType',
        scope: 'testScope',
      };

      mockAuthWellKnownEndpoints({
        authorizationEndpoint: 'authorizationEndpoint',
      });

      // Act
      const result = await firstValueFrom(service.getAuthorizeUrl(config));

      // Assert
      expect(result).toBe(
        `authorizationEndpoint?client_id=clientId&redirect_uri=http%3A%2F%2Fany-url.com&response_type=responseType&scope=testScope&nonce=testNonce&state=testState`
      );
    });

    it.each([
      {
        description: 'no wellknownendpoints are given',
        redirectUrl: 'http://any-url.com',
        expectedLogArgs: ['authWellKnownEndpoints is undefined'],
      },
      {
        description: 'there is no redirecturl',
        redirectUrl: '',
        expectedLogArgs: [`could not get redirectUrl, was: `, ''],
      },
    ])(
      'should return empty string and log an error if $description',
      async ({ redirectUrl, expectedLogArgs }) => {
        // Arrange
        const config = {
          redirectUrl,
          clientId: 'clientId',
          responseType: 'responseType',
        };

        mockAuthWellKnownEndpoints(null);
        const logErrorSpy = vi.spyOn(loggerService, 'logError');
        // Act
        const result = await firstValueFrom(service.getAuthorizeUrl(config));

        // Assert
        expect(result).toBe('');
        expect(logErrorSpy).toHaveBeenCalledWith(config, ...expectedLogArgs);
      }
    );
  });

  describe('getAuthorizeUrl for code flow', () => {
    beforeEach(() => {
      vi.spyOn(
        flowsDataService,
        'getExistingOrCreateAuthStateControl'
      ).mockReturnValue('testState');
      vi.spyOn(flowsDataService, 'createNonce').mockReturnValue('testNonce');
      vi.spyOn(flowsDataService, 'createCodeVerifier').mockReturnValue(
        'codeVerifier'
      );
      vi.spyOn(jwtWindowCryptoService, 'generateCodeChallenge').mockReturnValue(
        of('codeChallenge')
      );
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);
    });

    it.each<{
      description: string;
      config: OpenIdConfiguration;
      authOptions?: AuthOptions;
      expectedSuffix: string;
    }>([
      {
        description: 'without custom params',
        config: {
          redirectUrl: 'http://any-url.com',
          clientId: 'clientId',
          responseType: 'responseType',
          scope: 'testScope',
        },
        expectedSuffix: '',
      },
      {
        description: 'with custom params',
        config: {
          redirectUrl: 'http://any-url.com',
          clientId: 'clientId',
          responseType: 'responseType',
          scope: 'testScope',
          configId: 'configId1',
        },
        authOptions: { customParams: { to: 'add', as: 'well' } },
        expectedSuffix: '&to=add&as=well',
      },
    ])(
      'should return correct URL $description if wellknownendpoints are given',
      async ({ config, authOptions, expectedSuffix }) => {
        // Arrange
        mockAuthWellKnownEndpoints({
          authorizationEndpoint: 'authorizationEndpoint',
        });

        // Act
        const result = await firstValueFrom(
          service.getAuthorizeUrl(config, authOptions)
        );

        // Assert
        expect(result).toBe(
          `authorizationEndpoint?client_id=clientId&redirect_uri=http%3A%2F%2Fany-url.com` +
            `&response_type=responseType&scope=testScope&nonce=testNonce&state=testState` +
            `&code_challenge=codeChallenge&code_challenge_method=S256` +
            expectedSuffix
        );
      }
    );

    it('should return empty string if no wellknownendpoints are given', async () => {
      // Arrange
      const config = {
        redirectUrl: 'http://any-url.com',
        clientId: 'clientId',
        responseType: 'responseType',
      };

      mockAuthWellKnownEndpoints(null);

      // Act
      const result = await firstValueFrom(service.getAuthorizeUrl(config));

      // Assert
      expect(result).toBe('');
    });
  });

  describe('getEndSessionUrl', () => {
    const encodedPostLogoutRedirectUri =
      'https%3A%2F%2Flocalhost%3A44386%2FUnauthorized';

    it('should return null if no config given', () => {
      // Act
      const value = service.getEndSessionUrl(null);

      // Assert
      expect(value).toBeNull();
    });

    it.each<{
      description: string;
      postLogoutRedirectUri: string;
      endSessionEndpoint: string;
      idToken: string;
      customParams?: { [p: string]: string | number | boolean };
      expected: string;
    }>([
      {
        description: 'when all parameters given',
        postLogoutRedirectUri: 'https://localhost:44386/Unauthorized',
        endSessionEndpoint: 'http://example',
        idToken: 'mytoken',
        expected: `http://example?id_token_hint=mytoken&post_logout_redirect_uri=${encodedPostLogoutRedirectUri}`,
      },
      {
        description: 'without idTokenHint',
        postLogoutRedirectUri: 'https://localhost:44386/Unauthorized',
        endSessionEndpoint: 'http://example',
        idToken: '',
        expected: `http://example?post_logout_redirect_uri=${encodedPostLogoutRedirectUri}`,
      },
      {
        description: 'with customParamsEndSession',
        postLogoutRedirectUri: 'https://localhost:44386/Unauthorized',
        endSessionEndpoint: 'http://example',
        idToken: 'mytoken',
        customParams: { param: 'to-add' },
        expected: `http://example?id_token_hint=mytoken&post_logout_redirect_uri=${encodedPostLogoutRedirectUri}&param=to-add`,
      },
      {
        description: 'with an azure-ad-b2c policy parameter',
        postLogoutRedirectUri: 'https://localhost:44386/Unauthorized',
        endSessionEndpoint:
          'https://login.microsoftonline.com/fabrikamb2c.onmicrosoft.com/oauth2/v2.0/logout?p=b2c_1_sign_in',
        idToken: 'UzI1NiIsImtpZCI6Il',
        expected:
          'https://login.microsoftonline.com/fabrikamb2c.onmicrosoft.com/oauth2/v2.0/logout?p=b2c_1_sign_in' +
          '&id_token_hint=UzI1NiIsImtpZCI6Il' +
          `&post_logout_redirect_uri=${encodedPostLogoutRedirectUri}`,
      },
      {
        description: 'without postLogoutRedirectUri',
        postLogoutRedirectUri: '',
        endSessionEndpoint: 'http://example',
        idToken: 'mytoken',
        expected: 'http://example?id_token_hint=mytoken',
      },
    ])(
      'should create the end session URL $description',
      ({
        postLogoutRedirectUri,
        endSessionEndpoint,
        idToken,
        customParams,
        expected,
      }) => {
        // Arrange
        const config = { postLogoutRedirectUri } as OpenIdConfiguration;

        vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
          idToken
        );
        mockAuthWellKnownEndpoints({ endSessionEndpoint });

        // Act
        const value = service.getEndSessionUrl(config, customParams);

        // Assert
        expect(value).toEqual(expected);
      }
    );

    it('should return null if no wellknownEndpoints.endSessionEndpoint given', () => {
      // Arrange
      mockAuthWellKnownEndpoints({ endSessionEndpoint: null });
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'mytoken'
      );

      // Act
      const value = service.getEndSessionUrl({});

      // Assert
      expect(value).toEqual(null);
    });

    it.each<{
      description: string;
      config: OpenIdConfiguration;
      expected: string;
    }>([
      {
        description: 'if authority ends with .auth0',
        config: {
          authority: 'something.auth0.com',
          clientId: 'someClientId',
          postLogoutRedirectUri: 'https://localhost:1234/unauthorized',
        },
        expected:
          'something.auth0.com/v2/logout?client_id=someClientId&returnTo=https%3A%2F%2Flocalhost%3A1234%2Funauthorized',
      },
      {
        description: 'without returnTo when not configured',
        config: {
          authority: 'something.auth0.com',
          clientId: 'someClientId',
        },
        expected: 'something.auth0.com/v2/logout?client_id=someClientId',
      },
      {
        description: 'for useCustomAuth0Domain',
        config: {
          authority: 'https://login.my-company.com',
          clientId: 'someClientId',
          useCustomAuth0Domain: true,
        },
        expected:
          'https://login.my-company.com/v2/logout?client_id=someClientId',
      },
      {
        description: 'with an empty client_id if no clientId',
        config: { authority: 'something.auth0.com' },
        expected: 'something.auth0.com/v2/logout?client_id=',
      },
    ])(
      'should return auth0 format URL $description',
      ({ config, expected }) => {
        // Act
        const value = service.getEndSessionUrl(config);

        // Assert
        expect(value).toEqual(expected);
      }
    );
  });

  describe('getAuthorizeParUrl', () => {
    it.each<{
      description: string;
      endpoints: Record<string, unknown> | null;
    }>([
      { description: 'authWellKnownEndPoints is undefined', endpoints: null },
      {
        description: 'authorizationEndpoint is undefined',
        endpoints: { notAuthorizationEndpoint: 'anything' },
      },
    ])('should return null if $description', ({ endpoints }) => {
      // Arrange
      mockAuthWellKnownEndpoints(endpoints);

      // Act
      const result = service.getAuthorizeParUrl('', { configId: 'configId1' });

      // Assert
      expect(result).toBe(null);
    });

    it('should return null if configurationProvider.openIDConfiguration has no clientId', () => {
      // Arrange
      const config = { clientId: '' } as OpenIdConfiguration;

      mockAuthWellKnownEndpoints({ authorizationEndpoint: 'anything' });

      // Act
      const result = service.getAuthorizeParUrl('', config);

      // Assert
      expect(result).toBe(null);
    });

    it('should return correct URL when everything is given', () => {
      // Arrange
      const config = { clientId: 'clientId' };

      mockAuthWellKnownEndpoints({ authorizationEndpoint: 'anything' });

      // Act
      const result = service.getAuthorizeParUrl('passedRequestUri', config);

      // Assert
      expect(result).toBe(
        'anything?request_uri=passedRequestUri&client_id=clientId'
      );
    });
  });
});
