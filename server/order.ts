// The order in which a show plays its playlist, and what becomes of it when the host edits that playlist meanwhile.

export interface Order {
  items: string[];
  /** The item on now. */
  index: number;
  /** How many of the next items are requests, played before the playlist goes on. */
  queued: number;
  /** The last item played in its turn: the one on now, unless that is a request. The playlist goes on after it. */
  turn: string;
  /** The item on now is no longer in the playlist: once it is over it is left out. */
  leaving: boolean;
}

/** The same show with an edited playlist (not empty). The item on now stays on, and waiting requests stay next. */
export const follow = ({ items, index, queued, turn }: Order, list: string[]): Order => {
  const now = items[index];
  const kept = new Set(list);
  const waiting = items.slice(index + 1, index + 1 + queued).filter((i) => kept.has(i) && i !== now);
  const inTurn = turn === now && kept.has(now);
  const apart = new Set(inTurn ? waiting : [...waiting, now]);
  const rest = list.filter((i) => !apart.has(i));
  let at = rest.indexOf(turn) + 1;
  if (!at) {
    // The one to go on after is gone: go on with what would have come next, or the first after that which is still there.
    const left = new Set(rest);
    const after = [...items.slice(index + 1 + queued), ...items.slice(0, index)].find((i) => left.has(i));
    at = after === undefined ? 0 : rest.indexOf(after);
  }
  return {
    items: [...rest.slice(0, at), ...(inTurn ? [] : [now]), ...waiting, ...rest.slice(at)],
    index: inTurn ? at - 1 : at,
    queued: waiting.length,
    turn,
    leaving: !kept.has(now),
  };
};

/** The item on now is over. A playlist goes round. */
export const advance = ({ items, index, queued, turn, leaving }: Order): Order => {
  const left = leaving && items.length > 1 ? items.filter((_, i) => i !== index) : items;
  const to = (left === items ? index + 1 : index) % left.length;
  return { items: left, index: to, queued: Math.max(0, queued - 1), turn: queued > 0 ? turn : left[to], leaving: false };
};

/** A request: play this item after the one on now and the requests before it. It is in the show once, so it moves there. */
export const queueNext = (order: Order, item: string): Order => {
  const { items, index, queued } = order;
  if (items.slice(index, index + 1 + queued).includes(item)) return order; // on now, or waiting already
  const before = items.slice(0, index).filter((i) => i !== item);
  const after = items.slice(index + 1 + queued).filter((i) => i !== item);
  const head = [...before, ...items.slice(index, index + 1 + queued)];
  return { ...order, items: [...head, item, ...after], index: before.length, queued: queued + 1 };
};
