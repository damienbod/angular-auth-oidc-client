import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { AuthStateService } from '../../auth-state/auth-state.service';
import { LoggerService } from '../../logging/services/logger.service';
import { StoragePersistenceService } from '../../storage/storage-persistence.service';
import { JwtKey, JwtKeys } from '../../validation/jwtkeys';
import { ValidationResult } from '../../validation/validation-result';
import { AuthResult, CallbackContext } from '../callback-context';
import { FlowsDataService } from '../flows-data.service';
import { ResetAuthDataService } from '../reset-auth-data.service';
import { SigninKeyDataService } from '../signin-key-data.service';
import { HistoryJwtKeysCallbackHandlerService } from './history-jwt-keys-callback-handler.service';

const DUMMY_JWT_KEYS: JwtKeys = {
  keys: [
    {
      kty: 'some-value1',
      use: 'some-value2',
      kid: 'some-value3',
      x5t: 'some-value4',
      e: 'some-value5',
      n: 'some-value6',
      x5c: ['some-value7'],
    },
  ],
};

describe('HistoryJwtKeysCallbackHandlerService', () => {
  let service: HistoryJwtKeysCallbackHandlerService;
  let storagePersistenceService: StoragePersistenceService;
  let signInKeyDataService: SigninKeyDataService;
  let resetAuthDataService: ResetAuthDataService;
  let flowsDataService: FlowsDataService;
  let authStateService: AuthStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        HistoryJwtKeysCallbackHandlerService,
        mockProvider(LoggerService),
        mockProvider(AuthStateService),
        mockProvider(FlowsDataService),
        mockProvider(SigninKeyDataService),
        mockProvider(StoragePersistenceService),
        mockProvider(ResetAuthDataService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(HistoryJwtKeysCallbackHandlerService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    resetAuthDataService = TestBed.inject(ResetAuthDataService);
    signInKeyDataService = TestBed.inject(SigninKeyDataService);
    flowsDataService = TestBed.inject(FlowsDataService);
    authStateService = TestBed.inject(AuthStateService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('callbackHistoryAndResetJwtKeys', () => {
    it('should write authResult into the storage', async () => {
      // Arrange
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);
      const DUMMY_AUTH_RESULT = {
        refresh_token: 'dummy_refresh_token',
        id_token: 'some-id-token',
      };
      const callbackContext = {
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of({ keys: [] } as JwtKeys)
      );

      // Act
      await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          callbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(vi.mocked(storagePersistenceServiceSpy).mock.calls).toEqual([
        ['authnResult', DUMMY_AUTH_RESULT, allconfigs[0]],
        ['jwtKeys', { keys: [] }, allconfigs[0]],
      ]);
      // write authnResult & jwtKeys
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(2);
    });

    it('should write refresh_token into the storage without reuse (refresh token rotation)', async () => {
      // Arrange
      const DUMMY_AUTH_RESULT = {
        refresh_token: 'dummy_refresh_token',
        id_token: 'some-id-token',
      };
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);
      const callbackContext = {
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of({ keys: [] } as JwtKeys)
      );

      // Act
      await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          callbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(vi.mocked(storagePersistenceServiceSpy).mock.calls).toEqual([
        ['authnResult', DUMMY_AUTH_RESULT, allconfigs[0]],
        ['jwtKeys', { keys: [] }, allconfigs[0]],
      ]);
      // write authnResult & refresh_token & jwtKeys
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(2);
    });

    it('should write refresh_token into the storage with reuse (without refresh token rotation)', async () => {
      // Arrange
      const DUMMY_AUTH_RESULT = {
        refresh_token: 'dummy_refresh_token',
        id_token: 'some-id-token',
      };
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);
      const callbackContext = {
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
          allowUnsafeReuseRefreshToken: true,
        },
      ];

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of({ keys: [] } as JwtKeys)
      );

      // Act
      await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          callbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(vi.mocked(storagePersistenceServiceSpy).mock.calls).toEqual([
        ['authnResult', DUMMY_AUTH_RESULT, allconfigs[0]],
        ['reusable_refresh_token', 'dummy_refresh_token', allconfigs[0]],
        ['jwtKeys', { keys: [] }, allconfigs[0]],
      ]);
      // write authnResult & refresh_token & jwtKeys
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(3);
    });

    it('should reset the browser history if historyCleanup is turned on and not in a renew process', async () => {
      // Arrange
      const DUMMY_AUTH_RESULT = {
        id_token: 'some-id-token',
      };
      const callbackContext = {
        isRenewProcess: false,
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: false,
        },
      ];
      const windowSpy = vi
        .spyOn(window.history, 'replaceState')
        .mockReturnValue(undefined);

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of({ keys: [] } as JwtKeys)
      );

      // Act
      await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          callbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(windowSpy).toHaveBeenCalledTimes(1);
    });

    it('should return callbackContext with jwtkeys filled if everything works fine', async () => {
      // Arrange
      const DUMMY_AUTH_RESULT = {
        id_token: 'some-id-token',
      };
      const callbackContext = {
        isRenewProcess: false,
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: false,
        },
      ];

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of({ keys: [{ kty: 'henlo' } as JwtKey] } as JwtKeys)
      );

      // Act
      const result = await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          callbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(result).toEqual({
        isRenewProcess: false,
        authResult: DUMMY_AUTH_RESULT,
        jwtKeys: { keys: [{ kty: 'henlo' }] },
      } as CallbackContext);
    });

    it('should return error if no jwtKeys have been in the call --> keys are null', async () => {
      // Arrange
      const DUMMY_AUTH_RESULT = {
        id_token: 'some-id-token',
      };
      const callbackContext = {
        isRenewProcess: false,
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: false,
        },
      ];

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of(null as unknown as JwtKeys)
      );

      // Act & Assert
      try {
        await firstValueFrom(
          service.callbackHistoryAndResetJwtKeys(
            callbackContext,
            allconfigs[0],
            allconfigs
          )
        );
        expect.fail('expected an error');
      } catch (err: any) {
        expect(err.message).toEqual(
          `Failed to retrieve signing key with error: Error: Failed to retrieve signing key`
        );
      }
    });

    it('should return error if no jwtKeys have been in the call --> keys throw an error', async () => {
      // Arrange
      const DUMMY_AUTH_RESULT = {
        id_token: 'some-id-token',
      };
      const callbackContext = {
        isRenewProcess: false,
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: false,
        },
      ];

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        throwError(() => new Error('error'))
      );

      // Act & Assert
      try {
        await firstValueFrom(
          service.callbackHistoryAndResetJwtKeys(
            callbackContext,
            allconfigs[0],
            allconfigs
          )
        );
        expect.fail('expected an error');
      } catch (err: any) {
        expect(err.message).toEqual(
          `Failed to retrieve signing key with error: Error: Error: error`
        );
      }
    });

    it('should return error if callbackContext.authresult has an error property filled', async () => {
      // Arrange
      const callbackContext = {
        authResult: { error: 'someError' },
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];

      // Act & Assert
      try {
        await firstValueFrom(
          service.callbackHistoryAndResetJwtKeys(
            callbackContext,
            allconfigs[0],
            allconfigs
          )
        );
        expect.fail('expected an error');
      } catch (err: any) {
        expect(err.message).toEqual(
          `AuthCallback AuthResult came with error: someError`
        );
      }
    });

    it('should call resetAuthorizationData, reset nonce and authStateService in case of an error', async () => {
      // Arrange
      const callbackContext = {
        authResult: { error: 'someError' },
        isRenewProcess: false,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];
      const resetAuthorizationDataSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);
      const setNonceSpy = vi
        .spyOn(flowsDataService, 'setNonce')
        .mockReturnValue(undefined);
      const updateAndPublishAuthStateSpy = vi
        .spyOn(authStateService, 'updateAndPublishAuthState')
        .mockReturnValue(undefined);

      // Act & Assert
      await expect(
        firstValueFrom(
          service.callbackHistoryAndResetJwtKeys(
            callbackContext,
            allconfigs[0],
            allconfigs
          )
        )
      ).rejects.toThrow('AuthCallback AuthResult came with error: someError');
      expect(resetAuthorizationDataSpy).toHaveBeenCalledTimes(1);
      expect(setNonceSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledWith({
        isAuthenticated: false,
        validationResult: ValidationResult.SecureTokenServerError,
        isRenewProcess: false,
        configId: 'configId1',
      });
    });

    it('should call authStateService.updateAndPublishAuthState with login required if the error is `login_required`', async () => {
      // Arrange
      const callbackContext = {
        authResult: { error: 'login_required' },
        isRenewProcess: false,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];
      const resetAuthorizationDataSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);
      const setNonceSpy = vi
        .spyOn(flowsDataService, 'setNonce')
        .mockReturnValue(undefined);
      const updateAndPublishAuthStateSpy = vi
        .spyOn(authStateService, 'updateAndPublishAuthState')
        .mockReturnValue(undefined);

      // Act & Assert
      await expect(
        firstValueFrom(
          service.callbackHistoryAndResetJwtKeys(
            callbackContext,
            allconfigs[0],
            allconfigs
          )
        )
      ).rejects.toThrow(
        'AuthCallback AuthResult came with error: login_required'
      );
      expect(resetAuthorizationDataSpy).toHaveBeenCalledTimes(1);
      expect(setNonceSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledWith({
        isAuthenticated: false,
        validationResult: ValidationResult.LoginRequired,
        isRenewProcess: false,
        configId: 'configId1',
      });
    });

    it('should store jwtKeys', async () => {
      // Arrange
      const DUMMY_AUTH_RESULT = {
        id_token: 'some-id-token',
      };
      const initialCallbackContext = {
        authResult: DUMMY_AUTH_RESULT,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of(DUMMY_JWT_KEYS)
      );

      // Act
      const callbackContext = await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          initialCallbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(2);
      expect(vi.mocked(storagePersistenceServiceSpy).mock.calls).toEqual([
        ['authnResult', DUMMY_AUTH_RESULT, allconfigs[0]],
        ['jwtKeys', DUMMY_JWT_KEYS, allconfigs[0]],
      ]);

      expect(callbackContext.jwtKeys).toEqual(DUMMY_JWT_KEYS);
    });

    it('should not store jwtKeys on error', async () => {
      // Arrange
      const authResult = {
        id_token: 'some-id-token',
        access_token: 'some-access-token',
      } as AuthResult;
      const initialCallbackContext = {
        authResult,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        throwError(() => new Error('Error'))
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.callbackHistoryAndResetJwtKeys(
            initialCallbackContext,
            allconfigs[0],
            allconfigs
          )
        )
      ).rejects.toThrow(
        'Failed to retrieve signing key with error: Error: Error: Error'
      );
      // storagePersistenceService.write() should not have been called with jwtKeys
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(1);

      // storagePersistenceService.write() should not have been called with jwtKeys
      expect(storagePersistenceServiceSpy).toHaveBeenCalledWith(
        'authnResult',
        authResult,
        allconfigs[0]
      );
    });

    it('should fallback to stored jwtKeys on error', async () => {
      // Arrange
      const authResult = {
        id_token: 'some-id-token',
        access_token: 'some-access-token',
      } as AuthResult;
      const initialCallbackContext = {
        authResult,
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'read')
        .mockReturnValue(undefined);

      storagePersistenceServiceSpy.mockReturnValue(DUMMY_JWT_KEYS);
      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        throwError(() => new Error('Error'))
      );

      // Act
      const callbackContext = await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          initialCallbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(1);
      expect(storagePersistenceServiceSpy).toHaveBeenCalledWith(
        'jwtKeys',
        allconfigs[0]
      );
      expect(callbackContext.jwtKeys).toEqual(DUMMY_JWT_KEYS);
    });

    it('should throw error if no jwtKeys are stored', async () => {
      // Arrange
      const authResult = {
        id_token: 'some-id-token',
        access_token: 'some-access-token',
      } as AuthResult;
      const initialCallbackContext = { authResult } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];

      vi.spyOn(storagePersistenceService, 'read').mockReturnValue(null);
      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        throwError(() => new Error('Error'))
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.callbackHistoryAndResetJwtKeys(
            initialCallbackContext,
            allconfigs[0],
            allconfigs
          )
        )
      ).rejects.toBeTruthy();
    });
  });

  describe('history clean up', () => {
    it('should not reset the browser history if historyCleanupOff is true', async () => {
      // Arrange
      const callbackContext = {
        isRenewProcess: false,
        authResult: { id_token: 'some-id-token' },
      } as CallbackContext;
      const allconfigs = [
        {
          configId: 'configId1',
          historyCleanupOff: true,
        },
      ];
      const windowSpy = vi
        .spyOn(window.history, 'replaceState')
        .mockReturnValue(undefined);

      vi.spyOn(signInKeyDataService, 'getSigningKeys').mockReturnValue(
        of({ keys: [] } as JwtKeys)
      );

      // Act
      await firstValueFrom(
        service.callbackHistoryAndResetJwtKeys(
          callbackContext,
          allconfigs[0],
          allconfigs
        )
      );

      // Assert
      expect(windowSpy).not.toHaveBeenCalled();
    });
  });
});
