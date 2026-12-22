import { describe, expect, it } from 'vitest';
import { advance, follow, queueNext, type Order } from '../server/order';

const list = (text: string) => [...text];
/** A show of single letters, with the letter on now. */
const on = (items: string, now: string): Order => ({ items: list(items), index: items.indexOf(now), queued: 0, turn: now, leaving: false });
/** What is played from now on. */
const plays = (order: Order, count: number) => {
  let out = '';
  for (let o = order; out.length < count; o = advance(o)) out += o.items[o.index];
  return out;
};

describe('the order of a show', () => {
  it('goes round', () => expect(plays(on('ABC', 'B'), 5)).toBe('BCABC'));

  it('follows an edited playlist from the new place of the item on now', () => {
    expect(plays(follow(on('ABCD', 'B'), list('BDCA')), 5)).toBe('BDCAB'); // reordered
    expect(plays(follow(on('ABCD', 'B'), list('ACDB')), 5)).toBe('BACDB'); // the one on now moved to the end
    expect(plays(follow(on('ABC', 'A'), list('AXBC')), 5)).toBe('AXBCA'); // added
    expect(plays(follow(on('ABC', 'A'), list('AC')), 4)).toBe('ACAC'); // another one removed
  });

  it('plays a removed item to its end, once, and goes on with the next that is still there', () => {
    const gone = follow(on('ABCD', 'B'), list('ACD'));
    expect(gone.items[gone.index]).toBe('B');
    expect(plays(gone, 6)).toBe('BCDACD');
    expect(plays(follow(on('ABCD', 'B'), list('DA')), 4)).toBe('BDAD'); // the next one went too
    expect(plays(follow(on('ABCD', 'D'), list('ABC')), 4)).toBe('DABC'); // the last of the round
    expect(plays(follow(on('AB', 'A'), list('X')), 3)).toBe('AXX'); // all of it replaced
    expect(plays(follow(gone, list('ACED')), 5)).toBe('BCEDA'); // edited again while it still plays
    expect(plays(follow(gone, list('ABCD')), 5)).toBe('BCDAB'); // put back
  });

  it('plays requests next, once each, and then goes on where the playlist was', () => {
    const asked = queueNext(queueNext(on('ABCD', 'B'), 'X'), 'A');
    expect(plays(asked, 7)).toBe('BXACDBX');
    expect(queueNext(asked, 'X')).toBe(asked);
    expect(queueNext(asked, 'B')).toBe(asked);
    // Edits keep them next, also when the playlist has them somewhere else.
    expect(plays(follow(asked, list('DCBAX')), 5)).toBe('BXADC');
    expect(plays(follow(asked, list('ABCD')), 5)).toBe('BACDB'); // the request itself was removed
  });

  it('goes on after the last item in its turn when edited during a request', () => {
    const asked = advance(queueNext(on('ABCD', 'B'), 'X'));
    expect(asked.items[asked.index]).toBe('X');
    expect(plays(follow(asked, list('ABCDX')), 5)).toBe('XCDAB');
    expect(plays(follow(asked, list('ACDX')), 4)).toBe('XCDA'); // that item is gone
    expect(plays(follow(asked, list('ABDC')), 6)).toBe('XDCABD'); // the request is gone: not played again
  });
});
