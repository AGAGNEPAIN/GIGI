import { MemoryLockStore, WebAppLock, type LockStore } from './lock';
import type { DeviceServices, DeviceFiles } from './types';

export class BrowserFiles implements DeviceFiles {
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

export interface DeviceServicesOptions {
  /** Where the lock record lives (the app passes its settings document); in memory when omitted. */
  lockStore?: LockStore;
}

export function createDeviceServices(options: DeviceServicesOptions = {}): DeviceServices {
  return {
    lock: new WebAppLock(options.lockStore ?? new MemoryLockStore()),
    files: new BrowserFiles(),
  };
}
