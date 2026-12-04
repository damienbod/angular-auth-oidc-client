import { describe, expect, it } from 'vitest';
import { alg2kty, getImportAlg, getVerifyAlg } from './token-validation.helper';

describe('getVerifyAlg', () => {
  it('should return null if char has no E or R', () => {
    // Arrange
    const algorithm = 'ASDFGT';
    // Act
    const result = getVerifyAlg(algorithm);

    // Assert
    expect(result).toBe(null);
  });

  it('should return correct result when algorithm is R', () => {
    // Arrange
    const algorithm = 'R';
    // Act
    const result = getVerifyAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-256',
    });
  });

  it('should return null if algorithm is only E', () => {
    // Arrange
    const algorithm = 'E';
    // Act
    const result = getVerifyAlg(algorithm);

    // Assert
    expect(result).toBe(null);
  });

  it('should return correct result if algorithm is E256', () => {
    // Arrange
    const algorithm = 'E256';
    // Act
    const result = getVerifyAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'ECDSA',
      hash: 'SHA-256',
    });
  });

  it('should return correct result if algorithm is E384', () => {
    // Arrange
    const algorithm = 'E384';
    // Act
    const result = getVerifyAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'ECDSA',
      hash: 'SHA-384',
    });
  });

  it.each(['EdDSA', 'Ed25519'])(
    'should return Ed25519 if algorithm is %s',
    (alg) => {
      // Act
      const result = getVerifyAlg(alg);

      // Assert
      expect(result).toEqual({ name: 'Ed25519' });
    }
  );

  it('should keep the ECDSA mapping for ES256', () => {
    // Act
    const result = getVerifyAlg('ES256');

    // Assert
    expect(result).toEqual({ name: 'ECDSA', hash: 'SHA-256' });
  });
});

describe('getVerifyAlg for RSA-PSS', () => {
  it.each([
    ['PS256', 32],
    ['PS384', 48],
    ['PS512', 64],
  ])(
    'should return RSA-PSS with the hash size as salt length for %s',
    (alg, saltLength) => {
      // Act & Assert
      expect(getVerifyAlg(alg)).toEqual({ name: 'RSA-PSS', saltLength });
    }
  );

  it('should return null if algorithm is only P', () => {
    // Act & Assert
    expect(getVerifyAlg('P')).toBe(null);
  });
});

describe('alg2kty', () => {
  it('should return RSA if algorithm is P', () => {
    // Act & Assert
    expect(alg2kty('PS256')).toEqual('RSA');
  });

  it('should return correct result if algorithm is R', () => {
    // Arrange
    const algorithm = 'R';
    // Act
    const result = alg2kty(algorithm);

    // Assert
    expect(result).toEqual('RSA');
  });

  it('should return correct result if algorithm is E', () => {
    // Arrange
    const algorithm = 'E';
    // Act
    const result = alg2kty(algorithm);

    // Assert
    expect(result).toEqual('EC');
  });

  it.each(['EdDSA', 'Ed25519'])(
    'should return OKP if algorithm is %s',
    (alg) => {
      // Act
      const result = alg2kty(alg);

      // Assert
      expect(result).toEqual('OKP');
    }
  );

  it.each(['ES256', 'ES384'])('should keep EC for %s', (alg) => {
    // Act
    const result = alg2kty(alg);

    // Assert
    expect(result).toEqual('EC');
  });

  it('should throw if algorithm is neither R nor E', () => {
    // Arrange
    const algorithm = 'SOMETHING_ELSE';

    // Act & Assert
    expect(() => alg2kty(algorithm)).toThrow(
      new Error('Cannot infer kty from alg: SOMETHING_ELSE')
    );
  });
});

describe('getImportAlg', () => {
  it('should return null if algorithm is not R or E', () => {
    // Arrange
    const algorithm = 'Q';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toBe(null);
  });

  it('should return null if algorithm is only R', () => {
    // Arrange
    const algorithm = 'R';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toBe(null);
  });

  it('should return correct result if algorithm is R256', () => {
    // Arrange
    const algorithm = 'R256';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-256',
    });
  });

  it('should return correct result if algorithm is R384', () => {
    // Arrange
    const algorithm = 'R384';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-384',
    });
  });

  it('should return correct result if algorithm is R512', () => {
    // Arrange
    const algorithm = 'R512';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-512',
    });
  });

  it('should return null if algorithm is only E', () => {
    // Arrange
    const algorithm = 'E';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toBe(null);
  });

  it('should return correct result if algorithm is E256', () => {
    // Arrange
    const algorithm = 'E256';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'ECDSA',
      namedCurve: 'P-256',
    });
  });

  it('should return correct result if algorithm is E384', () => {
    // Arrange
    const algorithm = 'E384';
    // Act
    const result = getImportAlg(algorithm);

    // Assert
    expect(result).toEqual({
      name: 'ECDSA',
      namedCurve: 'P-384',
    });
  });

  it.each(['EdDSA', 'Ed25519'])(
    'should return Ed25519 if algorithm is %s',
    (alg) => {
      // Act
      const result = getImportAlg(alg);

      // Assert
      expect(result).toEqual({ name: 'Ed25519' });
    }
  );

  it('should keep the ECDSA mapping for ES256', () => {
    // Act
    const result = getImportAlg('ES256');

    // Assert
    expect(result).toEqual({ name: 'ECDSA', namedCurve: 'P-256' });
  });
});

describe('getImportAlg for RSA-PSS', () => {
  it.each([
    ['PS256', 'SHA-256'],
    ['PS384', 'SHA-384'],
    ['PS512', 'SHA-512'],
  ])('should return RSA-PSS with %s hash', (alg, hash) => {
    // Act & Assert
    expect(getImportAlg(alg)).toEqual({ name: 'RSA-PSS', hash });
  });
});
