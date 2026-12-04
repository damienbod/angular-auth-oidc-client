import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { createRetriableStream } from '../../../test/create-retriable-stream.helper';
import { DataService } from '../../api/data.service';
import { LoggerService } from '../../logging/services/logger.service';
import { StoragePersistenceService } from '../../storage/storage-persistence.service';
import { UrlService } from '../../utils/url/url.service';
import { TokenValidationService } from '../../validation/token-validation.service';
import { CallbackContext } from '../callback-context';
import { FlowsDataService } from '../flows-data.service';
import { CodeFlowCallbackHandlerService } from './code-flow-callback-handler.service';

describe('CodeFlowCallbackHandlerService', () => {
  let service: CodeFlowCallbackHandlerService;
  let dataService: DataService;
  let storagePersistenceService: StoragePersistenceService;
  let tokenValidationService: TokenValidationService;
  let urlService: UrlService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CodeFlowCallbackHandlerService,
        mockProvider(UrlService),
        mockProvider(LoggerService),
        mockProvider(TokenValidationService),
        mockProvider(FlowsDataService),
        mockProvider(StoragePersistenceService),
        mockProvider(DataService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(CodeFlowCallbackHandlerService);
    dataService = TestBed.inject(DataService);
    urlService = TestBed.inject(UrlService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    tokenValidationService = TestBed.inject(TokenValidationService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('codeFlowCallback', () => {
    it('should throw error if no state is given', async () => {
      // Arrange
      vi.spyOn(urlService, 'getUrlParameter').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'test-url' && args[1] === 'state') {
            return '';
          }

          return 'params';
        }
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.codeFlowCallback('test-url', { configId: 'configId1' })
        )
      ).rejects.toThrow('no state in url');
    });

    it('should throw error if no code is given', async () => {
      // Arrange
      vi.spyOn(urlService, 'getUrlParameter').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'test-url' && args[1] === 'code') {
            return '';
          }

          return 'params';
        }
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.codeFlowCallback('test-url', { configId: 'configId1' })
        )
      ).rejects.toThrow('no code in url');
    });

    it('should return callbackContext if all params are good', async () => {
      // Arrange
      vi.spyOn(urlService, 'getUrlParameter').mockReturnValue('params');

      const expectedCallbackContext = {
        code: 'params',
        refreshToken: '',
        state: 'params',
        sessionState: 'params',
        authResult: null,
        isRenewProcess: false,
        jwtKeys: null,
        validationResult: null,
        existingIdToken: null,
      } as CallbackContext;
      // Act
      const callbackContext = await firstValueFrom(
        service.codeFlowCallback('test-url', { configId: 'configId1' })
      );

      // Assert
      expect(callbackContext).toEqual(expectedCallbackContext);
    });
  });

  describe('codeFlowCodeRequest ', () => {
    const HTTP_ERROR = new HttpErrorResponse({});
    const CONNECTION_ERROR = new HttpErrorResponse({
      error: new ProgressEvent('error'),
      status: 0,
      statusText: 'Unknown Error',
      url: 'https://identity-server.test/openid-connect/token',
    });

    it('should throw error if state is not correct', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(false);

      // Act & Assert
      await expect(
        firstValueFrom(
          service.codeFlowCodeRequest({} as CallbackContext, {
            configId: 'configId1',
          })
        )
      ).rejects.toThrow('codeFlowCodeRequest incorrect state');
    });

    it('should throw error if authWellknownEndpoints is null is given', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return null;
          }

          return undefined;
        }
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.codeFlowCodeRequest({} as CallbackContext, {
            configId: 'configId1',
          })
        )
      ).rejects.toThrow('Token Endpoint not defined');
    });

    it('should throw error if tokenendpoint is null is given', async () => {
      // Arrange
      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);
      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: null };
          }

          return undefined;
        }
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.codeFlowCodeRequest({} as CallbackContext, {
            configId: 'configId1',
          })
        )
      ).rejects.toThrow('Token Endpoint not defined');
    });

    it('should call dataService if all params are good', async () => {
      // Arrange
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of({}));

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);

      // Act
      await firstValueFrom(
        service.codeFlowCodeRequest({} as CallbackContext, {
          configId: 'configId1',
        })
      );

      // Assert
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(postSpy).toHaveBeenCalledWith(
        'tokenEndpoint',
        undefined,
        { configId: 'configId1' },
        expect.any(HttpHeaders)
      );
    });

    it('should call url service with custom token params', async () => {
      // Arrange
      const urlServiceSpy = vi
        .spyOn(urlService, 'createBodyForCodeFlowCodeRequest')
        .mockReturnValue(undefined as any);
      const config = {
        configId: 'configId1',
        customParamsCodeRequest: { foo: 'bar' },
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);

      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of({}));

      // Act
      await firstValueFrom(
        service.codeFlowCodeRequest({ code: 'foo' } as CallbackContext, config)
      );

      // Assert
      expect(urlServiceSpy).toHaveBeenCalledTimes(1);
      expect(urlServiceSpy).toHaveBeenCalledWith('foo', config, {
        foo: 'bar',
      });
      expect(postSpy).toHaveBeenCalledTimes(1);
    });

    it('should call dataService with correct headers if all params are good', async () => {
      // Arrange
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of({}));
      const config = {
        configId: 'configId1',
        customParamsCodeRequest: { foo: 'bar' },
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);

      // Act
      await firstValueFrom(
        service.codeFlowCodeRequest({} as CallbackContext, config)
      );

      // Assert
      const httpHeaders = vi.mocked(postSpy).mock.lastCall![3] as HttpHeaders;

      expect(httpHeaders.has('Content-Type')).toBe(true);
      expect(httpHeaders.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded'
      );
    });

    it('should return error in case of http error', async () => {
      // Arrange
      vi.spyOn(dataService, 'post').mockReturnValue(
        throwError(() => HTTP_ERROR)
      );
      const config = {
        configId: 'configId1',
        customParamsCodeRequest: { foo: 'bar' },
        authority: 'authority',
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);

      // Act & Assert
      await expect(
        firstValueFrom(
          service.codeFlowCodeRequest({} as CallbackContext, config)
        )
      ).rejects.toThrow('OidcService code request authority');
    });

    it('should retry request in case of no connection http error and succeeds', async () => {
      // Arrange
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => CONNECTION_ERROR),
          of({})
        )
      );
      const config = {
        configId: 'configId1',
        customParamsCodeRequest: { foo: 'bar' },
        authority: 'authority',
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);

      // Act
      const res = await firstValueFrom(
        service.codeFlowCodeRequest({} as CallbackContext, config)
      );

      // Assert
      expect(res).toBeTruthy();
      expect(postSpy).toHaveBeenCalledTimes(1);
    });

    it('should retry request in case of no connection http error and fail because of http error afterwards', async () => {
      // Arrange
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => CONNECTION_ERROR),
          throwError(() => HTTP_ERROR)
        )
      );
      const config = {
        configId: 'configId1',
        customParamsCodeRequest: { foo: 'bar' },
        authority: 'authority',
      };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { tokenEndpoint: 'tokenEndpoint' };
          }

          return undefined;
        }
      );

      vi.spyOn(
        tokenValidationService,
        'validateStateFromHashCallback'
      ).mockReturnValue(true);

      // Act & Assert
      await expect(
        firstValueFrom(
          service.codeFlowCodeRequest({} as CallbackContext, config)
        )
      ).rejects.toThrow('OidcService code request authority');
      expect(postSpy).toHaveBeenCalledTimes(1);
    });
  });
});
