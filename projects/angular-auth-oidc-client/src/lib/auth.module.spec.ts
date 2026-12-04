import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { mockProvider } from '../test/auto-mock';
import { PASSED_CONFIG } from './auth-config';
import { AuthModule } from './auth.module';
import { ConfigurationService } from './config/config.service';
import {
  StsConfigHttpLoader,
  StsConfigLoader,
  StsConfigStaticLoader,
} from './config/loader/config-loader';

describe('AuthModule', () => {
  describe('APP_CONFIG', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [AuthModule.forRoot({ config: { authority: 'something' } })],
        providers: [mockProvider(ConfigurationService)],
      }).compileComponents();
    });

    it('should create', () => {
      // Assert
      expect(AuthModule).toBeDefined();
      expect(AuthModule.forRoot({})).toBeDefined();
    });

    it('should provide config', () => {
      // Act
      const config = TestBed.inject(PASSED_CONFIG);

      // Assert
      expect(config).toEqual({ config: { authority: 'something' } });
    });

    it('should create StsConfigStaticLoader if config is passed', () => {
      // Act
      const configLoader = TestBed.inject(StsConfigLoader);

      // Assert
      expect(configLoader instanceof StsConfigStaticLoader).toBe(true);
    });
  });

  describe('StsConfigHttpLoader', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [
          AuthModule.forRoot({
            loader: {
              provide: StsConfigLoader,
              useFactory: () => new StsConfigHttpLoader(of({})),
            },
          }),
        ],
        providers: [mockProvider(ConfigurationService)],
      }).compileComponents();
    });

    it('should use the passed StsConfigHttpLoader if a loader is passed', () => {
      // Act
      const configLoader = TestBed.inject(StsConfigLoader);

      // Assert
      expect(configLoader instanceof StsConfigHttpLoader).toBe(true);
    });
  });
});
