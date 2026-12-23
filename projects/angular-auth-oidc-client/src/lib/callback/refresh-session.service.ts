import { inject, Injectable } from '@angular/core';
import {
  defer,
  forkJoin,
  Observable,
  of,
  throwError,
  TimeoutError,
  timer,
} from 'rxjs';
import {
  catchError,
  filter,
  finalize,
  map,
  mergeMap,
  retryWhen,
  switchMap,
  take,
  timeout,
} from 'rxjs/operators';
import { AuthStateService } from '../auth-state/auth-state.service';
import { AuthWellKnownService } from '../config/auth-well-known/auth-well-known.service';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { CallbackContext } from '../flows/callback-context';
import { FlowsDataService } from '../flows/flows-data.service';
import { RefreshSessionIframeService } from '../iframe/refresh-session-iframe.service';
import { SilentRenewService } from '../iframe/silent-renew.service';
import { LoggerService } from '../logging/services/logger.service';
import { LoginResponse } from '../login/login-response';
import { EventTypes } from '../public-events/event-types';
import { PublicEventsService } from '../public-events/public-events.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { UserService } from '../user-data/user.service';
import { FlowHelper } from '../utils/flowHelper/flow-helper.service';
import { RefreshSessionRefreshTokenService } from './refresh-session-refresh-token.service';

export const MAX_RETRY_ATTEMPTS = 3;

@Injectable({ providedIn: 'root' })
export class RefreshSessionService {
  private readonly flowHelper = inject(FlowHelper);
  private readonly flowsDataService = inject(FlowsDataService);
  private readonly loggerService = inject(LoggerService);
  private readonly silentRenewService = inject(SilentRenewService);
  private readonly authStateService = inject(AuthStateService);
  private readonly authWellKnownService = inject(AuthWellKnownService);
  private readonly refreshSessionIframeService = inject(
    RefreshSessionIframeService
  );
  private readonly storagePersistenceService = inject(
    StoragePersistenceService
  );
  private readonly refreshSessionRefreshTokenService = inject(
    RefreshSessionRefreshTokenService
  );
  private readonly publicEventsService = inject(PublicEventsService);
  private readonly userService = inject(UserService);

  userForceRefreshSession(
    config: OpenIdConfiguration | null,
    allConfigs: OpenIdConfiguration[],
    extraCustomParams?: { [key: string]: string | number | boolean }
  ): Observable<LoginResponse> {
    if (!config) {
      return throwError(
        () =>
          new Error(
            'Please provide a configuration before setting up the module'
          )
      );
    }

    this.persistCustomParams(extraCustomParams, config);

    return this.forceRefreshSession(config, allConfigs, extraCustomParams).pipe(
      finalize(() => this.flowsDataService.resetSilentRenewRunning(config))
    );
  }

  forceRefreshSession(
    config: OpenIdConfiguration,
    allConfigs: OpenIdConfiguration[],
    extraCustomParams?: { [key: string]: string | number | boolean }
  ): Observable<LoginResponse> {
    const { customParamsRefreshTokenRequest, configId } = config;
    const mergedParams = {
      ...customParamsRefreshTokenRequest,
      ...extraCustomParams,
    };

    if (this.flowHelper.isCurrentFlowCodeFlowWithRefreshTokens(config)) {
      // With the lock the running flag in the storage may have been set by
      // another tab, whose events never reach this tab. The lock serialises
      // the refreshes instead, and reuses the tokens of a refresh in another tab.
      const usesRefreshTokenLock =
        this.refreshSessionRefreshTokenService.usesRefreshTokenLock(config);
      const waitForRunningRenew$ = usesRefreshTokenLock
        ? of(false)
        : this.waitForRunningRefreshSessionIfRequired(config);

      return waitForRunningRenew$.pipe(
        switchMap((shouldWaitForRunningRenew) => {
          if (shouldWaitForRunningRenew) {
            return of(null);
          }

          return this.startRefreshSession(
            config,
            allConfigs,
            mergedParams,
            usesRefreshTokenLock
          );
        }),
        map((refreshSessionResult) => {
          const isAuthenticated =
            this.authStateService.areAuthStorageTokensValid(config);

          if (isAuthenticated) {
            const authResult =
              refreshSessionResult && typeof refreshSessionResult !== 'boolean'
                ? refreshSessionResult.authResult
                : null;

            return {
              idToken:
                authResult?.id_token ??
                this.authStateService.getIdToken(config),
              accessToken:
                authResult?.access_token ??
                this.authStateService.getAccessToken(config),
              userData: this.userService.getUserDataFromStore(config),
              isAuthenticated,
              configId,
            } as LoginResponse;
          }

          return {
            isAuthenticated: false,
            errorMessage: '',
            userData: null,
            idToken: '',
            accessToken: '',
            configId,
          };
        }),
        timeout((config.silentRenewTimeoutInSeconds ?? 20) * 1000)
      );
    }

    const { silentRenewTimeoutInSeconds } = config;
    const timeOutTime = (silentRenewTimeoutInSeconds ?? 0) * 1000;

    return forkJoin([
      this.startRefreshSession(config, allConfigs, extraCustomParams),
      this.silentRenewService.refreshSessionWithIFrameCompleted$.pipe(
        filter((result) => result?.configId === config.configId),
        take(1)
      ),
    ]).pipe(
      timeout(timeOutTime),
      retryWhen((errors) => {
        return errors.pipe(
          mergeMap((error, index) => {
            const scalingDuration = 1000;
            const currentAttempt = index + 1;

            if (
              !(error instanceof TimeoutError) ||
              currentAttempt > MAX_RETRY_ATTEMPTS
            ) {
              return throwError(() => new Error(error));
            }

            this.loggerService.logDebug(
              config,
              `forceRefreshSession timeout. Attempt #${currentAttempt}`
            );

            this.flowsDataService.resetSilentRenewRunning(config);

            return timer(currentAttempt * scalingDuration);
          })
        );
      }),
      map(([_, refreshCompleted]) => {
        const isAuthenticated =
          this.authStateService.areAuthStorageTokensValid(config);

        if (isAuthenticated) {
          const authResult = refreshCompleted.success
            ? refreshCompleted.authResult
            : null;

          return {
            idToken: authResult?.id_token ?? '',
            accessToken: authResult?.access_token ?? '',
            userData: this.userService.getUserDataFromStore(config),
            isAuthenticated,
            configId,
          };
        }

        const errorDescription = refreshCompleted.success
          ? undefined
          : refreshCompleted.errorDescription;

        return {
          isAuthenticated: false,
          errorMessage: refreshCompleted.success
            ? ''
            : (refreshCompleted.errorMessage ?? ''),
          // left off the response when the provider did not send a description
          ...(errorDescription === undefined ? {} : { errorDescription }),
          userData: null,
          idToken: '',
          accessToken: '',
          configId,
        };
      })
    );
  }

