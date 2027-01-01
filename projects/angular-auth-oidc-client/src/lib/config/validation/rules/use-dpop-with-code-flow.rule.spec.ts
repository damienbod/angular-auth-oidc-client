import { describe, expect, it } from 'vitest';
import { useDPoPWithCodeFlow } from './use-dpop-with-code-flow.rule';

describe('useDPoPWithCodeFlow', () => {
  it.each([
    { useDPoP: undefined, responseType: 'id_token token' },
    { useDPoP: false, responseType: 'id_token token' },
    { useDPoP: true, responseType: 'code' },
  ])(
    'should pass with useDPoP $useDPoP and responseType $responseType',
    (config) => {
      // Act
      const result = useDPoPWithCodeFlow(config);

      // Assert
      expect(result.result).toBe(true);
    }
  );

  it('should warn when DPoP is used with the implicit flow', () => {
    // Act
    const result = useDPoPWithCodeFlow({
      useDPoP: true,
      responseType: 'id_token token',
    });

    // Assert
    expect(result.result).toBe(false);
    expect(result.level).toBe('warning');
  });
});
