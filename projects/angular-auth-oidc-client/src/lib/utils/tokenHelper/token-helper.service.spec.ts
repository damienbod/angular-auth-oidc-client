import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { mockProvider } from '../../../test/auto-mock';
import { LoggerService } from '../../logging/services/logger.service';
import { TokenHelperService } from './token-helper.service';

describe('TokenHelperService', () => {
  let tokenHelperService: TokenHelperService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [mockProvider(LoggerService)],
    });
  });

  beforeEach(() => {
    tokenHelperService = TestBed.inject(TokenHelperService);
  });

  it('should create', () => {
    expect(tokenHelperService).toBeTruthy();
  });

  describe('getTokenExpirationDate', () => {
    it('should return the current date (second precision) if param has no property exp', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-01-01T12:34:56.789Z'));

      try {
        const result = tokenHelperService.getTokenExpirationDate({});

        expect(result).toEqual(new Date('2026-01-01T12:34:56.000Z'));
      } finally {
        vi.useRealTimers();
      }
    });

    it('should return correct date if param has property exp', () => {
      const expectedDate = new Date(0);

      expectedDate.setUTCSeconds(123);

      const result = tokenHelperService.getTokenExpirationDate({
        exp: 123,
      });

      expect(expectedDate.toString()).toEqual(result.toString());
    });
  });

  describe('getSigningInputFromToken', () => {
    it('should return empty string if token is not valid', () => {
      const result = tokenHelperService.getSigningInputFromToken('', true, {
        configId: 'configId1',
      });

      expect(result).toBe('');
    });

    it('should return string if token is valid', () => {
      const token = 'a.valid.token';
      const result = tokenHelperService.getSigningInputFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toBe('a.valid');
    });
  });

  describe('getPayloadFromToken', () => {
    it('should return not null if token is undefined, encode is false', () => {
      const result = tokenHelperService.getPayloadFromToken(undefined, false, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is undefined, encode is true', () => {
      const result = tokenHelperService.getPayloadFromToken(undefined, true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is null, encode is true', () => {
      const result = tokenHelperService.getPayloadFromToken(null, true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is empty, encode is true', () => {
      const result = tokenHelperService.getPayloadFromToken('', true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token has no points, encode is true', () => {
      const result = tokenHelperService.getPayloadFromToken(
        'testStringWithoutDots',
        true,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return not null if token has no points, encode is false', () => {
      const result = tokenHelperService.getPayloadFromToken(
        'testStringWithoutDots',
        false,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return not null if token has only one point, encode is false', () => {
      const result = tokenHelperService.getPayloadFromToken(
        'testStringWith.dot',
        false,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return the raw payload of a token with plain parts when encode is true', () => {
      const token = 'abc.def.ghi';
      const expected = 'def';
      const result = tokenHelperService.getPayloadFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw payload without decoding it when encode is true', () => {
      const token = 'abc.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.ghi';
      const expected = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const result = tokenHelperService.getPayloadFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw payload when the other parts are padded and encode is true', () => {
      const token =
        'SGVsbG8gV29ybGQgMTIzIQ==.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.SGVsbG8gV29ybGQgMTIzIQ==';
      const expected = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const result = tokenHelperService.getPayloadFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded payload when encode is false', () => {
      const token = 'abc.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.ghi';
      const expected = JSON.parse('{ "text" : "Hello World 123!"}');
      const result = tokenHelperService.getPayloadFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded payload when the other parts are padded and encode is false', () => {
      const token =
        'SGVsbG8gV29ybGQgMTIzIQ==.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.SGVsbG8gV29ybGQgMTIzIQ==';
      const expected = JSON.parse(`{ "text" : "Hello World 123!"}`);
      const result = tokenHelperService.getPayloadFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded payload when it contains non-ASCII characters and encode is false', () => {
      const token =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJuYW1lIjoiSm9obiBEw7PDqyJ9.wMn-1oLWnxKJolMGb7YKnlwjqusWf4xnnjABgFaDkI4';
      const jsonString = `{ "name" : "John D\xF3\xEB" }`;
      const expected = JSON.parse(jsonString);
      const result = tokenHelperService.getPayloadFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded payload when it contains base64url characters and encode is false', () => {
      const token =
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9' +
        '.eyJzdWIiOiIxIiwibmFtZSI6IkpvaG4gRF83NDc377-977-9MDEiLCJhZG1pbiI6dHJ1ZSwiaWF0IjoxNTE2MjI0MjQyfQ' +
        '.RqIi_sO2g592anknIvfks4p7kPy8mOcN0YZUHz-8pFw';
      const jsonString = `{ "admin": true, "sub": "1", "iat": 1516224242 }`;
      const expected = JSON.parse(jsonString);
      const result = tokenHelperService.getPayloadFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expect.objectContaining(expected));
    });

    it('should return an empty object when no configuration is given', () => {
      const token = 'abc.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.ghi';
      const result = tokenHelperService.getPayloadFromToken(token, false, null);

      expect(result).toEqual({});
    });

    it('should throw "Illegal base64url string!" when the payload length % 4 is 1', () => {
      // Arrange
      const token = 'abc.abcde.ghi';
      // Act
      const act = (): unknown =>
        tokenHelperService.getPayloadFromToken(token, false, {
          configId: 'configId1',
        });

      // Assert
      expect(act).toThrow('Illegal base64url string!');
    });

    it('should throw a JSON syntax error when the payload part is empty', () => {
      // Arrange
      const token = 'abc..ghi';
      // Act
      const act = (): unknown =>
        tokenHelperService.getPayloadFromToken(token, false, {
          configId: 'configId1',
        });

      // Assert
      expect(act).toThrow(SyntaxError);
    });

    it('should fall back to the raw binary string when the payload is not valid UTF-8', () => {
      // Arrange
      // base64url of the bytes `{"name":"` + 0xFF + `"}` (lone 0xFF is invalid UTF-8)
      const token = 'abc.eyJuYW1lIjoi_yJ9.ghi';
      // Act
      const result = tokenHelperService.getPayloadFromToken(token, false, {
        configId: 'configId1',
      });

      // Assert
      expect(result).toEqual({ name: '\xFF' });
    });
  });

  describe('getHeaderFromToken', () => {
    it('should return not null if token is undefined, encode is false', () => {
      const result = tokenHelperService.getHeaderFromToken(undefined, false, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is undefined, encode is true', () => {
      const result = tokenHelperService.getHeaderFromToken(undefined, true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is null, encode is true', () => {
      const result = tokenHelperService.getHeaderFromToken(null, true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is empty, encode is true', () => {
      const result = tokenHelperService.getHeaderFromToken('', true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token has no points, encode is true', () => {
      const result = tokenHelperService.getHeaderFromToken(
        'testStringWithoutDots',
        true,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return not null if token has no points, encode is false', () => {
      const result = tokenHelperService.getHeaderFromToken(
        'testStringWithoutDots',
        false,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return not null if token has only one point, encode is false', () => {
      const result = tokenHelperService.getHeaderFromToken(
        'testStringWith.dot',
        false,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return the raw header of a token with plain parts when encode is true', () => {
      const token = 'abc.def.ghi';
      const expected = 'abc';
      const result = tokenHelperService.getHeaderFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw header without decoding it when encode is true', () => {
      const token = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.def.ghi';
      const expected = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const result = tokenHelperService.getHeaderFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded header when encode is false', () => {
      const token = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.def.ghi';
      const expected = JSON.parse(`{ "text" : "Hello World 123!"}`);
      const result = tokenHelperService.getHeaderFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded header when the other parts are padded and encode is false', () => {
      const token =
        'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.SGVsbG8gV29ybGQgMTIzIQ==.SGVsbG8gV29ybGQgMTIzIQ==';
      const expected = JSON.parse(`{ "text" : "Hello World 123!"}`);
      const result = tokenHelperService.getHeaderFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw header independent of the payload when encode is true', () => {
      const token = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.abc.ghi';
      const expected = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const result = tokenHelperService.getHeaderFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw header when the other parts are padded and encode is true', () => {
      const token =
        'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.SGVsbG8gV29ybGQgMTIzIQ==.SGVsbG8gV29ybGQgMTIzIQ==';
      const expected = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const result = tokenHelperService.getHeaderFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded header when the header itself is padded and encode is false', () => {
      const token =
        'eyJ0ZXh0IjogIkhlbGxvIFdvcmxkIDEyMyEifQ=.SGVsbG8gV29ybGQgMTIzIQ==.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const expected = JSON.parse(`{"text": "Hello World 123!"}`);
      const result = tokenHelperService.getHeaderFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });
  });

  describe('getSignatureFromToken', () => {
    it('should return not null if token is undefined, encode is false', () => {
      const result = tokenHelperService.getSignatureFromToken(
        undefined,
        false,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return not null if token is undefined, encode is true', () => {
      const result = tokenHelperService.getSignatureFromToken(undefined, true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is null, encode is true', () => {
      const result = tokenHelperService.getSignatureFromToken(null, true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token is empty, encode is true', () => {
      const result = tokenHelperService.getSignatureFromToken('', true, {
        configId: 'configId1',
      });

      expect(result).toEqual({});
    });

    it('should return not null if token has no points, encode is true', () => {
      const result = tokenHelperService.getSignatureFromToken(
        'testStringWithoutDots',
        true,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return not null if token has no points, encode is false', () => {
      const result = tokenHelperService.getSignatureFromToken(
        'testStringWithoutDots',
        false,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return not null if token has only one point, encode is false', () => {
      const result = tokenHelperService.getSignatureFromToken(
        'testStringWith.dot',
        false,
        { configId: 'configId1' }
      );

      expect(result).toEqual({});
    });

    it('should return the raw signature of a token with plain parts when encode is true', () => {
      const token = 'abc.def.ghi';
      const expected = 'ghi';
      const result = tokenHelperService.getSignatureFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw signature without decoding it when encode is true', () => {
      const token = 'def.ghi.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const expected = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const result = tokenHelperService.getSignatureFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded signature when encode is false', () => {
      const token = 'def.ghi.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const expected = JSON.parse(`{ "text" : "Hello World 123!"}`);
      const result = tokenHelperService.getSignatureFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the decoded signature when the other parts are padded and encode is false', () => {
      const token =
        'SGVsbG8gV29ybGQgMTIzIQ==.SGVsbG8gV29ybGQgMTIzIQ==.eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9';
      const expected = JSON.parse(`{ "text" : "Hello World 123!"}`);
      const result = tokenHelperService.getSignatureFromToken(token, false, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw signature independent of the header when encode is true', () => {
      const token = 'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.abc.ghi';
      const expected = 'ghi';
      const result = tokenHelperService.getSignatureFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });

    it('should return the raw signature when the signature itself is padded and encode is true', () => {
      const token =
        'eyAidGV4dCIgOiAiSGVsbG8gV29ybGQgMTIzISJ9.SGVsbG8gV29ybGQgMTIzIQ==.SGVsbG8gV29ybGQgMTIzIQ==';
      const expected = 'SGVsbG8gV29ybGQgMTIzIQ==';
      const result = tokenHelperService.getSignatureFromToken(token, true, {
        configId: 'configId1',
      });

      expect(result).toEqual(expected);
    });
  });
});

describe('TokenHelperService without defaultView', () => {
  let tokenHelperService: TokenHelperService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        mockProvider(LoggerService),
        { provide: DOCUMENT, useValue: { defaultView: null } },
      ],
    });

    tokenHelperService = TestBed.inject(TokenHelperService);
  });

  it('should decode the payload when defaultView is null (SSR)', () => {
    const token = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiLDpMO2w7wifQ.sig';
    const result = tokenHelperService.getPayloadFromToken(token, false, {
      configId: 'configId1',
    });

    expect(result).toEqual({ sub: 'äöü' });
  });
});
