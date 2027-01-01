import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { mockProvider } from '../../test/auto-mock';
import { AuthStateService } from '../auth-state/auth-state.service';
import { DPoPService } from '../dpop/dpop.service';
import { LoggerService } from '../logging/services/logger.service';
import { UserService } from '../user-data/user.service';
import { FlowsDataService } from './flows-data.service';
import { ResetAuthDataService } from './reset-auth-data.service';

describe('ResetAuthDataService', () => {
  let service: ResetAuthDataService;
  let userService: UserService;
  let flowsDataService: FlowsDataService;
  let authStateService: AuthStateService;
  let dpopService: DPoPService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ResetAuthDataService,
        mockProvider(AuthStateService),
        mockProvider(FlowsDataService),
        mockProvider(UserService),
        mockProvider(LoggerService),
        mockProvider(DPoPService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(ResetAuthDataService);
    userService = TestBed.inject(UserService);
    flowsDataService = TestBed.inject(FlowsDataService);
    authStateService = TestBed.inject(AuthStateService);
    dpopService = TestBed.inject(DPoPService);
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  describe('resetAuthorizationData', () => {
    it('should do nothing if no current configuration is provided', () => {
      // arrange
      const resetUserDataInStoreSpy = vi
        .spyOn(userService, 'resetUserDataInStore')
        .mockReturnValue(undefined);
      const resetStorageFlowDataSpy = vi
        .spyOn(flowsDataService, 'resetStorageFlowData')
        .mockReturnValue(undefined);
      const setUnauthenticatedAndFireEventSpy = vi
        .spyOn(authStateService, 'setUnauthenticatedAndFireEvent')
        .mockReturnValue(undefined);

      // act
      service.resetAuthorizationData(null, [{ configId: 'configId1' }]);

      // assert
      expect(resetUserDataInStoreSpy).not.toHaveBeenCalled();
      expect(resetStorageFlowDataSpy).not.toHaveBeenCalled();
      expect(setUnauthenticatedAndFireEventSpy).not.toHaveBeenCalled();
    });

    it('should call resetUserDataInStore when autoUserInfo is true', () => {
      const resetUserDataInStoreSpy = vi
        .spyOn(userService, 'resetUserDataInStore')
        .mockReturnValue(undefined);
      const allConfigs = [
        {
          configId: 'configId1',
        },
      ];

      service.resetAuthorizationData(allConfigs[0], allConfigs);
      expect(resetUserDataInStoreSpy).toHaveBeenCalled();
    });

    it('should call correct methods', () => {
      const resetStorageFlowDataSpy = vi
        .spyOn(flowsDataService, 'resetStorageFlowData')
        .mockReturnValue(undefined);
      const setUnauthorizedAndFireEventSpy = vi
        .spyOn(authStateService, 'setUnauthenticatedAndFireEvent')
        .mockReturnValue(undefined);
      const allConfigs = [
        {
          configId: 'configId1',
        },
      ];

      service.resetAuthorizationData(allConfigs[0], allConfigs);

      expect(resetStorageFlowDataSpy).toHaveBeenCalled();
      expect(setUnauthorizedAndFireEventSpy).toHaveBeenCalled();
    });

    it('should delete the DPoP key, the tokens bound to it are gone', () => {
      // Arrange
      const deleteKeySpy = vi.spyOn(dpopService, 'deleteKey');
      const allConfigs = [{ configId: 'configId1' }];

      // Act
      service.resetAuthorizationData(allConfigs[0], allConfigs);

      // Assert
      expect(deleteKeySpy).toHaveBeenCalledExactlyOnceWith(allConfigs[0]);
    });
  });
});
