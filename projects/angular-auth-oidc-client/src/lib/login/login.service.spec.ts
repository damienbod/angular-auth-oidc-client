import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { LoginResponse } from './login-response';
import { LoginService } from './login.service';
import { ParLoginService } from './par/par-login.service';
import { PopUpLoginService } from './popup/popup-login.service';
import { PopUpService } from './popup/popup.service';
import { StandardLoginService } from './standard/standard-login.service';

describe('LoginService', () => {
  let service: LoginService;
  let parLoginService: ParLoginService;
  let popUpLoginService: PopUpLoginService;
  let standardLoginService: StandardLoginService;
  let storagePersistenceService: StoragePersistenceService;
  let popUpService: PopUpService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      providers: [
        LoginService,
        mockProvider(ParLoginService),
        mockProvider(PopUpLoginService),
        mockProvider(StandardLoginService),
        mockProvider(StoragePersistenceService),
        mockProvider(PopUpService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(LoginService);
    parLoginService = TestBed.inject(ParLoginService);
    popUpLoginService = TestBed.inject(PopUpLoginService);
    standardLoginService = TestBed.inject(StandardLoginService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    popUpService = TestBed.inject(PopUpService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('login', () => {
    it('should call parLoginService loginPar if usePushedAuthorisationRequests is true', () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: true };
      const loginParSpy = vi
        .spyOn(parLoginService, 'loginPar')
        .mockReturnValue(undefined);
      const standardLoginSpy = vi
        .spyOn(standardLoginService, 'loginStandard')
        .mockReturnValue(undefined);

      // Act
      service.login(config);

      // Assert
      expect(loginParSpy).toHaveBeenCalledTimes(1);
      expect(standardLoginSpy).not.toHaveBeenCalled();
    });

    it('should call standardLoginService loginStandard if usePushedAuthorisationRequests is false', () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: false };
      const loginParSpy = vi
        .spyOn(parLoginService, 'loginPar')
        .mockReturnValue(undefined);
      const standardLoginSpy = vi
        .spyOn(standardLoginService, 'loginStandard')
        .mockReturnValue(undefined);

      // Act
      service.login(config);

      // Assert
      expect(loginParSpy).not.toHaveBeenCalled();
      expect(standardLoginSpy).toHaveBeenCalledTimes(1);
    });

    it('should store the customParams to the storage if customParams are given', () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: false };
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);
      const authOptions = { customParams: { custom: 'params' } };

      // Act
      service.login(config, authOptions);

      // Assert
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(1);

      expect(storagePersistenceServiceSpy).toHaveBeenCalledWith(
        'storageCustomParamsAuthRequest',
        { custom: 'params' },
        config
      );
    });

    it("should throw error if configuration is null and doesn't call loginPar or loginStandard", () => {
      // Arrange
      const config = null;
      const loginParSpy = vi
        .spyOn(parLoginService, 'loginPar')
        .mockReturnValue(undefined);
      const standardLoginSpy = vi
        .spyOn(standardLoginService, 'loginStandard')
        .mockReturnValue(undefined);
      const authOptions = { customParams: { custom: 'params' } };
      // Act
      const fn = (): void => service.login(config, authOptions);

      // Assert
      expect(fn).toThrow(
        new Error('Please provide a configuration before setting up the module')
      );
      expect(loginParSpy).not.toHaveBeenCalled();
      expect(standardLoginSpy).not.toHaveBeenCalled();
    });
  });

  describe('loginWithPopUp', () => {
    it('should call parLoginService loginWithPopUpPar if usePushedAuthorisationRequests is true', async () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: true };
      const loginWithPopUpPar = vi
        .spyOn(parLoginService, 'loginWithPopUpPar')
        .mockReturnValue(of({} as LoginResponse));
      const loginWithPopUpStandardSpy = vi
        .spyOn(popUpLoginService, 'loginWithPopUpStandard')
        .mockReturnValue(of({} as LoginResponse));

      // Act
      await firstValueFrom(service.loginWithPopUp(config, [config]));

      // Assert
      expect(loginWithPopUpPar).toHaveBeenCalledTimes(1);
      expect(loginWithPopUpStandardSpy).not.toHaveBeenCalled();
    });

    it('should call standardLoginService loginstandard if usePushedAuthorisationRequests is false', async () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: false };
      const loginWithPopUpPar = vi
        .spyOn(parLoginService, 'loginWithPopUpPar')
        .mockReturnValue(of({} as LoginResponse));
      const loginWithPopUpStandardSpy = vi
        .spyOn(popUpLoginService, 'loginWithPopUpStandard')
        .mockReturnValue(of({} as LoginResponse));

      // Act
      await firstValueFrom(service.loginWithPopUp(config, [config]));

      // Assert
      expect(loginWithPopUpPar).not.toHaveBeenCalled();
      expect(loginWithPopUpStandardSpy).toHaveBeenCalledTimes(1);
    });

    it('should store the customParams to the storage if customParams are given', async () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: false };
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(undefined as any);
      const authOptions = { customParams: { custom: 'params' } };

      vi.spyOn(popUpLoginService, 'loginWithPopUpStandard').mockReturnValue(
        of({} as LoginResponse)
      );

      // Act
      await firstValueFrom(
        service.loginWithPopUp(config, [config], authOptions)
      );

      // Assert
      expect(storagePersistenceServiceSpy).toHaveBeenCalledTimes(1);
      expect(storagePersistenceServiceSpy).toHaveBeenCalledWith(
        'storageCustomParamsAuthRequest',
        { custom: 'params' },
        config
      );
    });

    it('should throw error if configuration is null', () => {
      // Arrange
      const config = null;
      const loginWithPopUpParSpy = vi
        .spyOn(parLoginService, 'loginWithPopUpPar')
        .mockReturnValue(undefined as any);
      const loginWithPopUpStandardSpy = vi
        .spyOn(popUpLoginService, 'loginWithPopUpStandard')
        .mockReturnValue(undefined as any);
      // Act
      const fn = (): void => {
        service.loginWithPopUp(config, []);
      };

      // Assert
      expect(fn).toThrow(
        new Error('Please provide a configuration before setting up the module')
      );
      expect(loginWithPopUpParSpy).not.toHaveBeenCalled();
      expect(loginWithPopUpStandardSpy).not.toHaveBeenCalled();
    });

    it('should return error if there is already a popup open', async () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: false };
      const authOptions = { customParams: { custom: 'params' } };
      const loginWithPopUpPar = vi
        .spyOn(parLoginService, 'loginWithPopUpPar')
        .mockReturnValue(of({} as LoginResponse));
      const loginWithPopUpStandardSpy = vi
        .spyOn(popUpLoginService, 'loginWithPopUpStandard')
        .mockReturnValue(of({} as LoginResponse));

      vi.spyOn(popUpService, 'isCurrentlyInPopup').mockReturnValue(true);

      // Act
      const result = await firstValueFrom(
        service.loginWithPopUp(config, [config], authOptions)
      );

      // Assert
      expect(result).toEqual({
        errorMessage: 'There is already a popup open.',
      } as LoginResponse);
      expect(loginWithPopUpPar).not.toHaveBeenCalled();
      expect(loginWithPopUpStandardSpy).not.toHaveBeenCalled();
    });
  });
});
