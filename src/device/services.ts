import { MemoryLockStore, WebAppLock, type LockStore } from './lock';
import type { DeviceServices, FileSharing } from './types';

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
  canShareFile(name: string, mimeType: string): boolean {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function')
        return false;
      if (typeof navigator.share !== 'function' || typeof File === 'undefined') return false;
      return navigator.canShare({ files: [new File(['{}'], name, { type: mimeType })] });
    } catch {
      return false;
    }
  }
  async shareFile(
    name: string,
    content: string,
    mimeType: string,
  ): Promise<'shared' | 'cancelled'> {
    const file = new File([content], name, { type: mimeType });
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      // Dismissing the share sheet rejects with an AbortError: the user's choice, not a failure.
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      throw e;
    }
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
    sharing: new WebFileSharing(),
  };
}
