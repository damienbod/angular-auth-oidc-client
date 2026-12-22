import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { filter } from 'rxjs/operators';
import { EventTypes } from './event-types';
import type { OidcClientNotification } from './notification';
import { PublicEventsService } from './public-events.service';

describe('PublicEventsService', () => {
  let eventsService: PublicEventsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PublicEventsService],
    });
  });

  beforeEach(() => {
    eventsService = TestBed.inject(PublicEventsService);
  });

  it('should create', () => {
    expect(eventsService).toBeTruthy();
  });

  it('should notify a subscriber of a single emitted event', () => {
    let firedEvent: OidcClientNotification<any> | undefined;

    eventsService.registerForEvents().subscribe((event) => {
      firedEvent = event;
    });
    eventsService.fireEvent(EventTypes.ConfigLoaded, { myKey: 'myValue' });

    expect(firedEvent).toBeTruthy();
    expect(firedEvent).toEqual({
      type: EventTypes.ConfigLoaded,
      value: { myKey: 'myValue' },
    });
  });

  it('should notify a subscriber of multiple emits of the same event', () => {
    const spy = vi.fn().mockName('spy');

    eventsService.registerForEvents().subscribe((firedEvent) => {
      spy(firedEvent);
      expect(firedEvent).toBeTruthy();
    });
    eventsService.fireEvent(EventTypes.ConfigLoaded, { myKey: 'myValue' });
    eventsService.fireEvent(EventTypes.ConfigLoaded, { myKey: 'myValue2' });

    expect(vi.mocked(spy).mock.calls.length).toBe(2);
    expect(vi.mocked(spy).mock.calls[0][0]).toEqual({
      type: EventTypes.ConfigLoaded,
      value: { myKey: 'myValue' },
    });
    expect(vi.mocked(spy).mock.lastCall![0]).toEqual({
      type: EventTypes.ConfigLoaded,
      value: { myKey: 'myValue2' },
    });
  });

  it('should notify a subscriber of multiple emitted events', () => {
    const firedEvents: OidcClientNotification<any>[] = [];

    eventsService
      .registerForEvents()
      .pipe(filter((x) => x.type === EventTypes.ConfigLoaded))
      .subscribe((firedEvent) => {
        firedEvents.push(firedEvent);
      });
    eventsService.fireEvent(EventTypes.ConfigLoaded, { myKey: 'myValue' });
    eventsService.fireEvent(EventTypes.NewAuthenticationResult, true);

    expect(firedEvents).toEqual([
      {
        type: EventTypes.ConfigLoaded,
        value: { myKey: 'myValue' },
      },
    ]);
  });
});
