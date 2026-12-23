// Uploads into the library: what the server and the page agree on. No DOM and no Node here.
import { mediaType } from './media.ts';

/** How an uploaded file ended. `duplicate`: the same content was in the library already, so it was not kept twice. */
export type UploadStatus = 'added' | 'duplicate' | 'cancelled' | 'failed';

export interface UploadEntry {
  id: string;
  /** Files chosen together share this. */
  batch: string;
  /** The name it had on the computer it came from. */
  name: string;
  size: number;
  at: number;
  status: UploadStatus;
  /** Where it is in the library: the new file, or the one that was there already. */
  path?: string;
  /** Why it failed. */
  reason?: string;
  /** Not stored: the file at `path` is no longer there. */
  gone?: true;
}

export interface UploadInfo {
  entries: UploadEntry[];
  /** The largest file taken, and how much can be added before the disk is too full. */
  maxBytes: number;
  freeBytes: number;
}

/** An upload's answer. */
export type UploadResult = Pick<UploadEntry, 'status' | 'path'>;

/** The last so many files are kept in the history. */
export const UPLOADS_KEPT = 200;
/** Id of a file chosen and of the files chosen with it. */
export const UPLOAD_ID = /^[\w-]{8,64}$/;

/** Bytes for people: "830 KB", "4.2 MB", "2 GB". */
export const fileSize = (bytes: number): string => {
  if (bytes < 1_048_576) return `${Math.ceil(bytes / 1024)} KB`;
  const [n, unit] = bytes < 1_073_741_824 ? [bytes / 1_048_576, 'MB'] : [bytes / 1_073_741_824, 'GB'];
  return `${n.toFixed(1).replace(/\.0$/, '')} ${unit}`;
};

const bytesOf = (s: string) => new TextEncoder().encode(s).length;
/** A name can be 255 bytes on most disks; this leaves room for " (2)" and what the app puts around it while saving. */
const STEM_MAX = 180;
/* eslint-disable-next-line no-control-regex -- they are what is taken out */
const NOT_IN_NAMES = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>:"|?*]/g;

/**
 * A safe name for a file from someone's computer: no folders, nothing Windows or Linux refuses, nothing hidden.
 * Undefined if it is not a type the library takes.
 */
export const cleanName = (raw: string): string | undefined => {
  const last = raw.normalize('NFC').split(/[\\/]/).pop()!.replace(NOT_IN_NAMES, '').trim();
  if (!mediaType(last)) return undefined;
  const dot = last.lastIndexOf('.');
  let stem = last.slice(0, dot).replace(/^[.\s]+|[.\s]+$/g, '');
  if (bytesOf(stem) > STEM_MAX) {
    let short = '';
    for (const c of stem) {
      if (bytesOf(short + c) > STEM_MAX) break;
      short += c;
    }
    stem = short.trim();
  }
  if (!stem) stem = 'Upload';
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem.split('.')[0])) stem = `_${stem}`;
  return stem + last.slice(dot).toLowerCase();
};
