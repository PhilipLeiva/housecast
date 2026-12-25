// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { ICON_PNG, ICON_SVG } from '../server/icon';
import { LISTENER_PAGE } from '../server/listener-page';

/** Runs the page's own script against stubbed answers, so a mistake in it shows up here and not on a phone. */
let clocks: ReturnType<typeof setInterval>[] = [];
const open = async (status: Record<string, unknown>, synced?: [number, string][]) => {
  clocks.forEach(clearInterval); // the page opened before this one would go on writing to the same document
  clocks = [];
  document.documentElement.innerHTML = LISTENER_PAGE.replace(/<script>[\s\S]*<\/script>/, '').replace(
    /^<!doctype html>\s*<html[^>]*>/i,
    '',
  );
  const script = /<script>([\s\S]*)<\/script>/.exec(LISTENER_PAGE)![1];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('.synced')
        ? new Response(JSON.stringify(synced ?? []), { status: synced ? 200 : 404 })
        : url.includes('.lyrics')
          ? new Response('la la\nla')
          : new Response(JSON.stringify(status), { status: 200 }),
    ),
  );
  const page = (run: () => void, ms: number) => {
    const id = setInterval(run, ms);
    clocks.push(id);
    return id;
  };
  new Function('setInterval', script)(page);
  await vi.waitFor(() => expect(document.getElementById('status')!.textContent).not.toBe('Checking...'));
};
const text = (id: string) => document.getElementById(id)!.textContent;

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('listener page touch behaviour', () => {
  it('turns off double-tap zoom everywhere but keeps pinch zoom', () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(LISTENER_PAGE)![1];
    expect(style).toMatch(/\*\{[^}]*touch-action:manipulation/);
    expect(LISTENER_PAGE).not.toMatch(/user-scalable|maximum-scale/);
  });
});

describe('listener page link preview', () => {
  it('carries a generic preview and no track data, image or address', () => {
    const head = /<head>([\s\S]*?)<\/head>/.exec(LISTENER_PAGE)![1];
    expect(head).toContain('<meta property="og:title" content="Live Radio">');
    expect(head).toContain('<meta property="og:description"');
    expect(head).not.toMatch(/og:(image|url)/);
    expect(head).not.toMatch(/\/listen\/(?!icon\.)/); // the icon is public, the secret address is not
  });
});

describe('listener page script', () => {
  it('shows artist, album, date, time and a lyrics button that opens the lyrics', async () => {
    await open({
      live: true,
      name: 'Radio',
      title: 'Song',
      artist: 'Ann',
      album: 'LP',
      date: '2020-05-01',
      lyrics: true,
      elapsed: 5,
      length: 100,
      listeners: 2,
    });
    expect(text('status')).toBe('2 listening');
    expect([text('name'), text('by')]).toEqual(['Song', 'Ann']);
    expect(text('meta')).toMatch(/^LP · .*2020/);
    expect(text('note')).toBe('');
    expect(document.body.classList.contains('timed')).toBe(true);
    expect(Number(document.getElementById('done')!.getAttribute('stroke-dashoffset'))).toBeCloseTo(95, 0); // 5 of 100 s
    expect([text('pos'), text('rem')]).toEqual(['0:05', expect.stringMatching(/^-1:3[45]$/)]);
    const button = document.getElementById('lyrics-btn') as HTMLButtonElement;
    expect(button.hidden).toBe(false);
    button.click();
    await vi.waitFor(() => expect(text('lyrics')).toBe('la la\nla'));
    button.click();
    expect(document.getElementById('lyrics')!.hidden).toBe(true);
  });

  it('follows timed lyrics with the elapsed time and lights the line being sung', async () => {
    const lines: [number, string][] = [
      [0, 'one'],
      [4, 'two'],
      [10, 'three'],
    ];
    await open(
      { live: true, name: 'Radio', title: 'Song', artist: 'Ann', lyrics: true, synced: true, elapsed: 5, length: 100, listeners: 1 },
      lines,
    );
    (document.getElementById('lyrics-btn') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelectorAll('#lyrics .l')).toHaveLength(3));
    const lit = () => [...document.querySelectorAll('#lyrics .l.on')].map((l) => l.textContent);
    expect(lit()).toEqual(['two']);
    expect(text('lyrics')).toBe('onetwothree'); // text only, never markup
  });

  it('hides the lyrics button when there are none and shows the off-air state', async () => {
    await open({ live: true, name: 'Radio', title: 'Song', artist: '', album: '', date: '', lyrics: false, listeners: 1 });
    expect((document.getElementById('lyrics-btn') as HTMLButtonElement).hidden).toBe(true);
    expect([text('name'), text('by'), text('meta')]).toEqual(['Song', '', '']);
    await open({ live: false, name: '', title: '', listeners: 0 });
    expect(text('status')).toBe('Off air');
    expect([text('name'), text('by'), text('meta')]).toEqual(['Live Radio', '', '']);
    expect(text('note')).toContain('off right now');
    expect(document.body.classList.contains('timed')).toBe(false); // no ring and no times
  });

  it('names the song once, also when the album carries the same name', async () => {
    await open({ live: true, name: 'Radio', title: 'Song', artist: 'Ann', album: 'song ', date: '2020', listeners: 1 });
    expect([text('name'), text('by'), text('meta')]).toEqual(['Song', 'Ann', '2020']);
    expect(document.getElementById('s-player')!.textContent!.match(/song/gi)).toHaveLength(1);
  });

  it('takes the colours of the cover, greys included, and goes back to the default when there is no picture', async () => {
    await open({ live: true, name: 'Radio', title: 'Song', art: true, track: 7, listeners: 1 });
    const art = document.getElementById('art') as HTMLImageElement;
    const show = (...parts: [number, number, number, number][]) => {
      const data = parts.flatMap(([r, g, b, n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: () => undefined,
        getImageData: () => ({ data: Uint8ClampedArray.from(data) }),
      } as never);
      art.dispatchEvent(new Event('load'));
    };
    const rgb = (name: string) => {
      const hex = document.body.style.getPropertyValue(name);
      expect(hex).toMatch(/^#[0-9a-f]{6}$/);
      return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    };

    show([0, 0, 255, 2304]);
    const [r, g, b] = rgb('--c2');
    expect(b).toBeGreaterThan(Math.max(r, g) * 2);
    expect(Math.max(...rgb('--c2'))).toBeLessThan(200); // dark enough for light text

    show([128, 128, 128, 2304]); // a grey cover gives a grey page, not a made-up colour
    const grey = rgb('--c2');
    expect(Math.max(...grey) - Math.min(...grey)).toBeLessThan(3);

    // Two colours stay two colours instead of averaging into a third; a few stray pixels are ignored.
    show([220, 20, 20, 1500], [20, 180, 40, 780], [0, 0, 255, 24]);
    const [main, second] = [rgb('--c2'), rgb('--c3')];
    expect(main[0]).toBeGreaterThan(main[1] * 2);
    expect(second[1]).toBeGreaterThan(second[0] * 2);
    for (const name of ['--c1', '--c2', '--c3']) expect(rgb(name)[2]).toBeLessThan(100);
    // The play button takes the strongest colour, brighter than the page behind it.
    expect(Math.max(...rgb('--a1'))).toBeGreaterThan(Math.max(...rgb('--c2')));

    art.dispatchEvent(new Event('error')); // art that fails to load puts the default back
    expect(document.body.style.getPropertyValue('--c2')).toBe('');
    vi.restoreAllMocks();
  });

  it('offers keep-screen-on only where the phone supports it, and holds a wake lock while listening', async () => {
    const live = { live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1 };
    await open(live);
    expect((document.getElementById('keep') as HTMLElement).hidden).toBe(true); // jsdom has no wake lock

    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release, addEventListener: () => undefined }));
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator, { userAgent: { value: 'test' } }), { wakeLock: { request } }));
    localStorage.setItem('keepAwake', '1');
    HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
    HTMLMediaElement.prototype.pause = vi.fn();
    HTMLMediaElement.prototype.load = vi.fn();
    await open(live);
    expect((document.getElementById('keep') as HTMLElement).hidden).toBe(false);
    expect((document.getElementById('awake') as HTMLInputElement).checked).toBe(true);
    expect(request).not.toHaveBeenCalled(); // not while only looking at the page
    document.getElementById('play')!.click();
    await vi.waitFor(() => expect(request).toHaveBeenCalledWith('screen'));
    document.getElementById('play')!.click(); // pause
    await vi.waitFor(() => expect(release).toHaveBeenCalled());
  });
});

