import { describe, expect, it } from 'vitest';
import { blend, createCrossfade } from '../server/crossfade';

/** Sample frames with the same value left, and its negative right: a swap or a shift of the channels would show. */
const tone = (frames: number, level: number) => {
  const b = Buffer.alloc(frames * 4);
  for (let i = 0; i < frames; i++) {
    b.writeInt16LE(level, i * 4);
    b.writeInt16LE(-level, i * 4 + 2);
  }
  return b;
};
const left = (b: Buffer, frame: number) => b.readInt16LE(frame * 4);
const bytes = (frames: number) => frames * 4;
/** Everything that can be sent now. */
const drain = (c: ReturnType<typeof createCrossfade>, urgent = false) => {
  const out: Buffer[] = [];
  const begins: number[] = [];
  for (let s; (s = c.take(urgent));) {
    out.push(s.data);
    if (s.begins !== undefined) begins.push(s.begins);
  }
  return { data: Buffer.concat(out), begins };
};
/** One track from beginning to end. */
const track = (c: ReturnType<typeof createCrossfade>, data: Buffer) => {
  c.push(data);
  const first = drain(c);
  c.end();
  const rest = drain(c);
  c.next();
  return { data: Buffer.concat([first.data, rest.data]), begins: [...first.begins, ...rest.begins] };
};

describe('blend', () => {
  it('fades one out and the other in, at equal power, with the channels in place', () => {
    const out = blend(tone(20_000, 10_000), tone(20_000, 0));
    const into = blend(tone(20_000, 0), tone(20_000, 10_000));
    expect(left(out, 0)).toBeCloseTo(10_000, -2);
    expect(left(into, 0)).toBeCloseTo(0, -1);
    expect(left(out, 10_000)).toBeCloseTo(7071, -1);
    expect(left(into, 10_000)).toBeCloseTo(7071, -1);
    expect(left(into, 19_999)).toBeCloseTo(10_000, -2);
    for (let i = 0; i < 20_000; i += 97) expect(out.readInt16LE(i * 4 + 2)).toBe(-left(out, i));
  });

  it('turns the volume down smoothly where the sum would be too loud, instead of cutting the peaks off', () => {
    const mixed = blend(tone(44_100, 30_000), tone(44_100, 30_000));
    let biggest = 0;
    let jump = 0;
    for (let i = 0; i < 44_100; i++) {
      biggest = Math.max(biggest, Math.abs(left(mixed, i)));
      if (i) jump = Math.max(jump, Math.abs(left(mixed, i) - left(mixed, i - 1)));
    }
    expect(biggest).toBeLessThanOrEqual(32_767);
    expect(biggest).toBeGreaterThan(30_000);
    expect(jump).toBeLessThan(20);
  });
});

describe('crossfade', () => {
  const FADE = bytes(3000);
  const QUICK = bytes(1000);
  const make = (fade = FADE) => createCrossfade(fade, QUICK);

  it('changes nothing when it is off', () => {
    const c = make(0);
    const [a, b] = [tone(50_000, 100), tone(700, 200)];
    expect(track(c, a)).toEqual({ data: a, begins: [0] });
    expect(track(c, b)).toEqual({ data: b, begins: [0] });
    c.push(a);
    c.cut();
    expect([c.waiting(), drain(c, true).data.length]).toEqual([0, 0]);
  });

  it('holds the end of a track back and sends it with the beginning of the next', () => {
    const c = make();
    expect(track(c, tone(10_000, 100)).data).toEqual(tone(7000, 100));
    expect(c.waiting()).toBe(FADE);
    c.push(tone(5999, 200));
    expect(c.take()).toBeUndefined(); // not yet known to be long enough
    c.push(tone(4001, 200));
    const { data, begins } = drain(c);
    expect(begins).toEqual([FADE]);
    expect(data.length).toBe(bytes(7000));
    expect(data.subarray(0, FADE)).toEqual(blend(tone(3000, 100), tone(3000, 200)));
    expect(data.subarray(FADE)).toEqual(tone(4000, 200));
  });

  it('plays a short track whole, without a fade on either side', () => {
    const c = make();
    track(c, tone(10_000, 100));
    expect(track(c, tone(5999, 200))).toEqual({ data: Buffer.concat([tone(3000, 100), tone(5999, 200)]), begins: [0] });
    expect(c.waiting()).toBe(0);
    expect(track(c, tone(6000, 300)).data).toEqual(tone(3000, 300)); // just long enough
  });

  it('keeps the end waiting past a file without sound', () => {
    const c = make();
    track(c, tone(10_000, 100));
    expect(track(c, Buffer.alloc(0)).data.length).toBe(0);
    expect(c.waiting()).toBe(FADE);
  });

  it('gives what it holds when the listeners run out, and blends what is left of it', () => {
    const c = make();
    track(c, tone(10_000, 100));
    expect(c.take(true, bytes(1000))).toEqual({ data: tone(1000, 100) });
    c.push(tone(10_000, 200));
    expect(drain(c).begins).toEqual([bytes(2000)]);
    expect(drain(c, true).data).toEqual(tone(3000, 200)); // its own end, too
  });

  it('fades out quickly when a track is cut short, also during a fade', () => {
    const c = make();
    c.push(tone(10_000, 100));
    drain(c);
    c.cut();
    expect(c.waiting()).toBe(QUICK);
    c.push(tone(10_000, 200));
    expect(c.take(false, bytes(400))!.begins).toBe(QUICK);
    c.cut(); // 400 frames into the fade
    const mixed = blend(tone(1000, 100), tone(1000, 200));
    expect(c.take(true)!.data).toEqual(Buffer.concat([mixed.subarray(bytes(400)), tone(400, 200)]));
  });

  it('leaves no trace of a track that is skipped before it sounds', () => {
    const c = make();
    track(c, tone(10_000, 100));
    c.push(tone(500, 200));
    c.cut();
    expect(drain(c, true).data).toEqual(tone(3000, 100));
  });

  it('can be switched off and on in the middle of a track', () => {
    const c = make();
    c.push(tone(10_000, 100));
    expect(drain(c).data.length).toBe(bytes(7000));
    c.setFade(0);
    expect(drain(c).data.length).toBe(FADE);
    c.setFade(FADE);
    c.push(tone(4000, 100));
    expect(drain(c).data.length).toBe(bytes(1000));
  });
});
