import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { FlowHelper } from './flow-helper.service';

describe('Flow Helper Service', () => {
  let flowHelper: FlowHelper;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FlowHelper],
    });
  });

  beforeEach(() => {
    flowHelper = TestBed.inject(FlowHelper);
  });

  it('should create', () => {
    // Assert
    expect(flowHelper).toBeTruthy();
  });

  it('should return false from isCurrentFlowCodeFlow if the current flow is not code flow', () => {
    // Arrange
    const config = { responseType: 'id_token token', configId: 'configId1' };

    // Act & Assert
    expect(flowHelper.isCurrentFlowCodeFlow(config)).toBe(false);
  });

  it('should return true from isCurrentFlowCodeFlow if the current flow is code flow', () => {
    // Arrange
    const config = { responseType: 'code' };

    // Act & Assert
    expect(flowHelper.isCurrentFlowCodeFlow(config)).toBe(true);
  });

  it('should return true from currentFlowIs if the current flow is code flow', () => {
    // Arrange
    const config = { responseType: 'code' };

    // Act & Assert
    expect(flowHelper.currentFlowIs('code', config)).toBe(true);
  });

  it('should return true from currentFlowIs if the current flow is code flow (array)', () => {
    // Arrange
    const config = { responseType: 'code' };

    // Act & Assert
    expect(flowHelper.currentFlowIs(['code'], config)).toBe(true);
  });

  it('should return true from currentFlowIs if the current flow is id_token token or code (array)', () => {
    // Arrange
    const config = { responseType: 'id_token token' };

    // Act & Assert
    expect(flowHelper.currentFlowIs(['id_token token', 'code'], config)).toBe(
      true
    );
  });

  it('should return false from currentFlowIs if the current flow is not code flow', () => {
    // Arrange
    const config = { responseType: 'id_token token' };

    // Act & Assert
    expect(flowHelper.currentFlowIs('code', config)).toBe(false);
  });

  it('should return true from isCurrentFlowImplicitFlowWithAccessToken if the flow is "id_token token"', () => {
    // Arrange
    const config = { responseType: 'id_token token' };
    // Act
    const result = flowHelper.isCurrentFlowImplicitFlowWithAccessToken(config);

    // Assert
    expect(result).toBe(true);
  });

  it('should return false from isCurrentFlowImplicitFlowWithAccessToken if the flow is not "id_token token"', () => {
    // Arrange
    const config = { responseType: 'id_token2 token2' };
    // Act
    const result = flowHelper.isCurrentFlowImplicitFlowWithAccessToken(config);

    // Assert
    expect(result).toBe(false);
  });

  it('should return false from isCurrentFlowCodeFlowWithRefreshTokens if the configuration is null', () => {
    // Act
    const result = flowHelper.isCurrentFlowCodeFlowWithRefreshTokens(null);

    // Assert
    expect(result).toBe(false);
  });

  it('should return false from isCurrentFlowCodeFlowWithRefreshTokens if the flow is not code flow', () => {
    // Arrange
    const config = { responseType: 'not code' };
    // Act
    const result = flowHelper.isCurrentFlowCodeFlowWithRefreshTokens(config);

    // Assert
    expect(result).toBe(false);
  });

  it('should return false from isCurrentFlowCodeFlowWithRefreshTokens if useRefreshToken is false', () => {
    // Arrange
    const config = { responseType: 'code', useRefreshToken: false };
    // Act
    const result = flowHelper.isCurrentFlowCodeFlowWithRefreshTokens(config);

    // Assert
    expect(result).toBe(false);
  });

  it('should return true from isCurrentFlowCodeFlowWithRefreshTokens if useRefreshToken is true and the flow is code flow', () => {
    // Arrange
    const config = { responseType: 'code', useRefreshToken: true };
    // Act
    const result = flowHelper.isCurrentFlowCodeFlowWithRefreshTokens(config);

    // Assert
    expect(result).toBe(true);
  });

  describe('isCurrentFlowAnyImplicitFlow', () => {
    it('should return true if the flow is "id_token token"', () => {
      // Act
      const result = flowHelper.isCurrentFlowAnyImplicitFlow({
        configId: 'configId1',
        responseType: 'id_token token',
      });

      // Assert
      expect(result).toBe(true);
    });

    it('should return true if the flow is "id_token"', () => {
      // Act
      const result = flowHelper.isCurrentFlowAnyImplicitFlow({
        configId: 'configId1',
        responseType: 'id_token',
      });

      // Assert
      expect(result).toBe(true);
    });

    it('should return false if the flow is code flow', () => {
      // Act
      const result = flowHelper.isCurrentFlowAnyImplicitFlow({
        configId: 'configId1',
        responseType: 'code',
      });

      // Assert
      expect(result).toBe(false);
    });

    it('should return false if the flow is neither "id_token token" nor "id_token"', () => {
      // Act
      const result = flowHelper.isCurrentFlowAnyImplicitFlow({
        configId: 'configId1',
        responseType: 'id_token2',
      });

      // Assert
      expect(result).toBe(false);
    });
  });
});
