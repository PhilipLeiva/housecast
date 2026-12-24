import { useRef, useState, type PointerEvent, type RefObject } from 'react';
import { pageScroller } from '../lib/pageScroller';

/** Row height plus the gap, for when the page cannot be measured. */
const ROW = 56;
/** How close to an edge of the window starts scrolling the page; the lower one has the player bar over it. */
const TOP_EDGE = 48;
const BOTTOM_EDGE = 120;

interface Options {
  /** The list element; its children are the rows. */
  listRef: RefObject<HTMLOListElement | null>;
  count: number;
  /** The space between two rows, in pixels. */
  gap: number;
  /** The list grows with the page, so the window scrolls while dragging; otherwise the list itself does. */
  page?: boolean;
  onMove: (from: number, to: number) => void;
}

/**
 * Dragging a row of a list to another place, by its handle. Pointer events rather than HTML drag and drop, which
 * touch screens largely lack. The handle needs `touch-action: none`.
 */
export const useDragReorder = ({ listRef, count, gap, page, onMove }: Options) => {
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; row: number } | null>(null);
  const grabbedAt = useRef(0);
  const scrolled = () => (page ? (pageScroller()?.scrollTop ?? window.scrollY) : (listRef.current?.scrollTop ?? 0));

  const start = (e: PointerEvent, from: number) => {
    if (e.button > 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // No such pointer (a synthetic event): the drag still works while it stays over the handle.
    }
    const height = e.currentTarget.closest('li')!.getBoundingClientRect().height;
    grabbedAt.current = e.clientY + scrolled();
    setDrag({ from, to: from, dy: 0, row: height ? height + gap : ROW });
  };
  const move = (e: PointerEvent) => {
    const list = listRef.current;
    if (!drag || !list) return;
    if (page) {
      const scroller = pageScroller() ?? window;
      if (e.clientY > window.innerHeight - BOTTOM_EDGE) scroller.scrollBy(0, 8);
      else if (e.clientY < TOP_EDGE) scroller.scrollBy(0, -8);
    } else {
      const box = list.getBoundingClientRect();
      if (e.clientY > box.bottom - 24) list.scrollTop += 8;
      else if (e.clientY < box.top + 24) list.scrollTop -= 8;
    }
    const dy = e.clientY + scrolled() - grabbedAt.current;
    const to = Math.min(count - 1, Math.max(0, drag.from + Math.round(dy / drag.row)));
    setDrag({ ...drag, to, dy });
  };
  const end = () => {
    if (drag && drag.to !== drag.from) onMove(drag.from, drag.to);
    setDrag(null);
  };

  /** How far a row steps aside to leave room for the one being dragged. */
  const offset = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    if (i > drag.from && i <= drag.to) return -drag.row;
    if (i < drag.from && i >= drag.to) return drag.row;
    return 0;
  };
  const handleProps = (i: number) => ({
    onPointerDown: (e: PointerEvent) => start(e, i),
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: () => setDrag(null),
  });

  return { drag, offset, handleProps };
};
