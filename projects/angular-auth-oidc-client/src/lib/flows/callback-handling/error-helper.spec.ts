import { describe, expect, it } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { isNetworkError } from './error-helper';

describe('error helper', () => {
  describe('isNetworkError ', () => {
    const HTTP_ERROR = new HttpErrorResponse({});
    const CONNECTION_ERROR = new HttpErrorResponse({
      error: new ProgressEvent('error'),
      status: 0,
      statusText: 'Unknown Error',
      url: 'https://identity-server.test/openid-connect/token',
    });
    const UNKNOWN_CONNECTION_ERROR = new HttpErrorResponse({
      error: new Error('error'),
      status: 0,
      statusText: 'Unknown Error',
      url: 'https://identity-server.test/openid-connect/token',
    });
    const PARTIAL_CONNECTION_ERROR = new HttpErrorResponse({
      error: new ProgressEvent('error'),
      status: 418, // i am a teapot
      statusText: 'Unknown Error',
      url: 'https://identity-server.test/openid-connect/token',
    });

    it('should return true on http error with status = 0', () => {
      // Act & Assert
      expect(isNetworkError(CONNECTION_ERROR)).toBe(true);
    });

    it('should return true on http error with status = 0 and unknown error', () => {
      // Act & Assert
      expect(isNetworkError(UNKNOWN_CONNECTION_ERROR)).toBe(true);
    });

    it('should return true on http error with status <> 0 and error ProgressEvent', () => {
      // Act & Assert
      expect(isNetworkError(PARTIAL_CONNECTION_ERROR)).toBe(true);
    });

    it('should return false on non http error', () => {
      // Act & Assert
      expect(isNetworkError(new Error('not a HttpErrorResponse'))).toBe(false);
    });

    it('should return false on string error', () => {
      // Act & Assert
      expect(isNetworkError('not a HttpErrorResponse')).toBe(false);
    });

    it('should return false on undefined', () => {
      // Act & Assert
      expect(isNetworkError(undefined)).toBe(false);
    });

    it('should return false on empty http error', () => {
      // Act & Assert
      expect(isNetworkError(HTTP_ERROR)).toBe(false);
    });
  });
});
