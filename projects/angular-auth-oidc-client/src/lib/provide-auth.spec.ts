import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedObject } from 'vitest';
import { APP_INITIALIZER } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { mockProvider } from '../test/auto-mock';
import { PASSED_CONFIG } from './auth-config';
import { ConfigurationService } from './config/config.service';
import {
  StsConfigHttpLoader,
  StsConfigLoader,
  StsConfigStaticLoader,
} from './config/loader/config-loader';
import { OidcSecurityService } from './oidc.security.service';
import { provideAuth, withAppInitializerAuthCheck } from './provide-auth';

describe('provideAuth', () => {
  describe('APP_CONFIG', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        providers: [
          provideAuth({ config: { authority: 'something' } }),
          mockProvider(ConfigurationService),
        ],
      }).compileComponents();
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
        providers: [
          provideAuth({
            loader: {
              provide: StsConfigLoader,
              useFactory: () => new StsConfigHttpLoader(of({})),
            },
          }),
          mockProvider(ConfigurationService),
        ],
      }).compileComponents();
    });

    it('should use the passed StsConfigHttpLoader if a loader is passed', () => {
      // Act
      const configLoader = TestBed.inject(StsConfigLoader);

      // Assert
      expect(configLoader instanceof StsConfigHttpLoader).toBe(true);
    });
  });

  describe('features', () => {
    let oidcSecurityServiceMock: MockedObject<OidcSecurityService>;

    beforeEach(async () => {
      oidcSecurityServiceMock = {
        checkAuthMultiple: vi
          .fn()
          .mockName('OidcSecurityService.checkAuthMultiple'),
      } as unknown as MockedObject<OidcSecurityService>;
      await TestBed.configureTestingModule({
        providers: [
          provideAuth(
            { config: { authority: 'something' } },
            withAppInitializerAuthCheck()
          ),
          mockProvider(ConfigurationService),
          {
            provide: OidcSecurityService,
            useValue: oidcSecurityServiceMock,
          },
        ],
      }).compileComponents();
    });

    it('should provide APP_INITIALIZER config', () => {
      // Act
      const config = TestBed.inject(APP_INITIALIZER);

      // Assert
      expect(
        config.length,
        'Expected an APP_INITIALIZER to be registered'
      ).toBe(1);
      expect(oidcSecurityServiceMock.checkAuthMultiple).toHaveBeenCalledTimes(
        1
      );
    });
  });
});
