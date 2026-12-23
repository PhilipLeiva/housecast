// Blends the end of one track into the beginning of the next. The last seconds of a track are held back instead of
// sent. When the track is over they become the tail, and are mixed with the first seconds of the next one. So neither the
// length of a track nor what follows it has to be known, and one decoder at a time is enough.
// Raw audio in and out: 16-bit stereo, in whole sample frames. Nothing here knows about time or processes.

/** The most that is given out at a time (0.37 s), so that the sending can be paced. */
const SLICE = 65536;
const FULL = 32767;
/** Sample frames that share one volume correction where the sum is too loud: 50 ms. */
const STEP = 2205;

const samples = (b: Buffer) => {
  const copy = new Int16Array(b.length / 2);
  Buffer.from(copy.buffer).set(b);
  return copy;
};

/**
 * Equal power: halfway, both are at 71%, so the loudness stays the same. Where the two together would be louder than
 * full scale the volume dips smoothly, because cutting the peaks off would crackle. Both must have the same length.
 */
export const blend = (ending: Buffer, beginning: Buffer): Buffer => {
  const [a, b] = [samples(ending), samples(beginning)];
  const frames = a.length / 2;
  const sum = new Float32Array(a.length);
  const steps = Math.ceil(frames / STEP);
  const allowed = new Float32Array(steps).fill(1);
  for (let i = 0; i < frames; i++) {
    const angle = (((i + 0.5) / frames) * Math.PI) / 2;
    const [out, into] = [Math.cos(angle), Math.sin(angle)];
    const step = Math.floor(i / STEP);
    for (let s = 2 * i; s < 2 * i + 2; s++) {
      sum[s] = a[s] * out + b[s] * into;
      const peak = Math.abs(sum[s]);
      if (peak * allowed[step] > FULL) allowed[step] = FULL / peak;
    }
  }
  // Between two steps the lower of both volumes, and a straight line from there to the next: never above what a step allows.
  // Full volume at both ends, where the blend meets audio that is sent as it is.
  const edge = (n: number) => (n === 0 || n === steps ? 1 : Math.min(allowed[n - 1], allowed[n]));
  const mixed = new Int16Array(a.length);
  for (let i = 0; i < frames; i++) {
    const step = Math.floor(i / STEP);
    const along = (i - step * STEP) / STEP;
    const volume = edge(step) * (1 - along) + edge(step + 1) * along;
    for (let s = 2 * i; s < 2 * i + 2; s++) mixed[s] = Math.max(-FULL, Math.min(FULL, Math.round(sum[s] * volume)));
  }
  return Buffer.from(mixed.buffer);
};

export interface Slice {
  data: Buffer;
  /** Set on the first slice with sound of the track on now: how many bytes from here on are blended with the one before. */
  begins?: number;
}

const NONE = Buffer.alloc(0);

/** `quick`: bytes of the fade when a track is cut short. */
export const createCrossfade = (fadeBytes: number, quick: number) => {
  let fade = fadeBytes;
  /** The end of the track before, not sent yet. */
  let tail = NONE;
  /** What was read of the track on now and not sent yet, blended or not. */
  let held = NONE;
  /** Bytes read of the track on now. */
  let read = 0;
  let begun = false;
  let ended = false;
  const reset = (left: Buffer) => {
    tail = left;
    held = NONE;
    read = 0;
    begun = ended = false;
  };
  return {
    /** Bytes of the track before that wait for the next one. */
    waiting: () => tail.length,
    /** 0 is off: everything goes through as it comes. Also in the middle of a track. */
    setFade: (bytes: number) => {
      fade = bytes;
    },
    push: (data: Buffer) => {
      held = held.length ? Buffer.concat([held, data]) : data;
      read += data.length;
    },
    /** What can be sent now, if anything. `urgent`: the listeners run out, so give what there is, blended or not. */
    take: (urgent = false, max = SLICE): Slice | undefined => {
      let begins: number | undefined;
      if (!begun) {
        // A track shorter than two fades would be nothing but fades: it is played whole, after the whole tail.
        if (tail.length && held.length >= 2 * tail.length) {
          begins = tail.length;
          held = Buffer.concat([blend(tail, held.subarray(0, begins)), held.subarray(begins)]);
          tail = NONE;
        } else if (tail.length) {
          if (!urgent && !(ended && read)) return undefined;
          const data = tail.subarray(0, max);
          tail = tail.subarray(data.length);
          return { data };
        } else begins = 0;
      }
      const keep = ended ? (read >= 2 * fade ? fade : 0) : urgent ? 0 : fade;
      const size = Math.min(max, held.length - keep);
      if (size <= 0) return undefined;
      const data = held.subarray(0, size);
      held = held.subarray(size);
      if (begun) return { data };
      begun = true;
      return { data, begins };
    },
    /** The track gives no more. What `take` still gives has to be sent before `next`. */
    end: () => {
      ended = true;
    },
    /** On to the next track. After one without any sound, the tail goes on waiting. */
    next: () => reset(read ? held : tail),
    /** The track is cut short: a moment of it is left to fade out. One that was not heard yet leaves no trace. */
    cut: () => reset(begun ? held.subarray(0, fade ? quick : 0) : tail),
  };
};

export type Crossfade = ReturnType<typeof createCrossfade>;
