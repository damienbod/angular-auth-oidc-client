import { describe, expect, it } from 'vitest';
import { useDPoPWithCodeFlow } from './use-dpop-with-code-flow.rule';

describe('useDPoPWithCodeFlow', () => {
  it.each([
    { useDPoP: undefined, responseType: 'id_token token' },
    { useDPoP: false, responseType: 'id_token token' },
    { useDPoP: true, responseType: 'code' },
  ])(
    'passes with useDPoP $useDPoP and responseType $responseType',
    (config) => {
      expect(useDPoPWithCodeFlow(config).result).toBe(true);
    }
  );

  it('warns when DPoP is used with the implicit flow', () => {
    const result = useDPoPWithCodeFlow({
      useDPoP: true,
      responseType: 'id_token token',
    });

    expect(result.result).toBe(false);
    expect(result.level).toBe('warning');
  });
});
