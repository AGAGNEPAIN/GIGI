import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Notifications } from '../../../src/tauri/native';
import { WebNotifications } from '../../../src/tauri/web';

describe('WebNotifications (the web build shows no notification)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('never calls the browser Notification API and needs no permission', async () => {
    const requestPermission = vi.fn(async () => 'denied');
    const ctor = vi.fn();
    vi.stubGlobal(
      'Notification',
      Object.assign(ctor, { permission: 'default', requestPermission }),
    );
    const n: Notifications = new WebNotifications();
    expect(await n.permission()).toBe('granted');
    expect(await n.requestPermission()).toBe('granted');
    await expect(n.scheduleMonthlyReminder(12, 'x')).resolves.toBeUndefined();
    await expect(n.cancelReminder()).resolves.toBeUndefined();
    expect(requestPermission).not.toHaveBeenCalled();
    expect(ctor).not.toHaveBeenCalled();
  });

  it('works without Notification (iOS Safari outside an installed PWA)', async () => {
    vi.stubGlobal('Notification', undefined);
    const n: Notifications = new WebNotifications();
    expect(await n.permission()).toBe('granted');
    await n.scheduleMonthlyReminder(3, 'x');
    await n.cancelReminder();
  });
});
