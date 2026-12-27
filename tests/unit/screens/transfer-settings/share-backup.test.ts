import { afterEach, describe, expect, it, vi } from 'vitest';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { App } from '../../../../src/ui/app/app.svelte';
import { MemoryStorage } from '../../../../src/ui/app/memory-storage';
import { createDeviceServices, WebFileSharing } from '../../../../src/device/services';
import type { FileSharing, DeviceServices } from '../../../../src/device/types';

const TODAY = '2026-11-28';

function fakeSharing(over: Partial<FileSharing> = {}) {
  const calls = { exported: [] as string[], shared: [] as string[] };
  const sharing: FileSharing = {
    async exportFile(name) {
      calls.exported.push(name);
    },
    canShareFile: () => true,
    async shareFile(name) {
      calls.shared.push(name);
      return 'shared';
    },
    async importFile() {
      return undefined;
    },
    async pickFile() {
      return undefined;
    },
    ...over,
  };
  return { sharing, calls };
}

async function appWith(sharing: FileSharing): Promise<App> {
  const device: DeviceServices = { ...createDeviceServices(), sharing };
  const app = new App({ storage: new MemoryStorage(), device, today: TODAY });
  await app.setData(fictionalBudget());
  return app;
}

describe('sharing a backup', () => {
  it('is offered only when the sharing service says it can share the file', async () => {
    expect((await appWith(fakeSharing().sharing)).canShareBackup).toBe(true);
    expect((await appWith(fakeSharing({ canShareFile: () => false }).sharing)).canShareBackup).toBe(
      false,
    );
    const without: FileSharing = { ...fakeSharing().sharing, canShareFile: undefined };
    expect((await appWith(without)).canShareBackup).toBe(false);
  });

  it('shares the same file as the export and updates the backup day', async () => {
    const { sharing, calls } = fakeSharing();
    const app = await appWith(sharing);
    expect(await app.shareBackup()).toBe('shared');
    expect(calls.shared).toEqual(['gigi-sauvegarde-2026-11-28.json']);
    expect(calls.exported).toEqual([]);
    expect(app.settings.lastBackupDay).toBe(TODAY);
  });

  it('a dismissed share sheet is no error: nothing is downloaded, the backup day is kept', async () => {
    const { sharing, calls } = fakeSharing({ shareFile: async () => 'cancelled' });
    const app = await appWith(sharing);
    expect(await app.shareBackup()).toBe('cancelled');
    expect(calls.exported).toEqual([]);
    expect(app.settings.lastBackupDay).toBeUndefined();
  });

  it('falls back to the download when sharing is unavailable or fails', async () => {
    const failing = fakeSharing({
      shareFile: async () => {
        throw new Error('NotAllowedError');
      },
    });
    const app = await appWith(failing.sharing);
    expect(await app.shareBackup()).toBe('downloaded');
    expect(failing.calls.exported).toEqual(['gigi-sauvegarde-2026-11-28.json']);
    expect(app.settings.lastBackupDay).toBe(TODAY);

    const unavailable = fakeSharing({ canShareFile: () => false });
    const app2 = await appWith(unavailable.sharing);
    expect(await app2.shareBackup()).toBe('downloaded');
    expect(unavailable.calls.exported).toHaveLength(1);
    expect(unavailable.calls.shared).toEqual([]);
  });
});

describe('Web Share API adapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('cannot share without navigator.canShare / navigator.share', () => {
    vi.stubGlobal('navigator', {});
    expect(new WebFileSharing().canShareFile('a.json', 'application/json')).toBe(false);
    vi.stubGlobal('navigator', { canShare: () => true });
    expect(new WebFileSharing().canShareFile('a.json', 'application/json')).toBe(false);
  });

  it('asks canShare with a file, and shares the content with its name and type', async () => {
    const share = vi.fn(async () => undefined);
    const canShare = vi.fn((data: { files?: File[] }) => data.files?.length === 1);
    vi.stubGlobal('navigator', { share, canShare });
    const sharing = new WebFileSharing();
    expect(sharing.canShareFile('a.json', 'application/json')).toBe(true);
    expect(await sharing.shareFile('a.json', '{"x":1}', 'application/json')).toBe('shared');
    const file = (share.mock.calls[0] as unknown as [{ files: File[] }])[0].files[0]!;
    expect(file.name).toBe('a.json');
    expect(file.type).toBe('application/json');
    expect(await file.text()).toBe('{"x":1}');
  });

  it('an AbortError is a cancellation, any other error is thrown', async () => {
    vi.stubGlobal('navigator', {
      share: async () => {
        throw new DOMException('dismissed', 'AbortError');
      },
      canShare: () => true,
    });
    expect(await new WebFileSharing().shareFile('a.json', '{}', 'application/json')).toBe(
      'cancelled',
    );
    vi.stubGlobal('navigator', {
      share: async () => {
        throw new DOMException('no', 'NotAllowedError');
      },
      canShare: () => true,
    });
    await expect(
      new WebFileSharing().shareFile('a.json', '{}', 'application/json'),
    ).rejects.toThrow();
  });
});
