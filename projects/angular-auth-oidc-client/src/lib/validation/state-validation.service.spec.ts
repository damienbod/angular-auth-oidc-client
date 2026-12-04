import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { AuthWellKnownEndpoints } from '../config/auth-well-known/auth-well-known-endpoints';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { CallbackContext } from '../flows/callback-context';
import { LogLevel } from '../logging/types/logging.types';
import { LoggerService } from '../logging/services/logger.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { EqualityService } from '../utils/equality/equality.service';
import { FlowHelper } from '../utils/flowHelper/flow-helper.service';
import { TokenHelperService } from '../utils/tokenHelper/token-helper.service';
import { StateValidationResult } from './state-validation-result';
import { StateValidationService } from './state-validation.service';
import { TokenValidationService } from './token-validation.service';
import { ValidationResult } from './validation-result';

type IdTokenCheck =
  | 'validateSignatureIdToken'
  | 'validateIdTokenNonce'
  | 'validateRequiredIdToken'
  | 'validateIdTokenIatMaxOffset'
  | 'validateIdTokenIss'
  | 'validateIdTokenAud'
  | 'validateIdTokenAzpExistsIfMoreThanOneAud'
  | 'validateIdTokenAzpValid'
  | 'validateIdTokenExpNotExpired'
  | 'validateIdTokenAtHash';

