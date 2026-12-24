// ffmpeg writes the tempo of an MP4 file (the `tmpo` atom) but does not read it back, so it is read here.
import { open, type FileHandle } from 'node:fs/promises';

/** Where the atom called `name` begins and ends, looking between `from` and `to`. */
const find = async (handle: FileHandle, name: string, from: number, to: number): Promise<[number, number] | undefined> => {
  const head = Buffer.alloc(16);
  for (let at = from; at + 8 <= to; ) {
    head.fill(0);
    await handle.read(head, 0, 16, at);
    let length = head.readUInt32BE(0);
    let body = at + 8;
    if (length === 1) {
      length = Number(head.readBigUInt64BE(8));
      body = at + 16;
    } else if (length === 0) length = to - at;
    if (length < 8) return undefined;
    if (head.toString('latin1', 4, 8) === name) return [body, Math.min(at + length, to)];
    at += length;
  }
  return undefined;
};

export const readTempo = async (file: string): Promise<string | undefined> => {
  const handle = await open(file, 'r');
  try {
    let range: [number, number] | undefined = [0, (await handle.stat()).size];
    for (const name of ['moov', 'udta', 'meta', 'ilst', 'tmpo', 'data']) {
      // `meta` has four bytes of its own before the atoms inside it.
      range = await find(handle, name, range[0] + (name === 'ilst' ? 4 : 0), range[1]);
      if (!range) return undefined;
    }
    // After the type and the locale comes the number, in one to four bytes.
    const length = Math.min(range[1] - range[0] - 8, 4);
    if (length < 1) return undefined;
    const value = Buffer.alloc(length);
    await handle.read(value, 0, length, range[0] + 8);
    return String(value.readUIntBE(0, length)) || undefined;
  } finally {
    await handle.close();
  }
};
