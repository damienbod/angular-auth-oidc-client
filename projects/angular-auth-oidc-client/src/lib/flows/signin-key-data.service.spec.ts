import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { createRetriableStream } from '../../test/create-retriable-stream.helper';
import { DataService } from '../api/data.service';
import { LoggerService } from '../logging/services/logger.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { SigninKeyDataService } from './signin-key-data.service';

const DUMMY_JWKS = {
  keys: [
    {
      kid: 'random-id',
      kty: 'RSA',
      alg: 'RS256',
      use: 'sig',
      n: 'some-value',
      e: 'AQAB',
      x5c: ['some-value'],
      x5t: 'some-value',
      'x5t#S256': 'some-value',
    },
  ],
};

describe('Signin Key Data Service', () => {
  let service: SigninKeyDataService;
  let storagePersistenceService: StoragePersistenceService;
  let dataService: DataService;
  let loggerService: LoggerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SigninKeyDataService,
        mockProvider(DataService),
        mockProvider(LoggerService),
        mockProvider(StoragePersistenceService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(SigninKeyDataService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    dataService = TestBed.inject(DataService);
    loggerService = TestBed.inject(LoggerService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('getSigningKeys', () => {
    it('should throw error when no wellKnownEndpoints given', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return null;
          }

          return undefined;
        }
      );

      // Act
      const result = service.getSigningKeys({ configId: 'configId1' });

      // Assert
      await expect(firstValueFrom(result)).rejects.toBeTruthy();
    });

    it('should throw error when no jwksUri given', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { jwksUri: null };
          }

          return undefined;
        }
      );

      // Act
      const result = service.getSigningKeys({ configId: 'configId1' });

      // Assert
      await expect(firstValueFrom(result)).rejects.toBeTruthy();
    });

    it('should call dataservice if jwksurl is given', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { jwksUri: 'someUrl' };
          }

          return undefined;
        }
      );
      const spy = vi.spyOn(dataService, 'get').mockImplementation(() => of());
      // Act
      const result = service.getSigningKeys({ configId: 'configId1' });
      let completed = false;

      result.subscribe({
        complete: () => {
          completed = true;
        },
      });

      // Assert
      expect(completed).toBe(true);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('someUrl', {
        configId: 'configId1',
      });
    });

    it('should retry once', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { jwksUri: 'someUrl' };
          }

          return undefined;
        }
      );
      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          of(DUMMY_JWKS)
        )
      );

      // Act
      const res = await firstValueFrom(
        service.getSigningKeys({ configId: 'configId1' })
      );

      // Assert
      expect(res).toBeTruthy();
      expect(res).toEqual(DUMMY_JWKS);
    });

    it('should retry twice', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { jwksUri: 'someUrl' };
          }

          return undefined;
        }
      );
      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of(DUMMY_JWKS)
        )
      );

      // Act
      const res = await firstValueFrom(
        service.getSigningKeys({ configId: 'configId1' })
      );

      // Assert
      expect(res).toBeTruthy();
      expect(res).toEqual(DUMMY_JWKS);
    });

    it('should fail after three tries', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { jwksUri: 'someUrl' };
          }

          return undefined;
        }
      );
      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of(DUMMY_JWKS)
        )
      );

      // Act & Assert
      await expect(
        firstValueFrom(service.getSigningKeys({ configId: 'configId1' }))
      ).rejects.toBeTruthy();
    });
  });

  describe('getSigningKeys error handling', () => {
    it('should log and rethrow status and status text if error is a response', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockReturnValue({
        jwksUri: 'someUrl',
      });
      vi.spyOn(dataService, 'get').mockReturnValue(
        throwError(() => new HttpResponse({ status: 400, statusText: 'nono' }))
      );
      const logSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);

      // Act & Assert
      await expect(
        firstValueFrom(service.getSigningKeys({ configId: 'configId1' }))
      ).rejects.toThrow('400 - nono {}');
      expect(logSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(
        { configId: 'configId1' },
        '400 - nono {}'
      );
    });

    it('should log and rethrow the error if error is not a response', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockReturnValue({
        jwksUri: 'someUrl',
      });
      vi.spyOn(dataService, 'get').mockReturnValue(
        throwError(() => 'Just some Error')
      );
      const logSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);

      // Act & Assert
      await expect(
        firstValueFrom(service.getSigningKeys({ configId: 'configId1' }))
      ).rejects.toThrow('Just some Error');
      expect(logSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(
        { configId: 'configId1' },
        'Just some Error'
      );
    });

    it('should log and rethrow the message if error with message property is not a response', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read').mockReturnValue({
        jwksUri: 'someUrl',
      });
      vi.spyOn(dataService, 'get').mockReturnValue(
        throwError(() => ({ message: 'Just some Error' }))
      );
      const logSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);

      // Act & Assert
      await expect(
        firstValueFrom(service.getSigningKeys({ configId: 'configId1' }))
      ).rejects.toThrow('Just some Error');
      expect(logSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(
        { configId: 'configId1' },
        'Just some Error'
      );
    });
  });
});
