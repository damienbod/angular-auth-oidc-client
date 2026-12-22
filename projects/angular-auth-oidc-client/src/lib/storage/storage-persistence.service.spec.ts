import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { mockProvider } from '../../test/auto-mock';
import { BrowserStorageService } from './browser-storage.service';
import { StoragePersistenceService } from './storage-persistence.service';

describe('StoragePersistenceService', () => {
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

  function arrangeStored(
    initial: Record<string, unknown>
  ): () => Record<string, unknown> {
    let stored = initial;

    vi.spyOn(securityStorage, 'read').mockImplementation(() => ({ ...stored }));
    vi.spyOn(securityStorage, 'write').mockImplementation((value) => {
      stored = value;

      return true;
    });

    return () => stored;
  }

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  describe('read', () => {
    it('should read from oidcSecurityStorage with configId', () => {
      const config = { configId: 'configId1' };
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(undefined);

      service.read('authNonce', config);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authNonce', config);
    });

    it('should return undefined (not throws exception) if key to read is not present on config', () => {
      const config = { configId: 'configId1' };

      vi.spyOn(securityStorage, 'read').mockReturnValue({ some: 'thing' });
      const result = service.read('authNonce', config);

      expect(result).toBeUndefined();
    });
  });

  describe('write', () => {
    it('should write to oidcSecurityStorage with correct key and correct config', () => {
      const config = { configId: 'configId1' };
      const readSpy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(undefined);
      const writeSpy = vi.spyOn(securityStorage, 'write').mockReturnValue(true);

      service.write('authNonce', 'anyValue', config);

      expect(readSpy).toHaveBeenCalledTimes(1);

      expect(readSpy).toHaveBeenCalledWith('authNonce', config);
      expect(writeSpy).toHaveBeenCalledTimes(1);
      expect(writeSpy).toHaveBeenCalledWith({ authNonce: 'anyValue' }, config);
    });
  });

  describe('remove', () => {
    it('should remove key from config', () => {
      const config = { configId: 'configId1' };
      const readSpy = vi.spyOn(securityStorage, 'read').mockReturnValue({
        authNonce: 'anyValue',
      });
      const writeSpy = vi.spyOn(securityStorage, 'write').mockReturnValue(true);

      service.remove('authNonce', config);

      expect(readSpy).toHaveBeenCalledTimes(1);

      expect(readSpy).toHaveBeenCalledWith('authNonce', config);
      expect(writeSpy).toHaveBeenCalledTimes(1);
      expect(writeSpy).toHaveBeenCalledWith({}, config);
    });

    it('should not crash when read with configId returns null', () => {
      const config = { configId: 'configId1' };
      const readSpy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const writeSpy = vi.spyOn(securityStorage, 'write').mockReturnValue(true);

      service.remove('authNonce', config);

      expect(readSpy).toHaveBeenCalledTimes(1);

      expect(readSpy).toHaveBeenCalledWith('authNonce', config);
      expect(writeSpy).toHaveBeenCalledTimes(1);
      expect(writeSpy).toHaveBeenCalledWith({}, config);
    });
  });

  describe('clear', () => {
    it('should call oidcSecurityStorage.clear()', () => {
      const clearSpy = vi.spyOn(securityStorage, 'clear').mockReturnValue(true);

      service.clear({});

      expect(clearSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('resetStorageFlowData', () => {
    it('should remove only the keys it is responsible for', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const getStored = arrangeStored({
        session_state: 'any',
        storageSilentRenewRunning: 'any',
        storageCodeFlowInProgress: 'any',
        codeVerifier: 'any',
        userData: 'any',
        storageCustomParamsAuthRequest: 'any',
        access_token_expires_at: 'any',
        storageCustomParamsRefresh: 'any',
        storageCustomParamsEndSession: 'any',
        reusable_refresh_token: 'any',
        authzData: 'any',
        authnResult: 'any',
      });

      // Act
      service.resetStorageFlowData(config);

      // Assert
      expect(getStored()).toEqual({
        authzData: 'any',
        authnResult: 'any',
      });
    });
  });

  describe('resetAuthStateInStorage', () => {
    it('should remove only the keys it is responsible for', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const getStored = arrangeStored({
        authzData: 'any',
        reusable_refresh_token: 'any',
        authnResult: 'any',
        userData: 'any',
        session_state: 'any',
      });

      // Act
      service.resetAuthStateInStorage(config);

      // Assert
      expect(getStored()).toEqual({
        userData: 'any',
        session_state: 'any',
      });
    });
  });

  describe('getAccessToken', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value', () => {
      const returnValue = { authzData: 'someValue' };
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const result = service.getAccessToken(config);

      expect(result).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authzData', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      const result = service.getAccessToken(config);

      expect(result).toBeFalsy();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authzData', config);
    });
  });

  describe('getIdToken', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value', () => {
      const returnValue = { authnResult: { id_token: 'someValue' } };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const config = { configId: 'configId1' };
      const result = service.getIdToken(config);

      expect(result).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      const result = service.getIdToken(config);

      expect(result).toBeFalsy();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });
  });

  describe('getAuthenticationResult', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value', () => {
      const returnValue = { authnResult: { id_token: 'someValue' } };
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const result = service.getAuthenticationResult(config);

      expect(result.id_token).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return null', () => {
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      const result = service.getAuthenticationResult(config);

      expect(result).toBeFalsy();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });
  });

  describe('getRefreshToken', () => {
    it('should read from oidcSecurityStorage with the correct key on get and return the value (refresh token with mandatory rotation - default)', () => {
      const returnValue = { authnResult: { refresh_token: 'someValue' } };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const config = { configId: 'configId1' };
      const result = service.getRefreshToken(config);

      expect(result).toBe('someValue');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key on get and return the value (refresh token without rotation)', () => {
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
      const result = service.getRefreshToken(config);

      expect(result).toBe(returnValue.reusable_refresh_token);
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
      expect(spy).toHaveBeenCalledWith('reusable_refresh_token', config);
    });

    it('should read from oidcSecurityStorage with the correct key and return undefined when the result has no refresh token', () => {
      const returnValue = { authnResult: { NO_refresh_token: 'someValue' } };
      const spy = vi
        .spyOn(securityStorage, 'read')
        .mockReturnValue(returnValue);
      const config = { configId: 'configId1' };
      const result = service.getRefreshToken(config);

      expect(result).toBeUndefined();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });

    it('should read from oidcSecurityStorage with the correct key and return undefined when storage is empty', () => {
      const spy = vi.spyOn(securityStorage, 'read').mockReturnValue(null);
      const config = { configId: 'configId1' };
      const result = service.getRefreshToken(config);

      expect(result).toBeUndefined();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('authnResult', config);
    });
  });
});
