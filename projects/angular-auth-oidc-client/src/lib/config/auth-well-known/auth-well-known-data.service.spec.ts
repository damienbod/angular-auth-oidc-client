import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { createRetriableStream } from '../../../test/create-retriable-stream.helper';
import { DataService } from '../../api/data.service';
import { LoggerService } from '../../logging/services/logger.service';
import { AuthWellKnownDataService } from './auth-well-known-data.service';
import { AuthWellKnownEndpoints } from './auth-well-known-endpoints';

const DUMMY_WELL_KNOWN_DOCUMENT = {
  issuer: 'https://identity-server.test/realms/main',
  authorization_endpoint:
    'https://identity-server.test/realms/main/protocol/openid-connect/auth',
  token_endpoint:
    'https://identity-server.test/realms/main/protocol/openid-connect/token',
  userinfo_endpoint:
    'https://identity-server.test/realms/main/protocol/openid-connect/userinfo',
  end_session_endpoint:
    'https://identity-server.test/realms/main/master/protocol/openid-connect/logout',
  jwks_uri:
    'https://identity-server.test/realms/main/protocol/openid-connect/certs',
  check_session_iframe:
    'https://identity-server.test/realms/main/protocol/openid-connect/login-status-iframe.html',
  introspection_endpoint:
    'https://identity-server.test/realms/main/protocol/openid-connect/token/introspect',
};
const DUMMY_MALICIOUS_URL = 'https://malicious.test/realms/main';

