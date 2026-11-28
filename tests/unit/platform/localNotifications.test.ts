import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localNotifications } from '../../../src/platform/native/localNotifications';

/** What the notifications plugin and the Android app's update-notice plugin were asked. */
const phone = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    createChannel: () => {
      phone.calls.push('createChannel');
      return Promise.resolve();
    },
    checkPermissions: () => Promise.resolve({ display: 'granted' }),
    requestPermissions: () => Promise.resolve({ display: 'granted' }),
    schedule: () => {
      phone.calls.push('schedule');
      return Promise.resolve();
    },
    cancelAll: () => Promise.resolve(),
  },
}));

vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    arm: () => {
      phone.calls.push('arm');
      return Promise.resolve();
    },
    disarm: () => {
      phone.calls.push('disarm');
      return Promise.resolve();
    },
  }),
}));

const NOTICE = { title: 'RoadHaul updated', body: 'See what is new.' };

describe('localNotifications', () => {
  beforeEach(() => {
    phone.calls = [];
  });

  it("in the Android app makes the reminders' channel and leaves the update notice with the app's plugin", async () => {
    const notifier = await localNotifications('Reminders');
    await notifier.armUpdateNotice(NOTICE);
    await notifier.armUpdateNotice(null);
    expect(phone.calls).toEqual(['createChannel', 'arm', 'disarm']);
  });

  it('in the iPhone app makes no channel and leaves no update notice (iOS has neither), and still schedules', async () => {
    const notifier = await localNotifications('Reminders', true);
    await notifier.armUpdateNotice(NOTICE);
    await notifier.armUpdateNotice(null);
    await notifier.schedule([{ id: 1, title: 'Daily reward', body: 'Come back for it.', atMs: Date.UTC(2026, 10, 29, 10) }]);
    expect(phone.calls).toEqual(['schedule']);
    expect(await notifier.permission()).toBe('granted');
  });
});
