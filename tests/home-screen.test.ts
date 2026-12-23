import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('add to home screen', () => {
  const html = readFileSync('index.html', 'utf8');
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
    display: string;
    icons: { src: string }[];
  };

  it('opens as an app of its own, under the app icon', () => {
    expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    expect(html).toContain('href="/manifest.webmanifest"');
    expect(manifest.display).toBe('standalone');
  });

  it('names only icons that exist', () => {
    for (const { src } of manifest.icons) expect(existsSync(`public${src}`), src).toBe(true);
  });
});
