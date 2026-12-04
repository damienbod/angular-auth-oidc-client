import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable, of } from 'rxjs';
import { mockProvider } from '../test/auto-mock';
import { AuthStateService } from './auth-state/auth-state.service';
import { CheckAuthService } from './auth-state/check-auth.service';
import { CallbackService } from './callback/callback.service';
import { RefreshSessionService } from './callback/refresh-session.service';
import { AuthWellKnownService } from './config/auth-well-known/auth-well-known.service';
import { ConfigurationService } from './config/config.service';
import { FlowsDataService } from './flows/flows-data.service';
import { CheckSessionService } from './iframe/check-session.service';
import { LoginResponse } from './login/login-response';
import { LoginService } from './login/login.service';
import { LogoffRevocationService } from './logoff-revoke/logoff-revocation.service';
import { OidcSecurityService } from './oidc.security.service';
import { UserService } from './user-data/user.service';
import { TokenHelperService } from './utils/tokenHelper/token-helper.service';
import { UrlService } from './utils/url/url.service';

describe('OidcSecurityService', () => {
  let oidcSecurityService: OidcSecurityService;
  let configurationService: ConfigurationService;
  let authStateService: AuthStateService;
  let authWellKnownService: AuthWellKnownService;
  let tokenHelperService: TokenHelperService;
  let flowsDataService: FlowsDataService;
  let logoffRevocationService: LogoffRevocationService;
  let loginService: LoginService;
  let refreshSessionService: RefreshSessionService;
  let checkAuthService: CheckAuthService;
  let checkSessionService: CheckSessionService;
  let userService: UserService;
  let urlService: UrlService;
  let callbackService: CallbackService;
  let authenticatedSpy: Mock;
  let userDataSpy: Mock;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        OidcSecurityService,
        mockProvider(CheckSessionService),
        mockProvider(CheckAuthService),
        mockProvider(UserService),
        mockProvider(TokenHelperService),
        mockProvider(ConfigurationService),
        mockProvider(AuthStateService),
        mockProvider(FlowsDataService),
        mockProvider(CallbackService),
        mockProvider(LogoffRevocationService),
        mockProvider(LoginService),
        mockProvider(RefreshSessionService),
        mockProvider(UrlService),
        mockProvider(AuthWellKnownService),
      ],
    });
  });

  beforeEach(() => {
    authStateService = TestBed.inject(AuthStateService);
    tokenHelperService = TestBed.inject(TokenHelperService);
    configurationService = TestBed.inject(ConfigurationService);
    flowsDataService = TestBed.inject(FlowsDataService);
    logoffRevocationService = TestBed.inject(LogoffRevocationService);
    loginService = TestBed.inject(LoginService);
    refreshSessionService = TestBed.inject(RefreshSessionService);
    checkAuthService = TestBed.inject(CheckAuthService);
    userService = TestBed.inject(UserService);
    urlService = TestBed.inject(UrlService);
    authWellKnownService = TestBed.inject(AuthWellKnownService);
    checkSessionService = TestBed.inject(CheckSessionService);
    callbackService = TestBed.inject(CallbackService);

    // this is required because these methods will be invoked by the signal properties when the service is created
    authenticatedSpy = vi
      .spyOn(authStateService, 'authenticated$', 'get')
      .mockReturnValue(
        of({ isAuthenticated: false, allConfigsAuthenticated: [] })
      );
    userDataSpy = vi
      .spyOn(userService, 'userData$', 'get')
      .mockReturnValue(of({ userData: null, allUserData: [] }));
    oidcSecurityService = TestBed.inject(OidcSecurityService);
  });

  it('should create', () => {
    // Assert
    expect(oidcSecurityService).toBeTruthy();
  });

  describe('userData$', () => {
    it('should call userService.userData$', async () => {
      // Act
      await firstValueFrom(oidcSecurityService.userData$);

      // Assert
      // 1x from this subscribe
      // 1x by the signal property
      expect(userDataSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('userData', () => {
    it('should call userService.userData$', () => {
      // Act
      const _userdata = oidcSecurityService.userData();

      // Assert
      expect(userDataSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('isAuthenticated$', () => {
    it('should call authStateService.isAuthenticated$', async () => {
      // Act
      await firstValueFrom(oidcSecurityService.isAuthenticated$);

      // Assert
      // 1x from this subscribe
      // 1x by the signal property
      expect(authenticatedSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('authenticated', () => {
    it('should call authStateService.isAuthenticated$', () => {
      // Act
      const _authenticated = oidcSecurityService.authenticated();

      // Assert
      expect(authenticatedSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('checkSessionChanged$', () => {
    it('should call checkSessionService.checkSessionChanged$', async () => {
      // Arrange
      const spy = vi
        .spyOn(checkSessionService, 'checkSessionChanged$', 'get')
        .mockReturnValue(of(true));

      // Act
      await firstValueFrom(oidcSecurityService.checkSessionChanged$);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe('stsCallback$', () => {
    it('should call callbackService.stsCallback$', () => {
      // Arrange
      const spy = vi
        .spyOn(callbackService, 'stsCallback$', 'get')
        .mockReturnValue(of());
      let completed = false;

      // Act
      oidcSecurityService.stsCallback$.subscribe({
        complete: () => {
          completed = true;
        },
      });

      // Assert
      expect(completed).toBe(true);
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe('preloadAuthWellKnownDocument', () => {
    it('should call authWellKnownService.queryAndStoreAuthWellKnownEndPoints with config', async () => {
      // Arrange
      const config = { configId: 'configid1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(authWellKnownService, 'queryAndStoreAuthWellKnownEndPoints')
        .mockReturnValue(of({}));

      // Act
      await firstValueFrom(oidcSecurityService.preloadAuthWellKnownDocument());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });
  });

  describe('getConfigurations', () => {
    it('should not be of type observable', () => {
      // Arrange
      vi.spyOn(configurationService, 'getAllConfigurations').mockReturnValue(
        []
      );

      // Act & Assert
      expect(oidcSecurityService.getConfigurations()).not.toEqual(
        expect.any(Observable)
      );
    });

    it('should call configurationProvider.getAllConfigurations', () => {
      // Arrange
      const spy = vi
        .spyOn(configurationService, 'getAllConfigurations')
        .mockReturnValue(undefined as any);

      // Act
      oidcSecurityService.getConfigurations();

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe('getConfiguration', () => {
    it('should be of type observable', () => {
      // Arrange
      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(null)
      );

      // Act & Assert
      expect(oidcSecurityService.getConfiguration()).toEqual(
        expect.any(Observable)
      );
    });

    it('should call configurationProvider.getOpenIDConfiguration with passed configId when configId is passed', () => {
      // Arrange
      const spy = vi
        .spyOn(configurationService, 'getOpenIDConfiguration')
        .mockReturnValue(undefined as any);

      // Act
      oidcSecurityService.getConfiguration('configId');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith('configId');
    });
  });

  describe('getUserData', () => {
    it('should call userService.getUserDataFromStore with config', async () => {
      // Arrange
      const config = { configId: 'configId1' };
      const configSpy = vi
        .spyOn(configurationService, 'getOpenIDConfiguration')
        .mockReturnValue(of(config));
      const spy = vi
        .spyOn(userService, 'getUserDataFromStore')
        .mockReturnValue({
          some: 'thing',
        });

      // Act
      await firstValueFrom(oidcSecurityService.getUserData('configId1'));

      // Assert
      expect(configSpy).toHaveBeenCalledWith('configId1');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });

    it('should return userdata', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      vi.spyOn(userService, 'getUserDataFromStore').mockReturnValue({
        some: 'thing',
      });

      // Act
      const result = await firstValueFrom(
        oidcSecurityService.getUserData('configId')
      );

      // Assert
      expect(result).toEqual({ some: 'thing' });
    });
  });

  describe('checkAuth', () => {
    it('should call checkAuthService.checkAuth() without url if none is passed', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );

      const spy = vi
        .spyOn(checkAuthService, 'checkAuth')
        .mockReturnValue(of({} as LoginResponse));

      // Act
      await firstValueFrom(oidcSecurityService.checkAuth());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config], undefined);
    });

    it('should call checkAuthService.checkAuth() with url if one is passed', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );

      const spy = vi
        .spyOn(checkAuthService, 'checkAuth')
        .mockReturnValue(of({} as LoginResponse));

      // Act
      await firstValueFrom(oidcSecurityService.checkAuth('some-url'));

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config], 'some-url');
    });
  });

  describe('checkAuthMultiple', () => {
    it('should call checkAuthService.checkAuthMultiple() without url if none is passed', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );

      const spy = vi
        .spyOn(checkAuthService, 'checkAuthMultiple')
        .mockReturnValue(of([{}] as LoginResponse[]));

      // Act
      await firstValueFrom(oidcSecurityService.checkAuthMultiple());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith([config], undefined);
    });

    it('should call checkAuthService.checkAuthMultiple() with url if one is passed', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );

      const spy = vi
        .spyOn(checkAuthService, 'checkAuthMultiple')
        .mockReturnValue(of([{}] as LoginResponse[]));

      // Act
      await firstValueFrom(oidcSecurityService.checkAuthMultiple('some-url'));

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith([config], 'some-url');
    });
  });

  describe('isAuthenticated()', () => {
    it('should call authStateService.isAuthenticated with passed configId when configId is passed', async () => {
      // Arrange
      const config = { configId: 'configId1' };
      const configSpy = vi
        .spyOn(configurationService, 'getOpenIDConfiguration')
        .mockReturnValue(of(config));
      const spy = vi
        .spyOn(authStateService, 'isAuthenticated')
        .mockReturnValue(true);

      // Act
      await firstValueFrom(oidcSecurityService.isAuthenticated('configId1'));

      // Assert
      expect(configSpy).toHaveBeenCalledWith('configId1');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });
  });

  describe('checkAuthIncludingServer', () => {
    it('should call checkAuthService.checkAuthIncludingServer()', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );

      const spy = vi
        .spyOn(checkAuthService, 'checkAuthIncludingServer')
        .mockReturnValue(of({} as LoginResponse));

      // Act
      await firstValueFrom(oidcSecurityService.checkAuthIncludingServer());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config]);
    });
  });

  describe('getAccessToken', () => {
    it('should call authStateService.getAccessToken()', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      const spy = vi
        .spyOn(authStateService, 'getAccessToken')
        .mockReturnValue('');

      // Act
      await firstValueFrom(oidcSecurityService.getAccessToken());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });
  });

  describe('getIdToken', () => {
    it('should call authStateService.getIdToken()', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      const spy = vi.spyOn(authStateService, 'getIdToken').mockReturnValue('');

      // Act
      await firstValueFrom(oidcSecurityService.getIdToken());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });
  });

  describe('getRefreshToken', () => {
    it('should call authStateService.getRefreshToken()', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(authStateService, 'getRefreshToken')
        .mockReturnValue('');

      // Act
      await firstValueFrom(oidcSecurityService.getRefreshToken());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });
  });

  describe('getAuthenticationResult', () => {
    it('should call authStateService.getAuthenticationResult()', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      const spy = vi
        .spyOn(authStateService, 'getAuthenticationResult')
        .mockReturnValue(null);

      // Act
      await firstValueFrom(oidcSecurityService.getAuthenticationResult());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });
  });

  describe('getPayloadFromIdToken', () => {
    it('should call `authStateService.getIdToken` method, encode = false', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      vi.spyOn(authStateService, 'getIdToken').mockReturnValue('some-token');
      const spy = vi
        .spyOn(tokenHelperService, 'getPayloadFromToken')
        .mockReturnValue(null);

      // Act
      await firstValueFrom(oidcSecurityService.getPayloadFromIdToken());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('some-token', false, config);
    });

    it('should call `authStateService.getIdToken` method, encode = true', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      vi.spyOn(authStateService, 'getIdToken').mockReturnValue('some-token');
      const spy = vi
        .spyOn(tokenHelperService, 'getPayloadFromToken')
        .mockReturnValue(null);

      // Act
      await firstValueFrom(oidcSecurityService.getPayloadFromIdToken(true));

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('some-token', true, config);
    });
  });

  describe('getPayloadFromAccessToken', () => {
    it('should call `authStateService.getAccessToken` method, encode = false', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      vi.spyOn(authStateService, 'getAccessToken').mockReturnValue(
        'some-access-token'
      );
      const spy = vi
        .spyOn(tokenHelperService, 'getPayloadFromToken')
        .mockReturnValue(null);

      // Act
      await firstValueFrom(oidcSecurityService.getPayloadFromAccessToken());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('some-access-token', false, config);
    });

    it('should call `authStateService.getAccessToken` method, encode = true', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      vi.spyOn(authStateService, 'getAccessToken').mockReturnValue(
        'some-access-token'
      );
      const spy = vi
        .spyOn(tokenHelperService, 'getPayloadFromToken')
        .mockReturnValue(null);

      // Act
      await firstValueFrom(oidcSecurityService.getPayloadFromAccessToken(true));

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('some-access-token', true, config);
    });
  });

  describe('setState', () => {
    it('should call flowsDataService.setAuthStateControl with param', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(flowsDataService, 'setAuthStateControl')
        .mockReturnValue(undefined as any);

      // Act
      await firstValueFrom(oidcSecurityService.setState('anyString'));

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('anyString', config);
    });
  });

  describe('getState', () => {
    it('should call flowsDataService.getAuthStateControl', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(flowsDataService, 'getAuthStateControl')
        .mockReturnValue(undefined as any);

      // Act
      await firstValueFrom(oidcSecurityService.getState());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config);
    });
  });

  describe('authorize', () => {
    it('should call login service login', () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi.spyOn(loginService, 'login').mockReturnValue(undefined);

      // Act
      oidcSecurityService.authorize();

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith(config, undefined);
    });

    it('should call login service login with authoptions', () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi.spyOn(loginService, 'login').mockReturnValue(undefined);

      // Act
      oidcSecurityService.authorize('configId', {
        customParams: { some: 'param' },
      });

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith(config, {
        customParams: { some: 'param' },
      });
    });
  });

  describe('authorizeWithPopUp', () => {
    it('should call login service loginWithPopUp', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );
      const spy = vi
        .spyOn(loginService, 'loginWithPopUp')
        .mockImplementation(() => of({} as LoginResponse));

      // Act
      await firstValueFrom(oidcSecurityService.authorizeWithPopUp());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config], undefined, undefined);
    });
  });

  describe('forceRefreshSession', () => {
    it('should call refreshSessionService userForceRefreshSession with configId from config when none is passed', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );

      const spy = vi
        .spyOn(refreshSessionService, 'userForceRefreshSession')
        .mockReturnValue(of({} as LoginResponse));

      // Act
      await firstValueFrom(oidcSecurityService.forceRefreshSession());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config], undefined);
    });
  });

  describe('logoffAndRevokeTokens', () => {
    it('should call logoffRevocationService.logoffAndRevokeTokens', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'logoffAndRevokeTokens')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(oidcSecurityService.logoffAndRevokeTokens());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config], undefined);
    });
  });

  describe('logoff', () => {
    it('should call logoffRevocationService.logoff', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'logoff')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(oidcSecurityService.logoff());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config], undefined);
    });
  });

  describe('logoffLocal', () => {
    it('should call logoffRevocationService.logoffLocal', () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'logoffLocal')
        .mockReturnValue(undefined);

      // Act
      oidcSecurityService.logoffLocal();

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, [config]);
    });
  });

  describe('logoffLocalMultiple', () => {
    it('should call logoffRevocationService.logoffLocalMultiple', () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfigurations').mockReturnValue(
        of({ allConfigs: [config], currentConfig: config })
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'logoffLocalMultiple')
        .mockReturnValue(undefined);

      // Act
      oidcSecurityService.logoffLocalMultiple();

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith([config]);
    });
  });

  describe('revokeAccessToken', () => {
    it('should call logoffRevocationService.revokeAccessToken', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'revokeAccessToken')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(oidcSecurityService.revokeAccessToken());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, undefined);
    });

    it('should call logoffRevocationService.revokeAccessToken with accesstoken', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'revokeAccessToken')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(
        oidcSecurityService.revokeAccessToken('access_token')
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, 'access_token');
    });
  });

  describe('revokeRefreshToken', () => {
    it('should call logoffRevocationService.revokeRefreshToken', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'revokeRefreshToken')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(oidcSecurityService.revokeRefreshToken());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, undefined);
    });

    it('should call logoffRevocationService.revokeRefreshToken with refresh token', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );
      const spy = vi
        .spyOn(logoffRevocationService, 'revokeRefreshToken')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(
        oidcSecurityService.revokeRefreshToken('refresh_token')
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, 'refresh_token');
    });
  });

  describe('getEndSessionUrl', () => {
    it('should call urlService.getEndSessionUrl', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      const spy = vi
        .spyOn(urlService, 'getEndSessionUrl')
        .mockReturnValue(null);

      // Act
      await firstValueFrom(oidcSecurityService.getEndSessionUrl());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, undefined);
    });

    it('should call urlService.getEndSessionUrl with customparams', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      const spy = vi
        .spyOn(urlService, 'getEndSessionUrl')
        .mockReturnValue(null);

      // Act
      await firstValueFrom(
        oidcSecurityService.getEndSessionUrl({ custom: 'params' })
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, { custom: 'params' });
    });
  });

  describe('getAuthorizeUrl', () => {
    it('should call urlService.getAuthorizeUrl', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      const spy = vi
        .spyOn(urlService, 'getAuthorizeUrl')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(oidcSecurityService.getAuthorizeUrl());

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, undefined);
    });

    it('should call urlService.getAuthorizeUrl with customparams', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(configurationService, 'getOpenIDConfiguration').mockReturnValue(
        of(config)
      );

      const spy = vi
        .spyOn(urlService, 'getAuthorizeUrl')
        .mockReturnValue(of(null));

      // Act
      await firstValueFrom(
        oidcSecurityService.getAuthorizeUrl({ custom: 'params' })
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(config, {
        customParams: { custom: 'params' },
      });
    });
  });
});