describe('State Validation Service', () => {
  let stateValidationService: StateValidationService;
  let tokenValidationService: TokenValidationService;
  let tokenHelperService: TokenHelperService;
  let loggerService: LoggerService;
  let config: OpenIdConfiguration;
  let authWellKnownEndpoints: AuthWellKnownEndpoints;
  let storagePersistenceService: StoragePersistenceService;
  let flowHelper: FlowHelper;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        mockProvider(StoragePersistenceService),
        mockProvider(TokenValidationService),
        mockProvider(LoggerService),
        TokenHelperService,
        EqualityService,
        FlowHelper,
      ],
    });
  });

  beforeEach(() => {
    stateValidationService = TestBed.inject(StateValidationService);
    tokenValidationService = TestBed.inject(TokenValidationService);
    tokenHelperService = TestBed.inject(TokenHelperService);
    loggerService = TestBed.inject(LoggerService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    flowHelper = TestBed.inject(FlowHelper);
  });

  beforeEach(() => {
    config = {
      authority: 'https://localhost:44363',
      redirectUrl: 'https://localhost:44363',
      clientId: 'singleapp',
      responseType: 'id_token token',
      scope: 'dataEventRecords openid',
      postLogoutRedirectUri: 'https://localhost:44363/Unauthorized',
      startCheckSession: false,
      silentRenew: true,
      silentRenewUrl: 'https://localhost:44363/silent-renew.html',
      postLoginRoute: '/dataeventrecords',
      forbiddenRoute: '/Forbidden',
      unauthorizedRoute: '/Unauthorized',
      logLevel: LogLevel.Debug,
      maxIdTokenIatOffsetAllowedInSeconds: 10,
    };

    authWellKnownEndpoints = {
      issuer: 'https://localhost:44363',
      jwksUri: 'https://localhost:44363/well-known/openid-configuration/jwks',
      authorizationEndpoint: 'https://localhost:44363/connect/authorize',
      tokenEndpoint: 'https://localhost:44363/connect/token',
      userInfoEndpoint: 'https://localhost:44363/connect/userinfo',
      endSessionEndpoint: 'https://localhost:44363/connect/endsession',
      checkSessionIframe: 'https://localhost:44363/connect/checksession',
      revocationEndpoint: 'https://localhost:44363/connect/revocation',
      introspectionEndpoint: 'https://localhost:44363/connect/introspect',
    };
  });

  it('should create', () => {
    // Assert
    expect(stateValidationService).toBeTruthy();
    expect(tokenValidationService).toBeTruthy();
  });

  describe('getValidatedStateResult id_token claims after a refresh', () => {
    const existingIdToken = 'existing_id_token';
    const newIdToken = 'new_id_token';
    let configRefresh: OpenIdConfiguration;
    let existingClaims: Record<string, unknown>;
    let logDebugSpy: ReturnType<typeof vi.spyOn>;

    function createClaims(): Record<string, unknown> {
      return {
        exp: 1589210086,
        nbf: 1589206486,
        ver: '1.0',
        iss: 'https://damienbod.b2clogin.com/a0958f45-195b-4036-9259-de2f7e594db6/v2.0/',
        sub: 'f836f380-3c64-4802-8dbc-011981c068f5',
        aud: 'f1934a6e-958d-4198-9f36-6127cfc4cdb3',
        nonce: '007c4153b6a0517c0e497476fb249948ec5clOvQQ',
        iat: 1589206486,
        auth_time: 1589206486,
        name: 'damienbod',
        emails: ['damien@damienbod.onmicrosoft.com'],
        tfp: 'B2C_1_b2cpolicydamien',
        at_hash: 'Zk0fKJS_pYhOpM8IBa12fw',
      };
    }

    function arrangeNewIdTokenClaims(newClaims: Record<string, unknown>): void {
      vi.spyOn(tokenHelperService, 'getPayloadFromToken').mockImplementation(
        (token: any) => (token === existingIdToken ? existingClaims : newClaims)
      );
    }

    function createRefreshCallbackContext(
      existingToken: string | null = existingIdToken
    ): CallbackContext {
      return {
        code: '',
        refreshToken: 'refresh-token',
        state: '',
        sessionState: null,
        authResult: {
          access_token: 'access-token',
          id_token: newIdToken,
        },
        isRenewProcess: true,
        jwtKeys: null,
        validationResult: null,
        existingIdToken: existingToken,
      };
    }

    function getValidatedStateResult(
      callbackContext: CallbackContext = createRefreshCallbackContext()
    ): Promise<StateValidationResult> {
      return firstValueFrom(
        stateValidationService.getValidatedStateResult(
          callbackContext,
          configRefresh
        )
      );
    }

    beforeEach(() => {
      configRefresh = {
        ...config,
        responseType: 'code',
        useRefreshToken: true,
        ignoreNonceAfterRefresh: true,
        disableRefreshIdTokenAuthTimeValidation: false,
        triggerRefreshWhenIdTokenExpired: true,
      };
      existingClaims = createClaims();

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) =>
          args[0] === 'authWellKnownEndPoints'
            ? authWellKnownEndpoints
            : undefined
      );
      vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
        alg: 'RS256',
      });
      vi.spyOn(
        tokenValidationService,
        'validateSignatureIdToken'
      ).mockReturnValue(of(true));
      vi.spyOn(tokenValidationService, 'validateIdTokenNonce').mockReturnValue(
        true
      );
      vi.spyOn(
        tokenValidationService,
        'validateRequiredIdToken'
      ).mockReturnValue(true);
      vi.spyOn(tokenValidationService, 'validateIdTokenIss').mockReturnValue(
        true
      );
      vi.spyOn(tokenValidationService, 'validateIdTokenAud').mockReturnValue(
        true
      );
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenAzpExistsIfMoreThanOneAud'
      ).mockReturnValue(true);
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenAzpValid'
      ).mockReturnValue(true);
      vi.spyOn(tokenValidationService, 'validateIdTokenAtHash').mockReturnValue(
        of(true)
      );
      logDebugSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockImplementation(() => undefined);
    });

    it.each<{
      description: string;
      configOverrides: Partial<OpenIdConfiguration>;
      newClaimOverrides: Record<string, unknown>;
      existingToken: string | null;
    }>([
      {
        description: 'claims match and auth_time check is off',
        configOverrides: { disableRefreshIdTokenAuthTimeValidation: true },
        newClaimOverrides: {},
        existingToken: existingIdToken,
      },
      {
        description: 'all claims including auth_time match',
        configOverrides: {},
        newClaimOverrides: {},
        existingToken: existingIdToken,
      },
      {
        description: 'there is no existing id_token',
        configOverrides: {},
        newClaimOverrides: { iss: 'other-iss' },
        existingToken: null,
      },
      {
        description: 'refresh tokens are not used',
        configOverrides: { useRefreshToken: false },
        newClaimOverrides: { iss: 'other-iss' },
        existingToken: existingIdToken,
      },
    ])(
      'should be valid when $description',
      async ({ configOverrides, newClaimOverrides, existingToken }) => {
        // Arrange
        Object.assign(configRefresh, configOverrides);
        arrangeNewIdTokenClaims({ ...createClaims(), ...newClaimOverrides });

        // Act
        const state = await getValidatedStateResult(
          createRefreshCallbackContext(existingToken)
        );

        // Assert
        expect(state.authResponseIsValid).toBe(true);
        expect(state.state).toBe(ValidationResult.Ok);
      }
    );

    it.each([
      {
        description: 'has a different iss',
        newClaimOverrides: {
          iss: 'https://damienbod.b2clogin.ch/a0958f45-195b-4036-9259-de2f7e594db6/v2.0/',
        },
        logFragment: 'iss do not match',
      },
      {
        description: 'has a different sub',
        newClaimOverrides: { sub: 'f836f380-3c64-4802-8dbc-011981c068f7' },
        logFragment: 'sub do not match',
      },
      {
        description: 'has a different auth_time',
        newClaimOverrides: { auth_time: 1589206488 },
        logFragment: 'auth_time do not match',
      },
      {
        description: 'has a different aud',
        newClaimOverrides: { aud: 'bad' },
        logFragment: 'aud in new id_token is not valid',
      },
      {
        description: 'has an azp the existing token lacks',
        newClaimOverrides: { azp: 'no bad' },
        logFragment: 'azp do not match',
      },
    ])(
      'should be invalid when the new id_token $description',
      async ({ newClaimOverrides, logFragment }) => {
        // Arrange
        arrangeNewIdTokenClaims({ ...createClaims(), ...newClaimOverrides });

        // Act
        const state = await getValidatedStateResult();

        // Assert
        expect(state.authResponseIsValid).toBe(false);
        expect(state.state).toBe(
          ValidationResult.IncorrectIdTokenClaimsAfterRefresh
        );
        expect(logDebugSpy).toHaveBeenCalledWith(
          configRefresh,
          expect.stringContaining(logFragment)
        );
      }
    );
  });

  describe('getValidatedStateResult', () => {
    function arrangeStorage(
      endpoints: AuthWellKnownEndpoints | null = authWellKnownEndpoints
    ): void {
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (key: string) => {
          switch (key) {
            case 'authWellKnownEndPoints':
              return endpoints;
            case 'authStateControl':
              return 'authStateControl';
            case 'authNonce':
              return 'authNonce';
            default:
              return undefined;
          }
        }
      );
    }

    function arrangeIdTokenChecks(
      overrides: Partial<Record<IdTokenCheck, boolean>> = {}
    ): void {
      const results: Record<IdTokenCheck, boolean> = {
        validateSignatureIdToken: true,
        validateIdTokenNonce: true,
        validateRequiredIdToken: true,
        validateIdTokenIatMaxOffset: true,
        validateIdTokenIss: true,
        validateIdTokenAud: true,
        validateIdTokenAzpExistsIfMoreThanOneAud: true,
        validateIdTokenAzpValid: true,
        validateIdTokenExpNotExpired: true,
        validateIdTokenAtHash: true,
        ...overrides,
      };

      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);
      vi.spyOn(tokenHelperService, 'getPayloadFromToken').mockReturnValue(
        'decoded_id_token'
      );
      vi.spyOn(tokenValidationService, 'hasIdTokenExpired').mockReturnValue(
        false
      );
      vi.spyOn(
        tokenValidationService,
        'validateAccessTokenNotExpired'
      ).mockReturnValue(true);
      vi.spyOn(
        tokenValidationService,
        'validateSignatureIdToken'
      ).mockReturnValue(of(results.validateSignatureIdToken));
      vi.spyOn(tokenValidationService, 'validateIdTokenNonce').mockReturnValue(
        results.validateIdTokenNonce
      );
      vi.spyOn(
        tokenValidationService,
        'validateRequiredIdToken'
      ).mockReturnValue(results.validateRequiredIdToken);
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenIatMaxOffset'
      ).mockReturnValue(results.validateIdTokenIatMaxOffset);
      vi.spyOn(tokenValidationService, 'validateIdTokenIss').mockReturnValue(
        results.validateIdTokenIss
      );
      vi.spyOn(tokenValidationService, 'validateIdTokenAud').mockReturnValue(
        results.validateIdTokenAud
      );
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenAzpExistsIfMoreThanOneAud'
      ).mockReturnValue(results.validateIdTokenAzpExistsIfMoreThanOneAud);
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenAzpValid'
      ).mockReturnValue(results.validateIdTokenAzpValid);
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenExpNotExpired'
      ).mockReturnValue(results.validateIdTokenExpNotExpired);
      vi.spyOn(tokenValidationService, 'validateIdTokenAtHash').mockReturnValue(
        of(results.validateIdTokenAtHash)
      );
    }

    function createCallbackContext(
      overrides: Partial<CallbackContext> = {}
    ): CallbackContext {
      return {
        code: 'fdffsdfsdf',
        refreshToken: '',
        state: 'fdffsdfhhhhsdf',
        sessionState: 'fdffsggggggdfsdf',
        authResult: {
          access_token: 'access_tokenTEST',
          id_token: 'id_tokenTEST',
        },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: null,
        existingIdToken: null,
        ...overrides,
      };
    }

    it.each([
      {
        description: 'an empty callback context is passed',
        callbackContext: {} as CallbackContext,
      },
      {
        description: 'null is passed',
        callbackContext: null as unknown as CallbackContext,
      },
    ])(
      'should return authResponseIsValid false when $description',
      async ({ callbackContext }) => {
        // Act
        const isValid = await firstValueFrom(
          stateValidationService.getValidatedStateResult(
            callbackContext,
            config
          )
        );

        // Assert
        expect(isValid.authResponseIsValid).toBe(false);
      }
    );

    it('should return invalid context error', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);
      config.responseType = 'id_token token';
      config.maxIdTokenIatOffsetAllowedInSeconds = 0;
      vi.spyOn(tokenValidationService, 'validateIdTokenIss').mockReturnValue(
        false
      );
      const callbackContext = createCallbackContext({
        state: 'fdffsggggggdfsdf',
        authResult: {
          error: 'access_tokenTEST',
        },
      });
      // Act
      const isValid = await firstValueFrom(
        stateValidationService.getValidatedStateResult(callbackContext, config)
      );

      // Assert
      expect(isValid.authResponseIsValid).toBe(false);
    });

    it('should return invalid result if validateStateFromHashCallback is false', async () => {
      // Arrange
      arrangeStorage();
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(false);
      const logWarningSpy = vi
        .spyOn(loggerService, 'logWarning')
        .mockImplementation(() => undefined);
      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCallbackContext(),
          config
        )
      );

      // Assert
      expect(
        tokenValidationService.validateStateFromHashCallback
      ).toHaveBeenCalled();
      expect(logWarningSpy).toHaveBeenCalledTimes(1);
      expect(logWarningSpy).toHaveBeenCalledWith(
        config,
        'authCallback incorrect state'
      );
      expect(state.accessToken).toBe('');
      expect(state.authResponseIsValid).toBe(false);
      expect(state.decodedIdToken).toBeDefined();
      expect(state.idToken).toBe('');
    });

    it('should set the access_token and be valid if response_type is "id_token token"', async () => {
      // Arrange
      arrangeIdTokenChecks();
      arrangeStorage();
      config.maxIdTokenIatOffsetAllowedInSeconds = 0;
      config.clientId = '';
      config.autoCleanStateAfterAuthentication = false;
      config.responseType = 'id_token token';

      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCallbackContext(),
          config
        )
      );

      // Assert
      expect(state.accessToken).toBe('access_tokenTEST');
      expect(state.idToken).toBe('id_tokenTEST');
      expect(state.decodedIdToken).toBe('decoded_id_token');
      expect(state.authResponseIsValid).toBe(true);
    });

    it('should return invalid result if validateSignatureIdToken is false', async () => {
      // Arrange
      config.responseType = 'id_token token';
      arrangeIdTokenChecks({ validateSignatureIdToken: false });
      arrangeStorage();
      const logDebugSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockImplementation(() => undefined);
      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCallbackContext(),
          config
        )
      );

      // Assert
      expect(vi.mocked(logDebugSpy).mock.calls).toEqual([
        [config, 'authCallback Signature validation failed id_token'],
        [config, 'authCallback token(s) invalid'],
      ]);
      expect(state.accessToken).toBe('access_tokenTEST');
      expect(state.idToken).toBe('id_tokenTEST');
      expect(state.decodedIdToken).toBe('decoded_id_token');
      expect(state.authResponseIsValid).toBe(false);
    });

    it('should return invalid result if validateRequiredIdToken is false', async () => {
      // Arrange
      config.responseType = 'id_token token';
      arrangeIdTokenChecks({ validateRequiredIdToken: false });
      arrangeStorage();
      const logDebugSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockImplementation(() => undefined);
      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCallbackContext(),
          config
        )
      );

      // Assert
      expect(logDebugSpy).toHaveBeenCalledWith(
        config,
        'authCallback Validation, one of the REQUIRED properties missing from id_token'
      );
      expect(logDebugSpy).toHaveBeenCalledWith(
        config,
        'authCallback token(s) invalid'
      );
      expect(state.accessToken).toBe('access_tokenTEST');
      expect(state.idToken).toBe('id_tokenTEST');
      expect(state.decodedIdToken).toBe('decoded_id_token');
      expect(state.authResponseIsValid).toBe(false);
    });

    it.each<{
      failingCheck: IdTokenCheck;
      suffix: string;
      withoutAuthWellKnownEndpoints?: boolean;
      warning: string;
      expectedState: ValidationResult;
    }>([
      {
        failingCheck: 'validateIdTokenExpNotExpired',
        suffix: '',
        warning: 'authCallback id token expired',
        expectedState: ValidationResult.TokenExpired,
      },
      {
        failingCheck: 'validateIdTokenNonce',
        suffix: '',
        warning:
          'authCallback incorrect nonce, did you call the checkAuth() method multiple times?',
        expectedState: ValidationResult.IncorrectNonce,
      },
      {
        failingCheck: 'validateIdTokenIatMaxOffset',
        suffix: '',
        warning:
          'authCallback Validation, iat rejected id_token was issued too far away from the current time',
        expectedState: ValidationResult.MaxOffsetExpired,
      },
      {
        failingCheck: 'validateIdTokenIss',
        suffix: ' and has authWellKnownEndPoints',
        warning:
          'authCallback incorrect iss does not match authWellKnownEndpoints issuer',
        expectedState: ValidationResult.IssDoesNotMatchIssuer,
      },
      {
        failingCheck: 'validateIdTokenIss',
        suffix: ' and has no authWellKnownEndPoints',
        withoutAuthWellKnownEndpoints: true,
        warning: 'authWellKnownEndpoints is undefined',
        expectedState: ValidationResult.NoAuthWellKnownEndPoints,
      },
      {
        failingCheck: 'validateIdTokenAud',
        suffix: '',
        warning: 'authCallback incorrect aud',
        expectedState: ValidationResult.IncorrectAud,
      },
      {
        failingCheck: 'validateIdTokenAzpExistsIfMoreThanOneAud',
        suffix: '',
        warning: 'authCallback missing azp',
        expectedState: ValidationResult.IncorrectAzp,
      },
      {
        failingCheck: 'validateIdTokenAzpValid',
        suffix: '',
        warning: 'authCallback incorrect azp',
        expectedState: ValidationResult.IncorrectAzp,
      },
      {
        failingCheck: 'validateIdTokenAtHash',
        suffix: '',
        warning: 'authCallback incorrect at_hash',
        expectedState: ValidationResult.IncorrectAtHash,
      },
    ])(
      'should return invalid result if $failingCheck is false$suffix',
      async ({
        failingCheck,
        withoutAuthWellKnownEndpoints,
        warning,
        expectedState,
      }) => {
        // Arrange
        config.responseType = 'id_token token';
        config.maxIdTokenIatOffsetAllowedInSeconds = 0;
        config.clientId = '';
        arrangeIdTokenChecks({ [failingCheck]: false });
        arrangeStorage(
          withoutAuthWellKnownEndpoints ? null : authWellKnownEndpoints
        );
        const logWarningSpy = vi
          .spyOn(loggerService, 'logWarning')
          .mockImplementation(() => undefined);
        // Act
        const state = await firstValueFrom(
          stateValidationService.getValidatedStateResult(
            createCallbackContext(),
            config
          )
        );

        // Assert
        expect(logWarningSpy).toHaveBeenCalledTimes(1);
        expect(logWarningSpy).toHaveBeenCalledWith(config, warning);
        expect(state.accessToken).toBe('access_tokenTEST');
        expect(state.idToken).toBe('id_tokenTEST');
        expect(state.decodedIdToken).toBe('decoded_id_token');
        expect(state.authResponseIsValid).toBe(false);
        expect(state.state).toBe(expectedState);
      }
    );

    it('should return invalid result if the id_token claims after a refresh do not match the existing id_token', async () => {
      // Arrange
      config.responseType = 'id_token token';
      config.maxIdTokenIatOffsetAllowedInSeconds = 0;
      config.useRefreshToken = true;
      config.clientId = '';
      arrangeIdTokenChecks();
      vi.spyOn(tokenHelperService, 'getPayloadFromToken').mockImplementation(
        (token: any) =>
          token === 'existing_id_token'
            ? { iss: 'other-iss' }
            : 'decoded_id_token'
      );
      arrangeStorage();
      const logWarningSpy = vi
        .spyOn(loggerService, 'logWarning')
        .mockImplementation(() => undefined);
      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCallbackContext({ existingIdToken: 'existing_id_token' }),
          config
        )
      );

      // Assert
      expect(logWarningSpy).toHaveBeenCalledTimes(1);
      expect(logWarningSpy).toHaveBeenCalledWith(
        config,
        'authCallback pre, post id_token claims do not match in refresh'
      );
      expect(state.accessToken).toBe('access_tokenTEST');
      expect(state.idToken).toBe('id_tokenTEST');
      expect(state.decodedIdToken).toBe('decoded_id_token');
      expect(state.authResponseIsValid).toBe(false);
      expect(state.state).toBe(
        ValidationResult.IncorrectIdTokenClaimsAfterRefresh
      );
    });

    it('should be valid if response_type does not equal "id_token token"', async () => {
      // Arrange
      arrangeIdTokenChecks();
      arrangeStorage();
      config.maxIdTokenIatOffsetAllowedInSeconds = 0;
      config.clientId = '';
      config.responseType = 'NOT id_token token';
      config.autoCleanStateAfterAuthentication = false;
      const logDebugSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockImplementation(() => undefined);
      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCallbackContext(),
          config
        )
      );

      // Assert
      expect(logDebugSpy).toHaveBeenCalledWith(
        config,
        'authCallback token(s) validated, continue'
      );
      expect(logDebugSpy).not.toHaveBeenCalledWith(
        config,
        'authCallback token(s) invalid'
      );
      expect(state.accessToken).toBe('');
      expect(state.idToken).toBe('id_tokenTEST');
      expect(state.decodedIdToken).toBe('decoded_id_token');
      expect(state.authResponseIsValid).toBe(true);
    });

    it('should return valid result if validateIdTokenIss is false and iss_validation_off is true', async () => {
      // Arrange
      config.issValidationOff = true;
      config.responseType = 'id_token token';
      arrangeIdTokenChecks({ validateIdTokenIss: false });
      arrangeStorage();
      const logDebugSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);
      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCallbackContext(),
          config
        )
      );

      // Assert
      expect(vi.mocked(logDebugSpy).mock.calls).toEqual([
        [config, 'iss validation is turned off, this is not recommended!'],
        [config, 'authCallback token(s) validated, continue'],
      ]);
      expect(state.state).toBe(ValidationResult.Ok);
      expect(state.accessToken).toBe('access_tokenTEST');
      expect(state.authResponseIsValid).toBe(true);
      expect(state.decodedIdToken).toBeDefined();
      expect(state.idToken).toBe('id_tokenTEST');
    });

    it('should return valid if there is no id_token', async () => {
      // Arrange
      arrangeIdTokenChecks();
      arrangeStorage();
      config.responseType = 'code';
      config.maxIdTokenIatOffsetAllowedInSeconds = 0;
      config.clientId = '';
      config.autoCleanStateAfterAuthentication = false;
      const callbackContext = createCallbackContext({
        authResult: {
          access_token: 'access_tokenTEST',
          id_token: '',
        },
      });
      // Act
      const state = await firstValueFrom(
        stateValidationService.getValidatedStateResult(callbackContext, config)
      );

      // Assert
      expect(state.accessToken).toBe('access_tokenTEST');
      expect(state.idToken).toBe('');
      expect(state.decodedIdToken).toBeDefined();
      expect(state.authResponseIsValid).toBe(true);
    });

    it.each([
      {
        description: 'disableIdTokenValidation is true',
        disableIdTokenValidation: true,
        refreshToken: '',
        isRenewProcess: false,
      },
      {
        description:
          'disableIdTokenValidation is false but inrefreshtokenflow and no id token is returned',
        disableIdTokenValidation: false,
        refreshToken: 'something',
        isRenewProcess: true,
      },
    ])(
      'should return OK if disableIdTokenValidation is $disableIdTokenValidation and isRenewProcess is $isRenewProcess',
      async ({ disableIdTokenValidation, refreshToken, isRenewProcess }) => {
        // Arrange
        vi.spyOn(
          tokenValidationService,
          'validateStateFromHashCallback'
        ).mockReturnValue(true);
        vi.spyOn(
          flowHelper,
          'isCurrentFlowImplicitFlowWithAccessToken'
        ).mockReturnValue(false);
        vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(false);
        config.responseType = 'id_token token';
        config.maxIdTokenIatOffsetAllowedInSeconds = 0;
        config.disableIdTokenValidation = disableIdTokenValidation;
        const callbackContext = createCallbackContext({
          state: 'fdffsggggggdfsdf',
          refreshToken,
          authResult: {},
          isRenewProcess,
        });
        // Act
        const isValid = await firstValueFrom(
          stateValidationService.getValidatedStateResult(
            callbackContext,
            config
          )
        );

        // Assert
        expect(isValid.state).toBe(ValidationResult.Ok);
        expect(isValid.authResponseIsValid).toBe(true);
      }
    );
  });

  describe('getValidatedStateResult in the refresh token flow', () => {
    // the storage is shared by all tabs, so another tab may have stored the
    // state and the nonce of its own login there
    beforeEach(() => {
      config.responseType = 'code';
      config.autoCleanStateAfterAuthentication = true;
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          switch (args[0]) {
            case 'authWellKnownEndPoints':
              return authWellKnownEndpoints;
            case 'authStateControl':
              return 'state-of-login-in-other-tab';
            case 'authNonce':
              return 'nonce-of-login-in-other-tab';
            default:
              return undefined;
          }
        }
      );
      vi.spyOn(tokenHelperService, 'getPayloadFromToken').mockReturnValue({});
      vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({});
      vi.spyOn(
        tokenValidationService,
        'validateSignatureIdToken'
      ).mockReturnValue(of(true));
      vi.spyOn(
        tokenValidationService,
        'validateRequiredIdToken'
      ).mockReturnValue(true);
      vi.spyOn(tokenValidationService, 'validateIdTokenIss').mockReturnValue(
        true
      );
      vi.spyOn(tokenValidationService, 'validateIdTokenAud').mockReturnValue(
        true
      );
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenAzpExistsIfMoreThanOneAud'
      ).mockReturnValue(true);
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenAzpValid'
      ).mockReturnValue(true);
    });

    function createRefreshCallbackContext(): CallbackContext {
      return {
        code: '',
        refreshToken: 'refresh-token',
        state: '',
        sessionState: null,
        authResult: {
          access_token: 'access-token',
          id_token: 'id-token',
          state: '',
        },
        isRenewProcess: true,
        jwtKeys: null,
        validationResult: null,
        existingIdToken: null,
      };
    }

    it('should not compare the state with the stored one', async () => {
      // Arrange
      const validateStateSpy = vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      );

      vi.spyOn(tokenValidationService, 'validateIdTokenNonce').mockReturnValue(
        true
      );

      // Act
      const result = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createRefreshCallbackContext(),
          config
        )
      );

      // Assert
      expect(validateStateSpy).not.toHaveBeenCalled();
      expect(result.authResponseIsValid).toBe(true);
      expect(result.state).toBe(ValidationResult.Ok);
    });

    it('should validate the nonce against the refresh token placeholder instead of the stored nonce', async () => {
      // Arrange
      const validateNonceSpy = vi
        .spyOn(tokenValidationService, 'validateIdTokenNonce')
        .mockReturnValue(true);

      // Act
      await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createRefreshCallbackContext(),
          config
        )
      );

      // Assert
      expect(validateNonceSpy).toHaveBeenCalledExactlyOnceWith(
        {},
        TokenValidationService.refreshTokenNoncePlaceholder,
        false,
        config
      );
    });

    it('should not clear the stored state and nonce after a valid refresh', async () => {
      // Arrange
      vi.spyOn(tokenValidationService, 'validateIdTokenNonce').mockReturnValue(
        true
      );
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');

      // Act
      await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createRefreshCallbackContext(),
          config
        )
      );

      // Assert
      expect(writeSpy).not.toHaveBeenCalled();
    });

    it('should not clear the stored state and nonce after an invalid refresh', async () => {
      // Arrange
      vi.spyOn(tokenValidationService, 'validateIdTokenNonce').mockReturnValue(
        false
      );
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');
      // Act
      const result = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createRefreshCallbackContext(),
          config
        )
      );

      // Assert
      expect(result.state).toBe(ValidationResult.IncorrectNonce);
      expect(writeSpy).not.toHaveBeenCalled();
    });

    it('should still clear the stored state and nonce after a valid code flow callback', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);
      vi.spyOn(tokenValidationService, 'validateIdTokenNonce').mockReturnValue(
        true
      );
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenIatMaxOffset'
      ).mockReturnValue(true);
      vi.spyOn(
        tokenValidationService,
        'validateIdTokenExpNotExpired'
      ).mockReturnValue(true);
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');
      const callbackContext = {
        ...createRefreshCallbackContext(),
        refreshToken: '',
        isRenewProcess: false,
      };
      // Act
      const result = await firstValueFrom(
        stateValidationService.getValidatedStateResult(callbackContext, config)
      );

      // Assert
      expect(result.authResponseIsValid).toBe(true);
      expect(result.state).toBe(ValidationResult.Ok);
      expect(writeSpy).toHaveBeenCalledWith('authNonce', null, config);
      expect(writeSpy).toHaveBeenCalledWith('authStateControl', '', config);
    });
  });

  describe('getValidatedStateResult defaults', () => {
    function createCodeFlowCallbackContext(
      authResult: CallbackContext['authResult']
    ): CallbackContext {
      return {
        code: 'code',
        refreshToken: '',
        state: 'state',
        sessionState: null,
        authResult,
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: null,
        existingIdToken: null,
      };
    }

    beforeEach(() => {
      config.responseType = 'code';
    });

    it('should set an empty access token when the code flow response contains none', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);
      config.disableIdTokenValidation = true;

      // Act
      const result = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCodeFlowCallbackContext({ state: 'state' }),
          config
        )
      );

      // Assert
      expect(result.accessToken).toBe('');
      expect(result.state).toBe(ValidationResult.Ok);
    });

    it('should use an iat max offset of 120 seconds when none is configured', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);
      vi.spyOn(tokenHelperService, 'getPayloadFromToken').mockReturnValue({});
      vi.spyOn(
        tokenValidationService,
        'validateSignatureIdToken'
      ).mockReturnValue(of(true));
      vi.spyOn(tokenValidationService, 'validateIdTokenNonce').mockReturnValue(
        true
      );
      vi.spyOn(
        tokenValidationService,
        'validateRequiredIdToken'
      ).mockReturnValue(true);
      const iatSpy = vi
        .spyOn(tokenValidationService, 'validateIdTokenIatMaxOffset')
        .mockReturnValue(false);

      delete config.maxIdTokenIatOffsetAllowedInSeconds;

      // Act
      const result = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCodeFlowCallbackContext({
            access_token: 'access-token',
            id_token: 'id-token',
            state: 'state',
          }),
          config
        )
      );

      // Assert
      expect(iatSpy).toHaveBeenCalledExactlyOnceWith({}, 120, false, config);
      expect(result.state).toBe(ValidationResult.MaxOffsetExpired);
    });

    it('should clear the stored state when validation fails and autoCleanStateAfterAuthentication is true', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(false);
      config.autoCleanStateAfterAuthentication = true;
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');
      // Act
      const result = await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCodeFlowCallbackContext({ state: 'state' }),
          config
        )
      );

      // Assert
      expect(result.state).toBe(ValidationResult.StatesDoNotMatch);
      expect(writeSpy).toHaveBeenCalledWith('authNonce', null, config);
      expect(writeSpy).toHaveBeenCalledWith('authStateControl', '', config);
    });

    it('should keep the stored state when validation fails and autoCleanStateAfterAuthentication is false', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(false);
      config.autoCleanStateAfterAuthentication = false;
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');

      // Act
      await firstValueFrom(
        stateValidationService.getValidatedStateResult(
          createCodeFlowCallbackContext({ state: 'state' }),
          config
        )
      );

      // Assert
      expect(writeSpy).toHaveBeenCalledExactlyOnceWith(
        'authNonce',
        null,
        config
      );
    });
  });
});
