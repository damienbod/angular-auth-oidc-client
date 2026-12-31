import { describe, expect, it } from 'vitest';
import { shake256 } from './shake256';

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

describe('shake256', () => {
  // Expected values were created with node:crypto (OpenSSL)
  it.each([
    {
      length: 0,
      expected:
        '46b9dd2b0ba88d13233b3feb743eeb243fcd52ea62b81b82b50c27646ed5762f',
    },
    {
      length: 3,
      expected:
        '714501167ead924ea87e422993eea1e67df0ead7b93140c1109470fb66d50aaa',
    },
    {
      length: 135,
      expected:
        'c45dae624ad8a2f5aa7bac9d7557737fd91c96eedb70a6be5574d57a844eade0',
    },
    {
      length: 136,
      expected:
        'b7ff4073b3f5a8eabd6e17705ca7f6761a31058f9df781a6a47e3a3063b9d67a',
    },
    {
      length: 137,
      expected:
        '01d90952c642a5eb2a8fc9d713f843a45d7ac05132dddcb2efc9bebc27e37bcb',
    },
    {
      length: 300,
      expected:
        '177c5689012e0ac1f06bea70d7946bf8dfc291cf53ed38086e0b6c81815e3800',
    },
  ])(
    'should return the expected output for $length bytes of input',
    ({ length, expected }) => {
      // Arrange
      const message = Uint8Array.from({ length }, (_, i) => i % 251);
      // Act
      const result = toHex(shake256(message, 32));

      // Assert
      expect(result).toBe(expected);
    }
  );

  it('should continue the same output if more than one block is needed', () => {
    // Act
    const result = shake256(new Uint8Array(), 300);

    // Assert
    expect(result.length).toBe(300);
    expect(toHex(result.slice(-16))).toBe('ff96390bf9a66d1368b208e21f7c10d0');
  });
});
