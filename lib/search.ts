// Filtering a list as you type.

/** Lower case, without accents or vowel points, so "beyonce" finds "Beyoncé". */
const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** True when every word of the query is somewhere in the text, in any order. An empty query matches everything. */
export const matchesSearch = (query: string, text: string): boolean => {
  const folded = fold(text);
  return fold(query)
    .split(/\s+/)
    .every((word) => folded.includes(word));
};

/** The line under a search box: what was found, and whether titles are still being read. */
export const searchNote = (found: number, total: number, noun: string, reading: boolean): string => {
  const count = found ? `${found.toLocaleString()} of ${total.toLocaleString()} ${noun}${total === 1 ? '' : 's'}` : `No ${noun} matches`;
  return `${count}${reading ? ' so far. Still reading titles.' : '.'}`;
};