  private persistCustomParams(
    extraCustomParams: { [key: string]: string | number | boolean } | undefined,
    config: OpenIdConfiguration
  ): void {
    const { useRefreshToken } = config;

    if (extraCustomParams) {
      if (useRefreshToken) {
        this.storagePersistenceService.write(
          'storageCustomParamsRefresh',
          extraCustomParams,
          config
        );
      } else {
        this.storagePersistenceService.write(
          'storageCustomParamsAuthRequest',
          extraCustomParams,
          config
        );
      }
    }
  }

  private startRefreshSession(
    config: OpenIdConfiguration,
    allConfigs: OpenIdConfiguration[],
    extraCustomParams?: { [key: string]: string | number | boolean },
    ignoreRunningSilentRenew = false
  ): Observable<boolean | CallbackContext | null> {
    // Deferred, so that a retry checks and sets the running flag again
    return defer(() => {
      const isSilentRenewRunning =
        this.flowsDataService.isSilentRenewRunning(config);

      this.loggerService.logDebug(
        config,
        `Checking: silentRenewRunning: ${isSilentRenewRunning}`
      );
      const shouldBeExecuted =
        ignoreRunningSilentRenew || !isSilentRenewRunning;

      if (!shouldBeExecuted) {
        return of(null);
      }

      this.flowsDataService.setSilentRenewRunning(config);
      this.publicEventsService.fireEvent(EventTypes.SilentRenewStarted);

      return this.authWellKnownService
        .queryAndStoreAuthWellKnownEndPoints(config)
        .pipe(
          switchMap(() => {
            if (
              this.flowHelper.isCurrentFlowCodeFlowWithRefreshTokens(config)
            ) {
              // Refresh Session using Refresh tokens
              return this.refreshSessionRefreshTokenService.refreshSessionWithRefreshTokens(
                config,
                allConfigs,
                extraCustomParams
              );
            }

            return this.refreshSessionIframeService.refreshSessionWithIframe(
              config,
              allConfigs,
              extraCustomParams
            );
          }),
          catchError((error) => {
            this.publicEventsService.fireEvent(
              EventTypes.SilentRenewFailed,
              error
            );
            this.flowsDataService.resetSilentRenewRunning(config);

            return throwError(() => error);
          })
        );
    });
  }

  private waitForRunningRefreshSessionIfRequired(
    config: OpenIdConfiguration
  ): Observable<boolean> {
    const isSilentRenewRunning =
      this.flowsDataService.isSilentRenewRunning(config);

    if (!isSilentRenewRunning) {
      return of(false);
    }

    const timeOutTime = (config.silentRenewTimeoutInSeconds ?? 20) * 1000;

    return this.publicEventsService.registerForEvents().pipe(
      filter((notification) => {
        if (notification.type === EventTypes.SilentRenewFailed) {
          return true;
        }

        if (notification.type !== EventTypes.NewAuthenticationResult) {
          return false;
        }

        const authStateResult = notification.value as
          | {
              isRenewProcess: boolean;
              configId?: string;
            }
          | undefined;

        return (
          !!authStateResult &&
          authStateResult.isRenewProcess === true &&
          authStateResult.configId === config.configId
        );
      }),
      take(1),
      switchMap((notification) => {
        if (notification.type === EventTypes.SilentRenewFailed) {
          const error = notification.value;

          return throwError(() =>
            error instanceof Error
              ? error
              : new Error(String(error ?? 'Silent renew failed'))
          );
        }

        return of(true);
      }),
      timeout(timeOutTime),
      catchError((error) => {
        if (error instanceof TimeoutError) {
          return throwError(
            () =>
              new Error(
                `Timed out waiting for the running refresh session for config '${
                  config.configId ?? ''
                }'`
              )
          );
        }

        return throwError(() => error);
      })
    );
  }
}