describe('listener page, together', () => {
  it('shows who is here and the chat as plain text, restores the nickname, and sends requests', async () => {
    const on: Record<string, (e: { data: string }) => void> = {};
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener(type: string, f: (e: { data: string }) => void) {
          on[type] = f;
        }
      },
    );
    localStorage.setItem('nickname', 'Ann');
    await open({ live: false, name: '', title: '', listeners: 0 });
    const sent = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => String(url).endsWith('.say'))
        .map(([, init]) => JSON.parse(String(init!.body)));
    expect(document.getElementById('party')!.hidden).toBe(true);

    const room = { you: { name: 'Guest 1', named: false }, people: ['Bob'], guests: 2, chat: true, requests: true, mine: [] as unknown[] };
    const tell = (type: string, data: unknown) => on[type]({ data: JSON.stringify(data) });
    tell('room', room);
    tell('room', room);
    expect([text('count'), text('names')]).toEqual(['3 here now', 'You, Bob, 1 guest']);
    expect([text('you'), document.getElementById('rename')!.getAttribute('aria-label')]).toEqual(['Add name', 'You are Guest 1. Add name']);
    expect(sent()).toEqual([{ k: expect.stringMatching(/^[0-9a-f]{32}$/), type: 'name', text: 'Ann' }]); // once

    tell('chat', [{ id: 1, from: 'Bob', text: '<img src=x>', kind: 'person' }]);
    const first = document.querySelector('#chat li')!;
    expect([first.textContent, document.querySelector('#chat img')]).toEqual(['Bob <img src=x>', null]);
    tell('chat', [
      { id: 1, from: 'Bob', text: '<img src=x>', kind: 'person' },
      { id: 2, from: 'Host', text: 'hi', kind: 'host' },
    ]);
    expect(document.querySelector('#chat li')).toBe(first); // kept, not drawn again
    tell('chat', [{ id: 2, from: 'Host', text: 'hi', kind: 'host' }]);
    expect(document.querySelectorAll('#chat li')).toHaveLength(1);

    const song = document.getElementById('song') as HTMLInputElement;
    song.value = 'A song';
    document.getElementById('ask-form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(song.value).toBe(''));
    expect(sent()[1]).toMatchObject({ type: 'request', text: 'A song' });
    tell('room', { ...room, requests: false, mine: [{ id: 3, text: 'A song', state: 'declined' }] });
    expect(text('mine')).toContain('Not this time');
    expect(document.getElementById('ask-form')!.hidden).toBe(true);

    const buttons = [...document.querySelectorAll<HTMLButtonElement>('#react button')];
    expect([buttons.length, buttons.some((b) => b.disabled)]).toEqual([6, false]);
    buttons[1].click();
    expect(sent()[2]).toMatchObject({ type: 'react', text: 1 });
    tell('reaction', { e: 2, n: '<b>Ann</b>' });
    tell('reaction', { e: 99, n: '' }); // a number the page does not know is ignored
    const floaters = document.querySelectorAll('#floaters .fl');
    expect(floaters).toHaveLength(1);
    expect([floaters[0].querySelector('small')!.textContent, floaters[0].querySelector('b')]).toEqual(['<b>Ann</b>', null]);
    tell('error', {}); // the line dropped
    expect(buttons.every((b) => b.disabled)).toBe(true);
  });
});

