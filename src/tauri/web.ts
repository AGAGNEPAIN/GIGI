import type {
  AppLock,
  FileSharing,
  NativeServices,
  NotificationPermission,
  Notifications,
} from './native';

const REMINDER_KEY = 'gigi:native:reminder';
const LOCK_KEY = 'gigi:native:lock';

export class WebNotifications implements Notifications {
  async permission(): Promise<NotificationPermission> {
    if (typeof Notification === 'undefined') return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'not-requested';
  }
  async requestPermission(): Promise<NotificationPermission> {
    if (typeof Notification === 'undefined') return 'denied';
    const r = await Notification.requestPermission();
    return r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'not-requested';
  }
  async scheduleMonthlyReminder(dayOfMonth: number, message: string): Promise<void> {
    // Simulation: the reminder is remembered; nothing is actually scheduled on the web.
    localStorage.setItem(REMINDER_KEY, JSON.stringify({ dayOfMonth, message }));
  }
  async cancelReminder(): Promise<void> {
    localStorage.removeItem(REMINDER_KEY);
  }
}

/** Simulation for dev and tests: authenticates nothing. Never use it to protect real data. */
export class SimulatedAppLock implements AppLock {
  async isEnabled() {
    return localStorage.getItem(LOCK_KEY) === '1';
  }
  async enable() {
    localStorage.setItem(LOCK_KEY, '1');
  }
  async disable() {
    localStorage.removeItem(LOCK_KEY);
  }
  async unlock() {
    return true;
  }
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

export function createWebNative(): NativeServices {
  return {
    notifications: new WebNotifications(),
    lock: new SimulatedAppLock(),
    sharing: new WebFileSharing(),
  };
}
