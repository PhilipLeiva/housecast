import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// docs/POSITIONING.md: the project never ships yt-dlp or ffmpeg. Each user's own Docker build fetches them.

/** The first bytes of Linux, Windows and macOS programs, and of the archives one could hide in. */
const BINARY_STARTS = [
  '7f454c46', // ELF
  '4d5a', // Windows exe/dll
  'cffaedfe', // Mach-O
  'cafebabe', // Mach-O universal
  '504b0304', // zip (also whl, xpi)
  '1f8b', // gzip
  'fd377a585a00', // xz
];

const startOf = (file: string) => {
  const handle = openSync(file, 'r');
  try {
    const bytes = Buffer.alloc(8);
    return bytes.subarray(0, readSync(handle, bytes, 0, 8, 0)).toString('hex');
  } finally {
    closeSync(handle);
  }
};

describe('what the project distributes', () => {
  it('tracks no program or archive, so neither yt-dlp nor ffmpeg is in the repository', () => {
    const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
    expect(tracked.length).toBeGreaterThan(50);
    // The signed browser extension is a zip of this project's own code (backlog 64).
    const files = tracked.filter((f) => !f.endsWith('.xpi') && existsSync(f) && statSync(f).isFile());
    const found = files.filter((f) => BINARY_STARTS.some((start) => startOf(f).startsWith(start)));
    expect(found).toEqual([]);
  });

  it('has no npm dependency that carries them', () => {
    const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, unknown> };
    const found = Object.keys(lock.packages).filter((name) => /ffmpeg|ffprobe|yt-?dlp|youtube-dl/i.test(name));
    expect(found).toEqual([]);
  });

  it('builds the image in CI without publishing it, with a read-only token', () => {
    const folder = '.github/workflows';
    const names = readdirSync(folder);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      const text = readFileSync(`${folder}/${name}`, 'utf8');
      expect(text, name).toMatch(/^permissions:\r?\n {2}contents: read\r?$/m);
      expect(text, name).not.toMatch(/:\s*write\b|write-all/);
      expect(text, name).not.toMatch(
        /docker (image )?(push|login|save)|--push|push: true|login-action|upload-artifact|gh release|compose push/,
      );
    }
  });
});
