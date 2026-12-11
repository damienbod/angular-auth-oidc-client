import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { mockProvider } from '../../test/auto-mock';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { AutoLoginService } from './auto-login.service';

describe('AutoLoginService ', () => {
  let autoLoginService: AutoLoginService;
  let storagePersistenceService: StoragePersistenceService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [AutoLoginService, mockProvider(StoragePersistenceService)],
    });
  });

  beforeEach(() => {
    router = TestBed.inject(Router);
    autoLoginService = TestBed.inject(AutoLoginService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
  });

  it('should create', () => {
    expect(autoLoginService).toBeTruthy();
  });

  describe('checkSavedRedirectRouteAndNavigate', () => {
    it('should do nothing if config is null', () => {
      const readSpy = vi
        .spyOn(storagePersistenceService, 'read')
        .mockReturnValue(undefined);
      const routerSpy = vi
        .spyOn(router, 'navigateByUrl')
        .mockReturnValue(Promise.resolve(true));

      autoLoginService.checkSavedRedirectRouteAndNavigate(null);

      expect(readSpy).not.toHaveBeenCalled();
      expect(routerSpy).not.toHaveBeenCalled();
    });

    it('should not navigate or delete the stored route when no route is saved', () => {
      const deleteSpy = vi
        .spyOn(storagePersistenceService, 'remove')
        .mockReturnValue(undefined);
      const routerSpy = vi
        .spyOn(router, 'navigateByUrl')
        .mockReturnValue(Promise.resolve(true));
      const readSpy = vi
        .spyOn(storagePersistenceService, 'read')
        .mockReturnValue(null);

      autoLoginService.checkSavedRedirectRouteAndNavigate({
        configId: 'configId1',
      });

      expect(deleteSpy).not.toHaveBeenCalled();
      expect(routerSpy).not.toHaveBeenCalled();
      expect(readSpy).toHaveBeenCalledTimes(1);
      expect(readSpy).toHaveBeenCalledWith('redirect', {
        configId: 'configId1',
      });
    });

    it('should navigate to and delete the stored route when a route is saved', () => {
      // Arrange
      const deleteSpy = vi
        .spyOn(storagePersistenceService, 'remove')
        .mockReturnValue(undefined);
      const routerSpy = vi
        .spyOn(router, 'navigateByUrl')
        .mockReturnValue(Promise.resolve(true));
      const readSpy = vi
        .spyOn(storagePersistenceService, 'read')
        .mockReturnValue('saved-route');

      // Act
      autoLoginService.checkSavedRedirectRouteAndNavigate({
        configId: 'configId1',
      });

      // Assert
      expect(deleteSpy).toHaveBeenCalledTimes(1);

      expect(deleteSpy).toHaveBeenCalledWith('redirect', {
        configId: 'configId1',
      });
      expect(routerSpy).toHaveBeenCalledTimes(1);
      expect(routerSpy).toHaveBeenCalledWith('saved-route', {
        replaceUrl: false,
      });
      expect(readSpy).toHaveBeenCalledTimes(1);
      expect(readSpy).toHaveBeenCalledWith('redirect', {
        configId: 'configId1',
      });
    });
  });

  describe('saveRedirectRoute', () => {
    it('should do nothing if config is null', () => {
      const writeSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(true);

      autoLoginService.saveRedirectRoute(null, 'some-route');

      expect(writeSpy).not.toHaveBeenCalled();
    });

    it('should call storageService with correct params', () => {
      const writeSpy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(true);

      autoLoginService.saveRedirectRoute(
        { configId: 'configId1' },
        'some-route'
      );

      expect(writeSpy).toHaveBeenCalledTimes(1);

      expect(writeSpy).toHaveBeenCalledWith('redirect', 'some-route', {
        configId: 'configId1',
      });
    });
  });
});
