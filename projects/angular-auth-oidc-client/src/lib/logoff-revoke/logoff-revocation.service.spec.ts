import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable, of, throwError } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { createRetriableStream } from '../../test/create-retriable-stream.helper';
import { DataService } from '../api/data.service';
import { ResetAuthDataService } from '../flows/reset-auth-data.service';
import { CheckSessionService } from '../iframe/check-session.service';
import { LoggerService } from '../logging/services/logger.service';
import { StoragePersistenceService } from '../storage/storage-persistence.service';
import { RedirectService } from '../utils/redirect/redirect.service';
import { UrlService } from '../utils/url/url.service';
import { LogoffRevocationService } from './logoff-revocation.service';

describe('Logout and Revoke Service', () => {
  let service: LogoffRevocationService;
  let dataService: DataService;
  let loggerService: LoggerService;
  let storagePersistenceService: StoragePersistenceService;
  let urlService: UrlService;
  let checkSessionService: CheckSessionService;
  let resetAuthDataService: ResetAuthDataService;
  let redirectService: RedirectService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        mockProvider(DataService),
        mockProvider(LoggerService),
        mockProvider(StoragePersistenceService),
        mockProvider(UrlService),
        mockProvider(CheckSessionService),
        mockProvider(ResetAuthDataService),
        mockProvider(RedirectService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(LogoffRevocationService);
    dataService = TestBed.inject(DataService);
    loggerService = TestBed.inject(LoggerService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    urlService = TestBed.inject(UrlService);
    checkSessionService = TestBed.inject(CheckSessionService);
    resetAuthDataService = TestBed.inject(ResetAuthDataService);
    redirectService = TestBed.inject(RedirectService);

    vi.spyOn(urlService, 'getRevocationEndpointUrl').mockReturnValue(
      'https://sts.example.com/revoke'
    );
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('revokeAccessToken', () => {
    it('should error with a missing configuration message and send no request when config is null', async () => {
      // Arrange
      const postSpy = vi.spyOn(dataService, 'post');
      // Act
      const result$ = service.revokeAccessToken(null, 'someToken');

      // Assert
      await expect(firstValueFrom(result$)).rejects.toThrow(
        'Please provide a configuration before setting up the module'
      );
      expect(postSpy).not.toHaveBeenCalled();
    });

    it('should error and send no request when the revocation endpoint is not defined', async () => {
      // Arrange
      vi.spyOn(urlService, 'getRevocationEndpointUrl').mockReturnValue(null);
      const postSpy = vi.spyOn(dataService, 'post');
      const loggerSpy = vi.spyOn(loggerService, 'logError');
      const config = { configId: 'configId1' };

      // Act & Assert
      await expect(
        firstValueFrom(service.revokeAccessToken(config, 'someToken'))
      ).rejects.toThrow('Revocation endpoint not defined');
      expect(postSpy).not.toHaveBeenCalled();
      expect(loggerSpy).toHaveBeenCalledWith(
        config,
        'Revocation endpoint not defined'
      );
    });

    it('should post the revocation body as form data to the revocation endpoint', async () => {
      // Arrange
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyAccessToken'
      ).mockReturnValue('token=someToken');
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of(null));
      const config = { configId: 'configId1' };

      // Act
      await firstValueFrom(service.revokeAccessToken(config, 'someToken'));

      // Assert
      expect(postSpy).toHaveBeenCalledWith(
        'https://sts.example.com/revoke',
        'token=someToken',
        config,
        expect.any(HttpHeaders)
      );
      expect(
        (postSpy.mock.calls[0][3] as HttpHeaders).get('Content-Type')
      ).toBe('application/x-www-form-urlencoded');
    });

    it('should use token parameter if token as parameter is passed in the method', () => {
      // Arrange
      const paramToken = 'passedTokenAsParam';
      const revocationSpy = vi
        .spyOn(urlService, 'createRevocationEndpointBodyAccessToken')
        .mockReturnValue(undefined as any);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(of(null));

      // Act
      service.revokeAccessToken(config, paramToken);

      // Assert
      expect(revocationSpy).toHaveBeenCalledTimes(1);
      expect(revocationSpy).toHaveBeenCalledWith(paramToken, config);
    });

    it('should use token parameter from persistence if no param is provided', () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        paramToken
      );
      const revocationSpy = vi
        .spyOn(urlService, 'createRevocationEndpointBodyAccessToken')
        .mockReturnValue(undefined as any);

      vi.spyOn(dataService, 'post').mockReturnValue(of(null));
      const config = { configId: 'configId1' };

      // Act
      service.revokeAccessToken(config);

      // Assert
      expect(revocationSpy).toHaveBeenCalledTimes(1);
      expect(revocationSpy).toHaveBeenCalledWith(paramToken, config);
    });

    it('should return type observable', () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyAccessToken'
      ).mockReturnValue(undefined as any);
      vi.spyOn(dataService, 'post').mockReturnValue(of(null));
      const config = { configId: 'configId1' };
      // Act
      const result = service.revokeAccessToken(config);

      // Assert
      expect(result).toEqual(expect.any(Observable));
    });

    it('should log and return unmodified response if request is positive', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyAccessToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);

      vi.spyOn(dataService, 'post').mockReturnValue(of({ data: 'anything' }));
      const config = { configId: 'configId1' };
      // Act
      const result = await firstValueFrom(service.revokeAccessToken(config));

      // Assert
      expect(result).toEqual({ data: 'anything' });
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should log error when request is negative', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyAccessToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        throwError(() => new Error('Error'))
      );

      // Act
      await expect(
        firstValueFrom(service.revokeAccessToken(config))
      ).rejects.toThrow('Revocation request failed');
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should retry once', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyAccessToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          of({ data: 'anything' })
        )
      );

      // Act
      const res = await firstValueFrom(service.revokeAccessToken(config));

      // Assert
      expect(res).toBeTruthy();
      expect(res).toEqual({ data: 'anything' });
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should retry twice', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyAccessToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of({ data: 'anything' })
        )
      );

      // Act
      const res = await firstValueFrom(service.revokeAccessToken(config));

      // Assert
      expect(res).toBeTruthy();
      expect(res).toEqual({ data: 'anything' });
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should fail after three tries', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyAccessToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of({ data: 'anything' })
        )
      );

      // Act & Assert
      await expect(
        firstValueFrom(service.revokeAccessToken(config))
      ).rejects.toThrow('Revocation request failed');
      expect(loggerSpy).toHaveBeenCalled();
    });
  });

  describe('revokeRefreshToken', () => {
    it('should error with a missing configuration message and send no request when config is null', async () => {
      // Arrange
      const postSpy = vi.spyOn(dataService, 'post');
      // Act
      const result$ = service.revokeRefreshToken(null, 'someToken');

      // Assert
      await expect(firstValueFrom(result$)).rejects.toThrow(
        'Please provide a configuration before setting up the module'
      );
      expect(postSpy).not.toHaveBeenCalled();
    });

    it('should error and send no request when the revocation endpoint is not defined', async () => {
      // Arrange
      vi.spyOn(urlService, 'getRevocationEndpointUrl').mockReturnValue(null);
      const postSpy = vi.spyOn(dataService, 'post');
      const config = { configId: 'configId1' };

      // Act & Assert
      await expect(
        firstValueFrom(service.revokeRefreshToken(config, 'someToken'))
      ).rejects.toThrow('Revocation endpoint not defined');
      expect(postSpy).not.toHaveBeenCalled();
    });

    it('should use refresh token parameter if token as parameter is passed in the method', () => {
      // Arrange
      const paramToken = 'passedTokenAsParam';
      const revocationSpy = vi
        .spyOn(urlService, 'createRevocationEndpointBodyRefreshToken')
        .mockReturnValue(undefined as any);

      vi.spyOn(dataService, 'post').mockReturnValue(of(null));
      const config = { configId: 'configId1' };

      // Act
      service.revokeRefreshToken(config, paramToken);

      // Assert
      expect(revocationSpy).toHaveBeenCalledTimes(1);
      expect(revocationSpy).toHaveBeenCalledWith(paramToken, config);
    });

    it('should use refresh token parameter from persistence if no param is provided', () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      const config = { configId: 'configId1' };
      const revocationSpy = vi
        .spyOn(urlService, 'createRevocationEndpointBodyRefreshToken')
        .mockReturnValue(undefined as any);

      vi.spyOn(dataService, 'post').mockReturnValue(of(null));

      // Act
      service.revokeRefreshToken(config);

      // Assert
      expect(revocationSpy).toHaveBeenCalledTimes(1);
      expect(revocationSpy).toHaveBeenCalledWith(paramToken, config);
    });

    it('should return type observable', () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyRefreshToken'
      ).mockReturnValue(undefined as any);
      vi.spyOn(dataService, 'post').mockReturnValue(of(null));
      const config = { configId: 'configId1' };
      // Act
      const result = service.revokeRefreshToken(config);

      // Assert
      expect(result).toEqual(expect.any(Observable));
    });

    it('should log and return unmodified response if request is positive', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyRefreshToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);

      vi.spyOn(dataService, 'post').mockReturnValue(of({ data: 'anything' }));
      const config = { configId: 'configId1' };
      // Act
      const result = await firstValueFrom(service.revokeRefreshToken(config));

      // Assert
      expect(result).toEqual({ data: 'anything' });
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should log error when request is negative', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyRefreshToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        throwError(() => new Error('Error'))
      );

      // Act
      await expect(
        firstValueFrom(service.revokeRefreshToken(config))
      ).rejects.toThrow('Revocation request failed');
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should retry once', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyRefreshToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          of({ data: 'anything' })
        )
      );

      // Act
      const res = await firstValueFrom(service.revokeRefreshToken(config));

      // Assert
      expect(res).toBeTruthy();
      expect(res).toEqual({ data: 'anything' });
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should retry twice', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyRefreshToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of({ data: 'anything' })
        )
      );

      // Act
      const res = await firstValueFrom(service.revokeRefreshToken(config));

      // Assert
      expect(res).toBeTruthy();
      expect(res).toEqual({ data: 'anything' });
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should fail after three tries', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(
        urlService,
        'createRevocationEndpointBodyRefreshToken'
      ).mockReturnValue(undefined as any);
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      vi.spyOn(dataService, 'post').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of({ data: 'anything' })
        )
      );

      // Act & Assert
      await expect(
        firstValueFrom(service.revokeRefreshToken(config))
      ).rejects.toThrow('Revocation request failed');
      expect(loggerSpy).toHaveBeenCalled();
    });
  });

  describe('logoff', () => {
    it('should error with a missing configuration message and not reset auth data when config is null', async () => {
      // Arrange
      const resetSpy = vi.spyOn(resetAuthDataService, 'resetAuthorizationData');
      // Act
      const result$ = service.logoff(null, []);

      // Assert
      await expect(firstValueFrom(result$)).rejects.toThrow(
        'Please provide a configuration before setting up the module'
      );
      expect(resetSpy).not.toHaveBeenCalled();
    });

    it('should log and return if `endSessionUrl` is false', async () => {
      // Arrange
      vi.spyOn(urlService, 'getEndSessionUrl').mockReturnValue('');

      const serverStateChangedSpy = vi
        .spyOn(checkSessionService, 'serverStateChanged')
        .mockReturnValue(undefined as any);
      const config = { configId: 'configId1' };
      // Act
      const result$ = service.logoff(config, [config]);

      // Assert
      await firstValueFrom(result$);

      expect(serverStateChangedSpy).not.toHaveBeenCalled();
    });

    it('should log and return if `serverStateChanged` is true', async () => {
      // Arrange
      vi.spyOn(urlService, 'getEndSessionUrl').mockReturnValue('someValue');
      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockReturnValue(undefined);

      vi.spyOn(checkSessionService, 'serverStateChanged').mockReturnValue(true);
      const config = { configId: 'configId1' };
      // Act
      const result$ = service.logoff(config, [config]);

      // Assert
      await firstValueFrom(result$);

      expect(redirectSpy).not.toHaveBeenCalled();
    });

    it('should call urlHandler if urlhandler is passed', async () => {
      // Arrange
      vi.spyOn(urlService, 'getEndSessionUrl').mockReturnValue('someValue');
      const spy = vi.fn();
      const urlHandler = (url: string): void => {
        spy(url);
      };
      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockReturnValue(undefined);
      const resetAuthorizationDataSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);

      vi.spyOn(checkSessionService, 'serverStateChanged').mockReturnValue(
        false
      );
      const config = { configId: 'configId1' };
      // Act
      const result$ = service.logoff(config, [config], { urlHandler });

      // Assert
      await firstValueFrom(result$);

      expect(redirectSpy).not.toHaveBeenCalled();
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('someValue');
      expect(resetAuthorizationDataSpy).toHaveBeenCalled();
    });

    it('should call redirect service if no logoutOptions are passed', async () => {
      // Arrange
      vi.spyOn(urlService, 'getEndSessionUrl').mockReturnValue('someValue');

      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockReturnValue(undefined);

      vi.spyOn(checkSessionService, 'serverStateChanged').mockReturnValue(
        false
      );
      const config = { configId: 'configId1' };
      // Act
      const result$ = service.logoff(config, [config]);

      // Assert
      await firstValueFrom(result$);

      expect(redirectSpy).toHaveBeenCalledTimes(1);
      expect(redirectSpy).toHaveBeenCalledWith('someValue');
    });

    it('should call redirect service if logoutOptions are passed and method is GET', async () => {
      // Arrange
      vi.spyOn(urlService, 'getEndSessionUrl').mockReturnValue('someValue');

      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockReturnValue(undefined);

      vi.spyOn(checkSessionService, 'serverStateChanged').mockReturnValue(
        false
      );
      const config = { configId: 'configId1' };
      // Act
      const result$ = service.logoff(config, [config], { logoffMethod: 'GET' });

      // Assert
      await firstValueFrom(result$);

      expect(redirectSpy).toHaveBeenCalledTimes(1);
      expect(redirectSpy).toHaveBeenCalledWith('someValue');
    });

    it('should call dataservice post if logoutOptions are passed and method is POST', async () => {
      // Arrange
      vi.spyOn(urlService, 'getEndSessionUrl').mockReturnValue('someValue');

      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockReturnValue(undefined);

      vi.spyOn(checkSessionService, 'serverStateChanged').mockReturnValue(
        false
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'id-token'
      );
      vi.spyOn(urlService, 'getPostLogoutRedirectUrl').mockReturnValue(
        'post-logout-redirect-url'
      );
      vi.spyOn(urlService, 'getEndSessionEndpoint').mockReturnValue({
        url: 'some-url',
        existingParams: '',
      });
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of(null));
      const config = { configId: 'configId1', clientId: 'clientId' };
      // Act
      const result$ = service.logoff(config, [config], {
        logoffMethod: 'POST',
      });

      // Assert
      await firstValueFrom(result$);

      expect(redirectSpy).not.toHaveBeenCalled();
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(postSpy).toHaveBeenCalledWith(
        'some-url',
        {
          id_token_hint: 'id-token',
          client_id: 'clientId',
          post_logout_redirect_uri: 'post-logout-redirect-url',
        },
        config,
        expect.anything()
      );

      const httpHeaders = vi.mocked(postSpy).mock.lastCall![3] as HttpHeaders;

      expect(httpHeaders.has('Content-Type')).toBe(true);
      expect(httpHeaders.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded'
      );
    });

    it('should call dataservice post if logoutOptions with customParams are passed and method is POST', async () => {
      // Arrange
      vi.spyOn(urlService, 'getEndSessionUrl').mockReturnValue('someValue');

      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockReturnValue(undefined);

      vi.spyOn(checkSessionService, 'serverStateChanged').mockReturnValue(
        false
      );
      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'id-token'
      );
      vi.spyOn(urlService, 'getPostLogoutRedirectUrl').mockReturnValue(
        'post-logout-redirect-url'
      );
      vi.spyOn(urlService, 'getEndSessionEndpoint').mockReturnValue({
        url: 'some-url',
        existingParams: '',
      });
      const postSpy = vi.spyOn(dataService, 'post').mockReturnValue(of(null));
      const config = { configId: 'configId1', clientId: 'clientId' };
      // Act
      const result$ = service.logoff(config, [config], {
        logoffMethod: 'POST',
        customParams: {
          state: 'state',
          logout_hint: 'logoutHint',
          ui_locales: 'de fr en',
        },
      });

      // Assert
      await firstValueFrom(result$);

      expect(redirectSpy).not.toHaveBeenCalled();
      expect(postSpy).toHaveBeenCalledTimes(1);
      expect(postSpy).toHaveBeenCalledWith(
        'some-url',
        {
          id_token_hint: 'id-token',
          client_id: 'clientId',
          post_logout_redirect_uri: 'post-logout-redirect-url',
          state: 'state',
          logout_hint: 'logoutHint',
          ui_locales: 'de fr en',
        },
        config,
        expect.anything()
      );

      const httpHeaders = vi.mocked(postSpy).mock.lastCall![3] as HttpHeaders;

      expect(httpHeaders.has('Content-Type')).toBe(true);
      expect(httpHeaders.get('Content-Type')).toBe(
        'application/x-www-form-urlencoded'
      );
    });
  });

  describe('logoffLocal', () => {
    it('should call flowsService.resetAuthorizationData', () => {
      // Arrange
      const resetAuthorizationDataSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      // Act
      service.logoffLocal(config, [config]);

      // Assert
      expect(resetAuthorizationDataSpy).toHaveBeenCalled();
    });
  });

  describe('logoffAndRevokeTokens', () => {
    it('should error with a missing configuration message and revoke nothing when config is null', async () => {
      // Arrange
      const revokeAccessTokenSpy = vi.spyOn(service, 'revokeAccessToken');
      const revokeRefreshTokenSpy = vi.spyOn(service, 'revokeRefreshToken');
      // Act
      const result$ = service.logoffAndRevokeTokens(null, []);

      // Assert
      await expect(firstValueFrom(result$)).rejects.toThrow(
        'Please provide a configuration before setting up the module'
      );
      expect(revokeAccessTokenSpy).not.toHaveBeenCalled();
      expect(revokeRefreshTokenSpy).not.toHaveBeenCalled();
    });

    it('should only log off without revoking when the well-known endpoints have no revocation endpoint', async () => {
      // Arrange
      const config = { configId: 'configId1' };
      const logoutAuthOptions = { customParams: { some: 'param' } };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { issuer: 'issuer' };
          }

          return undefined;
        }
      );
      const loggerSpy = vi.spyOn(loggerService, 'logDebug');
      const revokeAccessTokenSpy = vi.spyOn(service, 'revokeAccessToken');
      const revokeRefreshTokenSpy = vi.spyOn(service, 'revokeRefreshToken');
      const logoffSpy = vi.spyOn(service, 'logoff').mockReturnValue(of(null));

      // Act
      await firstValueFrom(
        service.logoffAndRevokeTokens(config, [config], logoutAuthOptions)
      );

      // Assert
      expect(loggerSpy).toHaveBeenCalledWith(
        config,
        'revocation endpoint not supported'
      );
      expect(logoffSpy).toHaveBeenCalledWith(
        config,
        [config],
        logoutAuthOptions
      );
      expect(revokeAccessTokenSpy).not.toHaveBeenCalled();
      expect(revokeRefreshTokenSpy).not.toHaveBeenCalled();
    });

    it('should only log off without revoking when no well-known endpoints are stored', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(storagePersistenceService, 'read').mockReturnValue(null);
      const revokeAccessTokenSpy = vi.spyOn(service, 'revokeAccessToken');
      const logoffSpy = vi.spyOn(service, 'logoff').mockReturnValue(of(null));

      // Act
      await firstValueFrom(service.logoffAndRevokeTokens(config, [config]));

      // Assert
      expect(logoffSpy).toHaveBeenCalledWith(config, [config], undefined);
      expect(revokeAccessTokenSpy).not.toHaveBeenCalled();
    });

    it('should call revokeRefreshToken and revokeAccessToken when storage holds a refreshtoken', async () => {
      // Arrange
      const paramToken = 'damien';
      const config = { configId: 'configId1' };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { revocationEndpoint: 'revocationEndpoint' };
          }

          return undefined;
        }
      );
      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      const revokeRefreshTokenSpy = vi
        .spyOn(service, 'revokeRefreshToken')
        .mockReturnValue(of({ any: 'thing' }));
      const revokeAccessTokenSpy = vi
        .spyOn(service, 'revokeAccessToken')
        .mockReturnValue(of({ any: 'thing' }));

      // Act
      await firstValueFrom(service.logoffAndRevokeTokens(config, [config]));

      // Assert
      expect(revokeRefreshTokenSpy).toHaveBeenCalled();
      expect(revokeAccessTokenSpy).toHaveBeenCalled();
    });

    it('should log error when revokeaccesstoken throws an error', async () => {
      // Arrange
      const paramToken = 'damien';
      const config = { configId: 'configId1' };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { revocationEndpoint: 'revocationEndpoint' };
          }

          return undefined;
        }
      );
      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      vi.spyOn(service, 'revokeRefreshToken').mockReturnValue(
        of({ any: 'thing' })
      );
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);

      vi.spyOn(service, 'revokeAccessToken').mockReturnValue(
        throwError(() => new Error('Error'))
      );

      // Act
      await expect(
        firstValueFrom(service.logoffAndRevokeTokens(config, [config]))
      ).rejects.toThrow('revoke token failed');
      expect(loggerSpy).toHaveBeenCalled();
    });

    it('should call logoff in case of success', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { revocationEndpoint: 'revocationEndpoint' };
          }

          return undefined;
        }
      );
      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      const revokeRefreshTokenSpy = vi
        .spyOn(service, 'revokeRefreshToken')
        .mockReturnValue(of({ any: 'thing' }));
      const revokeAccessTokenSpy = vi
        .spyOn(service, 'revokeAccessToken')
        .mockReturnValue(of({ any: 'thing' }));
      const logoffSpy = vi.spyOn(service, 'logoff').mockReturnValue(of(null));
      const config = { configId: 'configId1' };

      // Act
      await firstValueFrom(service.logoffAndRevokeTokens(config, [config]));

      // Assert
      expect(revokeRefreshTokenSpy).toHaveBeenCalledTimes(1);
      expect(revokeAccessTokenSpy).toHaveBeenCalledTimes(1);
      expect(logoffSpy).toHaveBeenCalled();
    });

    it('should call logoff with urlhandler in case of success', async () => {
      // Arrange
      const paramToken = 'damien';

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { revocationEndpoint: 'revocationEndpoint' };
          }

          return undefined;
        }
      );
      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        paramToken
      );
      const revokeRefreshTokenSpy = vi
        .spyOn(service, 'revokeRefreshToken')
        .mockReturnValue(of({ any: 'thing' }));
      const revokeAccessTokenSpy = vi
        .spyOn(service, 'revokeAccessToken')
        .mockReturnValue(of({ any: 'thing' }));
      const logoffSpy = vi.spyOn(service, 'logoff').mockReturnValue(of(null));
      const urlHandler = (_url: string): void => undefined;
      const config = { configId: 'configId1' };

      // Act
      await firstValueFrom(
        service.logoffAndRevokeTokens(config, [config], { urlHandler })
      );

      // Assert
      expect(revokeRefreshTokenSpy).toHaveBeenCalledTimes(1);
      expect(revokeAccessTokenSpy).toHaveBeenCalledTimes(1);
      expect(logoffSpy).toHaveBeenCalledTimes(1);
      expect(logoffSpy).toHaveBeenCalledWith(config, [config], { urlHandler });
    });

    it('should call revokeAccessToken when storage does not hold a refreshtoken', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { revocationEndpoint: 'revocationEndpoint' };
          }

          return undefined;
        }
      );

      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        ''
      );
      const revokeRefreshTokenSpy = vi
        .spyOn(service, 'revokeRefreshToken')
        .mockReturnValue(undefined as any);
      const revokeAccessTokenSpy = vi
        .spyOn(service, 'revokeAccessToken')
        .mockReturnValue(of({ any: 'thing' }));

      // Act
      await firstValueFrom(service.logoffAndRevokeTokens(config, [config]));

      // Assert
      expect(revokeRefreshTokenSpy).not.toHaveBeenCalled();
      expect(revokeAccessTokenSpy).toHaveBeenCalled();
    });

    it('should log error when revokeaccesstoken throws an error', async () => {
      // Arrange
      const config = { configId: 'configId1' };

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { revocationEndpoint: 'revocationEndpoint' };
          }

          return undefined;
        }
      );
      vi.spyOn(storagePersistenceService, 'getRefreshToken').mockReturnValue(
        ''
      );
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);

      vi.spyOn(service, 'revokeAccessToken').mockReturnValue(
        throwError(() => new Error('Error'))
      );

      // Act
      await expect(
        firstValueFrom(service.logoffAndRevokeTokens(config, [config]))
      ).rejects.toThrow('revoke accessToken failed');
      expect(loggerSpy).toHaveBeenCalled();
    });
  });

  describe('logoffLocalMultiple', () => {
    it('should call logoffLocal for every config which is present', () => {
      // Arrange
      const allConfigs = [{ configId: 'configId1' }, { configId: 'configId2' }];
      const resetAuthorizationDataSpy = vi
        .spyOn(resetAuthDataService, 'resetAuthorizationData')
        .mockReturnValue(undefined);
      const checkSessionServiceSpy = vi
        .spyOn(checkSessionService, 'stop')
        .mockReturnValue(undefined);

      // Act
      service.logoffLocalMultiple(allConfigs);

      // Assert
      expect(resetAuthorizationDataSpy).toHaveBeenCalledTimes(2);
      expect(checkSessionServiceSpy).toHaveBeenCalledTimes(2);
      expect(vi.mocked(resetAuthorizationDataSpy).mock.calls).toEqual([
        [allConfigs[0], allConfigs],
        [allConfigs[1], allConfigs],
      ]);
    });
  });
});
