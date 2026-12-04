import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DefaultSessionStorageService } from './default-sessionstorage.service';

describe('DefaultSessionStorageService', () => {
  let service: DefaultSessionStorageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DefaultSessionStorageService],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(DefaultSessionStorageService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('read', () => {
    it('should call sessionstorage.getItem', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'getItem')
        .mockReturnValue(undefined as any);

      // Act
      service.read('henlo');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(sessionStorage);

      expect(spy).toHaveBeenCalledWith('henlo');
    });
  });

  describe('write', () => {
    it('should call sessionstorage.setItem', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'setItem')
        .mockReturnValue(undefined);

      // Act
      service.write('henlo', 'furiend');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(sessionStorage);

      expect(spy).toHaveBeenCalledWith('henlo', 'furiend');
    });
  });

  describe('remove', () => {
    it('should call sessionstorage.removeItem', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'removeItem')
        .mockReturnValue(undefined);

      // Act
      service.remove('henlo');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(sessionStorage);

      expect(spy).toHaveBeenCalledWith('henlo');
    });
  });

  describe('clear', () => {
    it('should call sessionstorage.clear', () => {
      // Arrange
      const spy = vi
        .spyOn(Storage.prototype, 'clear')
        .mockReturnValue(undefined);

      // Act
      service.clear();

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.contexts[0]).toBe(sessionStorage);
    });
  });
});
