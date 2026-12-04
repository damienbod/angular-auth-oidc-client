import { describe, expect, it } from 'vitest';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PlatformProvider } from './platform.provider';

describe('PlatformProvider Tests', () => {
  it('should create', () => {
    // Arrange
    TestBed.configureTestingModule({
      providers: [
        PlatformProvider,
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    // Act
    const service = TestBed.inject(PlatformProvider);

    // Assert
    expect(service).toBeTruthy();
  });

  it('should report isBrowser as true if isPlatformBrowser is true', () => {
    // Arrange
    TestBed.configureTestingModule({
      providers: [
        PlatformProvider,
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });

    const service = TestBed.inject(PlatformProvider);

    // Act & Assert
    expect(service.isBrowser()).toBe(true);
  });

  it('should report isBrowser as false if isPlatformBrowser is false', () => {
    // Arrange
    TestBed.configureTestingModule({
      providers: [
        PlatformProvider,
        { provide: PLATFORM_ID, useValue: 'notABrowser' },
      ],
    });

    const service = TestBed.inject(PlatformProvider);

    // Act & Assert
    expect(service.isBrowser()).toBe(false);
  });
});
