// Tags the player may show and edit. Shared by the server and the UI, so no DOM and no `import.meta.env`.
export const TAG_FIELDS = [
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'album_artist', label: 'Album artist' },
  { key: 'genre', label: 'Genre' },
  { key: 'date', label: 'Year / date' },
  { key: 'track', label: 'Track' },
  { key: 'disc', label: 'Disc' },
  { key: 'composer', label: 'Composer' },
  { key: 'comment', label: 'Comment' },
  { key: 'bpm', label: 'BPM' },
  { key: 'compilation', label: 'Compilation' },
  { key: 'label', label: 'Label' },
  { key: 'copyright', label: 'Copyright' },
  { key: 'description', label: 'Description' },
  { key: 'grouping', label: 'Grouping' },
  { key: 'title_sort', label: 'Sort title' },
  { key: 'artist_sort', label: 'Sort artist' },
  { key: 'album_sort', label: 'Sort album' },
  { key: 'album_artist_sort', label: 'Sort album artist' },
  { key: 'composer_sort', label: 'Sort composer' },
  { key: 'work', label: 'Work' },
  { key: 'movement_name', label: 'Movement name' },
  { key: 'movement', label: 'Movement number' },
  { key: 'lyrics', label: 'Lyrics' },
] as const;

export type TagKey = (typeof TAG_FIELDS)[number]['key'];
export type Tags = Partial<Record<TagKey, string>>;

export const MAX_TAG_LENGTH = 1000;
/** Lyrics run to many lines, so they get a longer limit than the one-line tags. */
export const MAX_LYRICS_LENGTH = 20000;

export const maxLength = (key: TagKey): number => (key === 'lyrics' ? MAX_LYRICS_LENGTH : MAX_TAG_LENGTH);

/**
 * How each kind of file names the tags beyond the common ten: the name to write first, then other names to read. A tag a
 * kind of file cannot keep is absent, so it is neither shown nor offered. See "Tags" in docs/ARCHITECTURE.md.
 */
export type TagNames = Partial<Record<TagKey, readonly string[]>>;

/** ID3 (mp3): frame names, which are what Apple's apps read. */
const ID3: TagNames = {
  disc: ['disc', 'TPOS'],
  bpm: ['TBPM'],
  compilation: ['TCMP', 'compilation'],
  label: ['publisher', 'TPUB'],
  copyright: ['copyright', 'TCOP'],
  description: ['TDES', 'description'],
  // As iTunes does since 12.5: GRP1 is the grouping and TIT1 the work.
  grouping: ['GRP1', 'grouping'],
  work: ['TIT1'],
  title_sort: ['TSOT', 'title-sort'],
  artist_sort: ['TSOP', 'artist-sort'],
  album_sort: ['TSOA', 'album-sort'],
  album_artist_sort: ['TSO2'],
  composer_sort: ['TSOC'],
  movement_name: ['MVNM'],
  movement: ['MVIN'],
};
/** MP4 (m4a and video): ffmpeg writes no label, sort names, work or movement. */
const MP4: TagNames = {
  disc: ['disc'],
  bpm: ['tmpo'],
  compilation: ['compilation'],
  copyright: ['copyright'],
  description: ['description'],
  grouping: ['grouping'],
};
/** Vorbis comments (flac, ogg, opus). No description: ffmpeg takes that name for the comment. */
const VORBIS: TagNames = {
  disc: ['disc', 'discnumber'],
  bpm: ['bpm'],
  compilation: ['compilation'],
  label: ['label', 'organization', 'publisher'],
  copyright: ['copyright'],
  grouping: ['grouping'],
  title_sort: ['titlesort'],
  artist_sort: ['artistsort'],
  album_sort: ['albumsort'],
  album_artist_sort: ['albumartistsort'],
  composer_sort: ['composersort'],
  work: ['work'],
  movement_name: ['movementname'],
  movement: ['movement'],
};
const BY_EXTENSION: Record<string, TagNames> = {
  mp3: ID3,
  m4a: MP4,
  mp4: MP4,
  m4v: MP4,
  mov: MP4,
  flac: VORBIS,
  ogg: VORBIS,
  oga: VORBIS,
  opus: VORBIS,
};

export const tagNames = (path: string): TagNames => BY_EXTENSION[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? {};

const COMMON: readonly TagKey[] = [
  'title',
  'artist',
  'album',
  'album_artist',
  'genre',
  'date',
  'track',
  'composer',
  'comment',
  'lyrics',
];
/** Whether this file can keep the tag. */
export const canKeep = (path: string, key: TagKey): boolean => COMMON.includes(key) || key in tagNames(path);

export const MAX_BPM = 999;

export interface MediaInfo {
  tags: Tags;
  hasArtwork: boolean;
}
