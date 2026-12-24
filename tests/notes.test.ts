import { describe, expect, it } from 'vitest';
import { findLinks } from '../plugins/download/lib/notes';

describe('findLinks', () => {
  it('finds web links once each, without surrounding punctuation', () => {
    const text =
      'See https://a.example/x, (http://b.example/y). https://en.wikipedia.org/wiki/A_(b) https://a.example/x javascript:alert(1)';
    expect(findLinks(text)).toEqual(['https://a.example/x', 'http://b.example/y', 'https://en.wikipedia.org/wiki/A_(b)']);
  });
});
