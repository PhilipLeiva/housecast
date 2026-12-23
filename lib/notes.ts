// The old Notes tab's text. Only read now, to bring its links into the history.
export const NOTES_KEY = 'dl-commander-notes';

/** Web links in the text, in order of first appearance. Trailing sentence punctuation is not part of a link. */
export const findLinks = (text: string): string[] => {
  const links = (text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? []).map((raw) => {
    let link = raw.replace(/[.,;:!?\]}]+$/, '');
    // Keep a closing bracket only if the link opened one, as in Wikipedia addresses.
    while (link.endsWith(')') && link.split('(').length < link.split(')').length) link = link.slice(0, -1).replace(/[.,;:!?]+$/, '');
    return link;
  });
  return [...new Set(links.filter((l) => !l.endsWith('://')))];
};
