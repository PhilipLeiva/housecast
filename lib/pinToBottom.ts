/** The most a browser's own bars can leave under the page. More than this is something else, such as a short page. */
const MOST = 150;

/**
 * Safari on an iPhone can leave a pinned element where its address bar was after the bar folds away. This measures
 * the space under the element and lowers it by that much. Returns how far it was lowered.
 */
export const pinToBottom = (el: HTMLElement, viewport: Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>): number => {
  el.style.bottom = ''; // measured from where the browser puts it, not from the last correction
  if (viewport.scale > 1.01) return 0; // zoomed in: the bottom of what is seen is not the bottom of the screen
  const gap = Math.round(viewport.offsetTop + viewport.height - el.getBoundingClientRect().bottom);
  if (gap <= 1 || gap > MOST) return 0;
  el.style.bottom = `-${gap}px`;
  return gap;
};
