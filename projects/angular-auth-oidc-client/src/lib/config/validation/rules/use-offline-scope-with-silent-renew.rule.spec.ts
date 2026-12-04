import { describe, expect, it } from 'vitest';
import { OpenIdConfiguration } from '../../openid-configuration';
import { useOfflineScopeWithSilentRenew } from './use-offline-scope-with-silent-renew.rule';

describe('useOfflineScopeWithSilentRenew', () => {
  const createConfig = (
    overrides: Partial<OpenIdConfiguration> = {}
  ): OpenIdConfiguration => ({
    silentRenew: true,
    useRefreshToken: true,
    scope: 'openid profile',
    ...overrides,
  });

  it('should return a warning when refresh tokens are used without offline_access', () => {
    // Act
    const result = useOfflineScopeWithSilentRenew(createConfig());

    // Assert
    expect(result).toEqual({
      result: false,
      messages: [
        'When using silent renew and refresh tokens the `offline_access` scope is often required. If your provider supports this without it, set `disableRefreshTokenOfflineAccessScopeWarning` to suppress this warning.',
      ],
      level: 'warning',
    });
  });

  it('should return a positive result when the warning is disabled explicitly', () => {
    // Act
    const result = useOfflineScopeWithSilentRenew(
      createConfig({
        disableRefreshTokenOfflineAccessScopeWarning: true,
      })
    );

    // Assert
    expect(result).toEqual({
      result: true,
      messages: [],
      level: 'none',
    });
  });

  it('should return a positive result when offline_access is included', () => {
    // Act
    const result = useOfflineScopeWithSilentRenew(
      createConfig({
        scope: 'openid profile offline_access',
      })
    );

    // Assert
    expect(result).toEqual({
      result: true,
      messages: [],
      level: 'none',
    });
  });
});