describe('listener page, volume', () => {
  const bar = () => document.getElementById('volume') as HTMLInputElement;
  const mute = () => document.getElementById('mute')!;
  const sound = () => (document.getElementById('audio') as HTMLAudioElement).volume;
  const drag = (...values: number[]) => {
    for (const v of values) {
      bar().value = String(v);
      bar().dispatchEvent(new Event('input'));
    }
    bar().dispatchEvent(new Event('change'));
  };
  const status = { live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1 };

  it('follows the bar, mutes and comes back, and remembers the level but not the silence', async () => {
    await open(status);
    expect([document.getElementById('vol')!.hidden, sound(), bar().value]).toEqual([false, 1, '1']);
    drag(0.8, 0.5);
    expect([sound(), bar().getAttribute('aria-valuetext'), localStorage.getItem('volume')]).toEqual([0.25, '50%', '0.5']);
    mute().click();
    expect([sound(), bar().value, mute().getAttribute('aria-label')]).toEqual([0, '0', 'Unmute']);
    mute().click();
    expect([sound(), bar().value, mute().getAttribute('aria-label')]).toEqual([0.25, '0.5', 'Mute']);
    drag(0.2, 0.01, 0); // down to silence: back to where the drag began
    expect([sound(), localStorage.getItem('volume')]).toEqual([0, '0.5']);
    await open(status);
    expect([sound(), bar().value]).toEqual([0.25, '0.5']);
  });

  it('takes steps you can hear with the arrow keys', async () => {
    await open(status);
    const press = (key: string) => bar().dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
    press('ArrowRight');
    expect(bar().value).toBe('1');
    press('ArrowLeft');
    press('ArrowDown');
    expect(bar().value).toBe('0.9');
  });

  it('has no bar on an iPhone or iPad, where a page cannot set the volume', async () => {
    for (const [agent, touch] of [
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5],
    ] as const) {
      vi.stubGlobal('navigator', { userAgent: agent, maxTouchPoints: touch, onLine: true });
      await open(status);
      expect([document.getElementById('vol')!.hidden, sound()]).toEqual([true, 1]);
    }
  });
});

