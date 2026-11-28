import { registerPlugin, type PermissionState } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { LocalNotice, LocalNotifier, NoticePermission, UpdateNotice } from '../../systems/reminders/ReminderService';

/** The Android app's own plugin (android/…/UpdateNoticePlugin.java): the update notice's words, for UpdateReceiver. */
interface UpdateNoticePlugin {
  arm(options: { title: string; body: string; channelId: string; channelName: string }): Promise<void>;
  disarm(): Promise<void>;
}

const UpdateNoticeNative = registerPlugin<UpdateNoticePlugin>('UpdateNotice');

/** The reminders' channel: what Android's settings show for them, the player's to turn off there too. */
const CHANNEL_ID = 'reminders';

/**
 * The phone's own notifications in the apps (@capacitor/local-notifications), for ReminderService: left with the
 * phone's own scheduler (Android's alarm service), shown at their time with the game closed, nothing sent anywhere.
 * Inexact alarms: the app asks for no exact-alarm permission, and a reminder may come a few minutes late. The entry
 * point loads this module only in the apps. `channelName` names the channel in the player's language. The update notice
 * goes on the same channel: its words are left with the app's own plugin, shown by its receiver once Google Play has
 * updated the game.
 *
 * `ios`: the iPhone app. iOS asks the player the first time reminders are turned on (as Android 13 does), has no
 * channels, and no update notice: there is no receiver to show it once the App Store has updated the game, so it is
 * never left with the phone.
 */
export async function localNotifications(channelName: string, ios = false): Promise<LocalNotifier> {
  if (!ios) {
    await LocalNotifications.createChannel({ id: CHANNEL_ID, name: channelName, importance: 3, visibility: 1 });
  }
  return {
    permission: async () => permissionOf((await LocalNotifications.checkPermissions()).display),
    requestPermission: async () => permissionOf((await LocalNotifications.requestPermissions()).display),
    schedule: async (notices: readonly LocalNotice[]) => {
      if (notices.length === 0) {
        return;
      }
      await LocalNotifications.schedule({
        notifications: notices.map((notice) => ({
          id: notice.id,
          title: notice.title,
          body: notice.body,
          schedule: { at: new Date(notice.atMs), allowWhileIdle: true },
          channelId: CHANNEL_ID,
          smallIcon: 'ic_stat_roadhaul',
          iconColor: '#F2A33A',
          autoCancel: true,
          isExactNotification: false,
        })),
      });
    },
    cancelAll: () => LocalNotifications.cancelAll(),
    armUpdateNotice: (notice: UpdateNotice | null) =>
      ios
        ? Promise.resolve()
        : notice === null
        ? UpdateNoticeNative.disarm()
        : UpdateNoticeNative.arm({ title: notice.title, body: notice.body, channelId: CHANNEL_ID, channelName }),
  };
}

function permissionOf(state: PermissionState): NoticePermission {
  return state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'prompt';
}
