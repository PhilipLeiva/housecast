// The few things about ID3 (mp3 tags) that ffmpeg cannot do. It writes a frame it does not know the name of as a "user text"
// frame (TXXX), which Apple's apps ignore; it drops the frames GRP1, MVNM and MVIN when it reads a file; and it reads TIT1 (the
// work) as "grouping", which it then does not write back as TIT1.
import { createReadStream, createWriteStream } from 'node:fs';
import { open, rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

/** Frames ffmpeg has to be helped with, by the name it may give them. */
const REAL_FRAME: Record<string, string> = {
  TCMP: 'TCMP',
  compilation: 'TCMP',
  TSOT: 'TSOT',
  'title-sort': 'TSOT',
  TSOP: 'TSOP',
  'artist-sort': 'TSOP',
  TSOA: 'TSOA',
  'album-sort': 'TSOA',
  TSO2: 'TSO2',
  TSOC: 'TSOC',
  TDES: 'TDES',
  GRP1: 'GRP1',
  MVNM: 'MVNM',
  MVIN: 'MVIN',
};
/** Frames ffmpeg does not read, or not under their own name. */
const UNREAD = ['GRP1', 'MVNM', 'MVIN', 'TIT1'];
/** A tag larger than this is mostly pictures gone wrong; it is left alone. */
const MAX_TAG_BYTES = 32 * 1024 * 1024;

interface Frame {
  id: string;
  body: Buffer;
  raw: Buffer;
}

const syncsafe = (b: Buffer, at: number) => (b[at] << 21) | (b[at + 1] << 14) | (b[at + 2] << 7) | b[at + 3];

const readTag = async (file: string): Promise<{ version: number; length: number; frames: Frame[] } | undefined> => {
  const handle = await open(file, 'r');
  try {
    const head = Buffer.alloc(10);
    await handle.read(head, 0, 10, 0);
    const version = head[3];
    // Version 2.3 or 2.4, without unsynchronisation or an extended header: what ffmpeg and iTunes write.
    if (head.toString('latin1', 0, 3) !== 'ID3' || (version !== 3 && version !== 4) || head[5] & 0xc0) return undefined;
    const size = syncsafe(head, 6);
    if (size > MAX_TAG_BYTES) return undefined;
    const data = Buffer.alloc(size);
    await handle.read(data, 0, size, 10);
    const frames: Frame[] = [];
    for (let at = 0; at + 10 <= size; ) {
      const id = data.toString('latin1', at, at + 4);
      if (!/^[A-Z0-9]{4}$/.test(id)) break; // padding
      const length = version === 4 ? syncsafe(data, at + 4) : data.readUInt32BE(at + 4);
      if (at + 10 + length > size) break;
      frames.push({ id, body: data.subarray(at + 10, at + 10 + length), raw: data.subarray(at, at + 10 + length) });
      at += 10 + length;
    }
    return { version, length: 10 + size, frames };
  } finally {
    await handle.close();
  }
};

const decode = (encoding: number, b: Buffer): string => {
  if (encoding === 0) return b.toString('latin1');
  if (encoding === 3) return b.toString('utf8');
  const swapped = encoding === 2 || (b[0] === 0xfe && b[1] === 0xff);
  const text = swapped ? Buffer.from(b.subarray(0, b.length & ~1)).swap16() : b;
  return text.toString('utf16le').replace(/^\uFEFF/, '');
};
const clean = (s: string) => s.replace(/\0+$/, '');

/** The text of those frames. */
export const readUnreadFrames = async (file: string): Promise<Record<string, string>> => {
  const out: Record<string, string> = {};
  for (const { id, body } of (await readTag(file))?.frames ?? []) {
    if (UNREAD.includes(id) && body.length > 1) out[id] = clean(decode(body[0], body.subarray(1)));
  }
  // ffmpeg's "grouping" is then this same frame, not a grouping.
  if (out.TIT1) out.grouping = '';
  return out;
};

/** A user text frame split into its name and its value, still in the frame's own encoding. */
const userText = (body: Buffer): { name: string; value: Buffer } | undefined => {
  const wide = body[0] === 1 || body[0] === 2;
  for (let at = 1; at + (wide ? 1 : 0) < body.length; at += wide ? 2 : 1) {
    if (body[at] === 0 && (!wide || body[at + 1] === 0)) {
      return { name: decode(body[0], body.subarray(1, at)), value: body.subarray(at + (wide ? 2 : 1)) };
    }
  }
  return undefined;
};

/** Turn the user text frames that stand for a real frame into that frame. Only the tag is rewritten, never the audio. */
export const promoteFrames = async (file: string): Promise<void> => {
  const tag = await readTag(file);
  if (!tag) return;
  let changed = false;
  const frames = tag.frames.map((frame) => {
    const text = frame.id === 'TXXX' ? userText(frame.body) : undefined;
    const id = text && Object.hasOwn(REAL_FRAME, text.name) ? REAL_FRAME[text.name] : undefined;
    if (!text || !id) return frame.raw;
    changed = true;
    const body = Buffer.concat([frame.body.subarray(0, 1), text.value]);
    const head = Buffer.alloc(10);
    head.write(id, 0, 'latin1');
    if (tag.version === 4) for (let i = 0; i < 4; i++) head[4 + i] = (body.length >> (7 * (3 - i))) & 0x7f;
    else head.writeUInt32BE(body.length, 4);
    return Buffer.concat([head, body]);
  });
  if (!changed) return;
  const data = Buffer.concat(frames);
  const head = Buffer.from([0x49, 0x44, 0x33, tag.version, 0, 0, 0, 0, 0, 0]);
  for (let i = 0; i < 4; i++) head[6 + i] = (data.length >> (7 * (3 - i))) & 0x7f;
  const next = `${file}.id3`;
  try {
    const out = createWriteStream(next);
    out.write(Buffer.concat([head, data]));
    await pipeline(createReadStream(file, { start: tag.length }), out);
    await rename(next, file);
  } finally {
    await rm(next, { force: true });
  }
};
