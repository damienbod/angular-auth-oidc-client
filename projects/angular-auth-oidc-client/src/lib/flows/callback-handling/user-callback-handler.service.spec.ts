import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { AuthStateService } from '../../auth-state/auth-state.service';
import { LoggerService } from '../../logging/services/logger.service';
import { UserService } from '../../user-data/user.service';
import { StateValidationResult } from '../../validation/state-validation-result';
import { ValidationResult } from '../../validation/validation-result';
import { CallbackContext } from '../callback-context';
import { FlowsDataService } from '../flows-data.service';
import { ResetAuthDataService } from '../reset-auth-data.service';
import { UserCallbackHandlerService } from './user-callback-handler.service';

describe('UserCallbackHandlerService', () => {
  let service: UserCallbackHandlerService;
  let authStateService: AuthStateService;
  let flowsDataService: FlowsDataService;
  let userService: UserService;
  let resetAuthDataService: ResetAuthDataService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        UserCallbackHandlerService,
        mockProvider(LoggerService),
        mockProvider(AuthStateService),
        mockProvider(FlowsDataService),
        mockProvider(UserService),
        mockProvider(ResetAuthDataService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(UserCallbackHandlerService);
    flowsDataService = TestBed.inject(FlowsDataService);
    authStateService = TestBed.inject(AuthStateService);
    userService = TestBed.inject(UserService);
    resetAuthDataService = TestBed.inject(ResetAuthDataService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('callbackUser', () => {
    it('should call flowsDataService.setSessionState with correct params if autoUserInfo is false, isRenewProcess is false and refreshToken is null', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded'
      );
      const callbackContext = {
        code: '',
        refreshToken: '',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: '',
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: false,
        },
      ];
      const spy = vi
        .spyOn(flowsDataService, 'setSessionState')
        .mockReturnValue(undefined);
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('mystate', allConfigs[0]);
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should not set the session state if autoUserInfo is false, isRenewProcess is true and refreshToken is null', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded'
      );
      const callbackContext = {
        code: '',
        refreshToken: '',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: true,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: false,
        },
      ];
      const spy = vi
        .spyOn(flowsDataService, 'setSessionState')
        .mockReturnValue(undefined);
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should not set the session state if autoUserInfo is false, isRenewProcess is false and refreshToken has a value', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded'
      );
      const callbackContext = {
        code: '',
        refreshToken: 'somerefreshtoken',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: false,
        },
      ];
      const spy = vi
        .spyOn(flowsDataService, 'setSessionState')
        .mockReturnValue(undefined);
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should not set the session state if autoUserInfo is false, isRenewProcess is false, refreshToken has a value and id_token is false', async () => {
      // Arrange
      const svr = new StateValidationResult('accesstoken', '', true, '');
      const callbackContext = {
        code: '',
        refreshToken: 'somerefreshtoken',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: false,
        },
      ];
      const spy = vi
        .spyOn(flowsDataService, 'setSessionState')
        .mockReturnValue(undefined);
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should call authStateService.updateAndPublishAuthState with correct params if autoUserInfo is false', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded'
      );
      const callbackContext = {
        code: '',
        refreshToken: 'somerefreshtoken',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: false,
        },
      ];
      const updateAndPublishAuthStateSpy = vi
        .spyOn(authStateService, 'updateAndPublishAuthState')
        .mockReturnValue(undefined);
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledWith({
        isAuthenticated: true,
        validationResult: ValidationResult.NotSet,
        isRenewProcess: false,
        configId: 'configId1',
      });
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should call userService.getAndPersistUserDataInStore with correct params if autoUserInfo is true', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded'
      );
      const callbackContext = {
        code: '',
        refreshToken: 'somerefreshtoken',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: true,
        },
      ];
      const getAndPersistUserDataInStoreSpy = vi
        .spyOn(userService, 'getAndPersistUserDataInStore')
        .mockReturnValue(of({ user: 'some_data' }));
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(getAndPersistUserDataInStoreSpy).toHaveBeenCalledTimes(1);
      expect(getAndPersistUserDataInStoreSpy).toHaveBeenCalledWith(
        allConfigs[0],
        allConfigs,
        false,
        'idtoken',
        'decoded'
      );
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should call authStateService.updateAndPublishAuthState with correct params if autoUserInfo is true', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded',
        ValidationResult.MaxOffsetExpired
      );
      const callbackContext = {
        code: '',
        refreshToken: 'somerefreshtoken',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: true,
        },
      ];

      vi.spyOn(userService, 'getAndPersistUserDataInStore').mockReturnValue(
        of({ user: 'some_data' })
      );
      const updateAndPublishAuthStateSpy = vi
        .spyOn(authStateService, 'updateAndPublishAuthState')
        .mockReturnValue(undefined);
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledTimes(1);
      expect(updateAndPublishAuthStateSpy).toHaveBeenCalledWith({
        isAuthenticated: true,
        validationResult: ValidationResult.MaxOffsetExpired,
        isRenewProcess: false,
        configId: 'configId1',
      });
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should call flowsDataService.setSessionState with correct params if user data is present and NOT refresh token', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded',
        ValidationResult.MaxOffsetExpired
      );
      const callbackContext = {
        code: '',
        refreshToken: '', // something falsy
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: true,
        },
      ];

      vi.spyOn(userService, 'getAndPersistUserDataInStore').mockReturnValue(
        of({ user: 'some_data' })
      );
      const setSessionStateSpy = vi
        .spyOn(flowsDataService, 'setSessionState')
        .mockReturnValue(undefined);
      // Act
      const resultCallbackContext = await firstValueFrom(
        service.callbackUser(callbackContext, allConfigs[0], allConfigs)
      );

      // Assert
      expect(setSessionStateSpy).toHaveBeenCalledTimes(1);
      expect(setSessionStateSpy).toHaveBeenCalledWith('mystate', allConfigs[0]);
      expect(resultCallbackContext).toEqual(callbackContext);
    });

    it('should call authStateService.publishUnauthorizedState with correct params if user info which are coming back are null', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded',
        ValidationResult.MaxOffsetExpired
      );
      const callbackContext = {
        code: '',
        refreshToken: 'somerefreshtoken',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: true,
        },
      ];

      vi.spyOn(userService, 'getAndPersistUserDataInStore').mockReturnValue(
        of(null)
      );
      const updateAndPublishAuthStateSpy = vi
        .spyOn(authStateService, 'updateAndPublishAuthState')
        .mockReturnValue(undefined);

      // Act & Assert
      try {
        await firstValueFrom(
          service.callbackUser(callbackContext, allConfigs[0], allConfigs)
        );
        expect.fail('expected an error');
      } catch (err: any) {
        expect(updateAndPublishAuthStateSpy).toHaveBeenCalledTimes(1);
        expect(updateAndPublishAuthStateSpy).toHaveBeenCalledWith({
          isAuthenticated: false,
          validationResult: ValidationResult.MaxOffsetExpired,
          isRenewProcess: false,
          configId: 'configId1',
        });
        expect(err.message).toEqual(
          'Failed to retrieve user info with error:  Error: Called for userData but they were null'
        );
      }
    });

    it('should call resetAuthDataService.resetAuthorizationData if user info which are coming back are null', async () => {
      // Arrange
      const svr = new StateValidationResult(
        'accesstoken',
        'idtoken',
        true,
        'decoded',
        ValidationResult.MaxOffsetExpired
      );
      const callbackContext = {
        code: '',
        refreshToken: 'somerefreshtoken',
        state: '',
        sessionState: null,
        authResult: { session_state: 'mystate' },
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: svr,
        existingIdToken: null,
      } as CallbackContext;
      const allConfigs = [
        {
          configId: 'configId1',
          autoUserInfo: true,
        },
      ];

      vi.spyOn(userService, 'getAndPersistUserDataInStore').mockReturnValue(
        of(null)
      );
      const resetAuthorizationDataSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);

      // Act & Assert
      try {
        await firstValueFrom(
          service.callbackUser(callbackContext, allConfigs[0], allConfigs)
        );
        expect.fail('expected an error');
      } catch (err: any) {
        expect(resetAuthorizationDataSpy).toHaveBeenCalledTimes(1);
        expect(err.message).toEqual(
          'Failed to retrieve user info with error:  Error: Called for userData but they were null'
        );
      }
    });

    describe('without a validation result', () => {
      function createCallbackContext(): CallbackContext {
        return {
          code: '',
          refreshToken: '',
          state: '',
          sessionState: null,
          authResult: { session_state: 'mystate' },
          isRenewProcess: false,
          jwtKeys: null,
          validationResult: null,
          existingIdToken: null,
        };
      }

      it('should not publish an auth state when autoUserInfo is false', async () => {
        // Arrange
        const callbackContext = createCallbackContext();
        const config = { configId: 'configId1', autoUserInfo: false };
        const updateAndPublishAuthStateSpy = vi.spyOn(
          authStateService,
          'updateAndPublishAuthState'
        );
        const setUserDataToStoreSpy = vi.spyOn(
          userService,
          'setUserDataToStore'
        );
        // Act
        const result = await firstValueFrom(
          service.callbackUser(callbackContext, config, [config])
        );

        // Assert
        expect(result).toBe(callbackContext);
        expect(updateAndPublishAuthStateSpy).not.toHaveBeenCalled();
        expect(setUserDataToStoreSpy).not.toHaveBeenCalled();
      });

      it('should not publish an auth state when autoUserInfo is true and user data is returned', async () => {
        // Arrange
        const callbackContext = createCallbackContext();
        const config = { configId: 'configId1', autoUserInfo: true };

        vi.spyOn(userService, 'getAndPersistUserDataInStore').mockReturnValue(
          of({ user: 'some_data' })
        );
        const updateAndPublishAuthStateSpy = vi.spyOn(
          authStateService,
          'updateAndPublishAuthState'
        );
        // Act
        const result = await firstValueFrom(
          service.callbackUser(callbackContext, config, [config])
        );

        // Assert
        expect(result).toBe(callbackContext);
        expect(updateAndPublishAuthStateSpy).not.toHaveBeenCalled();
      });

      it('should not publish an unauthenticated state but still errors when no user data is returned', async () => {
        // Arrange
        const callbackContext = createCallbackContext();
        const config = { configId: 'configId1', autoUserInfo: true };

        vi.spyOn(userService, 'getAndPersistUserDataInStore').mockReturnValue(
          of(null)
        );
        const updateAndPublishAuthStateSpy = vi.spyOn(
          authStateService,
          'updateAndPublishAuthState'
        );
        // Act
        const result = firstValueFrom(
          service.callbackUser(callbackContext, config, [config])
        );

        // Assert
        await expect(result).rejects.toThrow(
          'Failed to retrieve user info with error:  Error: Called for userData but they were null'
        );
        expect(updateAndPublishAuthStateSpy).not.toHaveBeenCalled();
      });
    });
  });
});
