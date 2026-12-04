import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { mockProvider } from '../../../test/auto-mock';
import { LoggerService } from '../../logging/services/logger.service';
import { FlowHelper } from '../../utils/flowHelper/flow-helper.service';
import { ResponseTypeValidationService } from './response-type-validation.service';

describe('ResponseTypeValidationService', () => {
  let responseTypeValidationService: ResponseTypeValidationService;
  let flowHelper: FlowHelper;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [],
      providers: [
        ResponseTypeValidationService,
        mockProvider(LoggerService),
        mockProvider(FlowHelper),
      ],
    });
  });

  beforeEach(() => {
    responseTypeValidationService = TestBed.inject(
      ResponseTypeValidationService
    );
    flowHelper = TestBed.inject(FlowHelper);
  });

  it('should create', () => {
    // Assert
    expect(responseTypeValidationService).toBeTruthy();
  });

  describe('hasConfigValidResponseType', () => {
    it('should return true if current configured flow is any implicit flow', () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowAnyImplicitFlow').mockReturnValue(
        true
      );

      // Act
      const result = responseTypeValidationService.hasConfigValidResponseType({
        configId: 'configId1',
      });

      // Assert
      expect(result).toEqual(true);
    });

    it('should return true if current configured flow is code flow', () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowAnyImplicitFlow').mockReturnValue(
        false
      );
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(true);

      // Act
      const result = responseTypeValidationService.hasConfigValidResponseType({
        configId: 'configId1',
      });

      // Assert
      expect(result).toEqual(true);
    });

    it('should return false if current configured flow is neither code nor implicit flow', () => {
      // Arrange
      vi.spyOn(flowHelper, 'isCurrentFlowAnyImplicitFlow').mockReturnValue(
        false
      );
      vi.spyOn(flowHelper, 'isCurrentFlowCodeFlow').mockReturnValue(false);

      // Act
      const result = responseTypeValidationService.hasConfigValidResponseType({
        configId: 'configId1',
      });

      // Assert
      expect(result).toEqual(false);
    });
  });
});
