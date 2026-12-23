// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCoverTint } from '../hooks/useCoverTint';
import { paletteOf } from '../lib/palette';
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

  it('works out the colors as the listener page does: with the same code, which needs nothing from outside', () => {
    const source = paletteOf.toString();
    expect(LISTENER_PAGE).toContain(source);
    const alone = new Function(`return ${source}`)() as typeof paletteOf;
    expect(alone(COLORS.red)).toEqual(paletteOf(COLORS.red));
  });
});
