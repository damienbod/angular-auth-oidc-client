import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AbstractLoggerService } from './abstract-logger.service';
import { ConsoleLoggerService } from './console-logger.service';
import { LogLevel } from '../types/logging.types';
import { LoggerService } from './logger.service';

// null is not a valid LogLevel but must be handled at runtime
const NULL_LOG_LEVEL = null as unknown as LogLevel;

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
    expect(loggerService).toBeTruthy();
  });

  describe('logError', () => {
    it('should not log error if loglevel is None', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      loggerService.logError(
        { configId: 'configId1', logLevel: LogLevel.None },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log error as default if error is string', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      loggerService.logError({ configId: 'configId1' }, 'some message');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[ERROR] configId1 - some message');
    });

    it('should log error as default if error is object', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      loggerService.logError({ configId: 'configId1' }, { some: 'message' });
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[ERROR] configId1 - {"some":"message"}'
      );
    });

    it('should always log error with args', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      loggerService.logError(
        { configId: 'configId1' },
        'some message',
        'arg1',
        'arg2'
      );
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
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: NULL_LOG_LEVEL },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if no config is given', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning({}, 'some message');
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if no log level is set (undefined)', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning({ configId: 'configId1' }, 'some message');

      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if log level is turned off', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.None },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log warning when loglevel is Warn and message is string', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        'some message'
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[WARN] configId1 - some message');
    });

    it('should log warning when loglevel is Warn and message is object', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        { some: 'message' }
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[WARN] configId1 - {"some":"message"}');
    });

    it('should log warning when loglevel is Warn with args', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        'some message',
        'arg1',
        'arg2'
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[WARN] configId1 - some message',
        'arg1',
        'arg2'
      );
    });

    it('should log warning when loglevel is Debug', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        'some message'
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[WARN] configId1 - some message');
    });

    it('should not log warning when loglevel is error', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: LogLevel.Error },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('logDebug', () => {
    it('should not log if no log level is set (null)', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(
        { configId: 'configId1', logLevel: NULL_LOG_LEVEL },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if no log level is set (undefined)', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug({ configId: 'configId1' }, 'some message');
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if log level is turned off', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.None },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log when loglevel is Debug and value is string', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        'some message'
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('[DEBUG] configId1 - some message');
    });

    it('should log when loglevel is Debug and value is object', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        { some: 'message' }
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[DEBUG] configId1 - {"some":"message"}'
      );
    });

    it('should log when loglevel is Debug with args', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Debug },
        'some message',
        'arg1',
        'arg2'
      );
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(
        '[DEBUG] configId1 - some message',
        'arg1',
        'arg2'
      );
    });

    it('should not log when loglevel is Warn', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Warn },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log when loglevel is error', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(
        { configId: 'configId1', logLevel: LogLevel.Error },
        'some message'
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log if configuration is null', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(null, 'some message');

      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('configuration edge cases', () => {
    it('should log an error without configuration and without configId', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      loggerService.logError(null, 'some message');

      expect(spy).toHaveBeenCalledExactlyOnceWith('[ERROR] - some message');
    });

    it('should log an error when log level is explicitly null', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      loggerService.logError(
        { configId: 'configId1', logLevel: null as unknown as LogLevel },
        'some message'
      );

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - some message'
      );
    });

    it('should not log a warning when log level is explicitly null', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      loggerService.logWarning(
        { configId: 'configId1', logLevel: null as unknown as LogLevel },
        'some message'
      );

      expect(spy).not.toHaveBeenCalled();
    });

    it('should not log a warning without configuration', () => {
      const spy = vi.spyOn(console, 'warn').mockReturnValue(undefined);

      expect(() =>
        loggerService.logWarning(null, 'some message')
      ).not.toThrow();
      expect(spy).not.toHaveBeenCalled();
    });

    it('should log errors when log level is Error', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);

      loggerService.logError(
        { configId: 'configId1', logLevel: LogLevel.Error },
        'some message'
      );

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - some message'
      );
    });
  });

  describe('message formatting', () => {
    const config = { configId: 'configId1', logLevel: LogLevel.Debug };

    it('should log arrays as JSON', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);

      loggerService.logDebug(config, ['a', 'b']);

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[DEBUG] configId1 - ["a","b"]'
      );
    });

    it('should pass an Error on so its stack stays visible', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);
      const error = new Error('boom');

      loggerService.logError(config, error, 'arg1');

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - Error: boom',
        error,
        'arg1'
      );
    });

    it('should pass a DOM element on as it is', () => {
      const spy = vi.spyOn(console, 'debug').mockReturnValue(undefined);
      const iframe = document.createElement('iframe');

      loggerService.logDebug(config, iframe);

      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[DEBUG] configId1 - [object HTMLIFrameElement]',
        iframe
      );
    });

    it('should not throw for an object that cannot be serialized', () => {
      const spy = vi.spyOn(console, 'error').mockReturnValue(undefined);
      const circular: Record<string, unknown> = { some: 'message' };

      circular['self'] = circular;

      expect(() => loggerService.logError(config, circular)).not.toThrow();
      expect(spy).toHaveBeenCalledExactlyOnceWith(
        '[ERROR] configId1 - [object Object]',
        circular
      );
    });
  });
});