describe('listener page, screens', () => {
  const tabs = () => [...document.querySelectorAll<HTMLButtonElement>('#tabs button')];
  const current = () => tabs().findIndex((tab) => tab.getAttribute('aria-current') === 'true');
  const screens = () => document.getElementById('screens')!;

  it('goes to a screen from its tab, follows a swipe, and keeps the play button outside them', async () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    await open({ live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1 });
    expect([screens().children.length, tabs().length, current()]).toEqual([3, 3, 0]);
    expect(screens().contains(document.getElementById('play'))).toBe(false);
    tabs()[1].click();
    const small = () => document.body.classList.contains('small');
    const scrollTo = (left: number) => {
      screens().scrollLeft = left;
      screens().dispatchEvent(new Event('scroll'));
    };
    expect([screens().scrollLeft, current(), small()]).toEqual([300, 1, true]);
    scrollTo(20); // the first steps of the smooth scroll: no jump back to the player
    expect([current(), small()]).toEqual([1, true]);
    scrollTo(300);
    screens().dispatchEvent(new Event('pointerdown'));
    scrollTo(590);
    expect([current(), small()]).toEqual([2, true]);
    scrollTo(0);
    expect([current(), small()]).toEqual([0, false]);
    vi.restoreAllMocks();
  });

  describe('swiping with a finger', () => {
    const start = async () => {
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }));
      await open({ live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1 });
    };
    const touch = (type: string, x: number, y: number, time: number, target: Element = screens()) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
      Object.defineProperty(e, 'timeStamp', { value: time });
      target.dispatchEvent(e);
      return e;
    };
    /** One finger from (200, 200) by dx and dy in even steps, taking `ms`. */
    const swipe = (dx: number, dy: number, ms: number, target?: Element) => {
      touch('touchstart', 200, 200, 0, target);
      for (let i = 1; i <= 10; i++) touch('touchmove', 200 + (dx * i) / 10, 200 + (dy * i) / 10, (ms * i) / 10, target);
      touch('touchend', 200 + dx, 200 + dy, ms + 5, target);
    };
    const at = () => [screens().scrollLeft, current()];

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('ignores small, upward and slanted movements', async () => {
      await start();
      for (const [dx, dy] of [
        [-8, 0],
        [-60, 200],
        [-100, 90],
      ]) {
        swipe(dx, dy, 150);
        expect(at()).toEqual([0, 0]);
      }
    });

    it('goes back after a short slow drag, and one screen on after a long drag or a flick', async () => {
      await start();
      swipe(-80, 5, 900);
      expect(at()).toEqual([0, 0]);
      swipe(-200, 10, 900);
      expect(at()).toEqual([300, 1]);
      swipe(-60, 0, 80);
      expect(at()).toEqual([600, 2]);
      swipe(-200, 0, 80); // there is no fourth screen
      expect(at()).toEqual([600, 2]);
      swipe(60, 0, 80);
      expect(at()).toEqual([300, 1]);
    });

    it('follows the finger, and settles when the system cancels the touch or a second finger lands', async () => {
      await start();
      touch('touchstart', 200, 200, 0);
      touch('touchmove', 180, 200, 20);
      const move = touch('touchmove', 40, 200, 40);
      expect([screens().scrollLeft, move.defaultPrevented]).toEqual([140, true]);
      screens().dispatchEvent(new Event('touchcancel'));
      expect(at()).toEqual([0, 0]);
    });

    it('leaves a drag on the volume bar or a text field alone', async () => {
      await start();
      for (const id of ['volume', 'line']) {
        const field = document.getElementById(id)!;
        expect(screens().contains(field)).toBe(true);
        swipe(-200, 0, 80, field);
        expect(at()).toEqual([0, 0]);
      }
    });
  });

  it('groups messages by person, sets your own apart, and shows emoji large', async () => {
    const on: Record<string, (e: { data: string }) => void> = {};
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener(type: string, f: (e: { data: string }) => void) {
          on[type] = f;
        }
      },
    );
    await open({ live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1 });
    const chat = (list: unknown[]) => on.chat({ data: JSON.stringify(list) });
    chat([]);
    expect(document.getElementById('no-chat')!.hidden).toBe(false);
    const list = [
      { id: 1, from: 'Bob', text: 'one', kind: 'person' },
      { id: 2, from: 'Bob', text: 'two', kind: 'person' },
      { id: 3, from: 'Bob', text: '\u{1F525}\u{1F525}', kind: 'person', mine: true },
      { id: 4, from: '', text: 'Added: x', kind: 'note' },
      { id: 5, from: 'Bob', text: '2024', kind: 'person' },
    ];
    chat(list);
    expect(document.getElementById('no-chat')!.hidden).toBe(true);
    const classes = () => [...document.querySelectorAll('#chat li')].map((li) => li.className.split(' ').sort().join(' ').trim());
    expect(classes()).toEqual(['', 'ends joined', 'big ends mine', 'ends note', 'ends']);
    expect(document.querySelectorAll('#chat li')[2].textContent).toMatch(/^You /);
    chat(list.slice(1)); // the host removed the first: the next one now begins the group
    expect(classes()[0]).toBe('ends');

    const room = { you: { name: 'Bob', named: true }, people: ['Bob'], guests: 0, chat: false, requests: true, mine: [] };
    on.room({ data: JSON.stringify(room) });
    expect([text('names'), text('you'), document.getElementById('chat-off')!.hidden]).toEqual(['Just you so far', 'Bob', false]);
    // Told by the style too: a rule with two ids would win over the general one for [hidden].
    expect(getComputedStyle(document.getElementById('chat-part')!).display).toBe('none');
  });

  it('marks the chat tab for new messages only, until the chat is opened', async () => {
    const on: Record<string, (e: { data: string }) => void> = {};
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener(type: string, f: (e: { data: string }) => void) {
          on[type] = f;
        }
      },
    );
    await open({ live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1 });
    const chat = (...ids: number[]) =>
      on.chat({ data: JSON.stringify(ids.map((id) => ({ id, from: 'Bob', text: 'hi', kind: 'person' }))) });
    const marked = () => tabs()[2].classList.contains('new');
    chat(1, 2); // what was said before this page was opened
    expect(marked()).toBe(false);
    chat(1, 2, 3);
    expect([marked(), tabs()[2].getAttribute('aria-label')]).toEqual([true, 'Chat, new messages']);
    tabs()[2].click();
    expect([marked(), tabs()[2].getAttribute('aria-label')]).toEqual([false, null]);
    chat(1, 2, 3, 4);
    expect(marked()).toBe(false);
  });
});

describe('listener page, songs and countdown', () => {
  const songs = { recent: [{ title: 'Old <i>one</i>', artist: 'Ann', ago: 130 }], next: [{ title: 'Coming', artist: '' }] };

  it('lists what was played and what is next', async () => {
    await open({ live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1, ...songs });
    expect(document.querySelector('#played li')!.textContent).toBe('Old <i>one</i>Ann2 min ago');
    expect(document.querySelector('#up-next li')!.textContent).toBe('Coming');
    expect(document.querySelector('#now li')!.textContent).toBe('Song');
    expect(document.getElementById('countdown')!.hidden).toBe(true);
    await open({ live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1, recent: [], next: [] });
    expect([document.getElementById('played')!.hidden, document.getElementById('up-next')!.hidden]).toEqual([true, true]);
  });

  it('shows covers where there are some, a note where not, and keeps the row of a song that stays', async () => {
    const status = { live: true, name: 'Radio', title: 'Song', track: 1, listeners: 1, ...songs };
    status.next = [{ title: 'Coming', artist: '', cover: 'a&b' }] as never;
    await open(status);
    const row = document.querySelector('#up-next li')!;
    expect(row.querySelector('img')!.getAttribute('src')).toMatch(/\.cover\?c=a%26b$/);
    const old = document.querySelector('#played li')!;
    expect([old.querySelector('img'), old.querySelectorAll('.cover svg').length]).toEqual([null, 1]);
    expect(document.querySelectorAll('#i-note')).toHaveLength(1); // the copies in the rows have no id

    status.recent = [
      { title: 'Newer', artist: '', ago: 5 },
      { ...songs.recent[0], ago: 300 },
    ];
    window.dispatchEvent(new Event('online')); // looks again
    await vi.waitFor(() => expect(document.querySelectorAll('#played li')).toHaveLength(2));
    expect(document.querySelectorAll('#played li')[1]).toBe(old);
    expect(old.querySelector('.side')!.textContent).toBe('5 min ago');
    expect(document.querySelector('#up-next li')).toBe(row);
    row.querySelector('img')!.dispatchEvent(new Event('error'));
    expect(row.querySelector('img')).toBeNull();
  });

  it('counts down to a planned start, and back to plain off air without one', async () => {
    await open({ live: false, name: '', title: '', listeners: 0, startsIn: 3 * 3600 + 65, ...songs, next: [] });
    expect(document.getElementById('countdown')!.hidden).toBe(false);
    expect(text('left')).toBe('3:01:05');
    expect(text('when')).not.toBe('');
    expect(text('note')).toContain('starts by itself');
    expect(document.getElementById('played')!.hidden).toBe(false); // still there after the show
    await open({ live: false, name: '', title: '', listeners: 0, startsIn: 2 * 86400 + 9 });
    expect(text('left')).toBe('2 days 0:00:09');
    await open({ live: false, name: '', title: '', listeners: 0, startsIn: null });
    expect(document.getElementById('countdown')!.hidden).toBe(true);
    expect(text('note')).toContain('The stream is off');
  });
});

