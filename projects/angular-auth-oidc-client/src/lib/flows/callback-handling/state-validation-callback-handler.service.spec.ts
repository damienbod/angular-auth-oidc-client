import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { AuthStateService } from '../../auth-state/auth-state.service';
import { LoggerService } from '../../logging/services/logger.service';
import { StateValidationResult } from '../../validation/state-validation-result';
import { StateValidationService } from '../../validation/state-validation.service';
import { ValidationResult } from '../../validation/validation-result';
import { CallbackContext } from '../callback-context';
import { ResetAuthDataService } from '../reset-auth-data.service';
import { StateValidationCallbackHandlerService } from './state-validation-callback-handler.service';

describe('StateValidationCallbackHandlerService', () => {
  let service: StateValidationCallbackHandlerService;
  let stateValidationService: StateValidationService;
  let loggerService: LoggerService;
  let authStateService: AuthStateService;
  let resetAuthDataService: ResetAuthDataService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        StateValidationCallbackHandlerService,
        mockProvider(LoggerService),
        mockProvider(StateValidationService),
        mockProvider(AuthStateService),
        mockProvider(ResetAuthDataService),
        {
          provide: DOCUMENT,
          useValue: {
            location: {
              get hash(): string {
                return '&anyFakeHash';
              },
              set hash(_value) {
                // ...
              },
            },
          },
        },
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(StateValidationCallbackHandlerService);
    stateValidationService = TestBed.inject(StateValidationService);
    loggerService = TestBed.inject(LoggerService);
    authStateService = TestBed.inject(AuthStateService);
    resetAuthDataService = TestBed.inject(ResetAuthDataService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('callbackStateValidation', () => {
    it('should return callbackContext with validationResult if validationResult is valid', async () => {
      // Arrange
      vi.spyOn(
        stateValidationService,
        'getValidatedStateResult'
      ).mockReturnValue(
        of({
          idToken: 'idTokenJustForTesting',
          authResponseIsValid: true,
        } as StateValidationResult)
      );
      const allConfigs = [{ configId: 'configId1' }];
      // Act
      const newCallbackContext = await firstValueFrom(
        service.callbackStateValidation(
          {} as CallbackContext,
          allConfigs[0],
          allConfigs
        )
      );

      // Assert
      expect(newCallbackContext).toEqual({
        validationResult: {
          idToken: 'idTokenJustForTesting',
          authResponseIsValid: true,
        },
      } as CallbackContext);
    });

    it('should log error in case of an error', async () => {
      // Arrange
      vi.spyOn(
        stateValidationService,
        'getValidatedStateResult'
      ).mockReturnValue(
        of({
          authResponseIsValid: false,
        } as StateValidationResult)
      );

      const loggerSpy = vi
        .spyOn(loggerService, 'logWarning')
        .mockReturnValue(undefined);
      const allConfigs = [{ configId: 'configId1' }];

      // Act & Assert
      await expect(
        firstValueFrom(
          service.callbackStateValidation(
            {} as CallbackContext,
            allConfigs[0],
            allConfigs
          )
        )
      ).rejects.toThrow(
        'authorizedCallback, token(s) validation failed, resetting. Hash: &anyFakeHash'
      );
      expect(loggerSpy).toHaveBeenCalledTimes(1);
      expect(loggerSpy).toHaveBeenCalledWith(
        allConfigs[0],
        'authorizedCallback, token(s) validation failed, resetting. Hash: &anyFakeHash'
      );
    });

    it('should call resetAuthDataService.resetAuthorizationData and authStateService.updateAndPublishAuthState in case of an error', async () => {
      // Arrange
      vi.spyOn(
        stateValidationService,
        'getValidatedStateResult'
      ).mockReturnValue(
        of({
          authResponseIsValid: false,
          state: ValidationResult.LoginRequired,
        } as StateValidationResult)
      );

      const resetAuthorizationDataSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);
      const updateAndPublishAuthStateSpy = vi
        .spyOn(authStateService, 'updateAndPublishAuthState')
        .mockReturnValue(undefined);
      const allConfigs = [{ configId: 'configId1' }];

      // Act & Assert
      await expect(
        firstValueFrom(
          service.callbackStateValidation(
            { isRenewProcess: true } as CallbackContext,
            allConfigs[0],
            allConfigs
          )
        )
      ).rejects.toThrow(
        'authorizedCallback, token(s) validation failed, resetting. Hash: &anyFakeHash'
      );
      expect(resetAuthorizationDataSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledWith({
        isAuthenticated: false,
        validationResult: ValidationResult.LoginRequired,
        isRenewProcess: true,
        configId: 'configId1',
      });
    });
  });
});
