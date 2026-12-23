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