describe('listener page, settings', () => {
  const live = { live: true, name: 'Radio', title: 'Song', art: true, track: 3, listeners: 1 };
  const gear = () => document.getElementById('settings-btn') as HTMLButtonElement;
  const panel = () => document.getElementById('settings') as HTMLElement;
  const box = (id: string) => document.getElementById(id) as HTMLInputElement;
  const tintTo = (r: number, g: number, b: number) => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => undefined,
      getImageData: () => ({ data: Uint8ClampedArray.from(Array.from({ length: 576 }, () => [r, g, b, 255]).flat()) }),
    } as never);
    document.getElementById('art')!.dispatchEvent(new Event('load'));
  };

  it('opens from the button as a dialog, holds focus, and closes with Escape, the cross or the backdrop', async () => {
    await open(live);
    expect(panel().hidden).toBe(true);
    expect(gear().getAttribute('aria-label')).toBe('Settings');
    gear().focus();
    gear().click();
    expect(panel().hidden).toBe(false);
    expect(gear().getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[role=dialog]')!.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(document.getElementById('settings-close'));

    // Tab stays inside: from the last control it wraps to the first
    const items = [...panel().querySelectorAll<HTMLElement>('button, input')].filter((el) => !el.closest('[hidden]'));
    items[items.length - 1].focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    items[items.length - 1].dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items[0]);

    panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel().hidden).toBe(true);
    expect(document.activeElement).toBe(gear()); // focus goes back to where it was
    gear().click();
    document.getElementById('settings-close')!.click();
    expect(panel().hidden).toBe(true);
    gear().click();
    panel().click(); // the dark area around the card
    expect(panel().hidden).toBe(true);
    expect(document.body.classList.contains('modal')).toBe(false);
  });

  it('holds the keep-screen-on option, and says so when the browser cannot', async () => {
    await open(live);
    expect(panel().contains(document.getElementById('keep'))).toBe(true);
    expect(document.getElementById('keep')!.hidden).toBe(true); // jsdom has no wake lock
    expect(document.getElementById('keep-none')!.hidden).toBe(false);
  });

  it('colours the strip behind the phone status bar like the page, never white', async () => {
    expect(LISTENER_PAGE).toContain('var(--c3,#4c1d95)) var(--c1,#1b1033);'); // a gradient alone leaves the canvas white
    expect(LISTENER_PAGE).toContain('<meta name="color-scheme" content="dark">');
    await open(live);
    const theme = () => /name="theme-color" content="([^"]+)"/.exec(document.head.innerHTML)![1];
    tintTo(0, 0, 255);
    expect(theme()).toBe(document.body.style.getPropertyValue('--c1'));
    box('colours').checked = false;
    box('colours').dispatchEvent(new Event('change'));
    expect(theme()).toBe('#1b1033');
    vi.restoreAllMocks();
  });

  it('turns the cover colours off and on, and remembers the choice', async () => {
    await open(live);
    expect(box('colours').checked).toBe(true);
    tintTo(0, 0, 255);
    const blue = document.body.style.getPropertyValue('--c1');
    expect(blue).toMatch(/^#/);
    box('colours').checked = false;
    box('colours').dispatchEvent(new Event('change'));
    expect(document.body.style.getPropertyValue('--c1')).toBe('');
    expect(localStorage.getItem('pref-colours')).toBe('0');
    tintTo(255, 0, 0); // a new song while they are off: still the plain look
    expect(document.body.style.getPropertyValue('--c1')).toBe('');
    box('colours').checked = true;
    box('colours').dispatchEvent(new Event('change'));
    expect(document.body.style.getPropertyValue('--c1')).toMatch(/^#/);
    expect(document.body.style.getPropertyValue('--c1')).not.toBe(blue); // the newest cover, no new picture needed
    vi.restoreAllMocks();

    localStorage.setItem('pref-colours', '0');
    await open(live);
    expect(box('colours').checked).toBe(false);
    tintTo(0, 0, 255);
    expect(document.body.style.getPropertyValue('--c1')).toBe('');
    vi.restoreAllMocks();
  });

  it('reduces motion on request, follows the phone by default, and lets the listener overrule it', async () => {
    await open(live);
    expect(box('calm').checked).toBe(false);
    box('calm').checked = true;
    box('calm').dispatchEvent(new Event('change'));
    expect(document.body.classList.contains('calm')).toBe(true);
    expect(localStorage.getItem('pref-calm')).toBe('1');
    box('calm').checked = false;
    box('calm').dispatchEvent(new Event('change'));
    expect(document.body.classList.contains('calm')).toBe(false);

    // a phone set to reduce motion starts calm; choosing motion adds the class that switches the style rule off
    localStorage.clear();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener: () => undefined }));
    await open(live);
    expect(box('calm').checked).toBe(true);
    box('calm').checked = false;
    box('calm').dispatchEvent(new Event('change'));
    expect(document.body.classList.contains('motion')).toBe(true);
    expect(localStorage.getItem('pref-calm')).toBe('0');
  });

  it('forgets the nickname and every setting on this device, and says what to do next', async () => {
    for (const [k, v] of Object.entries({
      keepAwake: '1',
      nickname: 'Sam',
      'pref-quality': '32',
      'pref-colours': '0',
      'pref-calm': '1',
      listenerKey: 'a'.repeat(32),
      other: 'x',
    }))
      localStorage.setItem(k, v);
    await open(live);
    expect(box('colours').checked).toBe(false);
    document.getElementById('forget')!.click();
    expect(Object.keys(localStorage)).toEqual(['other']); // only this page's own keys
    expect(document.querySelector<HTMLInputElement>('input[name=quality]:checked')!.value).toBe('auto');
    expect(box('colours').checked).toBe(true);
    expect(box('calm').checked).toBe(false);
    expect(text('forgot')).toMatch(/forgotten your nickname and settings/);
  });
});

