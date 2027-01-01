import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { base64url } from 'rfc4648';
import { firstValueFrom, of } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import {
  JwkExtractor,
  JwkExtractorInvalidArgumentError,
  JwkExtractorNoMatchingKeysError,
} from '../extractors/jwk.extractor';
import { LoggerService } from '../logging/services/logger.service';
import { CryptoService } from '../utils/crypto/crypto.service';
import { TokenHelperService } from '../utils/tokenHelper/token-helper.service';
import { JwkWindowCryptoService } from './jwk-window-crypto.service';
import { JwtWindowCryptoService } from './jwt-window-crypto.service';
import { TokenValidationService } from './token-validation.service';

const googleClientId =
  '188968487735-b1hh7k87nkkh6vv84548sinju2kpr7gn.apps.googleusercontent.com';
// exp: 1589210086 -> Mon May 11 2020 15:14:46 GMT+0000
const b2cToken =
  'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiIsImtpZCI6Ilg1ZVhrNHh5b2pORnVtMWtsMll0djhkbE5QNC1jNTdkTzZRR1RWQndhTmsifQ.eyJleHAiOjE1ODkyMTAwODYsIm5iZiI6MTU4OTIwNjQ4NiwidmVyIjoiMS4wIiwiaXNzIjoiaHR0cHM6Ly9kYW1pZW5ib2QuYjJjbG9naW4uY29tL2EwOTU4ZjQ1LTE5NWItNDAzNi05MjU5LWRlMmY3ZTU5NGRiNi92Mi4wLyIsInN1YiI6ImY4MzZmMzgwLTNjNjQtNDgwMi04ZGJjLTAxMTk4MWMwNjhmNSIsImF1ZCI6ImYxOTM0YTZlLTk1OGQtNDE5OC05ZjM2LTYxMjdjZmM0Y2RiMyIsIm5vbmNlIjoiMDA3YzQxNTNiNmEwNTE3YzBlNDk3NDc2ZmIyNDk5NDhlYzVjbE92UVEiLCJpYXQiOjE1ODkyMDY0ODYsImF1dGhfdGltZSI6MTU4OTIwNjQ4NiwibmFtZSI6ImRhbWllbmJvZCIsImVtYWlscyI6WyJkYW1pZW5AZGFtaWVuYm9kLm9ubWljcm9zb2Z0LmNvbSJdLCJ0ZnAiOiJCMkNfMV9iMmNwb2xpY3lkYW1pZW4iLCJhdF9oYXNoIjoiWmswZktKU19wWWhPcE04SUJhMTJmdyJ9.E5Z-0kOzNU7LBkeVHHMyNoER8TUapGzUUfXmW6gVu4v6QMM5fQ4sJ7KC8PHh8lBFYiCnaDiTtpn3QytUwjXEFnLDAX5qcZT1aPoEgL_OmZMC-8y-4GyHp35l7VFD4iNYM9fJmLE8SYHTVl7eWPlXSyz37Ip0ciiV0Fd6eoksD_aVc-hkIqngDfE4fR8ZKfv4yLTNN_SfknFfuJbZ56yN-zIBL4GkuHsbQCBYpjtWQ62v98p1jO7NhHKV5JP2ec_Ge6oYc_bKTrE6OIX38RJ2rIm7zU16mtdjnl_350Nw3ytHcTPnA1VpP_VLElCfe83jr5aDHc_UQRYaAcWlOgvmVg';
const rs256IdToken =
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2V4YW1wbGUuY29tIiwic3ViIjoiMTIzNDU2IiwiYXVkIjoibXlfY2xpZW50X2lkIiwiZXhwIjoxMzExMjgxOTcwLCJpYXQiOjEzMTEyODA5NzAsIm5hbWUiOiJKYW5lIERvZSIsImdpdmVuX25hbWUiOiJKYW5lIiwiZmFtaWx5X25hbWUiOiJEb2UiLCJiaXJ0aGRhdGUiOiIxOTkwLTEwLTMxIiwiZW1haWwiOiJqYW5lZG9lQGV4YW1wbGUuY29tIiwicGljdHVyZSI6Imh0dHBzOi8vZXhhbXBsZS5jb20vamFuZWRvZS9tZS5qcGcifQ.SY0ilps7yKYmYCc41zNOatfmAFhOtDYwuIT80qrHMl_4FEO2WFWSv-aDl4QfTSKY9A6MMP6xy0Z_8Kk7NeRwIV7FVScMLnPvVzs9pxza0e_rl6hmZLb5P5n4AEINwn46X9XmRB5W3EZO_x2LG65_g3NZFiPrzOC1Fs_6taJl7TfI8lOveYDoJyXCWYQMS3Oh5MM9S8W-Hc29_qJLH-kixm1S01qoICRPDGMRwhtAu1DHjwWQp9Ycfz6g3uyb7N1imBvI49t1CwWy02_mQ3g-7e7bOP1Ax2kgrwnJgsVBDULnyCZG9PE8T0CHZl_fErZtvbJJ0jdoZ1fyr48906am2w';
const rs256KeyModulus =
  'u1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gunVTLw7onLRnrq0_IzW7yWR7QkrmBL7jTKEn5u-qKhbwKfBstIs-bMY2Zkp18gnTxKLxoS2tFczGkPLPgizskuemMghRniWaoLcyehkd3qqGElvW_VDL5AaWTg0nLVkjRo9z-40RQzuVaE8AkAFmxZzow3x-VJYKdjykkJ0iT9wCS0DRTXu269V264Vf_3jvredZiKRkgwlL9xNAwxXFg0x_XFw005UWVRIkdgcKWTjpBP2dPwVZ4WWC-9aGVd-Gyn1o0CLelf4rEjGoXbAAEgAqeGUxrcIlbjXfbcmw';

