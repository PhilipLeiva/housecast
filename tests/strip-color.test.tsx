// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NUDGE_MS, stripColor, syncStripColor } from '../lib/stripColor';

const root = document.documentElement;
const tinted = (from: '' | 'tab') => {
  root.style.setProperty('--cover-c1', '#64200a');
  root.setAttribute('data-cover', from);
};

afterEach(() => {
  root.removeAttribute('data-cover');
  root.removeAttribute('style');
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('the strip behind a phone status bar', () => {
  it('takes the color the page has at its top', () => {
    expect(stripColor()).toBe('#2e1065');
    tinted('tab');
    expect(stripColor()).toBe('#64200a');
    document.body.innerHTML = '<div class="cover-dim"></div>'; // the Dark theme
    expect(stripColor()).toBe('#3a1920');
    tinted(''); // a cover on air is shown as it is in both themes
    expect(stripColor()).toBe('#64200a');
    document.body.innerHTML = '<section class="player-full"></section>';
    expect(stripColor()).toBe('#64200a'); // a full player without a cover has the page's colors
    document.body.innerHTML = '<section class="player-full" style="--cover-c1: #0a2064"></section>';
    expect(stripColor()).toBe('#0a2064');
  });

  it('is written to theme-color', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000000">';
    tinted('tab');
    syncStripColor();
    expect(document.querySelector('meta')!.content).toBe('#64200a');
  });

  it('makes an iPhone Home Screen app look again, with a line at the top that goes away', () => {
    vi.useFakeTimers();
    const lines = () => document.querySelectorAll<HTMLElement>('[data-strip]');
    tinted('tab');
    syncStripColor();
    expect(lines()).toHaveLength(0); // any other browser needs none

    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    syncStripColor();
    expect(lines()).toHaveLength(1);
    root.style.setProperty('--cover-c1', '#0a2064');
    syncStripColor();
    expect(lines()).toHaveLength(1);
    expect(lines()[0].style.backgroundColor).toBe('rgb(10, 32, 100)');
    vi.advanceTimersByTime(NUDGE_MS);
    expect(lines()).toHaveLength(0);
    syncStripColor(); // the same color again
    expect(lines()).toHaveLength(0);
    Reflect.deleteProperty(navigator, 'standalone');
    vi.useRealTimers();
  });

  it('gives the body the color of a full player with a cover, and takes it back', () => {
    document.body.innerHTML = '<section class="player-full" style="--cover-c1: #0a2064"></section>';
    syncStripColor();
    expect(document.body.style.backgroundColor).toBe('rgb(10, 32, 100)');
    document.body.innerHTML = '';
    syncStripColor();
    expect(document.body.style.backgroundColor).toBe('rgb(46, 16, 101)');
  });

  it('is given to the body, with nothing opaque over it and no fixed color in the manifest', () => {
    const css = readFileSync('index.css', 'utf8');
    expect(css).toMatch(/:root\[data-cover\] body \{\s*background-color: var\(--cover-c1\);/);
    expect(readFileSync('App.tsx', 'utf8')).toContain('"min-h-screen flex flex-col text-violet-100');
    expect(readFileSync('public/manifest.webmanifest', 'utf8')).not.toContain('theme_color');
    expect(readFileSync('index.html', 'utf8')).toContain('<meta name="color-scheme" content="dark" />');
  });
});
