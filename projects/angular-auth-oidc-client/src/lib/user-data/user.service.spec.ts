import { beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable, of, throwError } from 'rxjs';
import { skip } from 'rxjs/operators';
import { mockProvider } from '../../test/auto-mock';
import { DPoPService } from '../dpop/dpop.service';
import { createRetriableStream } from '../../test/create-retriable-stream.helper';
import { DataService } from '../api/data.service';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { LoggerService } from '../logging/services/logger.service';
import { EventTypes } from '../public-events/event-types';
import { PublicEventsService } from '../public-events/public-events.service';
import {
  StorageKeys,
  StoragePersistenceService,
} from '../storage/storage-persistence.service';
import { FlowHelper } from '../utils/flowHelper/flow-helper.service';
import { PlatformProvider } from '../utils/platform-provider/platform.provider';
import { TokenHelperService } from '../utils/tokenHelper/token-helper.service';
import { UserService } from './user.service';
import { UserDataResult } from './userdata-result';

const DUMMY_USER_DATA = {
  sub: 'a5461470-33eb-4b2d-82d4-b0484e96ad7f',
  preferred_username: 'john@test.com',
  organization: 'testing',
};

type StoredValues = Partial<Record<StorageKeys, unknown>>;

describe('User Service', () => {
  let loggerService: LoggerService;
  let userService: UserService;
  let storagePersistenceService: StoragePersistenceService;
  let eventsService: PublicEventsService;
  let dataService: DataService;
  let tokenHelperService: TokenHelperService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        mockProvider(StoragePersistenceService),
        mockProvider(LoggerService),
        mockProvider(DataService),
        mockProvider(PlatformProvider),
        PublicEventsService,
        TokenHelperService,
        FlowHelper,
      ],
    });
  });

  beforeEach(() => {
    loggerService = TestBed.inject(LoggerService);
    userService = TestBed.inject(UserService);
    storagePersistenceService = TestBed.inject(StoragePersistenceService);
    eventsService = TestBed.inject(PublicEventsService);
    dataService = TestBed.inject(DataService);
    tokenHelperService = TestBed.inject(TokenHelperService);
  });

  function recordUserDataEmissions(): UserDataResult[] {
    const emissions: UserDataResult[] = [];

    userService.userData$
      .pipe(skip(1))
      .subscribe((value) => emissions.push(value));

    return emissions;
  }

  function mockStoredValues(values: StoredValues): void {
    vi.spyOn(storagePersistenceService, 'read').mockImplementation(
      (key: StorageKeys) => values[key]
    );
  }

  function mockUserInfoResponse(
    response: Observable<unknown>,
    storedUserData?: unknown
  ): MockInstance<DataService['get']> {
    mockStoredValues({
      authWellKnownEndPoints: { userInfoEndpoint: 'userInfoEndpoint' },
      userData: storedUserData,
    });

    return vi.spyOn(dataService, 'get').mockReturnValue(response);
  }

  function getUserDataFromServer(
    decodedIdToken: unknown = { sub: DUMMY_USER_DATA.sub }
  ): Promise<unknown> {
    const config = {
      responseType: 'code',
      configId: 'configId1',
    } as OpenIdConfiguration;

    return firstValueFrom(
      userService.getAndPersistUserDataInStore(
        config,
        [config],
        false,
        'idToken',
        decodedIdToken
      )
    );
  }

  it('should create', () => {
    // Assert
    expect(userService).toBeTruthy();
  });

  it('should expose userData$ as an observable', () => {
    // Act
    const userData$ = userService.userData$;

    // Assert
    expect(userData$).toEqual(expect.any(Observable));
  });

  describe('getAndPersistUserDataInStore', () => {
    it('should decode the stored id token when no id token and decoded token are passed', async () => {
      // Arrange
      const config = {
        responseType: 'notcode',
        configId: 'configId1',
      } as OpenIdConfiguration;
      const decodedFromStorage = { sub: 'storedSub' };
      const getPayloadSpy = vi
        .spyOn(tokenHelperService, 'getPayloadFromToken')
        .mockReturnValue(decodedFromStorage);

      vi.spyOn(storagePersistenceService, 'getIdToken').mockReturnValue(
        'storedIdToken'
      );

      // Act
      const result = await firstValueFrom(
        userService.getAndPersistUserDataInStore(config, [config])
      );

      // Assert
      expect(getPayloadSpy).toHaveBeenCalledWith(
        'storedIdToken',
        false,
        config
      );
      expect(result).toBe(decodedFromStorage);
    });

    it('should ask the server for user data even if data is stored when isRenewProcess is not passed', async () => {
      // Arrange
      const config = {
        responseType: 'code',
        configId: 'configId1',
      } as OpenIdConfiguration;

      mockUserInfoResponse(of(DUMMY_USER_DATA), 'userDataInStore');

      // Act
      const result = await firstValueFrom(
        userService.getAndPersistUserDataInStore(
          config,
          [config],
          undefined,
          'idToken',
          { sub: DUMMY_USER_DATA.sub }
        )
      );

      // Assert
      expect(dataService.get).toHaveBeenCalled();
      expect(result).toEqual(DUMMY_USER_DATA);
    });

    it('should return the decoded id token passed as argument if the current flow is not id token or code flow', async () => {
      // Arrange
      const isRenewProcess = false;
      const idToken = '';
      const decodedIdToken = 'decodedIdToken';
      const config = {
        responseType: 'notcode',
        configId: 'configId1',
      } as OpenIdConfiguration;

      mockStoredValues({ userData: '' });

      // Act
      const token = await firstValueFrom(
        userService.getAndPersistUserDataInStore(
          config,
          [config],
          isRenewProcess,
          idToken,
          decodedIdToken
        )
      );

      // Assert
      expect(decodedIdToken).toBe(token);
    });

    it('should store the decoded id token as user data if the current flow is not id token or code flow', async () => {
      // Arrange
      const isRenewProcess = false;
      const idToken = '';
      const decodedIdToken = 'decodedIdToken';
      const config = {
        responseType: 'notcode',
        configId: 'configId1',
      } as OpenIdConfiguration;
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');

      mockStoredValues({ userData: '' });

      // Act
      const token = await firstValueFrom(
        userService.getAndPersistUserDataInStore(
          config,
          [config],
          isRenewProcess,
          idToken,
          decodedIdToken
        )
      );

      // Assert
      expect(decodedIdToken).toBe(token);
      expect(writeSpy).toHaveBeenCalledWith('userData', decodedIdToken, config);
    });

    it('should return existing user data from storage during a renew process', async () => {
      // Arrange
      const isRenewProcess = true;
      const idToken = '';
      const decodedIdToken = 'decodedIdToken';
      const userDataInstore = 'userDataInstore';
      const config = {
        responseType: 'code',
        configId: 'configId1',
      } as OpenIdConfiguration;
      const getSpy = vi.spyOn(dataService, 'get');

      mockStoredValues({ userData: userDataInstore });

      // Act
      const token = await firstValueFrom(
        userService.getAndPersistUserDataInStore(
          config,
          [config],
          isRenewProcess,
          idToken,
          decodedIdToken
        )
      );

      // Assert
      expect(userDataInstore).toBe(token);
      expect(getSpy).not.toHaveBeenCalled();
    });

    it('should request user data from the server when not in a renew process', async () => {
      // Arrange
      const isRenewProcess = false;
      const idToken = '';
      const decodedIdToken = { sub: DUMMY_USER_DATA.sub };
      const userDataFromSts = DUMMY_USER_DATA;
      const config = {
        responseType: 'code',
        configId: 'configId1',
      } as OpenIdConfiguration;

      mockUserInfoResponse(of(userDataFromSts), '');

      // Act
      const token = await firstValueFrom(
        userService.getAndPersistUserDataInStore(
          config,
          [config],
          isRenewProcess,
          idToken,
          decodedIdToken
        )
      );

      // Assert
      expect(userDataFromSts).toEqual(token);
      expect(dataService.get).toHaveBeenCalled();
    });

    it(`should request user data from the server and log it when not in a renew process`, async () => {
      // Arrange
      const isRenewProcess = false;
      const idToken = '';
      const decodedIdToken = { sub: DUMMY_USER_DATA.sub };
      const userDataFromSts = DUMMY_USER_DATA;
      const config = {
        responseType: 'code',
        configId: 'configId1',
      } as OpenIdConfiguration;

      mockUserInfoResponse(of(userDataFromSts), '');
      vi.spyOn(loggerService, 'logDebug').mockReturnValue(undefined);
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );

      // Act
      const token = await firstValueFrom(
        userService.getAndPersistUserDataInStore(
          config,
          [config],
          isRenewProcess,
          idToken,
          decodedIdToken
        )
      );

      // Assert
      expect(userDataFromSts).toEqual(token);
      expect(dataService.get).toHaveBeenCalled();
      expect(loggerService.logDebug).toHaveBeenCalled();
    });

    it(`should throw an error when the server returns no user data and not in a renew process`, async () => {
      // Arrange
      const isRenewProcess = false;
      const idToken = '';
      const decodedIdToken = { sub: 'decodedIdToken' };
      const userDataFromSts = null;
      const config = {
        responseType: 'code',
        configId: 'configId1',
      } as OpenIdConfiguration;
      const spyGetIdentityUserData = mockUserInfoResponse(
        of(userDataFromSts),
        ''
      );

      vi.spyOn(loggerService, 'logDebug').mockReturnValue(undefined);
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );

      // Act & Assert
      await expect(
        firstValueFrom(
          userService.getAndPersistUserDataInStore(
            config,
            [config],
            isRenewProcess,
            idToken,
            decodedIdToken
          )
        )
      ).rejects.toThrow('Received no user data, request failed');
      expect(spyGetIdentityUserData).toHaveBeenCalled();
    });

    it(`should request user data from the server during a renew process when renewUserInfoAfterTokenRenew is set`, async () => {
      // Arrange
      const isRenewProcess = true;
      const idToken = '';
      const decodedIdToken = { sub: DUMMY_USER_DATA.sub };
      const userDataFromSts = DUMMY_USER_DATA;
      const config = {
        responseType: 'code',
        renewUserInfoAfterTokenRenew: true,
        configId: 'configId1',
      } as OpenIdConfiguration;

      mockUserInfoResponse(of(userDataFromSts), 'userDataInStore');

      // Act
      const token = await firstValueFrom(
        userService.getAndPersistUserDataInStore(
          config,
          [config],
          isRenewProcess,
          idToken,
          decodedIdToken
        )
      );

      // Assert
      expect(userDataFromSts).toEqual(token);
      expect(dataService.get).toHaveBeenCalled();
    });
  });

  describe('getUserDataFromStore', () => {
    it('should return null without reading storage when config is null', () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'read');

      // Act
      const result = userService.getUserDataFromStore(null);

      // Assert
      expect(result).toBeNull();
      expect(storagePersistenceService.read).not.toHaveBeenCalled();
    });

    it('should return null if there is no data', () => {
      // Act
      const result = userService.getUserDataFromStore({
        configId: 'configId1',
      });

      // Assert
      expect(result).toBeNull();
    });

    it('should return value if there is data', () => {
      // Arrange
      const config = { configId: 'configId1' };

      mockStoredValues({ userData: 'userData' });

      // Act
      const result = userService.getUserDataFromStore(config);

      // Assert
      expect(result).toBeTruthy();
    });
  });

  describe('setUserDataToStore', () => {
    it('should publish an empty configId when the single config has no configId', () => {
      // Arrange
      const emissions = recordUserDataEmissions();

      // Act
      userService.setUserDataToStore('userData', {}, [{}]);

      // Assert
      expect(emissions).toEqual([
        {
          userData: 'userData',
          allUserData: [{ configId: '', userData: 'userData' }],
        },
      ]);
    });

    it('should publish null user data and an empty configId for other configs without stored data or configId', () => {
      // Arrange
      const currentConfig = { configId: 'configId1' };
      const otherConfig = {};
      const emissions = recordUserDataEmissions();

      vi.spyOn(storagePersistenceService, 'read').mockReturnValue(undefined);

      // Act
      userService.setUserDataToStore('userData', currentConfig, [
        currentConfig,
        otherConfig,
      ]);

      // Assert
      expect(emissions).toEqual([
        {
          userData: null,
          allUserData: [
            { configId: 'configId1', userData: 'userData' },
            { configId: '', userData: null },
          ],
        },
      ]);
    });

    it('should set userData in storagePersistenceService', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(storagePersistenceService, 'write')
        .mockReturnValue(true);

      // Act
      userService.setUserDataToStore('userDataForTest', config, [config]);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('userData', 'userDataForTest', config);
    });

    it('should emit the user data when it is set', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const emissions = recordUserDataEmissions();

      // Act
      userService.setUserDataToStore('userDataForTest', config, [config]);

      // Assert
      expect(emissions).toEqual([
        {
          userData: 'userDataForTest',
          allUserData: [{ configId: 'configId1', userData: 'userDataForTest' }],
        },
      ]);
    });

    it('should fire an event when user data is set', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(eventsService, 'fireEvent')
        .mockReturnValue(undefined);

      // Act
      userService.setUserDataToStore('userDataForTest', config, [config]);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(EventTypes.UserDataChanged, {
        configId: 'configId1',
        userData: 'userDataForTest',
      });
    });
  });

  describe('resetUserDataInStore', () => {
    it('should remove userData from storagePersistenceService', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(storagePersistenceService, 'remove')
        .mockReturnValue(undefined);

      // Act
      userService.resetUserDataInStore(config, [config]);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('userData', config);
    });

    it('should emit null when user data is reset', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const emissions = recordUserDataEmissions();

      // Act
      userService.resetUserDataInStore(config, [config]);

      // Assert
      expect(emissions).toEqual([
        {
          userData: null,
          allUserData: [{ configId: 'configId1', userData: null }],
        },
      ]);
    });

    it('should fire an event with null when user data is reset', () => {
      // Arrange
      const config = { configId: 'configId1' };
      const spy = vi
        .spyOn(eventsService, 'fireEvent')
        .mockReturnValue(undefined);

      // Act
      userService.resetUserDataInStore(config, [config]);

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(EventTypes.UserDataChanged, {
        configId: 'configId1',
        userData: null,
      });
    });
  });

  describe('publishUserDataIfExists', () => {
    it('should do nothing if no userData is stored', () => {
      // Arrange
      mockStoredValues({ userData: '' });
      const emissions = recordUserDataEmissions();
      const eventSpy = vi
        .spyOn(eventsService, 'fireEvent')
        .mockReturnValue(undefined);
      const config = { configId: 'configId1' };

      // Act
      userService.publishUserDataIfExists(config, [config]);

      // Assert
      expect(emissions).toEqual([]);
      expect(eventSpy).not.toHaveBeenCalled();
    });

    it('should emit user data if it exists with a single config', () => {
      // Arrange
      mockStoredValues({ userData: 'something' });
      const config = { configId: 'configId1' };
      const emissions = recordUserDataEmissions();

      // Act
      userService.publishUserDataIfExists(config, [config]);

      // Assert
      expect(emissions).toEqual([
        {
          userData: 'something',
          allUserData: [{ configId: 'configId1', userData: 'something' }],
        },
      ]);
    });

    it('should emit user data if it exists with multiple configs', () => {
      // Arrange
      const allConfigs = [{ configId: 'configId1' }, { configId: 'configId2' }];
      const emissions = recordUserDataEmissions();

      vi.spyOn(storagePersistenceService, 'read').mockImplementation(
        (key: StorageKeys, config: OpenIdConfiguration) => {
          if (key === 'userData' && config === allConfigs[0]) {
            return 'somethingForConfig1';
          }

          if (key === 'userData' && config === allConfigs[1]) {
            return 'somethingForConfig2';
          }

          return undefined;
        }
      );

      // Act
      userService.publishUserDataIfExists(allConfigs[0], allConfigs);

      // Assert
      expect(emissions).toEqual([
        {
          userData: null,
          allUserData: [
            { configId: 'configId1', userData: 'somethingForConfig1' },
            { configId: 'configId2', userData: 'somethingForConfig2' },
          ],
        },
      ]);
    });

    it('should fire UserDataChanged if user data exists', () => {
      // Arrange
      const allConfigs = [{ configId: 'configId1' }, { configId: 'configId2' }];

      mockStoredValues({ userData: 'something' });
      const eventSpy = vi
        .spyOn(eventsService, 'fireEvent')
        .mockReturnValue(undefined);

      // Act
      userService.publishUserDataIfExists(allConfigs[0], allConfigs);

      // Assert
      expect(eventSpy).toHaveBeenCalledTimes(1);
      expect(eventSpy).toHaveBeenCalledWith(EventTypes.UserDataChanged, {
        configId: 'configId1',
        userData: 'something',
      });
    });
  });

  describe('user data sub validation', () => {
    it('should reject user data from the server when the id token has no sub', async () => {
      // Arrange
      mockUserInfoResponse(of(DUMMY_USER_DATA));
      const removeSpy = vi.spyOn(storagePersistenceService, 'remove');

      // Act & Assert
      await expect(getUserDataFromServer({ sub: '' })).rejects.toThrow(
        'Received no user data, request failed'
      );
      expect(removeSpy).toHaveBeenCalledWith('userData', expect.anything());
    });

    it('should reject user data from the server when it has no sub', async () => {
      // Arrange
      mockUserInfoResponse(of({ ...DUMMY_USER_DATA, sub: '' }));
      const removeSpy = vi.spyOn(storagePersistenceService, 'remove');

      // Act & Assert
      await expect(getUserDataFromServer()).rejects.toThrow(
        'Received no user data, request failed'
      );
      expect(removeSpy).toHaveBeenCalledWith('userData', expect.anything());
    });

    it('should log, warn and reset user data when the id token sub and user data sub do not match', async () => {
      // Arrange
      mockUserInfoResponse(of({ ...DUMMY_USER_DATA, sub: 'something2' }));
      const debugSpy = vi
        .spyOn(loggerService, 'logDebug')
        .mockReturnValue(undefined);
      const warningSpy = vi
        .spyOn(loggerService, 'logWarning')
        .mockReturnValue(undefined);
      const removeSpy = vi.spyOn(storagePersistenceService, 'remove');
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');

      // Act & Assert
      await expect(getUserDataFromServer({ sub: 'something' })).rejects.toThrow(
        'Received no user data, request failed'
      );
      expect(debugSpy).toHaveBeenCalledWith(
        expect.objectContaining({ configId: 'configId1' }),
        'validateUserDataSubIdToken failed',
        'something',
        'something2'
      );
      expect(warningSpy).toHaveBeenCalledWith(
        expect.objectContaining({ configId: 'configId1' }),
        'User data sub does not match sub in id_token, resetting'
      );
      expect(removeSpy).toHaveBeenCalledTimes(1);
      expect(writeSpy).not.toHaveBeenCalled();
    });

    it('should store user data from the server when the subs match', async () => {
      // Arrange
      const writeSpy = vi.spyOn(storagePersistenceService, 'write');

      mockUserInfoResponse(of(DUMMY_USER_DATA));

      // Act
      const result = await getUserDataFromServer();

      // Assert
      expect(result).toEqual(DUMMY_USER_DATA);
      expect(writeSpy).toHaveBeenCalledWith(
        'userData',
        DUMMY_USER_DATA,
        expect.objectContaining({ configId: 'configId1' })
      );
    });
  });

  describe('requesting user data from the server', () => {
    it('should throw if no authWellKnownEndPoints are set', async () => {
      // Arrange
      const spy = vi.spyOn(dataService, 'get');

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );
      mockStoredValues({ authWellKnownEndPoints: null });

      // Act & Assert
      await expect(getUserDataFromServer()).rejects.toThrow(
        'authWellKnownEndpoints is undefined'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should throw if no userInfoEndpoint is set', async () => {
      // Arrange
      const spy = vi.spyOn(dataService, 'get');

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );
      mockStoredValues({ authWellKnownEndPoints: { userInfoEndpoint: null } });

      // Act & Assert
      await expect(getUserDataFromServer()).rejects.toThrow(
        'authWellKnownEndpoints.userinfo_endpoint is undefined'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should get userData if authwell and userInfoEndpoint is set', async () => {
      // Arrange
      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );
      const spy = mockUserInfoResponse(of(DUMMY_USER_DATA));

      // Act
      await getUserDataFromServer();

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        'userInfoEndpoint',
        expect.objectContaining({ configId: 'configId1' }),
        'accessToken'
      );
    });

    it('should send a DPoP-bound access token with the DPoP scheme and a proof, and give the full response to the DPoP service', async () => {
      // Arrange
      const dpopService = TestBed.inject(DPoPService);

      vi.spyOn(storagePersistenceService, 'getAccessToken').mockReturnValue(
        'accessToken'
      );
      vi.spyOn(dpopService, 'isAccessTokenBound').mockReturnValue(true);
      const sendSpy = vi
        .spyOn(dpopService, 'sendToResource')
        .mockImplementation((_config, _method, _url, send) =>
          send({ Authorization: 'DPoP accessToken', DPoP: 'proof' })
        );
      const response = new HttpResponse({ body: DUMMY_USER_DATA });
      const getSpy = vi
        .spyOn(dataService, 'getForResponse')
        .mockReturnValue(of(response));

      mockStoredValues({
        authWellKnownEndPoints: { userInfoEndpoint: 'userInfoEndpoint' },
      });

      // Act
      const result = await getUserDataFromServer();
      // Assert
      const sent$ = sendSpy.mock.results[0].value as Observable<unknown>;

      expect(await firstValueFrom(sent$)).toBe(response);
      expect(result).toEqual(DUMMY_USER_DATA);
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({ configId: 'configId1' }),
        'GET',
        'userInfoEndpoint',
        expect.any(Function),
        'accessToken'
      );

      const headers = getSpy.mock.calls[0][2];

      expect(headers?.get('Authorization')).toBe('DPoP accessToken');
      expect(headers?.get('DPoP')).toBe('proof');
    });

    it('should succeed when the first request fails and the retry succeeds', async () => {
      // Arrange
      mockUserInfoResponse(
        createRetriableStream(
          throwError(() => new Error('Error')),
          of(DUMMY_USER_DATA)
        )
      );

      // Act
      const res = await getUserDataFromServer();

      // Assert
      expect(res).toEqual(DUMMY_USER_DATA);
    });

    it('should succeed when the first two requests fail and the second retry succeeds', async () => {
      // Arrange
      mockUserInfoResponse(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of(DUMMY_USER_DATA)
        )
      );

      // Act
      const res = await getUserDataFromServer();

      // Assert
      expect(res).toEqual(DUMMY_USER_DATA);
    });

    it('should fail after three tries', async () => {
      // Arrange
      mockUserInfoResponse(
        createRetriableStream(
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          throwError(() => new Error('Error')),
          of(DUMMY_USER_DATA)
        )
      );

      // Act & Assert
      await expect(getUserDataFromServer()).rejects.toThrow('Error');
    });
  });
});
