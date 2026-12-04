import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { AuthWellKnownService } from '../../config/auth-well-known/auth-well-known.service';
import { FlowsDataService } from '../../flows/flows-data.service';
import { LoggerService } from '../../logging/services/logger.service';
import { RedirectService } from '../../utils/redirect/redirect.service';
import { UrlService } from '../../utils/url/url.service';
import { ResponseTypeValidationService } from '../response-type-validation/response-type-validation.service';
import { StandardLoginService } from './standard-login.service';

describe('StandardLoginService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ advanceTimeDelta: 1, shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  let standardLoginService: StandardLoginService;
  let loggerService: LoggerService;
  let responseTypeValidationService: ResponseTypeValidationService;
  let urlService: UrlService;
  let redirectService: RedirectService;
  let authWellKnownService: AuthWellKnownService;
  let flowsDataService: FlowsDataService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        StandardLoginService,
        mockProvider(LoggerService),
        mockProvider(ResponseTypeValidationService),
        mockProvider(UrlService),
        mockProvider(RedirectService),
        mockProvider(AuthWellKnownService),
        mockProvider(FlowsDataService),
      ],
    });
  });

  beforeEach(() => {
    standardLoginService = TestBed.inject(StandardLoginService);
    loggerService = TestBed.inject(LoggerService);
    responseTypeValidationService = TestBed.inject(
      ResponseTypeValidationService
    );
    standardLoginService = TestBed.inject(StandardLoginService);
    urlService = TestBed.inject(UrlService);
    redirectService = TestBed.inject(RedirectService);
    authWellKnownService = TestBed.inject(AuthWellKnownService);
    flowsDataService = TestBed.inject(FlowsDataService);
  });

  it('should create', () => {
    // Assert
    expect(standardLoginService).toBeTruthy();
  });

  describe('loginStandard', () => {
    it('should do nothing if it has an invalid response type', () => {
      // Arrange
      vi.spyOn(
        responseTypeValidationService,
        'hasConfigValidResponseType'
      ).mockReturnValue(false);
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const setCodeFlowInProgressSpy = vi.spyOn(
        flowsDataService,
        'setCodeFlowInProgress'
      );
      const queryAndStoreAuthWellKnownEndPointsSpy = vi.spyOn(
        authWellKnownService,
        'queryAndStoreAuthWellKnownEndPoints'
      );

      // Act
      standardLoginService.loginStandard({
        configId: 'configId1',
      });

      // Assert
      expect(loggerSpy).toHaveBeenCalled();
      expect(setCodeFlowInProgressSpy).not.toHaveBeenCalled();
      expect(queryAndStoreAuthWellKnownEndPointsSpy).not.toHaveBeenCalled();
    });

    it('should call flowsDataService.setCodeFlowInProgress() if everything fits', () => {
      // Arrange
      const config = {
        authWellknownEndpointUrl: 'authWellknownEndpoint',
        responseType: 'stubValue',
      };

      vi.spyOn(
        responseTypeValidationService,
        'hasConfigValidResponseType'
      ).mockReturnValue(true);
      vi.spyOn(
        authWellKnownService,
        'queryAndStoreAuthWellKnownEndPoints'
      ).mockReturnValue(of({}));
      vi.spyOn(urlService, 'getAuthorizeUrl').mockReturnValue(of('someUrl'));
      const flowsDataSpy = vi
        .spyOn(flowsDataService, 'setCodeFlowInProgress')
        .mockReturnValue(undefined);

      // Act
      standardLoginService.loginStandard(config);

      // Assert
      expect(flowsDataSpy).toHaveBeenCalled();
    });

    it('should redirect to URL with no URL handler', async () => {
      // Arrange
      const config = {
        authWellknownEndpointUrl: 'authWellknownEndpoint',
        responseType: 'stubValue',
      };

      vi.spyOn(
        responseTypeValidationService,
        'hasConfigValidResponseType'
      ).mockReturnValue(true);
      vi.spyOn(
        authWellKnownService,
        'queryAndStoreAuthWellKnownEndPoints'
      ).mockReturnValue(of({}));
      vi.spyOn(urlService, 'getAuthorizeUrl').mockReturnValue(of('someUrl'));
      const redirectSpy = vi.spyOn(redirectService, 'redirectTo');

      // Act
      standardLoginService.loginStandard(config);
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(redirectSpy).toHaveBeenCalledTimes(1);
      expect(redirectSpy).toHaveBeenCalledWith('someUrl');
    });

    it('should redirect to URL with URL handler when urlHandler is given', async () => {
      // Arrange
      const config = {
        authWellknownEndpointUrl: 'authWellknownEndpoint',
        responseType: 'stubValue',
      };

      vi.spyOn(
        responseTypeValidationService,
        'hasConfigValidResponseType'
      ).mockReturnValue(true);
      vi.spyOn(
        authWellKnownService,
        'queryAndStoreAuthWellKnownEndPoints'
      ).mockReturnValue(of({}));
      vi.spyOn(urlService, 'getAuthorizeUrl').mockReturnValue(of('someUrl'));
      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockImplementation(() => undefined);
      const spy = vi.fn();
      const urlHandler = (url: any): void => {
        spy(url);
      };

      // Act
      standardLoginService.loginStandard(config, { urlHandler });
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('someUrl');
      expect(redirectSpy).not.toHaveBeenCalled();
    });

    it('should call resetSilentRenewRunning', async () => {
      // Arrange
      const config = {
        authWellknownEndpointUrl: 'authWellknownEndpoint',
        responseType: 'stubValue',
      };

      vi.spyOn(
        responseTypeValidationService,
        'hasConfigValidResponseType'
      ).mockReturnValue(true);
      vi.spyOn(
        authWellKnownService,
        'queryAndStoreAuthWellKnownEndPoints'
      ).mockReturnValue(of({}));
      vi.spyOn(urlService, 'getAuthorizeUrl').mockReturnValue(of('someUrl'));
      const flowsDataSpy = vi
        .spyOn(flowsDataService, 'resetSilentRenewRunning')
        .mockReturnValue(undefined);

      // Act
      standardLoginService.loginStandard(config, {});
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(flowsDataSpy).toHaveBeenCalled();
    });

    it('should call getAuthorizeUrl with custom params if they are given as parameter', async () => {
      // Arrange
      const config = {
        authWellknownEndpointUrl: 'authWellknownEndpoint',
        responseType: 'stubValue',
      };

      vi.spyOn(
        responseTypeValidationService,
        'hasConfigValidResponseType'
      ).mockReturnValue(true);
      vi.spyOn(
        authWellKnownService,
        'queryAndStoreAuthWellKnownEndPoints'
      ).mockReturnValue(of({}));
      const getAuthorizeUrlSpy = vi
        .spyOn(urlService, 'getAuthorizeUrl')
        .mockReturnValue(of('someUrl'));
      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockImplementation(() => undefined);

      // Act
      standardLoginService.loginStandard(config, {
        customParams: { to: 'add', as: 'well' },
      });
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(redirectSpy).toHaveBeenCalledTimes(1);
      expect(redirectSpy).toHaveBeenCalledWith('someUrl');
      expect(getAuthorizeUrlSpy).toHaveBeenCalledTimes(1);
      expect(getAuthorizeUrlSpy).toHaveBeenCalledWith(config, {
        customParams: { to: 'add', as: 'well' },
      });
    });

    it('should do nothing but log if getAuthorizeUrl returns falsy', async () => {
      // Arrange
      const config = {
        authWellknownEndpointUrl: 'authWellknownEndpoint',
        responseType: 'stubValue',
      };

      vi.spyOn(
        responseTypeValidationService,
        'hasConfigValidResponseType'
      ).mockReturnValue(true);
      vi.spyOn(
        authWellKnownService,
        'queryAndStoreAuthWellKnownEndPoints'
      ).mockReturnValue(of({}));
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);

      vi.spyOn(urlService, 'getAuthorizeUrl').mockReturnValue(of(''));
      const redirectSpy = vi
        .spyOn(redirectService, 'redirectTo')
        .mockImplementation(() => undefined);

      // Act
      standardLoginService.loginStandard(config);
      await vi.advanceTimersByTimeAsync(0);

      // Assert
      expect(loggerSpy).toHaveBeenCalledTimes(1);
      expect(loggerSpy).toHaveBeenCalledWith(
        config,
        'Could not create URL',
        ''
      );
      expect(redirectSpy).not.toHaveBeenCalled();
    });
  });
});