describe('AuthWellKnownDataService', () => {
  let service: AuthWellKnownDataService;
  let dataService: DataService;
  let loggerService: LoggerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AuthWellKnownDataService,
        mockProvider(DataService),
        mockProvider(LoggerService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(AuthWellKnownDataService);
    loggerService = TestBed.inject(LoggerService);
    dataService = TestBed.inject(DataService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('getWellKnownEndPointsForConfig url handling', () => {
    it('should add suffix if it does not exist on current URL', async () => {
      // Arrange
      const dataServiceSpy = vi
        .spyOn(dataService, 'get')
        .mockReturnValue(of({}));
      const urlWithoutSuffix = 'myUrl';
      const urlWithSuffix = `${urlWithoutSuffix}/.well-known/openid-configuration`;
      const config = {
        configId: 'configId1',
        authWellknownEndpointUrl: urlWithoutSuffix,
        strictIssuerValidationOnWellKnownRetrievalOff: true,
      };

      // Act
      await firstValueFrom(service.getWellKnownEndPointsForConfig(config));

      // Assert
      expect(dataServiceSpy).toHaveBeenCalledTimes(1);
      expect(dataServiceSpy).toHaveBeenCalledWith(urlWithSuffix, config);
    });

    it('should not add suffix if it does exist on current url', async () => {
      // Arrange
      const dataServiceSpy = vi
        .spyOn(dataService, 'get')
        .mockReturnValue(of({}));
      const urlWithSuffix = `myUrl/.well-known/openid-configuration`;
      const config = {
        configId: 'configId1',
        authWellknownEndpointUrl: urlWithSuffix,
        strictIssuerValidationOnWellKnownRetrievalOff: true,
      };

      // Act
      await firstValueFrom(service.getWellKnownEndPointsForConfig(config));

      // Assert
      expect(dataServiceSpy).toHaveBeenCalledTimes(1);
      expect(dataServiceSpy).toHaveBeenCalledWith(urlWithSuffix, config);
    });

    it('should not add suffix if it does exist in the middle of current url', async () => {
      // Arrange
      const dataServiceSpy = vi
        .spyOn(dataService, 'get')
        .mockReturnValue(of({}));
      const urlWithSuffix = `myUrl/.well-known/openid-configuration/and/some/more/stuff`;
      const config = {
        configId: 'configId1',
        authWellknownEndpointUrl: urlWithSuffix,
        strictIssuerValidationOnWellKnownRetrievalOff: true,
      };

      // Act
      await firstValueFrom(service.getWellKnownEndPointsForConfig(config));

      // Assert
      expect(dataServiceSpy).toHaveBeenCalledTimes(1);
      expect(dataServiceSpy).toHaveBeenCalledWith(urlWithSuffix, config);
    });

    it('should use the custom suffix provided in the config', async () => {
      // Arrange
      const dataServiceSpy = vi
        .spyOn(dataService, 'get')
        .mockReturnValue(of({}));
      const urlWithoutSuffix = `myUrl`;
      const urlWithSuffix = `${urlWithoutSuffix}/.well-known/test-openid-configuration`;
      const config = {
        configId: 'configId1',
        authWellknownEndpointUrl: urlWithoutSuffix,
        authWellknownUrlSuffix: '/.well-known/test-openid-configuration',
        strictIssuerValidationOnWellKnownRetrievalOff: true,
      };

      // Act
      await firstValueFrom(service.getWellKnownEndPointsForConfig(config));

      // Assert
      expect(dataServiceSpy).toHaveBeenCalledTimes(1);
      expect(dataServiceSpy).toHaveBeenCalledWith(urlWithSuffix, config);
    });

    it('should return the endpoints when the request succeeds after one retry', async () => {
      // Arrange
      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('one')),
          of(DUMMY_WELL_KNOWN_DOCUMENT)
        )
      );

      // Act
      const res = await firstValueFrom(
        service.getWellKnownEndPointsForConfig({
          configId: 'configId1',
          authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
        })
      );

      // Assert
      expect(res.issuer).toBe(DUMMY_WELL_KNOWN_DOCUMENT.issuer);
      expect(res.jwksUri).toBe(DUMMY_WELL_KNOWN_DOCUMENT.jwks_uri);
    });

    it('should return the endpoints when the request succeeds after two retries', async () => {
      // Arrange
      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('one')),
          throwError(() => new Error('two')),
          of(DUMMY_WELL_KNOWN_DOCUMENT)
        )
      );

      // Act
      const res = await firstValueFrom(
        service.getWellKnownEndPointsForConfig({
          configId: 'configId1',
          authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
        })
      );

      // Assert
      expect(res.issuer).toBe(DUMMY_WELL_KNOWN_DOCUMENT.issuer);
      expect(res.jwksUri).toBe(DUMMY_WELL_KNOWN_DOCUMENT.jwks_uri);
    });

    it('should fail after three tries', async () => {
      // Arrange
      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(
          throwError(() => new Error('one')),
          throwError(() => new Error('two')),
          throwError(() => new Error('three')),
          of(DUMMY_WELL_KNOWN_DOCUMENT)
        )
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          service.getWellKnownEndPointsForConfig({
            configId: 'configId1',
            authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
          })
        )
      ).rejects.toThrow('three');
    });
  });

  describe('getWellKnownEndPointsForConfig', () => {
    it('should get the well-known document and map it', async () => {
      // Arrange
      const dataServiceSpy = vi.spyOn(dataService, 'get').mockReturnValue(
        of({
          issuer: 'localhost',
          jwks_uri: 'jwks_uri',
        })
      );
      // Act
      const result = await firstValueFrom(
        service.getWellKnownEndPointsForConfig({
          configId: 'configId1',
          authWellknownEndpointUrl: 'localhost',
        })
      );

      // Assert
      expect(dataServiceSpy).toHaveBeenCalledTimes(1);
      expect((result as any).jwks_uri).toBeUndefined();
      expect(result.jwksUri).toBe('jwks_uri');
      expect(result.issuer).toBe('localhost');
    });

    it('should throw error and log if no authwellknownUrl is given', async () => {
      // Arrange
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const config = {
        configId: 'configId1',
        authWellknownEndpointUrl: undefined,
      };

      // Act & Assert
      try {
        await firstValueFrom(service.getWellKnownEndPointsForConfig(config));
        expect.fail('expected an error');
      } catch (error: any) {
        expect(loggerSpy).toHaveBeenCalledTimes(1);
        expect(loggerSpy).toHaveBeenCalledWith(
          config,
          'no authWellknownEndpoint given!'
        );
        expect(error.message).toEqual('no authWellknownEndpoint given!');
      }
    });

    it('should merge the mapped endpoints with the provided endpoints', async () => {
      // Arrange
      vi.spyOn(dataService, 'get').mockReturnValue(
        of(DUMMY_WELL_KNOWN_DOCUMENT)
      );

      const expected: AuthWellKnownEndpoints = {
        endSessionEndpoint: 'config-endSessionEndpoint',
        revocationEndpoint: 'config-revocationEndpoint',
        jwksUri: DUMMY_WELL_KNOWN_DOCUMENT.jwks_uri,
      };
      // Act
      const result = await firstValueFrom(
        service.getWellKnownEndPointsForConfig({
          configId: 'configId1',
          authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
          authWellknownEndpoints: {
            endSessionEndpoint: 'config-endSessionEndpoint',
            revocationEndpoint: 'config-revocationEndpoint',
          },
        })
      );

      // Assert
      expect(result).toEqual(expect.objectContaining(expected));
    });

    it('should throw error and log if well known issuer does not match authwellknownUrl', async () => {
      // Arrange
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const maliciousWellKnown = {
        ...DUMMY_WELL_KNOWN_DOCUMENT,
        issuer: DUMMY_MALICIOUS_URL,
      };

      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(of(maliciousWellKnown))
      );

      const config = {
        configId: 'configId1',
        authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
      };

      // Act & Assert
      try {
        const result = await firstValueFrom(
          service.getWellKnownEndPointsForConfig(config)
        );

        expect.fail(
          `Retrieval was supposed to fail. Well known endpoints returned : ${JSON.stringify(
            result
          )}`
        );
      } catch (error: any) {
        expect(loggerSpy).toHaveBeenCalledTimes(1);
        expect(loggerSpy).toHaveBeenCalledWith(
          config,
          `Issuer mismatch. Well known issuer ${DUMMY_MALICIOUS_URL} does not match configured well known url ${DUMMY_WELL_KNOWN_DOCUMENT.issuer}`
        );
        expect(error.message).toEqual(
          `Issuer mismatch. Well known issuer ${DUMMY_MALICIOUS_URL} does not match configured well known url ${DUMMY_WELL_KNOWN_DOCUMENT.issuer}`
        );
      }
    });

    it('should throw no error if well known issuer does not match authwellknownUrl and validation is disabled', async () => {
      // Arrange
      const loggerSpy = vi
        .spyOn(loggerService, 'logError')
        .mockReturnValue(undefined);
      const maliciousWellKnown = {
        ...DUMMY_WELL_KNOWN_DOCUMENT,
        issuer: DUMMY_MALICIOUS_URL,
      };

      vi.spyOn(dataService, 'get').mockReturnValue(
        createRetriableStream(of(maliciousWellKnown))
      );

      const config = {
        configId: 'configId1',
        authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
        strictIssuerValidationOnWellKnownRetrievalOff: true,
      };
      // Act
      const result = await firstValueFrom(
        service.getWellKnownEndPointsForConfig(config)
      );

      // Assert
      expect(result.issuer).toBe(DUMMY_MALICIOUS_URL);
      expect(loggerSpy).not.toHaveBeenCalled();
    });

    it('should not throw an error but log if well known issuer has a trailing slash compared to authwellknownUrl ', async () => {
      // Arrange
      const trailingSlashIssuerWellKnown = {
        ...DUMMY_WELL_KNOWN_DOCUMENT,
        issuer: DUMMY_WELL_KNOWN_DOCUMENT.issuer + '/',
      };

      vi.spyOn(dataService, 'get').mockReturnValue(
        of(trailingSlashIssuerWellKnown)
      );

      const expected: AuthWellKnownEndpoints = {
        issuer: DUMMY_WELL_KNOWN_DOCUMENT.issuer + '/',
      };
      // Act
      const result = await firstValueFrom(
        service.getWellKnownEndPointsForConfig({
          configId: 'configId1',
          authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
        })
      );

      // Assert
      expect(result).toEqual(expect.objectContaining(expected));
    });

    it('should merge the mapped endpoints with the provided endpoints and ignore issuer/authwellknownUrl mismatch', async () => {
      // Arrange
      const maliciousWellKnown = {
        ...DUMMY_WELL_KNOWN_DOCUMENT,
        issuer: DUMMY_MALICIOUS_URL,
      };

      vi.spyOn(dataService, 'get').mockReturnValue(of(maliciousWellKnown));

      const expected: AuthWellKnownEndpoints = {
        endSessionEndpoint: 'config-endSessionEndpoint',
        revocationEndpoint: 'config-revocationEndpoint',
        jwksUri: DUMMY_WELL_KNOWN_DOCUMENT.jwks_uri,
        issuer: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
      };
      // Act
      const result = await firstValueFrom(
        service.getWellKnownEndPointsForConfig({
          configId: 'configId1',
          authWellknownEndpointUrl: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
          authWellknownEndpoints: {
            endSessionEndpoint: 'config-endSessionEndpoint',
            revocationEndpoint: 'config-revocationEndpoint',
            issuer: DUMMY_WELL_KNOWN_DOCUMENT.issuer,
          },
        })
      );

      // Assert
      expect(result).toEqual(expect.objectContaining(expected));
    });
  });
});