describe('listener page, quality', () => {
  const MINUTE = 60_000;
  let now = 0;
  let room = true;
  let track = 1;
  const audio = () => document.getElementById('audio') as HTMLAudioElement;
  const playing = () => /\/?([^/]*mp3)\?/.exec(audio().getAttribute('src') ?? '')?.[1];
  const choice = (value: string) => document.querySelector<HTMLInputElement>(`input[name=quality][value="${value}"]`)!;
  const pick = (value: string) => {
    choice(value).click(); // as a person would: a choice that is already ticked does nothing
    expect(choice(value).checked).toBe(true);
  };
  /** Where the player is: it moves with the clock, except while the music has stopped. */
  let frozenAt: number | undefined;
  const hear = (type: string) => {
    if (type === 'waiting') frozenAt = now / 1000;
    if (type === 'playing') frozenAt = undefined;
    audio().dispatchEvent(new Event(type));
  };
  const pass = async (ms: number) => {
    now += ms;
    await vi.advanceTimersByTimeAsync(ms);
  };
  /** The music stops, the page tests the connection, and the music goes on. */
  const hiccup = async () => {
    hear('waiting');
    await vi.advanceTimersByTimeAsync(0);
    hear('playing');
  };

  const listen = async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    HTMLMediaElement.prototype.play = vi.fn(async () => undefined);
    HTMLMediaElement.prototype.pause = vi.fn();
    HTMLMediaElement.prototype.load = vi.fn();
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get').mockImplementation(() => frozenAt ?? now / 1000);
    const status = () => ({ live: true, name: 'Radio', title: 'Song', track, listeners: 1 });
    await open(status());
    vi.mocked(fetch).mockImplementation(async (url) => {
      if (!String(url).includes('.probe')) return new Response(JSON.stringify(status()));
      if (!room) throw new Error('too slow');
      return new Response(new Uint8Array(48 * 1024));
    });
    document.getElementById('play')!.click();
    await vi.advanceTimersByTimeAsync(0);
    hear('playing');
  };

  beforeEach(() => {
    [now, room, track, frozenAt] = [1000, true, 1, undefined];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('plays the best level by default, changes at once when told to, and remembers it', async () => {
    await listen();
    expect(playing()).toBe('.mp3');
    expect(choice('auto').checked).toBe(true);
    pick('32');
    expect(playing()).toMatch(/\.32\.mp3$/);
    expect(localStorage.getItem('pref-quality')).toBe('32');
    hear('playing');
    expect(text('level-now')).toBe('Now: Low (32 kbps, MP3)');

    await listen();
    expect(choice('32').checked).toBe(true);
    pick('128');
    expect(playing()).toBe('.mp3');
    pick('32');
    expect(playing()).toMatch(/\.32\.mp3$/);
    pick('auto'); // goes on as it is, and works its way up
    expect(playing()).toMatch(/\.32\.mp3$/);
  });

  it('goes down when the music keeps stopping on a slow connection', async () => {
    await listen();
    room = false;
    await hiccup();
    expect(playing()).not.toContain('64'); // once can happen to anyone
    await pass(2 * MINUTE);
    await hiccup();
    expect(playing()).not.toContain('64'); // the first one is long ago
    await pass(10_000);
    await hiccup();
    expect(playing()).toMatch(/\.64\.mp3$/);
    hear('playing');
    hear('waiting'); // one long stop is enough
    hear('timeupdate'); // sent by Chrome although nothing plays
    await pass(7000);
    expect(playing()).toMatch(/\.32\.mp3$/);
    hear('playing');
    await hiccup();
    await hiccup();
    expect(playing()).toMatch(/\.32\.mp3$/); // nothing lower
  });

  it('stays when the station paused and not the connection, or when the listener chose the level', async () => {
    await listen();
    for (let i = 0; i < 4; i++) await hiccup();
    expect(playing()).not.toContain('64');
    room = false;
    pick('128');
    for (let i = 0; i < 4; i++) await hiccup();
    expect(playing()).not.toContain('64');
  });

  it('connects again when the connection ends, but stays off when the listener paused it elsewhere', async () => {
    await listen();
    const ended = vi.spyOn(audio(), 'ended', 'get').mockReturnValue(true);
    hear('pause'); // browsers send both, in this order
    hear('ended');
    expect(text('msg')).toBe('Reconnecting...');
    ended.mockReturnValue(false);
    await pass(1000);
    expect(playing()).toBe('.mp3');
    hear('playing');
    hear('pause'); // lock screen, headphones
    await pass(15_000);
    expect(audio().getAttribute('src')).toBeNull();
  });

  it('starts the music again when the browser has stopped without saying so', async () => {
    await listen();
    const before = audio().getAttribute('src');
    frozenAt = now / 1000;
    for (let i = 0; i < 14; i++) await pass(1000);
    expect(audio().getAttribute('src')).toBe(before);
    for (let i = 0; i < 4; i++) await pass(1000);
    expect(audio().getAttribute('src')).not.toBe(before);
  });

  it('connects at once when the music runs out after a change of network', async () => {
    await listen();
    const connections = vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length;
    window.dispatchEvent(new Event('online'));
    await pass(3000);
    expect(vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length).toBe(connections); // what is in hand plays on
    hear('waiting');
    await pass(300);
    expect(vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length).toBe(connections + 1);
  });

  it('keeps playing and reconnecting when the page cannot get the station details', async () => {
    await listen();
    vi.mocked(fetch).mockRejectedValue(new Error('no line'));
    await pass(5000);
    expect(text('status')).toBe('1 listening'); // once can happen to anyone
    await pass(5000);
    expect(text('status')).toBe('Cannot reach the stream');
    expect(audio().getAttribute('src')).not.toBeNull();
    const ended = vi.spyOn(audio(), 'ended', 'get').mockReturnValue(true);
    hear('ended');
    ended.mockReturnValue(false);
    await pass(300);
    expect(playing()).toBe('.mp3');
  });

  it('connects anew when the app was restarted and the old connection hangs', async () => {
    await listen();
    const restart = (run: string) =>
      vi
        .mocked(fetch)
        .mockImplementation(
          async () => new Response(JSON.stringify({ live: true, run, name: 'Radio', title: 'Song', track, listeners: 1 })),
        );
    const plays = () => vi.mocked(HTMLMediaElement.prototype.play).mock.calls.length;
    restart('a');
    await pass(5000);
    const before = plays();
    restart('b');
    await pass(5000);
    expect(plays()).toBe(before); // what is in hand plays on
    hear('waiting');
    await pass(300);
    expect(plays()).toBe(before + 1);
    hear('waiting'); // silent already when the page learns of it
    restart('c');
    await pass(5000);
    await pass(300);
    expect(plays()).toBe(before + 2);
  });

  it('does not sit out a long wait once the server is back', async () => {
    await listen();
    const answer = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockRejectedValue(new Error('restarting'));
    hear('waiting');
    for (let i = 0; i < 5; i++) {
      hear('error'); // refused again and again: the waits get longer
      await pass(2000);
    }
    vi.mocked(fetch).mockImplementation(answer);
    hear('error');
    expect(audio().getAttribute('src')).toBeNull();
    await pass(5000);
    expect(playing()).toBe('.mp3');
  });

  const browserBy = (vendor: string) => Object.create(navigator, { vendor: { value: vendor }, userAgent: { value: 'test' } });

  it('plays Opus at the lower levels where the browser can, and MP3 where it cannot or will not start', async () => {
    const can = vi.fn((type: string): CanPlayTypeResult => (type.includes('opus') ? 'probably' : ''));
    HTMLMediaElement.prototype.canPlayType = can;
    vi.stubGlobal('navigator', browserBy('Google Inc.'));
    const src = () => audio().getAttribute('src') ?? '';
    const now = () => document.getElementById('level-now')!.textContent;
    await listen();
    expect(playing()).toBe('.mp3'); // the best level has only the one
    expect(now()).toBe('Now: High (128 kbps, MP3)');
    pick('32');
    expect(src()).toContain('.32.ogg?');
    expect(now()).toBe('Now: Low (32 kbps, Opus)');
    hear('playing');
    for (let i = 0; i < 4; i++) {
      hear('error');
      await pass(4100);
    }
    expect(src()).toContain('.32.mp3?');
    expect(now()).toBe('Now: Low (32 kbps, MP3)');

    vi.stubGlobal('navigator', browserBy('Apple Computer, Inc.'));
    await listen();
    expect(src()).toContain('.32.mp3?');
    location.hash = '#opus';
    window.dispatchEvent(new Event('hashchange')); // typed into the address of a page that is already open
    expect(src()).toContain('.32.ogg?');
    expect(now()).toBe('Now: Low (32 kbps, Opus)');
    await listen();
    expect(src()).toContain('.32.ogg?');
    location.hash = '';
    can.mockReturnValue('');
    vi.stubGlobal('navigator', browserBy('Google Inc.'));
    await listen();
    expect(src()).toContain('.32.mp3?');
  });

  it('goes up at a new track after a calm spell if there is room, and waits longer after a try that failed', async () => {
    await listen();
    const sink = async () => {
      room = false;
      await hiccup();
      await hiccup();
      hear('playing');
      room = true;
    };
    const newTrack = async () => {
      track++;
      await pass(5000);
      hear('playing');
    };
    await sink();
    expect(playing()).toMatch(/\.64\.mp3$/);
    await pass(MINUTE);
    await newTrack();
    expect(playing()).toMatch(/\.64\.mp3$/); // too soon
    await pass(2 * MINUTE);
    expect(playing()).toMatch(/\.64\.mp3$/); // calm, but in the middle of a song
    room = false;
    await newTrack();
    expect(playing()).toMatch(/\.64\.mp3$/); // no room: the calm is counted anew
    room = true;
    await pass(3 * MINUTE);
    await newTrack();
    expect(playing()).not.toContain('64');

    await sink(); // the better level did not hold
    expect(playing()).toMatch(/\.64\.mp3$/);
    await pass(4 * MINUTE);
    await newTrack();
    expect(playing()).toMatch(/\.64\.mp3$/); // 3 minutes are no longer enough
    await pass(2 * MINUTE);
    await newTrack();
    expect(playing()).not.toContain('64');
  });
});

describe('listener page icon', () => {
  it('is linked, and the copy served to listeners matches the app icon', () => {
    expect(LISTENER_PAGE).toContain('href="/listen/icon.svg"');
    expect(LISTENER_PAGE).toContain('href="/listen/icon.png?v=2"');
    expect(LISTENER_PAGE).toContain('<meta name="apple-mobile-web-app-capable" content="yes">');
    expect(ICON_SVG.trim()).toBe(readFileSync('public/favicon.svg', 'utf8').replace(/\r\n/g, '\n').trim());
    expect(ICON_PNG.equals(readFileSync('public/apple-touch-icon.png'))).toBe(true);
  });
});

describe('listener page, a track and its sheet', () => {
  const status = {
    ...{ live: true, name: 'Radio', title: 'Song', id: 'aaa', album: 'Album', date: '1999-03-02', by: 'Ann', track: 1, listeners: 1 },
    ...{ recent: [{ title: 'Old', artist: 'Bo', id: 'bbb', ago: 130 }], next: [] },
  };
  const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const on: Record<string, (e: { data: string }) => void> = {};
  const tell = (type: string, data: unknown) => on[type]({ data: JSON.stringify(data) });
  const row = (list: string) => document.querySelector<HTMLButtonElement>(`#${list} li button`)!;
  const room = { you: { name: 'Guest 1', named: false }, people: [], guests: 1, chat: true, requests: true, ratings: true, mine: [] };
  const show = async () => {
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener(type: string, f: (e: { data: string }) => void) {
          on[type] = f;
        }
      },
    );
    await open(status);
    tell('room', room);
    await vi.waitFor(() => expect(row('now')).toBeTruthy());
  };

  it('opens with what is known about the track, and gives the focus back to its row', async () => {
    await show();
    row('played').focus();
    row('played').click();
    expect(el('track').hidden).toBe(false);
    expect([text('track-title'), text('track-artist'), text('track-when'), text('track-by')]).toEqual([
      'Old',
      'Bo',
      'Played 2 min ago',
      '',
    ]);
    expect(document.activeElement).toBe(el('track-close'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect([el('track').hidden, document.activeElement]).toEqual([true, row('played')]);
    row('now').click();
    expect([text('track-meta'), text('track-when'), text('track-by')]).toEqual(['Album \u00b7 1999', 'Playing now', 'Requested by Ann']);
    el('track').click(); // the dark area around the card
    expect(el('track').hidden).toBe(true);
  });

  it('sends a choice, shows totals only once the server says so, and marks the row with your own', async () => {
    await show();
    row('now').click();
    const like = el<HTMLButtonElement>('like');
    expect([like.textContent, like.getAttribute('aria-pressed'), like.disabled]).toEqual(['Like', 'false', false]);
    like.click();
    const sent = () =>
      JSON.parse(
        String(
          vi
            .mocked(fetch)
            .mock.calls.filter(([url]) => String(url).endsWith('.say'))
            .at(-1)![1]!.body,
        ),
      );
    await vi.waitFor(() => expect(sent()).toMatchObject({ type: 'rate', id: 'aaa', text: 1 }));
    expect(like.textContent).toBe('Like');
    tell('ratings', { aaa: { mine: 1, up: 1234, down: 1 } });
    expect([like.textContent, like.getAttribute('aria-pressed'), like.getAttribute('aria-label')]).toEqual([
      '1.2k',
      'true',
      'Like, 1234 likes',
    ]);
    expect(el('dislike').getAttribute('aria-label')).toBe('Dislike, 1 dislike');
    expect(row('now').querySelector('.side')!.textContent).toBe('You liked this');
    expect(row('played').querySelector('.side')!.textContent).toBe('2 min ago');
    await new Promise((r) => setTimeout(r, 0));
    like.click(); // again: taken back
    await vi.waitFor(() => expect(sent()).toMatchObject({ text: 0 }));
    tell('ratings', {});
    expect([like.textContent, like.getAttribute('aria-pressed')]).toEqual(['Like', 'false']);
  });

  it('stays on its track when the list moves on, and has no buttons when the host turns likes off', async () => {
    await show();
    row('now').click();
    Object.assign(status, { title: 'Next', id: 'ccc', track: 2 });
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(text('name')).toBe('Next'));
    expect([text('track-title'), text('track-when'), el<HTMLButtonElement>('like').disabled]).toEqual(['Song', '', true]);
    tell('room', { ...room, ratings: false });
    expect([el('rate').hidden, el('rate-hint').hidden]).toEqual([true, true]);
  });
});
