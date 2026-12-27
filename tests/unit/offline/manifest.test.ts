import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';

interface Icon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}
interface Manifest {
  id: string;
  name: string;
  short_name: string;
  lang: string;
  start_url: string;
  scope: string;
  display: string;
  background_color: string;
  theme_color: string;
  categories: string[];
  icons: Icon[];
  shortcuts: { name: string; url: string; icons?: Icon[] }[];
}

const read = (p: string) => readFileSync(join('public', p));
const manifest = JSON.parse(read('manifest.webmanifest').toString()) as Manifest;
const html = readFileSync('index.html', 'utf8');

describe('web app manifest', () => {
  it('has the fields an installable app needs', () => {
    expect(manifest).toMatchObject({
      name: 'GIGI',
      short_name: 'GIGI',
      lang: 'fr',
      display: 'standalone',
    });
    expect(manifest.id).toBeTruthy();
    expect(manifest.categories.length).toBeGreaterThan(0);
  });

  it('uses relative start_url and scope, so the app works at the root and in a subfolder', () => {
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    // The id is resolved against the origin, never against the folder: it must not depend on where the app is hosted.
    expect(manifest.id).toMatch(/^[\w-]+$/);
  });

  it('keeps theme and background colours in line with the app', () => {
    expect(manifest.theme_color).toBe('#14121f');
    expect(manifest.background_color).toBe('#f1ecff');
  });

  it('lists icons that exist, with the declared size and format', () => {
    for (const icon of manifest.icons) {
      expect(existsSync(join('public', icon.src)), icon.src).toBe(true);
      if (icon.type === 'image/png') {
        const png = PNG.sync.read(read(icon.src));
        expect(`${png.width}x${png.height}`, icon.src).toBe(icon.sizes);
      }
    }
  });

  it('has 192 and 512 PNG icons with purpose any, and a separate maskable 512 with an opaque background', () => {
    const find = (size: string, purpose: string) =>
      manifest.icons.find(
        (i) => i.sizes === size && i.purpose === purpose && i.type === 'image/png',
      );
    expect(find('192x192', 'any')).toBeTruthy();
    expect(find('512x512', 'any')).toBeTruthy();
    const maskable = find('512x512', 'maskable');
    expect(maskable).toBeTruthy();
    const png = PNG.sync.read(read(maskable!.src));
    // Every pixel is opaque, and the artwork fills the square up to the corners (which the system crops).
    for (let i = 3; i < png.data.length; i += 4) expect(png.data[i]).toBe(255);
    expect([...png.data.subarray(0, 3)]).toEqual([0x6c, 0x4c, 0xf1]);
  });

  it('never mixes purposes on one icon ("any maskable")', () => {
    for (const icon of manifest.icons) expect(icon.purpose ?? 'any').toMatch(/^(any|maskable)$/);
  });

  it('has shortcuts to hash routes inside the scope', () => {
    expect(manifest.shortcuts.map((s) => s.name)).toEqual(['Tableau', 'Simuler']);
    expect(manifest.shortcuts.map((s) => s.url)).toEqual(['./#/table', './#/simulate']);
    for (const s of manifest.shortcuts)
      for (const icon of s.icons ?? []) expect(existsSync(join('public', icon.src))).toBe(true);
  });
});

describe('index.html', () => {
  it('links the manifest, the Apple touch icon (180) and the favicon, and the files exist', () => {
    expect(html).toContain(
      'rel="manifest" href="./manifest.webmanifest" crossorigin="use-credentials"',
    );
    expect(html).toContain('rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png"');
    const touch = PNG.sync.read(read('apple-touch-icon.png'));
    expect([touch.width, touch.height]).toEqual([180, 180]);
    const favicon = PNG.sync.read(read('favicon-32.png'));
    expect([favicon.width, favicon.height]).toEqual([32, 32]);
    expect(html).toContain('href="./favicon-32.png"');
  });

  it('has the iOS home screen tags and turns data detectors off', () => {
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
    expect(html).toContain('name="apple-mobile-web-app-title" content="GIGI"');
    expect(html).toMatch(/name="apple-mobile-web-app-status-bar-style" content="default"/);
    expect(html).toContain('name="format-detection"');
  });
});
