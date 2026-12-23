/** The colors a page takes from a cover. All are #rrggbb. */
export interface Palette {
  /** The background, from corner to corner: dark enough for light text. */
  c1: string;
  c2: string;
  c3: string;
  /** Soft tints for text on it, the second one stronger. */
  t1: string;
  t2: string;
  /** Buttons: `a1` carries a white icon, `a2` is dark enough for white text. */
  a1: string;
  a2: string;
}

type Lab = [number, number, number];
interface Group {
  lab: Lab;
  n: number;
  chroma: number;
  hue: number;
  score: number;
}

/**
 * A cover's own colors: pixels (RGBA) are grouped by likeness (in OKLab, where distance matches what the eye sees), the
 * three groups that matter most are kept (common ones, with colorful ones favored), and each is only made darker or
 * lighter as far as reading the text needs, so its hue stays that of the picture. Null if there is nothing to see.
 *
 * The listener page gets the text of this function in its script (server/listener-page.ts), so it must stand on its own:
 * nothing from outside it may be used in here.
 */
export const paletteOf = (px: ArrayLike<number>): Palette | null => {
  const toLab = (r: number, g: number, b: number): Lab => {
    const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const R = lin(r),
      G = lin(g),
      B = lin(b);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  // Back to #rrggbb, giving up some colourfulness where the screen cannot show it at that lightness (the hue holds).
  const hex = (L: number, C: number, H: number): string => {
    for (let c = C; ; c -= 0.005) {
      const a = Math.max(c, 0) * Math.cos(H),
        b = Math.max(c, 0) * Math.sin(H);
      const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
        m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
        s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
      const rgb = [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
      ];
      if (c > 0 && rgb.some((v) => v < -0.001 || v > 1.001)) continue;
      return (
        '#' +
        rgb
          .map((v) => {
            v = Math.min(1, Math.max(0, v));
            return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))
              .toString(16)
              .padStart(2, '0');
          })
          .join('')
      );
    }
  };
  const apart = (p: { lab: Lab }, q: { lab: Lab }) => Math.hypot(p.lab[0] - q.lab[0], p.lab[1] - q.lab[1], p.lab[2] - q.lab[2]);
  const bins = new Map<number, [number, number, number, number]>();
  let total = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const key = (px[i] >> 4) * 256 + (px[i + 1] >> 4) * 16 + (px[i + 2] >> 4);
    const bin = bins.get(key) || ([0, 0, 0, 0] as [number, number, number, number]);
    bin[0] += px[i];
    bin[1] += px[i + 1];
    bin[2] += px[i + 2];
    bin[3] += 1;
    bins.set(key, bin);
    total += 1;
  }
  if (!total) return null;
  const groups: Group[] = [];
  for (const [r, g, b, n] of [...bins.values()].sort((p, q) => q[3] - p[3])) {
    const one: Group = { lab: toLab(r / n, g / n, b / n), n, chroma: 0, hue: 0, score: 0 };
    const near = groups.find((group) => apart(group, one) < 0.09);
    if (!near) {
      groups.push(one);
      continue;
    }
    near.lab = near.lab.map((v, i) => (v * near.n + one.lab[i] * n) / (near.n + n)) as Lab;
    near.n += n;
  }
  for (const group of groups) {
    group.chroma = Math.hypot(group.lab[1], group.lab[2]);
    group.hue = Math.atan2(group.lab[2], group.lab[1]);
    group.score = (group.n / total) * (0.25 + Math.min(group.chroma, 0.2) * 8);
  }
  groups.sort((p, q) => q.score - p.score);
  // A speck of colour is not what the cover looks like: under 3% of the picture does not count.
  const picked = [groups[0]];
  for (const group of groups) {
    if (picked.length < 3 && group.n >= total * 0.03 && picked.every((other) => apart(other, group) > 0.13)) picked.push(group);
  }
  const main = picked[0],
    second = picked[1] || main,
    third = picked[2] || main;
  // Background: dark covers stay dark and light ones lighter, inside the range that light text reads on.
  const back = (group: Group, scale: number) => {
    const L = (0.19 + 0.3 * group.lab[0]) * scale;
    return hex(L, group.chroma * Math.min(1, (L / Math.max(group.lab[0], 0.01)) * 1.9), group.hue);
  };
  const accent = picked.reduce((best, group) => (group.chroma > best.chroma ? group : best));
  return {
    c1: back(third, third === main ? 0.6 : 0.85),
    c2: back(main, 1),
    c3: back(second, second === main ? 1.25 : 1),
    t1: hex(0.91, Math.min(accent.chroma, 0.08), accent.hue),
    t2: hex(0.83, Math.min(accent.chroma, 0.11), accent.hue),
    // The play button: the most colourful of them, bright enough to stand out and dark enough for its white icon.
    a1: hex(0.63, Math.min(accent.chroma, 0.2), accent.hue),
    a2: hex(0.5, Math.min(accent.chroma, 0.18), accent.hue),
  };
};
