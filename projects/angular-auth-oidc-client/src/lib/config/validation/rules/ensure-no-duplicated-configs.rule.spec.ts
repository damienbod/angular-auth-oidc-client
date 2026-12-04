import { describe, expect, it } from 'vitest';
import { OpenIdConfiguration } from '../../openid-configuration';
import { ensureNoDuplicatedConfigsRule } from './ensure-no-duplicated-configs.rule';

describe('ensureNoDuplicatedConfigsRule', () => {
  const createConfig = (
    overrides: Partial<OpenIdConfiguration> = {}
  ): OpenIdConfiguration => ({
    authority: 'https://authority',
    clientId: 'clientId',
    scope: 'openid profile',
    ...overrides,
  });

  it('should return an error when a config is not set (passed without a config property)', () => {
    // Act
    const result = ensureNoDuplicatedConfigsRule([
      null as unknown as OpenIdConfiguration,
    ]);

    // Assert
    expect(result).toEqual({
      result: false,
      messages: [
        `Please make sure you add an object with a 'config' property: ....({ config }) instead of ...(config)`,
      ],
      level: 'error',
    });
  });

  it('should return a warning when two configs share authority, clientId and scope', () => {
    // Act
    const result = ensureNoDuplicatedConfigsRule([
      createConfig(),
      createConfig(),
    ]);

    // Assert
    expect(result).toEqual({
      result: false,
      messages: [
        'You added multiple configs with the same authority, clientId and scope',
      ],
      level: 'warning',
    });
  });

  it('should return a positive result for distinct configs', () => {
    // Act
    const result = ensureNoDuplicatedConfigsRule([
      createConfig(),
      createConfig({ clientId: 'clientId2' }),
    ]);

    // Assert
    expect(result).toEqual({
      result: true,
      messages: [],
      level: 'none',
    });
  });
});
