import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AbstractLoggerService } from './abstract-logger.service';
import { ConsoleLoggerService } from './console-logger.service';
import { LogLevel } from '../types/logging.types';
import { LoggerService } from './logger.service';

describe('Logger Service', () => {
  let loggerService: LoggerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        LoggerService,
        { provide: AbstractLoggerService, useClass: ConsoleLoggerService },
      ],
    });
  });

  beforeEach(() => {
    loggerService = TestBed.inject(LoggerService);
  });

  it('should create', () => {
    // Assert
    expect(loggerService).toBeTruthy();
  });

  describe('logError', () => {
    it('should not log error if loglevel is None', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      // Act
      loggerService.logError(
        { configId: 'configId1', logLevel: LogLevel.None },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log error as default if error is string', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      // Act
      loggerService.logError({ configId: 'configId1' }, 'some message');

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[ERROR] configId1 - some message');
    });

    it('should log error as default if error is object', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      // Act
      loggerService.logError({ configId: 'configId1' }, { some: 'message' });

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[ERROR] configId1 - {"some":"message"}'
      );
    });

    it('should always log error with args', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      // Act
      loggerService.logError(
        { configId: 'configId1' },
        'some message',
        'arg1',
        'arg2'
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[ERROR] configId1 - some message',
        'arg1',
        'arg2'
      );
    });
  });

  describe('logWarn', () => {
    it('should not log if no log level is set (null)', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: null as any },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if no config is given', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning({}, 'some message');

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if no log level is set (undefined)', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning({ configId: 'configId1' }, 'some message');

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if log level is turned off', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.None },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log warning when loglevel is Warn and message is string', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        'some message'
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[WARN] configId1 - some message');
    });

    it('should log warning when loglevel is Warn and message is object', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        { some: 'message' }
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[WARN] configId1 - {"some":"message"}');
    });

    it('should log warning when loglevel is Warn with args', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        'some message',
        'arg1',
        'arg2'
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[WARN] configId1 - some message',
        'arg1',
        'arg2'
      );
    });

    it('should log warning when loglevel is Debug', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        'some message'
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[WARN] configId1 - some message');
    });

    it('should not log warning when loglevel is error', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Error },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('logDebug', () => {
    it('should not log if no log level is set (null)', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(
        { configId: 'configId1', logLevel: null as any },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if no log level is set (undefined)', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug({ configId: 'configId1' }, 'some message');

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if log level is turned off', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.None },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log when loglevel is Debug and value is string', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        'some message'
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[DEBUG] configId1 - some message');
    });

    it('should log when loglevel is Debug and value is object', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        { some: 'message' }
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[DEBUG] configId1 - {"some":"message"}'
      );
    });

    it('should log when loglevel is Debug with args', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        'some message',
        'arg1',
        'arg2'
      );

      // Assert
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[DEBUG] configId1 - some message',
        'arg1',
        'arg2'
      );
    });

    it('should not log when loglevel is Warn', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log when loglevel is error', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Error },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if configuration is null', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(null, 'some message');

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('configuration edge cases', () => {
    it('should log an error without configuration and without configId', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      // Act
      loggerService.logError(null, 'some message');

      // Assert
      expect(spy).toHaveBeenCalledExactlyOnceWith('[ERROR] - some message');
    });

    it('should log an error when log level is explicitly null', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      // Act
      loggerService.logError(
        { configId: 'configId1', logLevel: null as unknown as LogLevel },
        'some message'
      );

      // Assert
      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - some message'
      );
    });

    it('should not log a warning when log level is explicitly null', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act
      loggerService.logWarning(
        { configId: 'configId1', logLevel: null as unknown as LogLevel },
        'some message'
      );

      // Assert
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log a warning without configuration', () => {
      // Arrange
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      // Act & Assert
      expect(() =>
        loggerService.logWarning(null, 'some message')
      ).not.toThrow();
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log errors when log level is Error', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      // Act
      loggerService.logError(
        { configId: 'configId1', logLevel: LogLevel.Error },
        'some message'
      );

      // Assert
      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - some message'
      );
    });
  });

  describe('message formatting', () => {
    const config = { configId: 'configId1', logLevel: LogLevel.Debug };

    it('should log arrays as JSON', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      // Act
      loggerService.logDebug(config, ['a', 'b']);

      // Assert
      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[DEBUG] configId1 - ["a","b"]'
      );
    });

    it('should pass an Error on so its stack stays visible', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);
      const error = new Error('boom');

      // Act
      loggerService.logError(config, error, 'arg1');

      // Assert
      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - Error: boom',
        error,
        'arg1'
      );
    });

    it('should pass a DOM element on as it is', () => {
      // Arrange
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);
      const iframe = document.createElement('iframe');

      // Act
      loggerService.logDebug(config, iframe);

      // Assert
      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[DEBUG] configId1 - [object HTMLIFrameElement]',
        iframe
      );
    });

    it('should not throw for an object that cannot be serialized', () => {
      // Arrange
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);
      const circular: Record<string, unknown> = { some: 'message' };

      circular['self'] = circular;

      // Act & Assert
      expect(() => loggerService.logError(config, circular)).not.toThrow();
      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - [object Object]',
        circular
      );
    });
  });
});
