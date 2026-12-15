import { OpenIdConfiguration } from '../../openid-configuration';
import { POSITIVE_VALIDATION_RESULT, RuleValidationResult } from '../rule';

export const useDPoPWithCodeFlow = (
  passedConfig: OpenIdConfiguration
): RuleValidationResult => {
  if (passedConfig.useDPoP && passedConfig.responseType !== 'code') {
    return {
      result: false,
      messages: [
        'DPoP binds the tokens of the token endpoint: it has no effect with the implicit flow. Use the code flow, or set `useDPoP` to false.',
      ],
      level: 'warning',
    };
  }

  return POSITIVE_VALIDATION_RESULT;
};
