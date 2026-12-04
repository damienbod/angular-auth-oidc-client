import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, NEVER, of, throwError, TimeoutError } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { AuthStateService } from '../auth-state/auth-state.service';
import { CallbackContext } from '../flows/callback-context';
import { FlowsService } from '../flows/flows.service';
import { ResetAuthDataService } from '../flows/reset-auth-data.service';
import { LoggerService } from '../logging/services/logger.service';
import { ValidationResult } from '../validation/validation-result';
import { IntervalService } from './interval.service';
import { RefreshSessionRefreshTokenService } from './refresh-session-refresh-token.service';

describe('RefreshSessionRefreshTokenService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ advanceTimeDelta: 1, shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  let refreshSessionRefreshTokenService: RefreshSessionRefreshTokenService;
  let intervalService: IntervalService;
  let resetAuthDataService: ResetAuthDataService;
  let flowsService: FlowsService;
  let authStateService: AuthStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        RefreshSessionRefreshTokenService,
        mockProvider(LoggerService),
        mockProvider(FlowsService),
        mockProvider(ResetAuthDataService),
        mockProvider(IntervalService),
        mockProvider(AuthStateService),
      ],
    });
  });

  beforeEach(() => {
    flowsService = TestBed.inject(FlowsService);
    refreshSessionRefreshTokenService = TestBed.inject(
      RefreshSessionRefreshTokenService
    );
    intervalService = TestBed.inject(IntervalService);
    resetAuthDataService = TestBed.inject(ResetAuthDataService);
    authStateService = TestBed.inject(AuthStateService);
  });

  afterEach(() => {
    // cleanup the navigator.locks shadow defined by the lock tests
    delete (navigator as any).locks;
  });

  it('should create', () => {
    // Assert
    expect(refreshSessionRefreshTokenService).toBeTruthy();
  });

  describe('refreshSessionWithRefreshTokens', () => {
    it('should call flowsService.processRefreshToken()', async () => {
      // Arrange
      const spy = vi
        .spyOn(flowsService, 'processRefreshToken')
        .mockReturnValue(of({} as CallbackContext));

      // Act
      await firstValueFrom(
        refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
          { configId: 'configId1' },
          [{ configId: 'configId1' }]
        )
      );

      // Assert
      expect(spy).toHaveBeenCalled();
    });

    it('should reset authorization data in case of error', async () => {
      // Arrange
      vi.spyOn(flowsService, 'processRefreshToken').mockReturnValue(
        throwError(() => new Error('error'))
      );
      const resetSilentRenewRunningSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);

      // Act & Assert
      await expect(
        firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1' },
            [{ configId: 'configId1' }]
          )
        )
      ).rejects.toThrow('error');
      expect(resetSilentRenewRunningSpy).toHaveBeenCalled();
    });

    it('should preserve authorization data and the original error for network failures', async () => {
      // Arrange
      const networkError = new HttpErrorResponse({
        error: new ProgressEvent('error'),
        status: 0,
        statusText: 'Unknown Error',
      });

      vi.spyOn(flowsService, 'processRefreshToken').mockReturnValue(
        throwError(() => networkError)
      );
      const resetAuthorizationDataSpy = vi.spyOn(
        resetAuthDataService,
        'resetAuthorizationData'
      );
      const stopPeriodicTokenCheckSpy = vi.spyOn(
        intervalService,
        'stopPeriodicTokenCheck'
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1' },
            [{ configId: 'configId1' }]
          )
        )
      ).rejects.toBe(networkError);

      // Assert
      expect(resetAuthorizationDataSpy).not.toHaveBeenCalled();
      expect(stopPeriodicTokenCheckSpy).not.toHaveBeenCalled();
    });

    it('should time out refreshes without clearing authorization data', async () => {
      // Arrange
      vi.spyOn(flowsService, 'processRefreshToken').mockReturnValue(NEVER);
      const resetAuthorizationDataSpy = vi.spyOn(
        resetAuthDataService,
        'resetAuthorizationData'
      );
      const stopPeriodicTokenCheckSpy = vi.spyOn(
        intervalService,
        'stopPeriodicTokenCheck'
      );
      // Act
      const result = firstValueFrom(
        refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
          {
            configId: 'configId1',
            silentRenewTimeoutInSeconds: 0.01,
          },
          [{ configId: 'configId1' }]
        )
      );

      result.catch(() => undefined);
      await vi.advanceTimersByTimeAsync(10);

      // Assert
      await expect(result).rejects.toBeInstanceOf(TimeoutError);
      expect(resetAuthorizationDataSpy).not.toHaveBeenCalled();
      expect(stopPeriodicTokenCheckSpy).not.toHaveBeenCalled();
    });

    it('should stop the periodic token check in case of error', async () => {
      // Arrange
      vi.spyOn(flowsService, 'processRefreshToken').mockReturnValue(
        throwError(() => new Error('error'))
      );
      const stopPeriodicallyTokenCheckSpy = vi
        .spyOn(intervalService, 'stopPeriodicTokenCheck')
        .mockReturnValue(undefined);

      // Act & Assert
      refreshSessionRefreshTokenService
        .refreshSessionWithRefreshTokens({ configId: 'configId1' }, [
          { configId: 'configId1' },
        ])
        .subscribe({
          error: (err) => {
            expect(err).toBeTruthy();
          },
        });
      await vi.advanceTimersByTimeAsync(0);
      expect(stopPeriodicallyTokenCheckSpy).toHaveBeenCalled();
    });

    describe('cross-tab refresh token lock', () => {
      it('should not request a lock when useRefreshTokenLock is disabled', async () => {
        // Arrange
        const requestSpy = vi
          .fn()
          .mockName('request')
          .mockImplementation((_name: string, cb: () => Promise<unknown>) =>
            cb()
          );

        Object.defineProperty(navigator, 'locks', {
          value: { request: requestSpy },
          configurable: true,
        });
        const processSpy = vi
          .spyOn(flowsService, 'processRefreshToken')
          .mockReturnValue(of({} as CallbackContext));

        // Act
        await firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1', useRefreshTokenLock: false },
            [{ configId: 'configId1' }]
          )
        );

        // Assert
        expect(requestSpy).not.toHaveBeenCalled();
        expect(processSpy).toHaveBeenCalled();
      });

      it('should reuse the stored tokens and skips processRefreshToken when another tab already refreshed', async () => {
        // Arrange
        Object.defineProperty(navigator, 'locks', {
          value: {
            request: (_name: string, cb: () => Promise<unknown>) => cb(),
          },
          configurable: true,
        });
        vi.spyOn(authStateService, 'getAccessToken')
          .mockReturnValueOnce('old-access-token')
          .mockReturnValueOnce('new-access-token');
        vi.spyOn(authStateService, 'areAuthStorageTokensValid').mockReturnValue(
          true
        );
        vi.spyOn(authStateService, 'getRefreshToken').mockReturnValue(
          'new-refresh-token'
        );
        vi.spyOn(authStateService, 'getIdToken').mockReturnValue(
          'new-id-token'
        );
        vi.spyOn(authStateService, 'getAuthenticationResult').mockReturnValue({
          access_token: 'new-access-token',
        });
        const setAuthenticatedSpy = vi
          .spyOn(authStateService, 'setAuthenticatedAndFireEvent')
          .mockReturnValue(undefined);
        const updateAuthStateSpy = vi
          .spyOn(authStateService, 'updateAndPublishAuthState')
          .mockReturnValue(undefined);
        const processSpy = vi
          .spyOn(flowsService, 'processRefreshToken')
          .mockReturnValue(undefined as any);
        // Act
        const callbackContext = await firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1', useRefreshTokenLock: true },
            [{ configId: 'configId1' }]
          )
        );

        // Assert
        expect(processSpy).not.toHaveBeenCalled();
        expect(callbackContext.refreshToken).toBe('new-refresh-token');
        expect(callbackContext.existingIdToken).toBe('new-id-token');
        expect(callbackContext.authResult).toEqual({
          access_token: 'new-access-token',
        });
        expect(setAuthenticatedSpy).toHaveBeenCalledTimes(1);
        expect(setAuthenticatedSpy).toHaveBeenCalledWith([
          { configId: 'configId1' },
        ]);
        expect(updateAuthStateSpy).toHaveBeenCalledTimes(1);
        expect(updateAuthStateSpy).toHaveBeenCalledWith({
          isAuthenticated: true,
          validationResult: ValidationResult.Ok,
          isRenewProcess: true,
          configId: 'configId1',
        });
      });

      it('should reuse the stored tokens when no access token existed before the lock', async () => {
        // Arrange
        Object.defineProperty(navigator, 'locks', {
          value: {
            request: (_name: string, cb: () => Promise<unknown>) => cb(),
          },
          configurable: true,
        });
        vi.spyOn(authStateService, 'getAccessToken')
          .mockReturnValueOnce('')
          .mockReturnValueOnce('new-access-token');
        vi.spyOn(authStateService, 'areAuthStorageTokensValid').mockReturnValue(
          true
        );
        vi.spyOn(authStateService, 'getRefreshToken').mockReturnValue(
          'stored-refresh-token'
        );
        const processSpy = vi
          .spyOn(flowsService, 'processRefreshToken')
          .mockReturnValue(undefined as any);
        // Act
        const callbackContext = await firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1', useRefreshTokenLock: true },
            [{ configId: 'configId1' }]
          )
        );

        // Assert
        expect(processSpy).not.toHaveBeenCalled();
        expect(callbackContext.refreshToken).toBe('stored-refresh-token');
      });

      it('should still refresh inside the lock when no other tab refreshed while waiting', async () => {
        // Arrange
        Object.defineProperty(navigator, 'locks', {
          value: {
            request: (_name: string, cb: () => Promise<unknown>) => cb(),
          },
          configurable: true,
        });
        vi.spyOn(authStateService, 'getAccessToken').mockReturnValue(
          'same-access-token'
        );
        const processSpy = vi
          .spyOn(flowsService, 'processRefreshToken')
          .mockReturnValue(of({} as CallbackContext));

        // Act
        await firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1', useRefreshTokenLock: true },
            [{ configId: 'configId1' }]
          )
        );

        // Assert
        expect(processSpy).toHaveBeenCalled();
      });

      it('should still refresh inside the lock when another tab refreshed but the stored tokens are no longer valid', async () => {
        // Arrange
        Object.defineProperty(navigator, 'locks', {
          value: {
            request: (_name: string, cb: () => Promise<unknown>) => cb(),
          },
          configurable: true,
        });
        vi.spyOn(authStateService, 'getAccessToken')
          .mockReturnValueOnce('old-access-token')
          .mockReturnValueOnce('new-access-token');
        vi.spyOn(authStateService, 'areAuthStorageTokensValid').mockReturnValue(
          false
        );
        const processSpy = vi
          .spyOn(flowsService, 'processRefreshToken')
          .mockReturnValue(of({} as CallbackContext));

        // Act
        await firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1', useRefreshTokenLock: true },
            [{ configId: 'configId1' }]
          )
        );

        // Assert
        expect(processSpy).toHaveBeenCalled();
      });

      it('should request the lock with a per-config name when useRefreshTokenLock is enabled', async () => {
        // Arrange
        const requestSpy = vi
          .fn()
          .mockName('request')
          .mockImplementation((_name: string, cb: () => Promise<unknown>) =>
            cb()
          );

        Object.defineProperty(navigator, 'locks', {
          value: { request: requestSpy },
          configurable: true,
        });
        const processSpy = vi
          .spyOn(flowsService, 'processRefreshToken')
          .mockReturnValue(of({} as CallbackContext));

        // Act
        await firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1', useRefreshTokenLock: true },
            [{ configId: 'configId1' }]
          )
        );

        // Assert
        expect(requestSpy).toHaveBeenCalledTimes(1);

        expect(requestSpy).toHaveBeenCalledWith(
          'angular-auth-oidc-client-refresh-token-configId1',
          expect.any(Function)
        );
        expect(processSpy).toHaveBeenCalled();
      });

      it('should still refresh when useRefreshTokenLock is enabled but the Web Locks API is unavailable', async () => {
        // Arrange
        Object.defineProperty(navigator, 'locks', {
          value: undefined,
          configurable: true,
        });
        const processSpy = vi
          .spyOn(flowsService, 'processRefreshToken')
          .mockReturnValue(of({} as CallbackContext));

        // Act
        await firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            { configId: 'configId1', useRefreshTokenLock: true },
            [{ configId: 'configId1' }]
          )
        );

        // Assert
        expect(processSpy).toHaveBeenCalled();
      });

      it('should reset authorization data in case of error inside the lock', async () => {
        // Arrange
        Object.defineProperty(navigator, 'locks', {
          value: {
            request: (_name: string, cb: () => Promise<unknown>) => cb(),
          },
          configurable: true,
        });
        vi.spyOn(flowsService, 'processRefreshToken').mockReturnValue(
          throwError(() => new Error('error'))
        );
        const resetAuthorizationDataSpy = vi
          .spyOn(resetAuthDataService, 'resetAuthorizationData')
          .mockReturnValue(undefined);

        // Act & Assert
        await expect(
          firstValueFrom(
            refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
              { configId: 'configId1', useRefreshTokenLock: true },
              [{ configId: 'configId1' }]
            )
          )
        ).rejects.toThrow();

        // Assert
        expect(resetAuthorizationDataSpy).toHaveBeenCalled();
      });

      it('should preserve authorization data when the refresh exceeds silentRenewTimeoutInSeconds inside the lock', async () => {
        // Arrange
        Object.defineProperty(navigator, 'locks', {
          value: {
            request: (_name: string, cb: () => Promise<unknown>) => cb(),
          },
          configurable: true,
        });
        vi.spyOn(flowsService, 'processRefreshToken').mockReturnValue(NEVER);
        const resetAuthorizationDataSpy = vi
          .spyOn(resetAuthDataService, 'resetAuthorizationData')
          .mockReturnValue(undefined);
        // Act
        const result = firstValueFrom(
          refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
            {
              configId: 'configId1',
              useRefreshTokenLock: true,
              silentRenewTimeoutInSeconds: 0.01,
            },
            [{ configId: 'configId1' }]
          )
        );

        result.catch(() => undefined);
        await vi.advanceTimersByTimeAsync(10);

        // Assert
        await expect(result).rejects.toBeInstanceOf(TimeoutError);

        expect(resetAuthorizationDataSpy).not.toHaveBeenCalled();
      });
    });
  });

  describe('usesRefreshTokenLock', () => {
    it('should return true when useRefreshTokenLock is enabled and the Web Locks API is available', () => {
      // Arrange
      Object.defineProperty(navigator, 'locks', {
        value: { request: vi.fn() },
        configurable: true,
      });

      // Act
      const result = refreshSessionRefreshTokenService.usesRefreshTokenLock({
        configId: 'configId1',
        useRefreshTokenLock: true,
      });

      // Assert
      expect(result).toBe(true);
    });

    it('should return false when useRefreshTokenLock is disabled', () => {
      // Arrange
      Object.defineProperty(navigator, 'locks', {
        value: { request: vi.fn() },
        configurable: true,
      });

      // Act
      const result = refreshSessionRefreshTokenService.usesRefreshTokenLock({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when the Web Locks API is unavailable', () => {
      // Arrange
      Object.defineProperty(navigator, 'locks', {
        value: undefined,
        configurable: true,
      });

      // Act
      const result = refreshSessionRefreshTokenService.usesRefreshTokenLock({
        configId: 'configId1',
        useRefreshTokenLock: true,
      });

      // Assert
      expect(result).toBe(false);
    });
  });
});
