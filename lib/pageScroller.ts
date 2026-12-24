/**
 * What scrolls the page. Usually the window. On an iPhone it is a box inside the page (index.css), so that Safari never
 * folds its address bar away: folded, it leaves a strip under the player that nothing pinned can reach.
 */
export const pageScroller = (): HTMLElement | null => {
  const box = document.querySelector<HTMLElement>('.app-scroll');
  return box && getComputedStyle(box).overflowY === 'auto' ? box : null;
};
