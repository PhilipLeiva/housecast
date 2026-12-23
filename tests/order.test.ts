import { describe, expect, it } from 'vitest';
import { advance, follow, jump, queueNext, type Order } from '../server/order';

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

describe('jumping to a track', () => {
  it('goes on from the one picked, also backwards', () => {
    expect(plays(jump(on('ABCD', 'B'), 'D'), 5)).toBe('DABCD');
    expect(plays(jump(on('ABCD', 'C'), 'A'), 5)).toBe('ABCDA');
  });

  it('keeps waiting requests next, then goes on after the one picked', () => {
    const asked = queueNext(queueNext(on('ABCD', 'A'), 'X'), 'Y');
    expect(plays(jump(asked, 'C'), 7)).toBe('CXYDABC');
  });

  it('plays a waiting request at once, and the playlist stays where it was', () => {
    const asked = queueNext(queueNext(on('ABCD', 'B'), 'X'), 'Y');
    expect(plays(jump(asked, 'Y'), 6)).toBe('YXCDAB');
  });

  it('drops the one cut short if it was taken out of the playlist', () => {
    const gone = follow(on('ABCD', 'B'), list('ACD'));
    expect(plays(jump(gone, 'D'), 4)).toBe('DACD');
    expect(plays(jump(follow(queueNext(on('ABC', 'B'), 'X'), list('ACX')), 'X'), 4)).toBe('XCAX');
  });

  it('leaves the show alone for the one on now or one not in it', () => {
    const show = on('ABC', 'B');
    expect(jump(show, 'B')).toBe(show);
    expect(jump(show, 'Z')).toBe(show);
  });
});
