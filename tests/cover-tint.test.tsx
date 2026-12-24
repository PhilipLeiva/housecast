// @vitest-environment jsdom
import { cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCoverTint, useTabTint } from '../hooks/useCoverTint';
import type { Player } from '../hooks/usePlayer';
import { paletteOf } from '../lib/palette';
import { TAB_COLORS, tabPalette, type TabColors } from '../lib/tabColors';
import { pagePlugins } from '../plugins/page';
import { LISTENER_PAGE } from '../server/listener-page';

/** Pictures asked for, to be answered by the test, and the color each is made of. */
let asked: { src: string; onload: () => void; onerror: () => void }[] = [];
const COLORS: Record<string, number[]> = { red: [200, 20, 20, 255], blue: [20, 20, 200, 255] };

beforeEach(() => {
  asked = [];
  vi.stubGlobal(
    'Image',
    class {
      src = '';
      naturalWidth = 100;
      naturalHeight = 100;
      onload = () => undefined;
      onerror = () => undefined;
      constructor() {
        asked.push(this);
      }
    },
  );
  let drawn = '';
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: (img: { src: string }) => (drawn = img.src),
    getImageData: () => ({ data: Array.from({ length: 100 }, () => COLORS[drawn]).flat() }),
  } as unknown as null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const Tinted = ({ src }: { src?: string }) => {
  useCoverTint(src);
  return null;
};
const HOST = {
  health: null,
  reloadHealth: () => undefined,
  player: {} as Player,
  show: () => undefined,
  showFiles: () => undefined,
  settings: undefined,
  saveSettings: () => undefined,
};
const root = document.documentElement;
const back = () => root.style.getPropertyValue('--cover-c2');
const paletteFor = (name: string) => paletteOf(Array.from({ length: 100 }, () => COLORS[name]).flat())!;

describe('the colors of the cover on air', () => {
  it('sets them once the picture is there, keeps them until the next is, and takes them away at the end', () => {
    const view = render(<Tinted src="red" />);
    expect(root.hasAttribute('data-cover')).toBe(false);
    asked[0].onload();
    expect([root.getAttribute('data-cover'), back()]).toEqual(['', paletteFor('red').c2]);

    view.rerender(<Tinted src="blue" />);
    expect(back()).toBe(paletteFor('red').c2);
    asked[1].onload();
    expect(back()).toBe(paletteFor('blue').c2);

    view.rerender(<Tinted />);
    expect([root.hasAttribute('data-cover'), back()]).toEqual([false, '']);
  });

  it('goes back to its own colors for a track without a cover, and ignores a picture that comes too late', () => {
    const view = render(<Tinted src="red" />);
    asked[0].onload();
    view.rerender(<Tinted src="blue" />);
    asked[1].onerror();
    expect(root.hasAttribute('data-cover')).toBe(false);
    asked[0].onload();
    expect(root.hasAttribute('data-cover')).toBe(false);
    view.unmount();
  });

  it('gives each tab its colors, with the cover on air before them', () => {
    const Page = ({ tab, src }: { tab: keyof typeof TAB_COLORS; src?: string }) => {
      useTabTint(TAB_COLORS[tab]);
      return <Tinted src={src} />;
    };
    const shown = () => [root.getAttribute('data-cover'), back()];
    const view = render(<Page tab="help" />);
    expect(shown()).toEqual(['tab', tabPalette(TAB_COLORS.help).c2]);

    view.rerender(<Page tab="party" src="red" />);
    expect(shown()).toEqual(['tab', tabPalette(TAB_COLORS.party).c2]);
    asked[0].onload();
    expect(shown()).toEqual(['', paletteFor('red').c2]);

    view.rerender(<Page tab="settings" />);
    expect(shown()).toEqual(['tab', tabPalette(TAB_COLORS.settings).c2]);
    view.unmount();
    expect(shown()).toEqual([null, '']);
  });

  it('keeps the text of every tab readable on all of its background', () => {
    const light = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (text: string, on: string) => (light(text) + 0.05) / (light(on) + 0.05);
    const tabs: [string, TabColors][] = Object.entries(TAB_COLORS);
    renderHook(() => {
      for (const plugin of pagePlugins) tabs.push([plugin.id, plugin.usePage(HOST).tab.colors]);
    });
    expect(tabs.length).toBeGreaterThan(5);
    for (const [tab, colors] of tabs) {
      const p = tabPalette(colors);
      for (const on of [p.c1, p.c2, p.c3])
        for (const text of [p.t1, p.t2, p.s]) expect(contrast(text, on), `${tab}: ${text} on ${on}`).toBeGreaterThan(4.5);
      expect(contrast('#ffffff', p.a2), `${tab}: button`).toBeGreaterThan(4.5);
      // Two colors too much alike would be taken as one, and the corner would only be a lighter main color.
      expect(p.c3, `${tab}: the second color shows`).not.toBe(paletteOf([...colors.main, 255])!.c3);
    }
  });

  it('works out the colors as the listener page does: with the same code, which needs nothing from outside', () => {
    const source = paletteOf.toString();
    expect(LISTENER_PAGE).toContain(source);
    const alone = new Function(`return ${source}`)() as typeof paletteOf;
    expect(alone(COLORS.red)).toEqual(paletteOf(COLORS.red));
  });
});