describe('TokenValidationService', () => {
  let tokenValidationService: TokenValidationService;
  let tokenHelperService: TokenHelperService;
  let jwtWindowCryptoService: JwtWindowCryptoService;
  let jwkWindowCryptoService: JwkWindowCryptoService;
  let loggerService: LoggerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        TokenValidationService,
        mockProvider(LoggerService),
        mockProvider(TokenHelperService),
        JwkExtractor,
        JwkWindowCryptoService,
        JwtWindowCryptoService,
        CryptoService,
      ],
    });
  });

  beforeEach(() => {
    tokenValidationService = TestBed.inject(TokenValidationService);
    tokenHelperService = TestBed.inject(TokenHelperService);
    jwtWindowCryptoService = TestBed.inject(JwtWindowCryptoService);
    jwkWindowCryptoService = TestBed.inject(JwkWindowCryptoService);
    loggerService = TestBed.inject(LoggerService);
  });

  it('should create', () => {
    // Assert
    expect(tokenValidationService).toBeTruthy();
  });

  describe('validateIdTokenAud', () => {
    it.each([
      {
        description: 'the string aud matches',
        aud: 'banana',
        clientId: 'banana',
        expected: true,
      },
      {
        description: 'the string aud does not match',
        aud: 'banana',
        clientId: 'bananammmm',
        expected: false,
      },
      {
        description: 'the aud array includes the client id',
        aud: ['banana', 'apple', 'https://nice.dom'],
        clientId: 'apple',
        expected: true,
      },
      {
        description: 'the aud array lacks the client id',
        aud: ['banana', 'apple', 'https://nice.dom'],
        clientId: 'https://nice.domunnnnnnkoem',
        expected: false,
      },
    ])(
      'should return $expected if $description',
      ({ aud, clientId, expected }) => {
        // Act
        const result = tokenValidationService.validateIdTokenAud(
          { aud },
          clientId,
          { configId: 'configId1' }
        );

        // Assert
        expect(result).toEqual(expected);
      }
    );
  });

  describe('validateIdTokenNonce', () => {
    it.each([
      {
        description: 'code grant when the nonces match',
        nonce: 'test1',
        localNonce: 'test1',
        ignoreNonceAfterRefresh: false,
        expected: true,
      },
      {
        description: 'code grant when the nonces differ',
        nonce: 'test1',
        localNonce: 'test2',
        ignoreNonceAfterRefresh: false,
        expected: false,
      },
      {
        description: 'refresh: undefined nonce, no ignore',
        nonce: undefined,
        localNonce: TokenValidationService.refreshTokenNoncePlaceholder,
        ignoreNonceAfterRefresh: false,
        expected: true,
      },
      {
        description: 'refresh: undefined nonce, ignore',
        nonce: undefined,
        localNonce: TokenValidationService.refreshTokenNoncePlaceholder,
        ignoreNonceAfterRefresh: true,
        expected: true,
      },
      {
        description: 'refresh: defined nonce, ignore',
        nonce: 'test1',
        localNonce: TokenValidationService.refreshTokenNoncePlaceholder,
        ignoreNonceAfterRefresh: true,
        expected: true,
      },
      {
        description: 'refresh: defined nonce, no ignore',
        nonce: 'test1',
        localNonce: TokenValidationService.refreshTokenNoncePlaceholder,
        ignoreNonceAfterRefresh: false,
        expected: false,
      },
    ])(
      'should return $expected after $description',
      ({ nonce, localNonce, ignoreNonceAfterRefresh, expected }) => {
        // Act
        const result = tokenValidationService.validateIdTokenNonce(
          { nonce },
          localNonce,
          ignoreNonceAfterRefresh,
          { configId: 'configId1' }
        );

        // Assert
        expect(result).toBe(expected);
      }
    );
  });

  describe('validateIdTokenAzpExistsIfMoreThanOneAud', () => {
    it.each([
      {
        description: 'aud has more than one item and no azp',
        dataIdToken: { aud: ['one', 'two'] },
        expected: false,
      },
      {
        description: 'dataIdToken is null',
        dataIdToken: null,
        expected: false,
      },
      {
        description: 'aud is an array that contains azp',
        dataIdToken: {
          aud: ['banana', 'apple', googleClientId],
          azp: googleClientId,
        },
        expected: true,
      },
      {
        description: 'aud is an array with only one item',
        dataIdToken: { aud: ['banana'] },
        expected: true,
      },
      {
        description: 'aud is NOT an array',
        dataIdToken: { aud: 'banana' },
        expected: true,
      },
    ])(
      'should return $expected if $description',
      ({ dataIdToken, expected }) => {
        // Act
        const result =
          tokenValidationService.validateIdTokenAzpExistsIfMoreThanOneAud(
            dataIdToken
          );

        // Assert
        expect(result).toBe(expected);
      }
    );
  });

  describe('validateIdTokenAzpValid', () => {
    it.each<{
      description: string;
      dataIdToken: Record<string, unknown> | null;
      clientId: string;
      expected: boolean;
    }>([
      {
        description: 'dataIdToken param is null',
        dataIdToken: null,
        clientId: '',
        expected: true,
      },
      {
        description: 'the client id is NOT in the aud array',
        dataIdToken: {
          aud: ['banana', 'apple', googleClientId],
          azp: googleClientId,
        },
        clientId: 'bananammmm',
        expected: false,
      },
      {
        description: 'the client id is in the aud array',
        dataIdToken: {
          aud: ['banana', 'apple', googleClientId],
          azp: googleClientId,
        },
        clientId: googleClientId,
        expected: true,
      },
      {
        description: 'ID token has no azp property',
        dataIdToken: { noAzpProperty: 'something' },
        clientId: 'bananammmm',
        expected: true,
      },
    ])(
      'should return $expected if $description',
      ({ dataIdToken, clientId, expected }) => {
        // Act
        const result = tokenValidationService.validateIdTokenAzpValid(
          dataIdToken,
          clientId
        );

        // Assert
        expect(result).toEqual(expected);
      }
    );
  });

  describe('validateRequiredIdToken', () => {
    const completeIdToken: Record<string, unknown> = {
      iss: 'https://damienbod.b2clogin.com/a0958f45-195b-4036-9259-de2f7e594db6/v2.0/',
      sub: 'f836f380-3c64-4802-8dbc-011981c068f5',
      aud: 'bad',
      exp: 1589210086,
      iat: 1589206486,
    };

    it.each(['iat', 'exp', 'aud', 'sub', 'iss'])(
      'should return false if property %s is missing',
      (missingProperty) => {
        // Arrange
        const decodedIdToken = { ...completeIdToken };

        delete decodedIdToken[missingProperty];

        // Act
        const result = tokenValidationService.validateRequiredIdToken(
          decodedIdToken,
          { configId: 'configId1' }
        );

        // Assert
        expect(result).toBe(false);
      }
    );

    it('should return true if all is valid', () => {
      // Act
      const result = tokenValidationService.validateRequiredIdToken(
        completeIdToken,
        { configId: 'configId1' }
      );

      // Assert
      expect(result).toBe(true);
    });
  });

  describe('validateIdTokenIss', () => {
    it.each([
      { description: 'matches', issuer: 'xc', expected: true },
      { description: 'does not match', issuer: 'xcjjjj', expected: false },
    ])(
      'should return $expected if issuer $description iss in idToken',
      ({ issuer, expected }) => {
        // Act
        const result = tokenValidationService.validateIdTokenIss(
          { iss: 'xc' },
          issuer,
          { configId: 'configId1' }
        );

        // Assert
        expect(result).toEqual(expected);
      }
    );
  });

  describe('validateIdTokenIatMaxOffset', () => {
    it.each<{
      description: string;
      dataIdToken: Record<string, unknown> | null;
      maxOffsetAllowedInSeconds: number;
      disableIatOffsetValidation: boolean;
      expected: boolean;
    }>([
      {
        description: 'validation is disabled',
        dataIdToken: null,
        maxOffsetAllowedInSeconds: 0,
        disableIatOffsetValidation: true,
        expected: true,
      },
      {
        description: 'dataIdToken has no property "iat"',
        dataIdToken: { notIat: 'test' },
        maxOffsetAllowedInSeconds: 0,
        disableIatOffsetValidation: false,
        expected: false,
      },
      {
        description: 'iat is in the past and offset is huge',
        // Mon May 11 2020 14:14:46 GMT+0000 (in the past)
        dataIdToken: { iat: 1589206486 },
        maxOffsetAllowedInSeconds: 500000000000,
        disableIatOffsetValidation: false,
        expected: true,
      },
      {
        description: 'iat is far in future and offset is 0',
        // seconds since epoch -> far in the future
        dataIdToken: { iat: 500348877430 },
        maxOffsetAllowedInSeconds: 0,
        disableIatOffsetValidation: false,
        expected: false,
      },
      {
        description: 'iat is in the past and offset is 5 sec',
        // Mon May 11 2020 14:14:46 GMT+0000 (in the past)
        dataIdToken: { iat: 1589206486 },
        maxOffsetAllowedInSeconds: 5,
        disableIatOffsetValidation: false,
        expected: false,
      },
    ])(
      'should return $expected if $description',
      ({
        dataIdToken,
        maxOffsetAllowedInSeconds,
        disableIatOffsetValidation,
        expected,
      }) => {
        // Act
        const result = tokenValidationService.validateIdTokenIatMaxOffset(
          dataIdToken,
          maxOffsetAllowedInSeconds,
          disableIatOffsetValidation,
          { configId: 'configId1' }
        );

        // Assert
        expect(result).toEqual(expected);
      }
    );
  });

  describe('validateSignatureIdToken', () => {
    it.each<{
      description: string;
      idToken: string | null;
      jwtKeys: any;
      expected: boolean;
    }>([
      {
        description: 'no jwtKeys are passed',
        idToken: 'some-id-token',
        jwtKeys: null,
        expected: false,
      },
      {
        description: 'no idToken is passed',
        idToken: null,
        jwtKeys: 'some-jwt-keys',
        expected: true,
      },
      {
        description: 'jwtkeys has no keys-property',
        idToken: 'some-id-token',
        jwtKeys: { notKeys: '' },
        expected: false,
      },
    ])(
      'should return $expected if $description',
      async ({ idToken, jwtKeys, expected }) => {
        // Act
        const result = await firstValueFrom(
          tokenValidationService.validateSignatureIdToken(
            idToken as string,
            jwtKeys,
            { configId: 'configId1' }
          )
        );

        // Assert
        expect(result).toEqual(expected);
      }
    );

    it.each<{
      description: string;
      header: Record<string, unknown>;
      jwtKeys: any;
    }>([
      {
        description: 'the header is empty',
        header: {},
        jwtKeys: { keys: 'someThing' },
      },
      {
        description: 'the header alg is not supported',
        header: { alg: 'NOT SUPPORTED ALG' },
        jwtKeys: { keys: 'someThing' },
      },
      {
        description: 'alg is HS256 (and not throw)',
        header: { alg: 'HS256' },
        jwtKeys: { keys: [{ kty: 'oct', k: 'secret' }] },
      },
    ])('should return false if $description', async ({ header, jwtKeys }) => {
      // Arrange
      vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue(
        header
      );

      // Act
      const result = await firstValueFrom(
        tokenValidationService.validateSignatureIdToken(
          'some-id-token',
          jwtKeys,
          { configId: 'configId1' }
        )
      );

      // Assert
      expect(result).toBe(false);
    });

    it('should return false if header data has kid property and jwtKeys has same kid property but they are not valid with the token', async () => {
      // Arrange
      const kid = '5626CE6A8F4F5FCD79C6642345282CA76D337548';

      vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
        alg: 'RS256',
        kid,
      });
      vi.spyOn(tokenHelperService, 'getSignatureFromToken').mockReturnValue('');

      const jwtKeys = {
        keys: [
          {
            kty: 'RSA',
            use: 'sig',
            kid,
            x5t: 'VibOao9PX815xmQjRSgsp20zdUg',
            e: 'AQAB',
            n: 'uu3-HK4pLRHJHoEBzFhM516RWx6nybG5yQjH4NbKjfGQ8dtKy1BcGjqfMaEKF8KOK44NbAx7rtBKCO9EKNYkeFvcUzBzVeuu4jWG61XYdTekgv-Dh_Fj8245GocEkbvBbFW6cw-_N59JWqUuiCvb-EOfhcuubUcr44a0AQyNccYNpcXGRcMKy7_L1YhO0AMULqLDDVLFj5glh4TcJ2N5VnJedq1-_JKOxPqD1ni26UOQoWrW16G29KZ1_4Xxf2jX8TAq-4RJEHccdzgZVIO4F5B4MucMZGq8_jMCpiTUsUGDOAMA_AmjxIRHOtO5n6Pt0wofrKoAVhGh2sCTtaQf2Q',
            x5c: [
              'MIIDPzCCAiegAwIBAgIQF+HRVxLHII9IlOoQk6BxcjANBgkqhkiG9w0BAQsFADAbMRkwFwYDVQQDDBBzdHMuZGV2LmNlcnQuY29tMB4XDTE5MDIyMDEwMTA0M1oXDTM5MDIyMDEwMTkyOVowGzEZMBcGA1UEAwwQc3RzLmRldi5jZXJ0LmNvbTCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBALrt/hyuKS0RyR6BAcxYTOdekVsep8mxuckIx+DWyo3xkPHbSstQXBo6nzGhChfCjiuODWwMe67QSgjvRCjWJHhb3FMwc1XrruI1hutV2HU3pIL/g4fxY/NuORqHBJG7wWxVunMPvzefSVqlLogr2/hDn4XLrm1HK+OGtAEMjXHGDaXFxkXDCsu/y9WITtADFC6iww1SxY+YJYeE3CdjeVZyXnatfvySjsT6g9Z4tulDkKFq1tehtvSmdf+F8X9o1/EwKvuESRB3HHc4GVSDuBeQeDLnDGRqvP4zAqYk1LFBgzgDAPwJo8SERzrTuZ+j7dMKH6yqAFYRodrAk7WkH9kCAwEAAaN/MH0wDgYDVR0PAQH/BAQDAgWgMB0GA1UdJQQWMBQGCCsGAQUFBwMCBggrBgEFBQcDATAtBgNVHREEJjAkghBzdHMuZGV2LmNlcnQuY29tghBzdHMuZGV2LmNlcnQuY29tMB0GA1UdDgQWBBQuyHxWP3je6jGMOmOiY+hz47r36jANBgkqhkiG9w0BAQsFAAOCAQEAKEHG7Ga6nb2XiHXDc69KsIJwbO80+LE8HVJojvITILz3juN6/FmK0HmogjU6cYST7m1MyxsVhQQNwJASZ6haBNuBbNzBXfyyfb4kr62t1oDLNwhctHaHaM4sJSf/xIw+YO+Qf7BtfRAVsbM05+QXIi2LycGrzELiXu7KFM0E1+T8UOZ2Qyv7OlCb/pWkYuDgE4w97ox0MhDpvgluxZLpRanOLUCVGrfFaij7gRAhjYPUY3vAEcD8JcFBz1XijU8ozRO6FaG4qg8/JCe+VgoWsMDj3sKB9g0ob6KCyG9L2bdk99PGgvXDQvMYCpkpZzG3XsxOINPd5p0gc209ZOoxTg==',
            ],
            alg: 'RS256',
          },
        ],
      };
      // Act
      const result = await firstValueFrom(
        tokenValidationService.validateSignatureIdToken(
          'someNOTMATCHINGIdToken',
          jwtKeys,
          { configId: 'configId1' }
        )
      );

      // Assert
      expect(result).toBe(false);
    });

    it('should return true if valid input is provided', async () => {
      // Arrange
      const idTokenParts = rs256IdToken.split('.');
      const key = {
        kty: 'RSA',
        n: rs256KeyModulus,
        e: 'AQAB',
        alg: 'RS256',
        kid: 'boop',
        use: 'sig',
      };
      const jwtKeys = {
        keys: [key],
      };

      vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
        alg: 'RS256',
        typ: 'JWT',
      });
      vi.spyOn(tokenHelperService, 'getSigningInputFromToken').mockReturnValue(
        [idTokenParts[0], idTokenParts[1]].join('.')
      );
      vi.spyOn(tokenHelperService, 'getSignatureFromToken').mockReturnValue(
        idTokenParts[2]
      );

      // Act
      const result = await firstValueFrom(
        tokenValidationService.validateSignatureIdToken(rs256IdToken, jwtKeys, {
          configId: 'configId1',
        })
      );

      // Assert
      expect(result).toBe(true);
    });

    async function createRsaPssSignedToken(
      alg: string,
      hash: string,
      saltLength: number
    ): Promise<{ idToken: string; jwtKeys: { keys: object[] } }> {
      const keyPair = await crypto.subtle.generateKey(
        {
          name: 'RSA-PSS',
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash,
        },
        true,
        ['sign', 'verify']
      );
      const encode = (value: object | Uint8Array): string => {
        const bytes =
          value instanceof Uint8Array
            ? value
            : new TextEncoder().encode(JSON.stringify(value));

        return btoa(String.fromCharCode(...bytes))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=/g, '');
      };
      const signingInput = `${encode({ alg, typ: 'JWT', kid: 'pss' })}.${encode({ sub: '123456' })}`;
      const signature = await crypto.subtle.sign(
        { name: 'RSA-PSS', saltLength },
        keyPair.privateKey,
        new TextEncoder().encode(signingInput)
      );
      const publicKey = await crypto.subtle.exportKey('jwk', keyPair.publicKey);

      vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
        alg,
        typ: 'JWT',
        kid: 'pss',
      });
      vi.spyOn(
        tokenHelperService,
        'getSigningInputFromToken'
      ).mockImplementation((token) => token!.split('.').slice(0, 2).join('.'));
      vi.spyOn(tokenHelperService, 'getSignatureFromToken').mockImplementation(
        (token) => token!.split('.')[2]
      );

      return {
        idToken: `${signingInput}.${encode(new Uint8Array(signature))}`,
        jwtKeys: { keys: [{ ...publicKey, kid: 'pss', use: 'sig' }] },
      };
    }

    it('should return true for a valid PS256 signed token', async () => {
      // Arrange
      const { idToken, jwtKeys } = await createRsaPssSignedToken(
        'PS256',
        'SHA-256',
        32
      );
      // Act
      const result = await firstValueFrom(
        tokenValidationService.validateSignatureIdToken(idToken, jwtKeys, {
          configId: 'configId1',
        })
      );

      // Assert
      expect(result).toBe(true);
    });

    it('should return false for a PS384 signed token with a tampered payload', async () => {
      // Arrange
      const { idToken, jwtKeys } = await createRsaPssSignedToken(
        'PS384',
        'SHA-384',
        48
      );
      const [header, , signature] = idToken.split('.');
      const tamperedPayload = btoa(JSON.stringify({ sub: 'attacker' }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '');
      // Act
      const result = await firstValueFrom(
        tokenValidationService.validateSignatureIdToken(
          `${header}.${tamperedPayload}.${signature}`,
          jwtKeys,
          { configId: 'configId1' }
        )
      );

      // Assert
      expect(result).toBe(false);
    });

    describe('key lookup', () => {
      // the key has no `use` property, so the lookup for `use: 'sig'` finds nothing
      const keyWithoutUse = {
        kty: 'RSA',
        n: rs256KeyModulus,
        e: 'AQAB',
        alg: 'RS256',
        kid: 'boop',
      };

      beforeEach(() => {
        const [header, payload, signature] = rs256IdToken.split('.');

        vi.spyOn(
          tokenHelperService,
          'getSigningInputFromToken'
        ).mockReturnValue(`${header}.${payload}`);
        vi.spyOn(tokenHelperService, 'getSignatureFromToken').mockReturnValue(
          signature
        );
      });

      it('should fall back to a key without "use" when no kid is given and no signing key matches', async () => {
        // Arrange
        vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
          alg: 'RS256',
          typ: 'JWT',
        });

        // Act
        const result = await firstValueFrom(
          tokenValidationService.validateSignatureIdToken(
            rs256IdToken,
            { keys: [keyWithoutUse] },
            { configId: 'configId1' }
          )
        );

        // Assert
        expect(result).toBe(true);
      });

      it('should fall back to the key with the matching kid but without "use" when no signing key matches', async () => {
        // Arrange
        vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
          alg: 'RS256',
          typ: 'JWT',
          kid: 'boop',
        });

        // Act
        const result = await firstValueFrom(
          tokenValidationService.validateSignatureIdToken(
            rs256IdToken,
            { keys: [{ ...keyWithoutUse, kid: 'other' }, keyWithoutUse] },
            { configId: 'configId1' }
          )
        );

        // Assert
        expect(result).toBe(true);
      });

      it.each([
        {
          description: 'several signing keys share the kid of the token',
          header: { alg: 'RS256', kid: 'boop' },
          keyAlgs: ['RS512', 'PS256', 'RS256', 'RS384'],
        },
        {
          description: 'several signing keys match and no kid is given',
          header: { alg: 'RS256' },
          keyAlgs: ['RS512', 'PS256', 'RS256', 'RS384'],
        },
        {
          description: 'the only matching key has no alg',
          header: { alg: 'RS256', kid: 'boop' },
          keyAlgs: [undefined],
        },
        {
          description: 'a key without alg follows one with another alg',
          header: { alg: 'RS256', kid: 'boop' },
          keyAlgs: ['RS512', undefined],
        },
      ])(
        'should use a key that fits the alg of the token when $description',
        async ({ header, keyAlgs }) => {
          // Arrange
          const keys = keyAlgs.map((alg) => ({
            kty: 'RSA',
            n: rs256KeyModulus,
            e: 'AQAB',
            kid: 'boop',
            use: 'sig',
            ...(alg && { alg }),
          }));

          vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue(
            header
          );

          // Act
          const result = await firstValueFrom(
            tokenValidationService.validateSignatureIdToken(
              rs256IdToken,
              { keys },
              { configId: 'configId1' }
            )
          );

          // Assert
          expect(result).toBe(true);
        }
      );

      it('should prefer the key with the alg of the token over an earlier key without alg', async () => {
        // Arrange
        const keyWithoutAlg = {
          kty: 'RSA',
          n: rs256KeyModulus.replace('u1SU1', 'v1SU1'),
          e: 'AQAB',
          use: 'sig',
        };
        const keyWithAlg = { ...keyWithoutUse, use: 'sig' };

        vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
          alg: 'RS256',
        });

        // Act
        const result = await firstValueFrom(
          tokenValidationService.validateSignatureIdToken(
            rs256IdToken,
            { keys: [keyWithoutAlg, keyWithAlg] },
            { configId: 'configId1' }
          )
        );

        // Assert
        expect(result).toBe(true);
      });

      it.each([
        {
          description: 'no key matches the kid',
          header: { alg: 'RS256', kid: 'unknown-kid' },
          keys: [keyWithoutUse],
          expectedError: JwkExtractorNoMatchingKeysError,
        },
        {
          description: 'the key set is empty',
          header: { alg: 'RS256' },
          keys: [],
          expectedError: JwkExtractorInvalidArgumentError,
        },
      ])(
        'should return false and log the error when $description',
        async ({ header, keys, expectedError }) => {
          // Arrange
          const logErrorSpy = vi.spyOn(loggerService, 'logError');

          vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue(
            header
          );

          // Act
          const result = await firstValueFrom(
            tokenValidationService.validateSignatureIdToken(
              rs256IdToken,
              { keys },
              { configId: 'configId1' }
            )
          );

          // Assert
          expect(result).toBe(false);
          expect(logErrorSpy).toHaveBeenCalledExactlyOnceWith(
            { configId: 'configId1' },
            expectedError
          );
        }
      );
    });

    describe('EdDSA (Ed25519)', () => {
      const kid = 'ed25519-key';
      const configuration = { configId: 'configId1' };
      const rsaKey = { kty: 'RSA', use: 'sig', kid: 'rsa-key', e: 'AQAB' };
      let subtle: SubtleCrypto;
      let privateKey: CryptoKey;
      let publicJwk: JsonWebKey;
      const encode = (value: object): string =>
        base64url.stringify(new TextEncoder().encode(JSON.stringify(value)), {
          pad: false,
        });

      async function signIdToken(header: object): Promise<string> {
        const signingInput = `${encode(header)}.${encode({ sub: '123456' })}`;
        const signature = await subtle.sign(
          { name: 'Ed25519' },
          privateKey,
          new TextEncoder().encode(signingInput)
        );

        return `${signingInput}.${base64url.stringify(new Uint8Array(signature), { pad: false })}`;
      }

      function mockTokenParts(idToken: string, header: object): void {
        const [encodedHeader, payload, signature] = idToken.split('.');

        vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue(
          header
        );
        vi.spyOn(
          tokenHelperService,
          'getSigningInputFromToken'
        ).mockReturnValue(`${encodedHeader}.${payload}`);
        vi.spyOn(tokenHelperService, 'getSignatureFromToken').mockReturnValue(
          signature
        );
      }

      const validate = (idToken: string, keys: object[]): Promise<boolean> =>
        firstValueFrom(
          tokenValidationService.validateSignatureIdToken(
            idToken,
            { keys },
            configuration
          )
        );

      beforeEach(async () => {
        subtle = TestBed.inject(CryptoService).getCrypto().subtle;
        const keyPair = (await subtle.generateKey({ name: 'Ed25519' }, true, [
          'sign',
          'verify',
        ])) as CryptoKeyPair;

        privateKey = keyPair.privateKey;
        publicJwk = {
          ...(await subtle.exportKey('jwk', keyPair.publicKey)),
          kid,
          use: 'sig',
        } as JsonWebKey;
      });

      it('should return true for a valid signature with kid', async () => {
        // Arrange
        const header = { alg: 'EdDSA', typ: 'JWT', kid };
        const idToken = await signIdToken(header);

        mockTokenParts(idToken, header);

        // Act
        const result = await validate(idToken, [rsaKey, publicJwk]);

        // Assert
        expect(publicJwk.kty).toEqual('OKP');
        expect(result).toBe(true);
      });

      it('should return true for a valid signature with the RFC 9864 alg Ed25519', async () => {
        // Arrange
        const header = { alg: 'Ed25519', typ: 'JWT', kid };
        const idToken = await signIdToken(header);

        mockTokenParts(idToken, header);

        // Act
        const result = await validate(idToken, [publicJwk]);

        // Assert
        expect(result).toBe(true);
      });

      it('should skip OKP keys of other curves when there is no kid', async () => {
        // Arrange
        const header = { alg: 'EdDSA', typ: 'JWT' };
        const idToken = await signIdToken(header);
        const x25519Key = { ...publicJwk, kid: 'x25519-key', crv: 'X25519' };

        mockTokenParts(idToken, header);

        // Act
        const result = await validate(idToken, [x25519Key, publicJwk]);

        // Assert
        expect(result).toBe(true);
      });

      it('should return true for a valid signature without kid', async () => {
        // Arrange
        const header = { alg: 'EdDSA', typ: 'JWT' };
        const idToken = await signIdToken(header);

        mockTokenParts(idToken, header);

        // Act
        const result = await validate(idToken, [rsaKey, publicJwk]);

        // Assert
        expect(result).toBe(true);
      });

      it('should return false for a tampered payload', async () => {
        // Arrange
        const header = { alg: 'EdDSA', typ: 'JWT', kid };
        const [encodedHeader, , signature] = (await signIdToken(header)).split(
          '.'
        );
        const tamperedIdToken = `${encodedHeader}.${encode({ sub: 'attacker' })}.${signature}`;

        mockTokenParts(tamperedIdToken, header);

        // Act
        const result = await validate(tamperedIdToken, [publicJwk]);

        // Assert
        expect(result).toBe(false);
      });

      it('should return false and log a warning if the browser does not support Ed25519', async () => {
        // Arrange
        const header = { alg: 'EdDSA', typ: 'JWT', kid };
        const idToken = await signIdToken(header);
        const logWarningSpy = vi.spyOn(loggerService, 'logWarning');

        mockTokenParts(idToken, header);
        vi.spyOn(
          jwkWindowCryptoService,
          'importVerificationKey'
        ).mockRejectedValue(
          new DOMException('Unrecognized name.', 'NotSupportedError')
        );

        // Act
        const result = await validate(idToken, [publicJwk]);

        // Assert
        expect(result).toBe(false);
        expect(logWarningSpy).toHaveBeenCalledWith(
          configuration,
          'could not verify id_token signature with alg EdDSA',
          expect.anything()
        );
      });

      it('should still error for other algorithms if the key import fails', async () => {
        // Arrange
        vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue({
          alg: 'RS256',
        });
        vi.spyOn(
          jwkWindowCryptoService,
          'importVerificationKey'
        ).mockRejectedValue(new Error('import failed'));

        // Act & Assert
        await expect(
          validate('header.payload.signature', [rsaKey])
        ).rejects.toThrow('import failed');
      });
    });

    describe('ML-DSA (RFC 9964)', () => {
      const configuration = { configId: 'configId1' };
      const algs = ['ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87'];
      const encode = (value: object): string =>
        base64url.stringify(new TextEncoder().encode(JSON.stringify(value)), {
          pad: false,
        });
      let subtle: SubtleCrypto;

      async function createKey(
        alg: string,
        kid: string
      ): Promise<{ privateKey: CryptoKey; publicJwk: JsonWebKey }> {
        const keyPair = (await subtle.generateKey({ name: alg }, true, [
          'sign',
          'verify',
        ])) as CryptoKeyPair;

        return {
          privateKey: keyPair.privateKey,
          publicJwk: {
            ...(await subtle.exportKey('jwk', keyPair.publicKey)),
            kid,
            use: 'sig',
          } as JsonWebKey,
        };
      }

      async function signIdToken(
        header: { alg: string; kid?: string },
        privateKey: CryptoKey,
        signingAlg = header.alg
      ): Promise<string> {
        const signingInput = `${encode(header)}.${encode({ sub: '123456' })}`;
        const signature = await subtle.sign(
          { name: signingAlg },
          privateKey,
          new TextEncoder().encode(signingInput)
        );

        return `${signingInput}.${base64url.stringify(new Uint8Array(signature), { pad: false })}`;
      }

      function validate(
        idToken: string,
        header: object,
        keys: object[]
      ): Promise<boolean> {
        const [encodedHeader, payload, signature] = idToken.split('.');

        vi.spyOn(tokenHelperService, 'getHeaderFromToken').mockReturnValue(
          header
        );
        vi.spyOn(
          tokenHelperService,
          'getSigningInputFromToken'
        ).mockReturnValue(`${encodedHeader}.${payload}`);
        vi.spyOn(tokenHelperService, 'getSignatureFromToken').mockReturnValue(
          signature
        );

        return firstValueFrom(
          tokenValidationService.validateSignatureIdToken(
            idToken,
            { keys },
            configuration
          )
        );
      }

      beforeEach(() => {
        subtle = TestBed.inject(CryptoService).getCrypto().subtle;
      });

      it.each(algs)(
        'should return true for a valid %s signature with and without kid',
        async (alg) => {
          // Arrange
          const { privateKey, publicJwk } = await createKey(alg, 'key-1');
          const withKid = { alg, kid: 'key-1' };
          const withoutKid = { alg };
          // Act
          const results = [
            await validate(await signIdToken(withKid, privateKey), withKid, [
              publicJwk,
            ]),
            await validate(
              await signIdToken(withoutKid, privateKey),
              withoutKid,
              [publicJwk]
            ),
          ];

          // Assert
          expect(publicJwk.kty).toEqual('AKP');
          expect(results).toEqual([true, true]);
        }
      );

      it('should skip AKP keys with another alg when there is no kid', async () => {
        // Arrange
        const header = { alg: 'ML-DSA-65' };
        const other = await createKey('ML-DSA-44', 'key-1');
        const { privateKey, publicJwk } = await createKey(header.alg, 'key-2');
        const idToken = await signIdToken(header, privateKey);
        // Act
        const result = await validate(idToken, header, [
          other.publicJwk,
          publicJwk,
        ]);

        // Assert
        expect(result).toBe(true);
      });

      it('should return false if the alg of the token is not the alg of the key', async () => {
        // Arrange
        const header = { alg: 'ML-DSA-65', kid: 'key-1' };
        const { privateKey, publicJwk } = await createKey('ML-DSA-44', 'key-1');
        const idToken = await signIdToken(header, privateKey, 'ML-DSA-44');
        // Act
        const result = await validate(idToken, header, [publicJwk]);

        // Assert
        expect(result).toBe(false);
      });

      it('should return false if the key has no alg', async () => {
        // Arrange
        const header = { alg: 'ML-DSA-65', kid: 'key-1' };
        const { privateKey, publicJwk } = await createKey(header.alg, 'key-1');
        const idToken = await signIdToken(header, privateKey);
        // Act
        const result = await validate(idToken, header, [
          { ...publicJwk, alg: undefined },
        ]);

        // Assert
        expect(result).toBe(false);
      });

      it('should return false for a tampered payload and for the key of someone else', async () => {
        // Arrange
        const header = { alg: 'ML-DSA-65', kid: 'key-1' };
        const { privateKey, publicJwk } = await createKey(header.alg, 'key-1');
        const other = await createKey(header.alg, 'key-1');
        const idToken = await signIdToken(header, privateKey);
        const [encodedHeader, , signature] = idToken.split('.');
        const tampered = `${encodedHeader}.${encode({ sub: 'attacker' })}.${signature}`;
        // Act
        const results = [
          await validate(tampered, header, [publicJwk]),
          await validate(idToken, header, [other.publicJwk]),
        ];

        // Assert
        expect(results).toEqual([false, false]);
      });

      it('should return false and log a warning if the browser does not support ML-DSA', async () => {
        // Arrange
        const header = { alg: 'ML-DSA-65', kid: 'key-1' };
        const { privateKey, publicJwk } = await createKey(header.alg, 'key-1');
        const idToken = await signIdToken(header, privateKey);
        const logWarningSpy = vi.spyOn(loggerService, 'logWarning');

        vi.spyOn(
          jwkWindowCryptoService,
          'importVerificationKey'
        ).mockRejectedValue(
          new DOMException('Unrecognized name.', 'NotSupportedError')
        );

        // Act
        const result = await validate(idToken, header, [publicJwk]);

        // Assert
        expect(result).toBe(false);
        expect(logWarningSpy).toHaveBeenCalledWith(
          configuration,
          'could not verify id_token signature with alg ML-DSA-65',
          expect.anything()
        );
      });
    });
  });

  describe('validateIdTokenAtHash', () => {
    it('should return true if sha is sha256 and generated hash equals atHash param', async () => {
      // Arrange
      const accessToken = 'iGU3DhbPoDljiYtr0oepxi7zpT8BsjdU7aaXcdq-DPk';
      const atHash = '-ODC_7Go_UIUTC8nP4k2cA';
      // Act
      const result = await firstValueFrom(
        tokenValidationService.validateIdTokenAtHash(
          accessToken,
          atHash,
          '256',
          { configId: 'configId1' }
        )
      );

      // Assert
      expect(result).toBe(true);
    });

    it.each(['256', '384', '512'])(
      'should return false if sha is sha%s and generated hash does not equal atHash param',
      async (sha) => {
        // Act
        const result = await firstValueFrom(
          tokenValidationService.validateIdTokenAtHash(b2cToken, 'bad', sha, {
            configId: 'configId1',
          })
        );

        // Assert
        expect(result).toBe(false);
      }
    );

    it('should return true if sha is sha256 and generated hash does equal atHash param', async () => {
      // Arrange
      vi.spyOn(jwtWindowCryptoService, 'generateAtHash')
        .mockReturnValueOnce(of('notEqualsGood'))
        .mockReturnValueOnce(of('good'));

      // Act
      const result = await firstValueFrom(
        tokenValidationService.validateIdTokenAtHash(b2cToken, 'good', '256', {
          configId: 'configId1',
        })
      );

      // Assert
      expect(result).toBe(true);
    });

    describe('EdDSA', () => {
      const accessToken = 'iGU3DhbPoDljiYtr0oepxi7zpT8BsjdU7aaXcdq-DPk';
      const sha256AtHash = '-ODC_7Go_UIUTC8nP4k2cA';
      const sha512AtHash = 'KfkjN6Io0IcgeW4Zu1Gnh1ONa4OkFvxbY7EukMSkx34';
      const validate = (atHash: string, alg: string): Promise<boolean> =>
        firstValueFrom(
          tokenValidationService.validateIdTokenAtHash(
            accessToken,
            atHash,
            alg,
            { configId: 'configId1' }
          )
        );

      it.each(['EdDSA', 'Ed25519'])(
        'should return true for %s if atHash is the SHA-512 hash',
        async (alg) => {
          // Act
          const result = await validate(sha512AtHash, alg);

          // Assert
          expect(result).toBe(true);
        }
      );

      it.each(['EdDSA', 'Ed25519'])(
        'should return false for %s if atHash is the SHA-256 hash',
        async (alg) => {
          // Act
          const result = await validate(sha256AtHash, alg);

          // Assert
          expect(result).toBe(false);
        }
      );

      it.each(['RS256', 'ES256', 'PS256'])(
        'should keep using SHA-256 for %s',
        async (alg) => {
          // Act
          const result = await validate(sha256AtHash, alg);

          // Assert
          expect(result).toBe(true);
        }
      );
    });

    describe('ML-DSA', () => {
      // Example of the OpenID Connect Token Hash Algorithm Implementer's Guide
      const accessToken =
        'YmJiZTAwYmYtMzgyOC00NzhkLTkyOTItNjJjNDM3MGYzOWIy9sFhvH8K_x8UIHj1osisS57f5DduL';

      it.each(['ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87'])(
        'should use SHAKE256 with 64 bytes of output for %s',
        async (alg) => {
          // Arrange
          const validate = (atHash: string): Promise<boolean> =>
            firstValueFrom(
              tokenValidationService.validateIdTokenAtHash(
                accessToken,
                atHash,
                alg,
                { configId: 'configId1' }
              )
            );
          // Act
          const shake256Result = await validate(
            'sB_U72jyb0WgtX8TsVoqJnm6CD295W9gfSDRxkilB3I'
          );
          const sha256Result = await validate('xsZZrUssMXjL3FBlzoSh2g');

          // Assert
          expect(shake256Result).toBe(true);
          expect(sha256Result).toBe(false);
        }
      );
    });
  });

  describe('validateStateFromHashCallback', () => {
    it.each([
      { description: 'match', localState: 'sssd', expected: true },
      { description: 'do not match', localState: 'bad', expected: false },
    ])(
      'should return $expected when state and local state $description',
      ({ localState, expected }) => {
        // Act
        const result = tokenValidationService.validateStateFromHashCallback(
          'sssd',
          localState,
          { configId: 'configId1' }
        );

        // Assert
        expect(result).toEqual(expected);
      }
    );
  });

  describe('validateIdTokenExpNotExpired', () => {
    it.each([
      {
        description: 'getTokenExpirationDate returns null',
        expirationDate: null as unknown as Date,
        idToken: 'idToken',
      },
      {
        description: 'token is expired',
        expirationDate: new Date(1589210086 * 1000),
        idToken: b2cToken,
      },
    ])(
      'should return false when $description',
      ({ expirationDate, idToken }) => {
        // Arrange
        vi.spyOn(tokenHelperService, 'getTokenExpirationDate').mockReturnValue(
          expirationDate
        );

        // Act
        const notExpired = tokenValidationService.validateIdTokenExpNotExpired(
          idToken,
          { configId: 'configId1' },
          0
        );

        // Assert
        expect(notExpired).toBe(false);
      }
    );
  });

  describe('validateAccessTokenNotExpired', () => {
    it.each([
      {
        // Mon Jan 19 1970 10:26:50 GMT+0100,
        description: 'a date in the past',
        date: new Date(1589210086),
        offsetSeconds: 0,
        expectedResult: false,
      },
      {
        // Sun Nov 01 2550 00:00:00 GMT+0100
        description: 'a date in the future',
        date: new Date(2550, 10),
        offsetSeconds: 0,
        expectedResult: true,
      },
      {
        description: 'no date',
        date: null,
        offsetSeconds: 300,
        expectedResult: true,
      },
    ])(
      'should return $expectedResult if $description is given with an offset of $offsetSeconds',
      ({ date, offsetSeconds, expectedResult }) => {
        // Act
        const notExpired = tokenValidationService.validateAccessTokenNotExpired(
          date as Date,
          { configId: 'configId1' },
          offsetSeconds
        );

        // Assert
        expect(notExpired).toEqual(expectedResult);
      }
    );
  });

  describe('hasIdTokenExpired', () => {
    it('should return true if token has expired', () => {
      // Arrange
      vi.spyOn(tokenHelperService, 'getTokenExpirationDate').mockReturnValue(
        new Date(1589210086 * 1000)
      );

      // Act
      const result = tokenValidationService.hasIdTokenExpired(b2cToken, {
        configId: 'configId1',
      });

      // Assert
      expect(result).toBe(true);
    });

    it.each([
      {
        // expires 60 seconds after "now"; an offset of 30 seconds keeps it valid
        description: 'an offset of 30s',
        offsetSeconds: 30,
        expected: false,
      },
      {
        // expires 60 seconds after "now"; an offset of 90 seconds treats it as expired
        description: 'an offset of 90s',
        offsetSeconds: 90,
        expected: true,
      },
    ])(
      'should return $expected if the token expires in 60s and $description is used',
      ({ offsetSeconds, expected }) => {
        // Arrange
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2050-02-12T08:00:00.000Z'));

        try {
          vi.spyOn(
            tokenHelperService,
            'getTokenExpirationDate'
          ).mockReturnValue(new Date('2050-02-12T08:01:00.000Z'));

          // Act
          const result = tokenValidationService.hasIdTokenExpired(
            'idToken',
            { configId: 'configId1' },
            offsetSeconds
          );

          // Assert
          expect(result).toBe(expected);
        } finally {
          vi.useRealTimers();
        }
      }
    );
  });
});
