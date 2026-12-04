import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CryptoService } from '../utils/crypto/crypto.service';
import { JwtWindowCryptoService } from './jwt-window-crypto.service';

describe('JwtWindowCryptoService', () => {
  let service: JwtWindowCryptoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [JwtWindowCryptoService, CryptoService],
    });
  });

  beforeEach(() => {
    service = TestBed.inject(JwtWindowCryptoService);
  });

  it('should create', () => {
    // Assert
    expect(service).toBeTruthy();
  });

  describe('generateCodeChallenge', () => {
    it('should return good result with correct codeVerifier', async () => {
      // Arrange
      const outcome = 'R2TWD45Vtcf_kfAqjuE3LMSRF3JDE5fsFndnn6-a0nQ';
      // Act
      const value = await firstValueFrom(
        service.generateCodeChallenge('44445543344242132145455aaabbdc3b4')
      );

      // Assert
      expect(value).toBe(outcome);
    });
  });
});
