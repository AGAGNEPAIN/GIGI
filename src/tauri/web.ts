import { MemoryLockStore, WebAppLock, type LockStore } from './lock';
import type { FileSharing, NativeServices, NotificationPermission, Notifications } from './native';

/**
 * The web build (an installable PWA) shows no system notification: a web page cannot schedule one without a push server.
 * The monthly reminder is a banner on the home screen, driven by `settings.reminderDay`, which needs no permission.
 * So nothing here touches the browser's Notification API; the Tauri build will implement the real scheduling.
 */
export class WebNotifications implements Notifications {
  async permission(): Promise<NotificationPermission> {
    return 'granted';
  }
  async requestPermission(): Promise<NotificationPermission> {
    return 'granted';
  }
  async scheduleMonthlyReminder(): Promise<void> {}
  async cancelReminder(): Promise<void> {}
}

export class WebFileSharing implements FileSharing {
  async exportFile(name: string, content: string, mimeType: string): Promise<void> {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async importFile(accept: string): Promise<{ name: string; content: string } | undefined> {
    const picked = await this.pickFile(accept);
    if (!picked) return undefined;
    try {
      return { name: picked.name, content: await picked.data.text() };
    } catch {
      return undefined;
    }
  }
  pickFile(accept: string): Promise<{ name: string; data: Blob } | undefined> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.style.display = 'none';
      document.body.append(input);
      const done = (v?: { name: string; data: Blob }) => {
        input.remove();
        resolve(v);
      };
      input.addEventListener('cancel', () => done());
      input.addEventListener('change', () => {
        const f = input.files?.[0];
        done(f ? { name: f.name, data: f } : undefined);
      });
      input.click();
    });
  }
}

export interface WebNativeOptions {
  /** Where the lock record lives (the app passes its settings document); in memory when omitted. */
  lockStore?: LockStore;
}

export function createWebNative(options: WebNativeOptions = {}): NativeServices {
  return {
    notifications: new WebNotifications(),
    lock: new WebAppLock(options.lockStore ?? new MemoryLockStore()),
    sharing: new WebFileSharing(),
  };
}
