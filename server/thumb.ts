// Small copies of pictures, for the covers of the live stream and for plugins.
import { execFile } from 'node:child_process';
import { yieldToStream } from './priority.ts';

const DRAW_MS = 20_000;
/** A tiny file can claim a huge picture; ffmpeg refuses to draw anything larger than this. */
const MAX_PIXELS = 40_000_000;

/** Judged from the bytes, never from what the site calls them. SVG and anything else is not a picture here. */
const demuxer = (b: Buffer): string | undefined => {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg_pipe';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png_pipe';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp_pipe';
  return undefined;
};

/** Re-drawn as a small JPEG, so none of the site's own bytes are ever stored or served. */
export const drawThumb = (ffmpeg: string, image: Buffer): Promise<Buffer> =>
  new Promise((ok, fail) => {
    const kind = demuxer(image);
    if (!kind) return fail(new Error('Not a JPEG, PNG or WebP picture'));
    const input = ['-protocol_whitelist', 'pipe', '-max_pixels', String(MAX_PIXELS), '-f', kind, '-i', 'pipe:0'];
    const size = "scale='min(240,iw)':'min(480,ih)':force_original_aspect_ratio=decrease";
    const output = ['-frames:v', '1', '-vf', size, '-q:v', '4', '-pix_fmt', 'yuvj420p', '-map_metadata', '-1', '-f', 'mjpeg', 'pipe:1'];
    const child = execFile(
      ffmpeg,
      // One thread: starting one for every core takes longer than the picture, many times longer at low priority.
      ['-v', 'error', '-threads', '1', '-filter_threads', '1', ...input, '-threads', '1', ...output],
      { timeout: DRAW_MS, maxBuffer: 1024 * 1024, encoding: 'buffer' },
      (err, out) => (err || !out.length ? fail(err ?? new Error('No picture')) : ok(out)),
    );
    yieldToStream(child);
    child.stdin?.on('error', () => undefined); // ffmpeg may stop reading early
    child.stdin?.end(image);
  });
