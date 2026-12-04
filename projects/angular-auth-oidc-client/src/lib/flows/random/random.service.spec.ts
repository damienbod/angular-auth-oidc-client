import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { mockProvider } from '../../../test/auto-mock';
import { LoggerService } from '../../logging/services/logger.service';
import { CryptoService } from '../../utils/crypto/crypto.service';
import { RandomService } from './random.service';

describe('RandomService Tests', () => {
  let randomService: RandomService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [RandomService, mockProvider(LoggerService), CryptoService],
    });
  });

  beforeEach(() => {
    randomService = TestBed.inject(RandomService);
  });

  it('should create', () => {
    // Assert
    expect(randomService).toBeTruthy();
  });

  it('should be not equal', () => {
    // Act
    const r1 = randomService.createRandom(45, { configId: 'configId1' });
    const r2 = randomService.createRandom(45, { configId: 'configId1' });

    // Assert
    expect(r1).not.toEqual(r2);
  });

  it('should return the correct length for a high number', () => {
    // Act
    const r1 = randomService.createRandom(79, { configId: 'configId1' });
    const result = r1.length;

    // Assert
    expect(result).toBe(79);
  });

  it('should return the correct length for a small number', () => {
    // Act
    const r1 = randomService.createRandom(7, { configId: 'configId1' });
    const result = r1.length;

    // Assert
    expect(result).toBe(7);
  });

  it('should return the correct length for 0', () => {
    // Act
    const r1 = randomService.createRandom(0, { configId: 'configId1' });
    const result = r1.length;

    // Assert
    expect(result).toBe(0);
    expect(r1).toBe('');
  });

  for (let index = 1; index < 7; index++) {
    it('should return 10 or more characters when called with numbers less than 7', () => {
      // Arrange
      const requiredLengthSmallerThenSeven = index;
      const fallbackLength = 10;
      // Act
      const r1 = randomService.createRandom(requiredLengthSmallerThenSeven, {
        configId: 'configId1',
      });

      // Assert
      expect(r1.length).toBeGreaterThanOrEqual(fallbackLength);
    });
  }

  it.each([7, 8, 10, 40, 43, 67, 128])(
    'should return exactly the required length for %i',
    (requiredLength) => {
      // Act
      const r1 = randomService.createRandom(requiredLength, {
        configId: 'configId1',
      });

      // Assert
      expect(r1.length).toBe(requiredLength);
    }
  );
});
