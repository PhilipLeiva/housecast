import { describe, expect, it } from 'vitest';
import { pinToBottom } from '../lib/pinToBottom';

/** An element the browser leaves ending at `bottom`. */
const element = (bottom: number) => ({ style: { bottom: '-9px' }, getBoundingClientRect: () => ({ bottom }) }) as unknown as HTMLElement;
const seen = (height: number, scale = 1) => ({ height, offsetTop: 0, scale });

describe('pinToBottom', () => {
  it('lowers an element by the space left under it', () => {
    const el = element(752);
    expect(pinToBottom(el, seen(812))).toBe(60);
    expect(el.style.bottom).toBe('-60px');
  });

  it('leaves it alone when it is at the bottom, far from it, or the page is zoomed', () => {
    for (const [bottom, viewport] of [
      [812, seen(812)],
      [300, seen(812)],
      [752, seen(812, 2)],
    ] as const) {
      const el = element(bottom);
      expect(pinToBottom(el, viewport)).toBe(0);
      expect(el.style.bottom).toBe('');
    }
  });
});
