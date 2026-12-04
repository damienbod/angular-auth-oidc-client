import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { mockProvider } from '../../test/auto-mock';
import { BrowserStorageService } from './browser-storage.service';
import { StoragePersistenceService } from './storage-persistence.service';

describe('Storage Persistence Service', () => {
  let service: StoragePersistenceService;
  let securityStorage: BrowserStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [mockProvider(BrowserStorageService)],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(StoragePersistenceService);
    securityStorage = TestBed.inject(BrowserStorageService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('read', () => {
    it('should read from oidcSecurityStorage with configId', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(undefined);

      // Act
      service.read('authNonce', config);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authNonce', config);
    });

    it('should return undefined (not throws exception) if key to read is not present on config', () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(securityStorage, 'read').mockReturnValue({ some: 'thing' });

      // Act
      const result = service.read('authNonce', config);

      // Assert
      expect(result).toBeUndefined();
    });
  });

  describe('write', () => {
    it('should write to oidcSecurityStorage with correct key and correct config', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const readSpy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(undefined);
      const writeSpy = vi
        .spyOn(securityStorage, 'write')
        .mockReturnValue(undefined as any);

      // Act
      service.write('authNonce', 'anyValue', config);

      // Assert
      expect(readSpy).toHaveBeenCalledTimes(1);

      expect(readSpy).toHaveBeenCalledWith('authNonce', config);
      expect(writeSpy).toHaveBeenCalledTimes(1);
      expect(writeSpy).toHaveBeenCalledWith({ authNonce: 'anyValue' }, config);
    });
  });

  describe('remove', () => {
    it('should remove key from config', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const readSpy = vi.spyOn(securityStorage, 'read').mockReturnValue({
        authNonce: 'anyValue',
      });
      const writeSpy = vi
        .spyOn(securityStorage, 'write')
        .mockReturnValue(undefined as any);

      // Act
      service.remove('authNonce', config);

      // Assert
      expect(readSpy).toHaveBeenCalledTimes(1);

      expect(readSpy).toHaveBeenCalledWith('authNonce', config);
      expect(writeSpy).toHaveBeenCalledTimes(1);
      expect(writeSpy).toHaveBeenCalledWith({}, config);
    });

    it('should not crash when read with configId returns null', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const readSpy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const writeSpy = vi
        .spyOn(securityStorage, 'write')
        .mockReturnValue(undefined as any);

      // Act
      service.remove('authNonce', config);

      // Assert
      expect(readSpy).toHaveBeenCalledTimes(1);

      expect(readSpy).toHaveBeenCalledWith('authNonce', config);
      expect(writeSpy).toHaveBeenCalledTimes(1);
      expect(writeSpy).toHaveBeenCalledWith({}, config);
    });
  });

  describe('clear', () => {
    it('should call oidcSecurityStorage.clear()', () => {
      // Arrange
      const clearSpy = vi
        .spyOn(securityStorage, 'clear')
        .mockReturnValue(undefined as any);

      // Act
      service.clear({});

      // Assert
      expect(clearSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('resetStorageFlowData', () => {
    it('should reset the correct values', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const spy = vi.spyOn(service, 'remove').mockReturnValue(undefined);

      // Act
      service.resetStorageFlowData(config);

      // Assert
      expect(spy).toHaveBeenCalledTimes(10);
      expect(vi.mocked(spy).mock.calls[0]).toEqual(['session_state', config]);
      expect(vi.mocked(spy).mock.calls[1]).toEqual([
        'storageSilentRenewRunning',
        config,
      ]);
      expect(vi.mocked(spy).mock.calls[2]).toEqual([
        'storageCodeFlowInProgress',
        config,
      ]);
      expect(vi.mocked(spy).mock.calls[3]).toEqual(['codeVerifier', config]);
      expect(vi.mocked(spy).mock.calls[4]).toEqual(['userData', config]);
      expect(vi.mocked(spy).mock.calls[5]).toEqual([
        'storageCustomParamsAuthRequest',
        config,
      ]);
      expect(vi.mocked(spy).mock.calls[6]).toEqual([
        'access_token_expires_at',
        config,
      ]);
      expect(vi.mocked(spy).mock.calls[7]).toEqual([
        'storageCustomParamsRefresh',
        config,
      ]);
      expect(vi.mocked(spy).mock.calls[8]).toEqual([
        'storageCustomParamsEndSession',
        config,
      ]);
      expect(vi.mocked(spy).mock.calls[9]).toEqual([
        'reusable_refresh_token',
        config,
      ]);
    });
  });

  describe('resetAuthStateInStorage', () => {
    it('should reset the correct values', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const spy = vi.spyOn(service, 'remove').mockReturnValue(undefined);

      // Act
      service.resetAuthStateInStorage(config);

      // Assert
      expect(spy).toHaveBeenCalledTimes(3);
      expect(vi.mocked(spy).mock.calls[0]).toEqual(['authzData', config]);
      expect(vi.mocked(spy).mock.calls[1]).toEqual([
        'reusable_refresh_token',
        config,
      ]);
      expect(vi.mocked(spy).mock.calls[2]).toEqual(['authnResult', config]);
    });
  });

  describe('getAccessToken', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value', () => {
      // Arrange
      const returnValue = { authzData: 'someValue' };
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      // Act
      const result = service.getAccessToken(config);

      // Assert
      expect(result).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authzData', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      // Arrange
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      // Act
      const result = service.getAccessToken(config);

      // Assert
      expect(result).toBeFalsy();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authzData', config);
    });
  });

  describe('getIdToken', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value', () => {
      // Arrange
      const returnValue = { authnResult: { id_token: 'someValue' } };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const config = { configId: 'configId1' };
      // Act
      const result = service.getIdToken(config);

      // Assert
      expect(result).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      // Arrange
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      // Act
      const result = service.getIdToken(config);

      // Assert
      expect(result).toBeFalsy();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });
  });

  describe('getAuthenticationResult', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value', () => {
      // Arrange
      const returnValue = { authnResult: { id_token: 'someValue' } };
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      // Act
      const result = service.getAuthenticationResult(config);

      // Assert
      expect(result.id_token).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      // Arrange
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      // Act
      const result = service.getAuthenticationResult(config);

      // Assert
      expect(result).toBeFalsy();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });
  });

  describe('getRefreshToken', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value (refresh token with mandatory rotation - default)', () => {
      // Arrange
      const returnValue = { authnResult: { refresh_token: 'someValue' } };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const config = { configId: 'configId1' };
      // Act
      const result = service.getRefreshToken(config);

      // Assert
      expect(result).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return the value (refresh token without rotation)', () => {
      // Arrange
      const returnValue = { reusable_refresh_token: 'test_refresh_token' };
      const config = {
        configId: 'configId1',
        allowUnsafeReuseRefreshToken: true,
      };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockImplementation((...args: any[]) => {
          if (args[0] === 'reusable_refresh_token') {
            return returnValue;
          }

          if (args[0] === 'authnResult') {
            return undefined;
          }

          return undefined;
        });
      // Act
      const result = service.getRefreshToken(config);

      // Assert
      expect(result).toBe(returnValue.reusable_refresh_token);
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
      expect(spy).toHaveBeenCalledWith('reusable_refresh_token', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      // Arrange
      const returnValue = { authnResult: { NO_refresh_token: 'someValue' } };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const config = { configId: 'configId1' };
      // Act
      const result = service.getRefreshToken(config);

      // Assert
      expect(result).toBeUndefined();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      // Arrange
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      // Act
      const result = service.getRefreshToken(config);

      // Assert
      expect(result).toBeUndefined();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });
  });
});
