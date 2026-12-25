// Which covers were replaced since the page was opened. A picture keeps its address when the file gets a new one, so
// whatever shows it adds the number here to fetch it again.
const revisions = new Map<string, number>();
const listeners = new Set<() => void>();

/** `url`: the picture's address (`artworkUrl(path)`). */
export const coverChanged = (url: string) => {
  revisions.set(url, (revisions.get(url) ?? 0) + 1);
  listeners.forEach((tell) => tell());
};

export const onCoverChange = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** The address to show: the same one until the cover is replaced. */
export const freshCover = (url: string | undefined): string | undefined => {
  const revision = url ? revisions.get(url) : undefined;
  return revision ? `${url}&v=${revision}` : url;
};
