import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { mockProvider } from '../../../test/auto-mock';
import { EventTypes } from '../../public-events/event-types';
import { PublicEventsService } from '../../public-events/public-events.service';
import { StoragePersistenceService } from '../../storage/storage-persistence.service';
import { AuthWellKnownDataService } from './auth-well-known-data.service';
import { AuthWellKnownService } from './auth-well-known.service';

describe('AuthWellKnownService', () => {
  let service: AuthWellKnownService;
  let dataService: AuthWellKnownDataService;
  let storagePersistenceService: StoragePersistenceService;
  let publicEventsService: PublicEventsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        AuthWellKnownService,
        PublicEventsService,
        mockProvider(AuthWellKnownDataService),
        mockProvider(StoragePersistenceService),
      ],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(AuthWellKnownService);
    dataService = TestBed.inject(AuthWellKnownDataService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    publicEventsService = TestBed.inject(PublicEventsService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('getAuthWellKnownEndPoints', () => {
    it('should throw an error from getAuthWellKnownEndPoints if no config is provided', async () => {
      // Act & Assert
      try {
        await firstValueFrom(service.queryAndStoreAuthWellKnownEndPoints(null));
        expect.fail('expected an error');
      } catch (error: any) {
        expect(error).toEqual(
          new Error(
            'Please provide a configuration before setting up the module'
          )
        );
      }
    });

    it('should always call the data service from getAuthWellKnownEndPoints', async () => {
      // Arrange
      const dataServiceSpy = vi
        .spyOn(dataService, 'getWellKnownEndPointsForConfig')
        .mockReturnValue(of({ issuer: 'anything' }));

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return { issuer: 'anything' };
          }

          return undefined;
        }
      );

      // Act
      const result = await firstValueFrom(
        service.queryAndStoreAuthWellKnownEndPoints({ configId: 'configId1' })
      );

      // Assert
      expect(storagePersistenceService.read).not.toHaveBeenCalled();
      expect(dataServiceSpy).toHaveBeenCalled();
      expect(result).toEqual({ issuer: 'anything' });
    });

    it('should store the result of getAuthWellKnownEndPoints if an http call is made', async () => {
      // Arrange
      const dataServiceSpy = vi
        .spyOn(dataService, 'getWellKnownEndPointsForConfig')
        .mockReturnValue(of({ issuer: 'anything' }));

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (...args: any[]) => {
          if (args[0] === 'authWellKnownEndPoints') {
            return null;
          }

          return undefined;
        }
      );
      const storeSpy = vi
        .spyOn(service, 'storeWellKnownEndpoints')
        .mockReturnValue(undefined);
      // Act
      const result = await firstValueFrom(
        service.queryAndStoreAuthWellKnownEndPoints({ configId: 'configId1' })
      );

      // Assert
      expect(dataServiceSpy).toHaveBeenCalled();
      expect(storeSpy).toHaveBeenCalled();
      expect(result).toEqual({ issuer: 'anything' });
    });

    it('should throw `ConfigLoadingFailed` event when error happens from http', async () => {
      // Arrange
      const httpError = new HttpErrorResponse({
        status: 404,
        statusText: 'Not Found',
      });

      vi.spyOn(dataService, 'getWellKnownEndPointsForConfig').mockReturnValue(
        throwError(() => httpError)
      );
      const publicEventsServiceSpy = vi
        .spyOn(publicEventsService, 'fireEvent')
        .mockReturnValue(undefined);

      // Act & Assert
      try {
        await firstValueFrom(
          service.queryAndStoreAuthWellKnownEndPoints({ configId: 'configId1' })
        );
        expect.fail('expected an error');
      } catch (err: any) {
        expect(err).toBe(httpError);
        expect(err.status).toBe(404);
        expect(publicEventsServiceSpy).toHaveBeenCalledTimes(1);
        expect(publicEventsServiceSpy).toHaveBeenCalledTimes(1);
        expect(publicEventsServiceSpy).toHaveBeenCalledWith(
          EventTypes.ConfigLoadingFailed,
          null
        );
      }
    });
  });
});
