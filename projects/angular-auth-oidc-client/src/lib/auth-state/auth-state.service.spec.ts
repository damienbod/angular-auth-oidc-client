import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { LoggerService } from '../logging/services/logger.service';
import { EventTypes } from '../public-events/event-types';
import { PublicEventsService } from '../public-events/public-events.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { PlatformProvider } from '../utils/platform-provider/platform.provider';
import { TokenValidationService } from '../validation/token-validation.service';
import { ValidationResult } from '../validation/validation-result';
import { AuthStateService } from './auth-state.service';

describe('Auth State Service', () => {
  let authStateService: AuthStateService;
  let storagePersistenceService: StoragePersistenceService;
  let eventsService: PublicEventsService;
  let tokenValidationService: TokenValidationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AuthStateService,
        PublicEventsService,
        mockProvider(LoggerService),
        mockProvider(TokenValidationService),
        mockProvider(PlatformProvider),
        mockProvider(StoragePersistenceService),
      ],
    });
  });

  beforeEach(() => {
    authStateService = TestBed.inject(AuthStateService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    eventsService = TestBed.inject(PublicEventsService);
    tokenValidationService = TestBed.inject(TokenValidationService);
  });

  it('should create', () => {
    // Assert
    expect(authStateService).toBeTruthy();
  });

  it('should expose authenticated$ as an observable', () => {
    // Assert
    expect(authStateService.authenticated$).toEqual(expect.any(Observable));
  });

  describe('setAuthorizedAndFireEvent', () => {
    it('should use an empty configId when the single config has no configId', () => {
      // Arrange
      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setAuthenticatedAndFireEvent([{}]);

      // Assert
      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: true,
        allConfigsAuthenticated: [{ configId: '', isAuthenticated: true }],
      });
    });

    it('should use an empty configId for configs without configId when multiple configs are given', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'someAccessToken'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'someIdToken'
      );
      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setAuthenticatedAndFireEvent([
        {},
        { configId: 'configId2' },
      ]);

      // Assert
      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: true,
        allConfigsAuthenticated: [
          { configId: '', isAuthenticated: true },
          { configId: 'configId2', isAuthenticated: true },
        ],
      });
    });

    it('should throw correct event with single config', () => {
      // Arrange
      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setAuthenticatedAndFireEvent([
        { configId: 'configId1' },
      ]);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: true,
        allConfigsAuthenticated: [
          { configId: 'configId1', isAuthenticated: true },
        ],
      });
    });

    it('should throw correct event with multiple configs', () => {
      // Arrange
      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setAuthenticatedAndFireEvent([
        { configId: 'configId1' },
        { configId: 'configId2' },
      ]);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: false,
        allConfigsAuthenticated: [
          { configId: 'configId1', isAuthenticated: false },
          { configId: 'configId2', isAuthenticated: false },
        ],
      });
    });

    it('should throw correct event with multiple configs, one is authenticated', () => {
      // Arrange
      const allConfigs = [{ configId: 'configId1' }, { configId: 'configId2' }];

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockImplementation(
        (...args: any[]): any => {
          if (args[0] === allConfigs[0]) {
            return 'someAccessToken';
          }

          if (args[0] === allConfigs[1]) {
            return '';
          }

          return undefined;
        }
      );

      vi.spyOn(storagePersistenceService, 'getIdToken').mockImplementation(
        (...args: any[]): any => {
          if (args[0] === allConfigs[0]) {
            return 'someIdToken';
          }

          if (args[0] === allConfigs[1]) {
            return '';
          }

          return undefined;
        }
      );

      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setAuthenticatedAndFireEvent(allConfigs);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: false,
        allConfigsAuthenticated: [
          { configId: 'configId1', isAuthenticated: true },
          { configId: 'configId2', isAuthenticated: false },
        ],
      });
    });
  });

  describe('setUnauthorizedAndFireEvent', () => {
    it('should use an empty configId when the single config has no configId', () => {
      // Arrange
      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setUnauthenticatedAndFireEvent({}, [{}]);

      // Assert
      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: false,
        allConfigsAuthenticated: [{ configId: '', isAuthenticated: false }],
      });
    });

    it('should persist the auth state in storage', () => {
      // Arrange
      const spy = vi
        .spyOn(storagePersistenceService, 'resetAuthStateInStorage')
        .mockReturnValue(undefined);

      // Act
      authStateService.setUnauthenticatedAndFireEvent(
        { configId: 'configId1' },
        [{ configId: 'configId1' }]
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith({ configId: 'configId1' });
    });

    it('should throw correct event with single config', () => {
      // Arrange
      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setUnauthenticatedAndFireEvent(
        { configId: 'configId1' },
        [{ configId: 'configId1' }]
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: false,
        allConfigsAuthenticated: [
          { configId: 'configId1', isAuthenticated: false },
        ],
      });
    });

    it('should throw correct event with multiple configs', () => {
      // Arrange
      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setUnauthenticatedAndFireEvent(
        { configId: 'configId1' },
        [{ configId: 'configId1' }, { configId: 'configId2' }]
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: false,
        allConfigsAuthenticated: [
          { configId: 'configId1', isAuthenticated: false },
          { configId: 'configId2', isAuthenticated: false },
        ],
      });
    });

    it('should throw correct event with multiple configs, one is authenticated', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockImplementation(
        (...args: any[]): any => {
          if (args[0]?.configId === 'configId1') {
            return 'someAccessToken';
          }

          if (args[0]?.configId === 'configId2') {
            return '';
          }

          return undefined;
        }
      );

      vi.spyOn(storagePersistenceService, 'getIdToken').mockImplementation(
        (...args: any[]): any => {
          if (args[0]?.configId === 'configId1') {
            return 'someIdToken';
          }

          if (args[0]?.configId === 'configId2') {
            return '';
          }

          return undefined;
        }
      );

      const spy = vi.fn();

      authStateService.authenticated$.subscribe(spy);
      spy.mockClear();

      // Act
      authStateService.setUnauthenticatedAndFireEvent(
        { configId: 'configId1' },
        [{ configId: 'configId1' }, { configId: 'configId2' }]
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith({
        isAuthenticated: false,
        allConfigsAuthenticated: [
          { configId: 'configId1', isAuthenticated: true },
          { configId: 'configId2', isAuthenticated: false },
        ],
      });
    });
  });

  describe('updateAndPublishAuthState', () => {
    it('should call eventsService', () => {
      // Arrange
      vi.spyOn(eventsService, 'fireEvent').mockReturnValue(undefined);

      // Act
      authStateService.updateAndPublishAuthState({
        isAuthenticated: false,
        isRenewProcess: false,
        validationResult: {} as ValidationResult,
      });

      // Assert
      expect(eventsService.fireEvent).toHaveBeenCalledTimes(1);

      expect(eventsService.fireEvent).toHaveBeenCalledWith(
        EventTypes.NewAuthenticationResult,
        expect.any(Object)
      );
    });
  });

  describe('setAuthorizationData', () => {
    it('should store accessToken', () => {
      // Arrange
      const spy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);
      const authResult = {
        id_token: 'idtoken',
        access_token: 'accesstoken',
        expires_in: 330,
        token_type: 'Bearer',
        refresh_token: '9UuSQKx_UaGJSEvfHW2NK6FxAPSVvK-oVyeOb1Sstz0',
        scope: 'openid profile email taler_api offline_access',
        state: '7bad349c97cd7391abb6dfc41ec8c8e8ee8yeprJL',
        session_state:
          'gjNckdb8h4HS5us_3oz68oqsAhvNMOMpgsJNqrhy7kM.rBe66j0WPYpSx_c4vLM-5w',
      };

      // Act
      authStateService.setAuthorizationData(
        'accesstoken',
        authResult,
        { configId: 'configId1' },
        [{ configId: 'configId1' }]
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(2);
      expect(vi.mocked(spy).mock.calls).toEqual([
        ['authzData', 'accesstoken', { configId: 'configId1' }],
        [
          'access_token_expires_at',
          expect.any(Number),
          { configId: 'configId1' },
        ],
      ]);
    });

    it('should not crash and store accessToken when authResult is null', () => {
      // Arrange
      const spy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);
      const authResult = null;

      // Act
      authStateService.setAuthorizationData(
        'accesstoken',
        authResult,
        { configId: 'configId1' },
        [{ configId: 'configId1' }]
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should call setAuthenticatedAndFireEvent() method', () => {
      // Arrange
      const spy = vi
        .spyOn(authStateService, 'setAuthenticatedAndFireEvent')
        .mockReturnValue(undefined);
      const authResult = {
        id_token: 'idtoken',
        access_token: 'accesstoken',
        expires_in: 330,
        token_type: 'Bearer',
        refresh_token: '9UuSQKx_UaGJSEvfHW2NK6FxAPSVvK-oVyeOb1Sstz0',
        scope: 'openid profile email taler_api offline_access',
        state: '7bad349c97cd7391abb6dfc41ec8c8e8ee8yeprJL',
        session_state:
          'gjNckdb8h4HS5us_3oz68oqsAhvNMOMpgsJNqrhy7kM.rBe66j0WPYpSx_c4vLM-5w',
      };

      // Act
      authStateService.setAuthorizationData(
        'not used',
        authResult,
        { configId: 'configId1' },
        [{ configId: 'configId1' }]
      );

      // Assert
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('getAccessToken', () => {
    it('should return an empty string without reading storage when config is null', () => {
      // Arrange
      const getAccessTokenSpy = vi.spyOn(
        storagePersistenceService,
        'getAccessToken'
      );
      const getIdTokenSpy = vi.spyOn(storagePersistenceService, 'getIdToken');
      // Act
      const result = authStateService.getAccessToken(null);

      // Assert
      expect(result).toBe('');
      expect(getAccessTokenSpy).not.toHaveBeenCalled();
      expect(getIdTokenSpy).not.toHaveBeenCalled();
    });

    it('should return null when not authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue('');
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue('');

      // Act
      const result = authStateService.getAccessToken({ configId: 'configId1' });

      // Assert
      expect(result).toBe('');
    });

    it('should return false if storagePersistenceService returns something falsy but authorized', () => {
      // Arrange
      vi.spyOn(authStateService, 'isAuthenticated').mockReturnValue(true);
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue('');

      // Act
      const result = authStateService.getAccessToken({ configId: 'configId1' });

      // Assert
      expect(result).toBe('');
    });

    it('should return the decoded token when authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );

      // Act
      const result = authStateService.getAccessToken({ configId: 'configId1' });

      // Assert
      expect(result).toBe(decodeURIComponent('HenloLegger'));
    });
  });

  describe('getAuthenticationResult', () => {
    it('should return null without reading storage when config is null', () => {
      // Arrange
      const getAccessTokenSpy = vi.spyOn(
        storagePersistenceService,
        'getAccessToken'
      );
      const getIdTokenSpy = vi.spyOn(storagePersistenceService, 'getIdToken');
      // Act
      const result = authStateService.getAuthenticationResult(null);

      // Assert
      expect(result).toBe(null);
      expect(getAccessTokenSpy).not.toHaveBeenCalled();
      expect(getIdTokenSpy).not.toHaveBeenCalled();
    });

    it('should return null when not authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue('');
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue('');

      vi.spyOn(
        storagePersistenceService,
        'getAuthenticationResult'
      ).mockImplementation((...args: any[]): any => {
        if (args[0]?.configId === 'configId1') {
          return {};
        }

        return undefined;
      });

      // Act
      const result = authStateService.getAuthenticationResult({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe(null);
    });

    it('should return false if storagePersistenceService returns something falsy but authorized', () => {
      // Arrange
      vi.spyOn(authStateService, 'isAuthenticated').mockReturnValue(true);
      vi.spyOn(
        storagePersistenceService,
        'getAuthenticationResult'
      ).mockImplementation((...args: any[]): any => {
        if (args[0]?.configId === 'configId1') {
          return {};
        }

        return undefined;
      });

      // Act
      const result = authStateService.getAuthenticationResult({
        configId: 'configId1',
      });

      // Assert
      expect(result).toEqual({});
    });

    it('should return the token object when authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );
      vi.spyOn(
        storagePersistenceService,
        'getAuthenticationResult'
      ).mockImplementation((...args: any[]): any => {
        if (args[0]?.configId === 'configId1') {
          return { scope: 'HenloFuriend' };
        }

        return undefined;
      });

      // Act
      const result = authStateService.getAuthenticationResult({
        configId: 'configId1',
      });

      // Assert
      expect(result?.scope).toBe('HenloFuriend');
    });
  });

  describe('getIdToken', () => {
    it('should return an empty string without reading storage when config is null', () => {
      // Arrange
      const getAccessTokenSpy = vi.spyOn(
        storagePersistenceService,
        'getAccessToken'
      );
      const getIdTokenSpy = vi.spyOn(storagePersistenceService, 'getIdToken');
      // Act
      const result = authStateService.getIdToken(null);

      // Assert
      expect(result).toBe('');
      expect(getAccessTokenSpy).not.toHaveBeenCalled();
      expect(getIdTokenSpy).not.toHaveBeenCalled();
    });

    it('should return null when not authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue('');
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue('');

      // Act
      const result = authStateService.getIdToken({ configId: 'configId1' });

      // Assert
      expect(result).toBe('');
    });

    it('should return the decoded token when authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );

      // Act
      const result = authStateService.getIdToken({ configId: 'configId1' });

      // Assert
      expect(result).toBe(decodeURIComponent('HenloFuriend'));
    });
  });

  describe('getRefreshToken', () => {
    it('should return an empty string without reading storage when config is null', () => {
      // Arrange
      const getAccessTokenSpy = vi.spyOn(
        storagePersistenceService,
        'getAccessToken'
      );
      const getIdTokenSpy = vi.spyOn(storagePersistenceService, 'getIdToken');
      // Act
      const result = authStateService.getRefreshToken(null);

      // Assert
      expect(result).toBe('');
      expect(getAccessTokenSpy).not.toHaveBeenCalled();
      expect(getIdTokenSpy).not.toHaveBeenCalled();
    });

    it('should return null when not authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue('');
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue('');

      // Act
      const result = authStateService.getRefreshToken({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe('');
    });

    it('should return the decoded token when authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );
      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        'HenloRefreshLegger'
      );

      // Act
      const result = authStateService.getRefreshToken({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe(decodeURIComponent('HenloRefreshLegger'));
    });
  });

  describe('areAuthStorageTokensValid', () => {
    it('should return false without reading storage when config is null', () => {
      // Arrange
      const getAccessTokenSpy = vi.spyOn(
        storagePersistenceService,
        'getAccessToken'
      );
      const getIdTokenSpy = vi.spyOn(storagePersistenceService, 'getIdToken');
      // Act
      const result = authStateService.areAuthStorageTokensValid(null);

      // Assert
      expect(result).toBe(false);
      expect(getAccessTokenSpy).not.toHaveBeenCalled();
      expect(getIdTokenSpy).not.toHaveBeenCalled();
    });

    it('should return false when not authorized', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue('');
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue('');

      // Act
      const result = authStateService.areAuthStorageTokensValid({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when authorized but the id_token is expired', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );

      vi.spyOn(tokenValidationService, 'hasIdTokenExpired').mockReturnValue(
        true
      );
      vi.spyOn(
        tokenValidationService,
        'validateAccessTokenNotExpired'
      ).mockReturnValue(true);

      // Act
      const result = authStateService.areAuthStorageTokensValid({
        configId: 'configId1',
        triggerRefreshWhenIdTokenExpired: true,
      });

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when authorized but the access_token is expired', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );

      vi.spyOn(tokenValidationService, 'hasIdTokenExpired').mockReturnValue(
        false
      );
      vi.spyOn(
        tokenValidationService,
        'validateAccessTokenNotExpired'
      ).mockReturnValue(false);

      // Act
      const result = authStateService.areAuthStorageTokensValid({
        configId: 'configId1',
        triggerRefreshWhenIdTokenExpired: true,
      });

      // Assert
      expect(result).toBe(false);
    });

    it('should return true when authorized and the id_token is not expired', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );

      vi.spyOn(tokenValidationService, 'hasIdTokenExpired').mockReturnValue(
        false
      );
      vi.spyOn(
        tokenValidationService,
        'validateAccessTokenNotExpired'
      ).mockReturnValue(true);

      // Act
      const result = authStateService.areAuthStorageTokensValid({
        configId: 'configId1',
        triggerRefreshWhenIdTokenExpired: true,
      });

      // Assert
      expect(result).toBe(true);
    });

    it('should not fire any expired event when authorized and the id_token is not expired', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'HenloLegger'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'HenloFuriend'
      );
      vi.spyOn(tokenValidationService, 'hasIdTokenExpired').mockReturnValue(
        false
      );
      vi.spyOn(
        tokenValidationService,
        'validateAccessTokenNotExpired'
      ).mockReturnValue(true);
      const fireEventSpy = vi
        .spyOn(eventsService, 'fireEvent')
        .mockReturnValue(undefined);
      // Act
      const result = authStateService.areAuthStorageTokensValid({
        configId: 'configId1',
        triggerRefreshWhenIdTokenExpired: true,
      });

      // Assert
      expect(result).toBe(true);
      expect(tokenValidationService.hasIdTokenExpired).toHaveBeenCalledTimes(1);
      expect(fireEventSpy).not.toHaveBeenCalled();
    });
  });

  describe('hasIdTokenExpiredAndRenewCheckIsEnabled', () => {
    it('should return false without validating the id token when triggerRefreshWhenIdTokenExpired is false', () => {
      // Arrange
      const hasIdTokenExpiredSpy = vi.spyOn(
        tokenValidationService,
        'hasIdTokenExpired'
      );
      // Act
      const result = authStateService.hasIdTokenExpiredAndRenewCheckIsEnabled({
        configId: 'configId1',
        triggerRefreshWhenIdTokenExpired: false,
      });

      // Assert
      expect(result).toBe(false);
      expect(hasIdTokenExpiredSpy).not.toHaveBeenCalled();
    });

    it('should return false without validating the id token when disableIdTokenValidation is true', () => {
      // Arrange
      const hasIdTokenExpiredSpy = vi.spyOn(
        tokenValidationService,
        'hasIdTokenExpired'
      );
      // Act
      const result = authStateService.hasIdTokenExpiredAndRenewCheckIsEnabled({
        configId: 'configId1',
        triggerRefreshWhenIdTokenExpired: true,
        disableIdTokenValidation: true,
      });

      // Assert
      expect(result).toBe(false);
      expect(hasIdTokenExpiredSpy).not.toHaveBeenCalled();
    });

    it('should validate the id token when an id_token is set', () => {
      // Arrange
      const config = {
        configId: 'configId1',
        renewTimeBeforeTokenExpiresInSeconds: 30,
        triggerRefreshWhenIdTokenExpired: true,
      };

      vi.spyOn(storagePersistenceService, 'getIdToken').mockImplementation(
        (...args: any[]): any => {
          if (args[0] === config) {
            return 'idToken';
          }

          return undefined;
        }
      );
      const spy = vi
        .spyOn(tokenValidationService, 'hasIdTokenExpired')
        .mockImplementation((_a, _b) => true);

      // Act
      authStateService.hasIdTokenExpiredAndRenewCheckIsEnabled(config);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith('idToken', config, 30);
    });

    it('should fire event if idToken is expired', () => {
      // Arrange
      vi.spyOn(tokenValidationService, 'hasIdTokenExpired').mockImplementation(
        (_a, _b) => true
      );

      const spy = vi
        .spyOn(eventsService, 'fireEvent')
        .mockReturnValue(undefined);
      const config = {
        configId: 'configId1',
        renewTimeBeforeTokenExpiresInSeconds: 30,
        triggerRefreshWhenIdTokenExpired: true,
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authnResult') {
            return 'idToken';
          }

          return undefined;
        }
      );

      // Act
      const result =
        authStateService.hasIdTokenExpiredAndRenewCheckIsEnabled(config);

      // Assert
      expect(result).toBe(true);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(EventTypes.IdTokenExpired, true);
    });

    it('should not fire an event when the id token is not expired', () => {
      // Arrange
      vi.spyOn(tokenValidationService, 'hasIdTokenExpired').mockImplementation(
        (_a, _b) => false
      );

      const spy = vi
        .spyOn(eventsService, 'fireEvent')
        .mockReturnValue(undefined);
      const config = {
        configId: 'configId1',
        renewTimeBeforeTokenExpiresInSeconds: 30,
        triggerRefreshWhenIdTokenExpired: true,
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authnResult') {
            return 'idToken';
          }

          return undefined;
        }
      );

      // Act
      const result =
        authStateService.hasIdTokenExpiredAndRenewCheckIsEnabled(config);

      // Assert
      expect(result).toBe(false);
      expect(tokenValidationService.hasIdTokenExpired).toHaveBeenCalledTimes(1);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('isAuthenticated', () => {
    it('should return true when access token and id token are stored', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'idToken'
      );

      // Act
      const result = authStateService.isAuthenticated({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe(true);
    });

    it('should return false when only the access token is stored', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue('');

      // Act
      const result = authStateService.isAuthenticated({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe(false);
    });

    it('should return false without reading storage when config is null', () => {
      // Arrange
      const getAccessTokenSpy = vi.spyOn(
        storagePersistenceService,
        'getAccessToken'
      );
      const getIdTokenSpy = vi.spyOn(storagePersistenceService, 'getIdToken');
      // Act
      const result = authStateService.isAuthenticated(null);

      // Assert
      expect(result).toBe(false);
      expect(getAccessTokenSpy).not.toHaveBeenCalled();
      expect(getIdTokenSpy).not.toHaveBeenCalled();
    });
  });

  describe('hasAccessTokenExpiredIfExpiryExists', () => {
    it('should negate the result of internal call of `validateAccessTokenNotExpired`', () => {
      // Arrange
      const validateAccessTokenNotExpiredResult = true;
      const expectedResult = !validateAccessTokenNotExpiredResult;
      const date = new Date(new Date().toUTCString());
      const config = {
        configId: 'configId1',
        renewTimeBeforeTokenExpiresInSeconds: 5,
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'access_token_expires_at') {
            return date;
          }

          return undefined;
        }
      );
      const spy = vi
        .spyOn(tokenValidationService, 'validateAccessTokenNotExpired')
        .mockReturnValue(validateAccessTokenNotExpiredResult);
      // Act
      const result =
        authStateService.hasAccessTokenExpiredIfExpiryExists(config);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);

      expect(spy).toHaveBeenCalledWith(date, config, 5);
      expect(result).toEqual(expectedResult);
    });

    it('should throw event when token is expired', () => {
      // Arrange
      const validateAccessTokenNotExpiredResult = false;
      const expectedResult = !validateAccessTokenNotExpiredResult;
      // spyOn(configurationProvider, 'getOpenIDConfiguration').and.returnValue({ renewTimeBeforeTokenExpiresInSeconds: 5 });
      const date = new Date(new Date().toUTCString());
      const config = {
        configId: 'configId1',
        renewTimeBeforeTokenExpiresInSeconds: 5,
      };

      vi.spyOn(eventsService, 'fireEvent').mockReturnValue(undefined);

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'access_token_expires_at') {
            return date;
          }

          return undefined;
        }
      );
      vi.spyOn(
        tokenValidationService,
        'validateAccessTokenNotExpired'
      ).mockReturnValue(validateAccessTokenNotExpiredResult);

      // Act
      authStateService.hasAccessTokenExpiredIfExpiryExists(config);

      // Assert
      expect(eventsService.fireEvent).toHaveBeenCalledTimes(1);
      expect(eventsService.fireEvent).toHaveBeenCalledWith(
        EventTypes.TokenExpired,
        expectedResult
      );
    });
  });
});
