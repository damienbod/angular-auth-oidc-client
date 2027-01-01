import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { createRetriableStream } from '../../../test/create-retriable-stream.helper';
import { DataService } from '../../api/data.service';
import { DPoPKeyReadError } from '../../dpop/dpop-key-read-error';
import { DPoPService } from '../../dpop/dpop.service';
import { LoggerService } from '../../logging/services/logger.service';
import { StoragePersistenceService } from '../../storage/storage-persistence.service';
import { UrlService } from '../../utils/url/url.service';
import { CallbackContext } from '../callback-context';
import { RefreshTokenCallbackHandlerService } from './refresh-token-callback-handler.service';

describe('RefreshTokenCallbackHandlerService', () => {
  let service: RefreshTokenCallbackHandlerService;
  let storagePersistenceService: StoragePersistenceService;
  let dataService: DataService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        RefreshTokenCallbackHandlerService,
        mockProvider(UrlService),
        mockProvider(LoggerService),
        mockProvider(DataService),
        mockProvider(StoragePersistenceService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(RefreshTokenCallbackHandlerService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    dataService = TestBed.inject(DataService);
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  describe('refreshTokensRequestTokens', () => {
    const HTTP_ERROR = new HttpErrorResponse({});
    const CONNECTION_ERROR = new HttpErrorResponse({
      error: new ProgressEvent('error'),
      status: 0,
      statusText: 'Unknown Error',
      url: 'https://identity-server.test/openid-connect/token',
    });

    it('should throw error if no tokenEndpoint is given', async () => {
      await expect(
        firstValueFrom(
          service.refreshTokensRequestTokens({} as CallbackContext, {
            configId: 'configId1',
          })
        )
      ).rejects.toThrow('Token Endpoint not defined');
    });

    it('should call data service if all params are good', async () => {
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of({}));

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      await firstValueFrom(
        service.refreshTokensRequestTokens({} as CallbackContext, {
          configId: 'configId1',
        })
      );

      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(postSpy).toHaveBeenCalledWith(
        'tokenEndpoint',
        undefined,
        { configId: 'configId1' },
        expect.any(HttpHeaders)
      );
      const httpHeaders = vi.mocked(postSpy).mock.lastCall![3] as HttpHeaders;

      expect(httpHeaders.has('Content-Type')).toBe(true);
      expect(httpHeaders.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded'
      );
    });

    it('should post the refresh token through the DPoP service, which adds a proof when the config uses DPoP', async () => {
      // Arrange
      const postSpy = vi
        .spyOn(TestBed.inject(DPoPService), 'postToTokenEndpoint')
        .mockReturnValue(of({ token_type: 'DPoP' }));
      const config = { configId: 'configId1', useDPoP: true };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) =>
          args[0] === 'authWellKnownEndPoints'
            ? { tokenEndpoint: 'tokenEndpoint' }
            : undefined
      );

      // Act
      const context = await firstValueFrom(
        service.refreshTokensRequestTokens({} as CallbackContext, config)
      );

      // Assert
      expect(postSpy).toHaveBeenCalledExactlyOnceWith(
        'tokenEndpoint',
        undefined,
        config,
        expect.any(HttpHeaders)
      );
      expect(context.authResult?.token_type).toBe('DPoP');
    });

    it('should try again when the DPoP key could not be read, which would otherwise end the session', async () => {
      // Arrange
      vi.spyOn(
        TestBed.inject(DPoPService),
        'postToTokenEndpoint'
      ).mockReturnValue(
        createRetriableStream(
          throwError(() => new DPoPKeyReadError(new Error('read'))),
          of({ token_type: 'DPoP' })
        )
      );
      vi.spyOn(storagePersistenceService, 'read').mockReturnValue({
        tokenEndpoint: 'tokenEndpoint',
      });

      // Act
      const context = await firstValueFrom(
        service.refreshTokensRequestTokens({} as CallbackContext, {
          configId: 'configId1',
          useDPoP: true,
        })
      );

      // Assert
      expect(context.authResult?.token_type).toBe('DPoP');
    });

    it('should call data service with correct headers if all params are good', async () => {
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of({}));

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      await firstValueFrom(
        service.refreshTokensRequestTokens({} as CallbackContext, {
          configId: 'configId1',
        })
      );

      const httpHeaders = vi.mocked(postSpy).mock.lastCall![3] as HttpHeaders;

      expect(httpHeaders.has('Content-Type')).toBe(true);
      expect(httpHeaders.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded'
      );
    });

    it('should return error in case of http error', async () => {
      vi.spyOn(dataService, 'post').mockReturnValue(
        throwError(() => HTTP_ERROR)
      );
      const config = { configId: 'configId1', authority: 'authority' };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      await expect(
        firstValueFrom(
          service.refreshTokensRequestTokens({} as CallbackContext, config)
        )
      ).rejects.toThrow('OidcService code request authority');
    });

    it('should retry request in case of no connection http error and succeeds', async () => {
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => CONNECTION_ERROR),
          of({})
        )
      );
      const config = { configId: 'configId1', authority: 'authority' };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      const res = await firstValueFrom(
        service.refreshTokensRequestTokens({} as CallbackContext, config)
      );

      expect(res).toBeTruthy();
      expect(postSpy).toHaveBeenCalledTimes(1);
    });

    it('should retry request in case of no connection http error and fail because of http error afterwards', async () => {
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => CONNECTION_ERROR),
          throwError(() => HTTP_ERROR)
        )
      );
      const config = { configId: 'configId1', authority: 'authority' };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      await expect(
        firstValueFrom(
          service.refreshTokensRequestTokens({} as CallbackContext, config)
        )
      ).rejects.toThrow('OidcService code request authority');
      expect(postSpy).toHaveBeenCalledTimes(1);
    });
  });
});
