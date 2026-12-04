import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DefaultLocalStorageService } from './default-localstorage.service';

describe('DefaultLocalStorageService', () => {
  let service: DefaultLocalStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DefaultLocalStorageService],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(DefaultLocalStorageService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('read', () => {
    it('should call localstorage.getItem', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'getItem')
        .mockReturnValue(undefined as any);

      // Act
      service.read('henlo');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(localStorage);

      expect(spy).toHaveBeenCalledWith('henlo');
    });
  });

  describe('write', () => {
    it('should call localstorage.setItem', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'setItem')
        .mockReturnValue(undefined);

      // Act
      service.write('henlo', 'furiend');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(localStorage);

      expect(spy).toHaveBeenCalledWith('henlo', 'furiend');
    });
  });

  describe('remove', () => {
    it('should call localstorage.removeItem', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'removeItem')
        .mockReturnValue(undefined);

      // Act
      service.remove('henlo');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(localStorage);

      expect(spy).toHaveBeenCalledWith('henlo');
    });
  });

  describe('clear', () => {
    it('should call localstorage.clear', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'clear')
        .mockReturnValue(undefined);

      // Act
      service.clear();

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(localStorage);
    });
  });
});
