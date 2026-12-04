import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CurrentUrlService } from './current-url.service';

describe('CurrentUrlService with existing Url', () => {
  let service: CurrentUrlService;
  const documentValue = {
    defaultView: { location: 'http://my-url.com?state=my-state' },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DOCUMENT,
          useValue: documentValue,
        },
      ],
    });

    service = TestBed.inject(CurrentUrlService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('getCurrentUrl', () => {
    it('should return the current URL', () => {
      // Act
      const currentUrl = service.getCurrentUrl();

      // Assert
      expect(currentUrl).toBe('http://my-url.com?state=my-state');
    });
  });

  describe('getStateParamFromCurrentUrl', () => {
    it('should return null if there is no current URL', () => {
      // Arrange
      vi.spyOn(service, 'getCurrentUrl').mockReturnValue(null);

      // Act
      const stateParam = service.getStateParamFromCurrentUrl('');

      // Assert
      expect(stateParam).toBe(null);
    });

    it('should return the state param for the URL', () => {
      // Act
      const stateParam = service.getStateParamFromCurrentUrl();

      // Assert
      expect(stateParam).toBe('my-state');
    });

    it('should return the state param for the URL if one is passed', () => {
      // Act
      const stateParam = service.getStateParamFromCurrentUrl(
        'http://my-url.com?state=my-passed-state'
      );

      // Assert
      expect(stateParam).toBe('my-passed-state');
    });

    it('should return the state param from the fragment (implicit flow)', () => {
      // Act
      const stateParam = service.getStateParamFromCurrentUrl(
        'http://my-url.com#id_token=abc&state=my-fragment-state'
      );

      // Assert
      expect(stateParam).toBe('my-fragment-state');
    });

    it('should prefer the state param from the query over the fragment', () => {
      // Act
      const stateParam = service.getStateParamFromCurrentUrl(
        'http://my-url.com?state=query-state#state=fragment-state'
      );

      // Assert
      expect(stateParam).toBe('query-state');
    });

    it('should return the state param for the URL if one is passed as empty string', () => {
      // Act
      const stateParam = service.getStateParamFromCurrentUrl('');

      // Assert
      expect(stateParam).toBe('my-state');
    });

    it('should return the state param for the URL if one is passed as null', () => {
      // Act
      const stateParam = service.getStateParamFromCurrentUrl(
        null as unknown as string
      );

      // Assert
      expect(stateParam).toBe('my-state');
    });

    it('should return the state param for the URL if one is passed as undefined', () => {
      // Act
      const stateParam = service.getStateParamFromCurrentUrl(undefined);

      // Assert
      expect(stateParam).toBe('my-state');
    });
  });
});

describe('CurrentUrlService without defaultView', () => {
  let service: CurrentUrlService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DOCUMENT,
          useValue: {},
        },
      ],
    });

    service = TestBed.inject(CurrentUrlService);
  });

  describe('getCurrentUrl', () => {
    it('should return null when defaultView is not available', () => {
      // Act
      const currentUrl = service.getCurrentUrl();

      // Assert
      expect(currentUrl).toBeNull();
    });
  });
});
