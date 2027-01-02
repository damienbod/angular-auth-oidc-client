import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { EMPTY, firstValueFrom, of } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { AutoLoginService } from '../auto-login/auto-login.service';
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
  let autoLoginService: AutoLoginService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      providers: [
        LoginService,
        mockProvider(AutoLoginService),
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
    autoLoginService = TestBed.inject(AutoLoginService);
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  describe('login', () => {
    it.each([false, true])(
      'should save the current route before login when restoreRoute is enabled and PAR is %s',
      (usePushedAuthorisationRequests) => {
        // Arrange
        const config = {
          configId: 'configId1',
          usePushedAuthorisationRequests,
        };
        const authOptions = { restoreRoute: true };
        const saveSpy = vi.spyOn(autoLoginService, 'saveRedirectRoute');
        const loginSpy = usePushedAuthorisationRequests
          ? vi.spyOn(parLoginService, 'loginPar')
          : vi.spyOn(standardLoginService, 'loginStandard');

        // Act
        service.login(config, authOptions);

        // Assert
        expect(saveSpy).toHaveBeenCalledTimes(1);
        expect(saveSpy).toHaveBeenCalledWith(config);
        expect(saveSpy.mock.invocationCallOrder[0]).toBeLessThan(
          loginSpy.mock.invocationCallOrder[0]
        );
        expect(loginSpy).toHaveBeenCalledWith(config, authOptions);
      }
    );

    it.each([undefined, false])(
      'should not change the saved route when restoreRoute is %s',
      (restoreRoute) => {
        // Arrange
        const saveSpy = vi.spyOn(autoLoginService, 'saveRedirectRoute');

        // Act
        service.login({ configId: 'configId1' }, { restoreRoute });

        // Assert
        expect(saveSpy).not.toHaveBeenCalled();
      }
    );

    it('should not save a route when the configuration is missing', () => {
      // Arrange
      const saveSpy = vi.spyOn(autoLoginService, 'saveRedirectRoute');

      // Act & Assert
      expect(() => service.login(null, { restoreRoute: true })).toThrow(
        'Please provide a configuration before setting up the module'
      );
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('should call parLoginService loginPar if usePushedAuthorisationRequests is true', () => {
      const config = { usePushedAuthorisationRequests: true };
      const loginParSpy = vi
        .spyOn(parLoginService, 'loginPar')
        .mockReturnValue(undefined);
      const standardLoginSpy = vi
        .spyOn(standardLoginService, 'loginStandard')
        .mockReturnValue(undefined);

      service.login(config);

      expect(loginParSpy).toHaveBeenCalledTimes(1);
      expect(standardLoginSpy).not.toHaveBeenCalled();
    });

    it('should call standardLoginService loginStandard if usePushedAuthorisationRequests is false', () => {
      const config = { usePushedAuthorisationRequests: false };
      const loginParSpy = vi
        .spyOn(parLoginService, 'loginPar')
        .mockReturnValue(undefined);
      const standardLoginSpy = vi
        .spyOn(standardLoginService, 'loginStandard')
        .mockReturnValue(undefined);

      service.login(config);

      expect(loginParSpy).not.toHaveBeenCalled();
      expect(standardLoginSpy).toHaveBeenCalledTimes(1);
    });

    it('should store the customParams to the storage if customParams are given', () => {
      // Arrange
      const config = { usePushedAuthorisationRequests: false };
      const storagePersistenceServiceSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(true);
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
    it.each([false, true])(
      'should not save the current route for popup login when PAR is %s',
      async (usePushedAuthorisationRequests) => {
        // Arrange
        const config = {
          configId: 'configId1',
          usePushedAuthorisationRequests,
        };
        const saveSpy = vi.spyOn(autoLoginService, 'saveRedirectRoute');

        vi.spyOn(parLoginService, 'loginWithPopUpPar').mockReturnValue(
          of({} as LoginResponse)
        );
        vi.spyOn(popUpLoginService, 'loginWithPopUpStandard').mockReturnValue(
          of({} as LoginResponse)
        );

        // Act
        await firstValueFrom(
          service.loginWithPopUp(config, [config], { restoreRoute: true })
        );

        // Assert
        expect(saveSpy).not.toHaveBeenCalled();
      }
    );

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
        .mockReturnValue(true);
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
      // Assert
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
        .mockReturnValue(EMPTY);
      const loginWithPopUpStandardSpy = vi
        .spyOn(popUpLoginService, 'loginWithPopUpStandard')
        .mockReturnValue(EMPTY);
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
