// Pure helpers for reading yt-dlp output in the UI.

export interface Progress {
  percent: number;
  /** e.g. "1.20MiB/s", if yt-dlp printed it. */
  speed?: string;
  /** e.g. "00:03", if yt-dlp printed it. */
  eta?: string;
}

/** Parses a `[download]  42.3% of ~ 5.00MiB at 1.2MiB/s ETA 00:03` line; null for any other line. */
export const parseProgress = (line: string): Progress | null => {
  const m = line.match(/^\[download\]\s+(\d{1,3}(?:\.\d+)?)%/);
  if (!m) return null;
  const percent = Number(m[1]);
  if (percent > 100) return null;
  const speed = line.match(/\bat\s+(\S+\/s)/)?.[1];
  const eta = line.match(/\bETA\s+(\S+)/)?.[1];
  return { percent, speed, eta };
};

export interface Stage {
  /** What yt-dlp is doing now, in plain words. */
  label: string;
  /** 0-100 over the whole item (all its parts), or undefined while there is no measure (waiting, joining, tagging). */
  percent?: number;
  speed?: string;
  eta?: string;
}

/** yt-dlp's post-processing steps, by the tag it prints. */
const STEP_LABELS: [RegExp, string][] = [
  [/^\[Merger\]/, 'Joining video and audio'],
  [/^\[ExtractAudio\]/, 'Converting the audio'],
  [/^\[VideoConvertor\]|^\[VideoRemuxer\]/, 'Converting the video'],
  [/^\[Metadata\]/, 'Writing the metadata'],
  [/^\[EmbedThumbnail\]|^\[ThumbnailsConvertor\]/, 'Adding the cover picture'],
  [/^\[EmbedSubtitle\]/, 'Adding the subtitles'],
  [/^\[SponsorBlock\]|^\[ModifyChapters\]/, 'Cutting out sponsor segments'],
  [/^\[FixupM3u8\]|^\[Fixup\w*\]/, 'Fixing up the file'],
];

/**
 * What a running download is doing, read from its log: which part (a video and its audio are two downloads),
 * progress over all parts, pacing waits and the steps after the download. Null before anything is known.
 */
export const runStage = (lines: string[]): Stage | null => {
  let parts = 1;
  let part = 0;
  let item = '';
  let stage: Stage | null = null;
  for (const line of lines) {
    const formats = line.match(/: Downloading (\d+) format\(s\): (\S+)/);
    const playlistItem = line.match(/^\[download\] Downloading item (\d+) of (\d+)/);
    const sleep = line.match(/^\[download\] Sleeping ([\d.]+) seconds/);
    const progress = parseProgress(line);
    if (formats) {
      parts = formats[2].split('+').length;
      part = 0;
      stage = { label: 'Getting ready' };
    } else if (playlistItem) {
      item = `Item ${playlistItem[1]} of ${playlistItem[2]} · `;
      parts = 1;
      part = 0;
      stage = { label: 'Looking up the link' };
    } else if (sleep) {
      stage = { label: `Waiting ${Math.round(Number(sleep[1]))} s, so the site does not block us` };
    } else if (/^\[download\] Destination: /.test(line)) {
      part += 1;
      stage = { label: parts > 1 ? `Downloading part ${Math.min(part, parts)} of ${parts}` : 'Downloading', percent: 0 };
    } else if (progress && stage && stage.percent !== undefined) {
      const done = Math.min(part, parts) - 1;
      stage = { ...(stage as Stage), percent: ((done + progress.percent / 100) / parts) * 100, speed: progress.speed, eta: progress.eta };
    } else if (/^\[(youtube|info)\]/.test(line) && !stage) {
      stage = { label: 'Looking up the link' };
    } else {
      const step = STEP_LABELS.find(([re]) => re.test(line));
      if (step) stage = { label: step[1] };
    }
  }
  return stage && { ...stage, label: item + stage.label };
};

/**
 * True when a finished run made nothing new: yt-dlp found every one of its files in the folder and kept them.
 * `made` holds paths inside the folder, the log full ones.
 */
export const hadAlready = (lines: string[], made: string[]): boolean => {
  const kept = lines.flatMap((l) => l.match(/^\[download\] (.+) has already been downloaded$/)?.[1].replaceAll('\\', '/') ?? []);
  return made.length > 0 && made.every((path) => kept.some((k) => k === path || k.endsWith(`/${path}`)));
};

/** Days since a yt-dlp release, from a version like `2026.12.06`; null if the version is not a date. */
export const ytDlpAgeDays = (version: string | null, now: Date = new Date()): number | null => {
  const m = version?.match(/^(\d{4})\.(\d{2})\.(\d{2})/);
  if (!m) return null;
  const released = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.max(0, Math.floor((now.getTime() - released) / 86_400_000));
};

/** True when yt-dlp reported a video as unavailable or login-gated, which a signed-in cookies.txt often fixes. */
export const needsLoginHint = (lines: string[]): boolean =>
  lines.some((l) =>
    /ERROR:.*(Video unavailable|This video is not available|Sign in to confirm|age-restricted|members-only|Private video)/i.test(l),
  );
