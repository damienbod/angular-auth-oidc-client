import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of, Subscription } from 'rxjs';
import { mockProvider } from '../../test/auto-mock';
import { OpenIdConfiguration } from '../config/openid-configuration';
import { LoggerService } from '../logging/services/logger.service';
import { UrlService } from '../utils/url/url.service';
import { RefreshSessionIframeService } from './refresh-session-iframe.service';
import { SilentRenewService, getFrameId } from './silent-renew.service';

type FakeIframe = EventTarget & {
  contentWindow: { location: { replace: ReturnType<typeof vi.fn> } } | null;
};

const createFakeIframe = (): FakeIframe =>
  Object.assign(new EventTarget(), {
    contentWindow: { location: { replace: vi.fn() } },
  });
const dispatchRenewMessage = (detail?: unknown): void => {
  window.dispatchEvent(
    new CustomEvent('oidc-silent-renew-message', { detail })
  );
};
const removeHandlersOf = (configs: OpenIdConfiguration[]): void => {
  configs.forEach(({ configId }) =>
    window.dispatchEvent(
      new CustomEvent('oidc-silent-renew-init', {
        detail: { configId, instanceId: -1 },
      })
    )
  );
};

describe('RefreshSessionIframeService', () => {
  let refreshSessionIframeService: RefreshSessionIframeService;
  let urlService: UrlService;
  let silentRenewService: SilentRenewService;
  let iframe: FakeIframe;
  let subscriptions: Subscription;
  const config = { configId: 'configId1' };
  const otherConfig = { configId: 'configId2' };
  const allConfigs = [config, otherConfig];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        RefreshSessionIframeService,
        mockProvider(SilentRenewService),
        mockProvider(LoggerService),
        mockProvider(UrlService),
      ],
    });
  });

  beforeEach(() => {
    refreshSessionIframeService = TestBed.inject(RefreshSessionIframeService);
    urlService = TestBed.inject(UrlService);
    silentRenewService = TestBed.inject(SilentRenewService);
    iframe = createFakeIframe();
    subscriptions = new Subscription();
    vi.spyOn(urlService, 'getRefreshSessionSilentRenewUrl').mockReturnValue(
      of('https://idp.example.com/authorize')
    );
    vi.spyOn(silentRenewService, 'getOrCreateIframe').mockReturnValue(
      iframe as unknown as HTMLIFrameElement
    );
  });

  afterEach(() => {
    subscriptions.unsubscribe();
    removeHandlersOf(allConfigs);
  });

  const startRefresh = (
    configuration: OpenIdConfiguration = config,
    observer: Partial<{ next: () => void; complete: () => void }> = {}
  ): void => {
    subscriptions.add(
      refreshSessionIframeService
        .refreshSessionWithIframe(configuration, allConfigs)
        .subscribe(observer)
    );
  };

  it('should create', () => {
    // Assert
    expect(refreshSessionIframeService).toBeTruthy();
  });

  describe('refreshSessionWithIframe', () => {
    it('should ask the url service for the silent renew url with the custom params', () => {
      // Arrange
      const customParams = { prompt: 'none' };

      // Act
      subscriptions.add(
        refreshSessionIframeService
          .refreshSessionWithIframe(config, allConfigs, customParams)
          .subscribe()
      );

      // Assert
      expect(urlService.getRefreshSessionSilentRenewUrl).toHaveBeenCalledWith(
        config,
        customParams
      );
    });

    it('should use the silent renew iframe of the config', () => {
      // Act
      startRefresh();

      // Assert
      expect(silentRenewService.getOrCreateIframe).toHaveBeenCalledWith(config);
    });

    it('should navigate the silent renew iframe to the authorize url', () => {
      // Act
      startRefresh();

      // Assert
      expect(iframe.contentWindow?.location.replace).toHaveBeenCalledWith(
        'https://idp.example.com/authorize'
      );
    });

    it('should navigate the silent renew iframe to an empty url when no url could be created', () => {
      // Arrange
      vi.spyOn(urlService, 'getRefreshSessionSilentRenewUrl').mockReturnValue(
        of(null)
      );

      // Act
      startRefresh();

      // Assert
      expect(iframe.contentWindow?.location.replace).toHaveBeenCalledWith('');
    });

    it('should not fail when the iframe has no content window', () => {
      // Arrange
      iframe.contentWindow = null;

      // Act & Assert
      expect(() => startRefresh()).not.toThrow();
    });

    it('should not emit before the iframe has loaded', () => {
      // Arrange
      const next = vi.fn();

      // Act
      startRefresh(config, { next });

      // Assert
      expect(next).not.toHaveBeenCalled();
    });

    it('should emit true and complete once the iframe has loaded', () => {
      // Arrange
      const next = vi.fn();
      const complete = vi.fn();

      // Act
      startRefresh(config, { next, complete });
      iframe.dispatchEvent(new Event('load'));

      // Assert
      expect(next).toHaveBeenCalledExactlyOnceWith(true);
      expect(complete).toHaveBeenCalledTimes(1);
    });

    it('should stop listening to the iframe load event after it fired', () => {
      // Arrange
      const removeEventListenerSpy = vi.spyOn(iframe, 'removeEventListener');

      // Act
      startRefresh();
      iframe.dispatchEvent(new Event('load'));

      // Assert
      expect(removeEventListenerSpy).toHaveBeenCalledWith(
        'load',
        expect.any(Function)
      );
    });

    it('should announce its silent renew handlers on the window', () => {
      // Arrange
      const announcements: CustomEvent[] = [];
      const collect = (e: Event): number =>
        announcements.push(e as CustomEvent);

      // Act
      window.addEventListener('oidc-silent-renew-init', collect);
      startRefresh();
      window.removeEventListener('oidc-silent-renew-init', collect);

      // Assert
      expect(announcements.length).toBe(1);
      expect(announcements[0].detail).toEqual({
        configId: 'configId1',
        instanceId: expect.any(Number),
      });
    });
  });

  describe('silent renew messages', () => {
    it('should hand a message from its own iframe to the silent renew service as a legacy event', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );

      // Act
      startRefresh();
      dispatchRenewMessage({
        url: 'https://app.example.com/silent-renew.html?code=abc',
        srcFrameId: getFrameId('configId1'),
      });

      // Assert
      expect(handlerSpy).toHaveBeenCalledTimes(1);
      const [event, passedConfig, passedConfigs] = handlerSpy.mock.calls[0];

      expect(event.type).toBe('oidc-silent-renew-message');
      expect(event.detail).toBe(
        'https://app.example.com/silent-renew.html?code=abc'
      );
      expect(passedConfig).toBe(config);
      expect(passedConfigs).toBe(allConfigs);
    });

    it('should ignore a message from the iframe of another config', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );

      // Act
      startRefresh();
      dispatchRenewMessage({
        url: 'https://app.example.com/silent-renew.html?code=abc',
        srcFrameId: getFrameId('configId2'),
      });

      // Assert
      expect(handlerSpy).not.toHaveBeenCalled();
    });

    it('should ignore a message from a frame that is no silent renew iframe', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );

      // Act
      startRefresh();
      dispatchRenewMessage({
        url: 'https://app.example.com/silent-renew.html?code=abc',
        srcFrameId: 'someOtherFrame_configId1',
      });

      // Assert
      expect(handlerSpy).not.toHaveBeenCalled();
    });

    it('should hand a legacy message without frame id to the silent renew service unchanged', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );
      const legacyMessage = new CustomEvent('oidc-silent-renew-message', {
        detail: 'https://app.example.com/silent-renew.html?code=abc',
      });

      // Act
      startRefresh();
      window.dispatchEvent(legacyMessage);

      // Assert
      expect(handlerSpy).toHaveBeenCalledExactlyOnceWith(
        legacyMessage,
        config,
        allConfigs
      );
    });

    it('should ignore a message without payload', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );

      // Act
      startRefresh();
      dispatchRenewMessage();

      // Assert
      expect(handlerSpy).not.toHaveBeenCalled();
    });

    it('should remove the handlers of an older refresh when a newer one for the same config starts', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );

      // Act
      startRefresh();
      startRefresh();
      dispatchRenewMessage({
        url: 'https://app.example.com/silent-renew.html?code=abc',
        srcFrameId: getFrameId('configId1'),
      });

      // Assert
      expect(handlerSpy).toHaveBeenCalledTimes(1);
    });

    it('should keep the handlers of other configs when a refresh for another config starts', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );

      // Act
      startRefresh(config);
      startRefresh(otherConfig);
      dispatchRenewMessage({
        url: 'https://app.example.com/silent-renew.html?code=abc',
        srcFrameId: getFrameId('configId1'),
      });

      // Assert
      expect(handlerSpy).toHaveBeenCalledExactlyOnceWith(
        expect.any(CustomEvent),
        config,
        allConfigs
      );
    });

    it('should stop handling messages once a newer refresh for the same config took over', () => {
      // Arrange
      const handlerSpy = vi.spyOn(
        silentRenewService,
        'silentRenewEventHandler'
      );

      // Act
      startRefresh();
      removeHandlersOf([config]);
      dispatchRenewMessage({
        url: 'https://app.example.com/silent-renew.html?code=abc',
        srcFrameId: getFrameId('configId1'),
      });

      // Assert
      expect(handlerSpy).not.toHaveBeenCalled();
    });
  });
});
