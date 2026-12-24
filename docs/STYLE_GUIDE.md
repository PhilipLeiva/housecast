# Style guide

How Housecast looks, and which shared piece to use for what. It describes the app as it is; the code behind it is [`components/ui.ts`](../components/ui.ts), a few small components, and the color rules in [`index.css`](../index.css). Use a shared piece before writing classes, and when a new kind of element is needed twice, add it to `ui.ts` and to this page in the same change.

The listener page ([`server/listener-page.ts`](../server/listener-page.ts)) is one document with CSS of its own. It follows the same ideas (round buttons, tints of the cover, white titles), but none of the classes below reach it.

## Principles

1. **One dark surface, tinted.** Every tab has a color pair, and the cover that is playing can replace it. Components never pick a hue; they use the roles below and get the tint for free.
2. **Quiet by default.** One primary button per card. Everything else is gray, and what is rarely needed is folded away.
3. **Same thing, same look.** An action keeps its icon, its size and its words on every tab.
4. **Say it in words.** Color never carries a meaning alone: there is always a text, a label or an icon with it.

## Color

Inside `.cover-tint` (every tab and the player) `index.css` gives Tailwind's own color variables new values, so the class names below are roles, not hues.

| Role | Class | Used for |
|---|---|---|
| Title | `text-white`, `text-slate-100` | Headings, what the user typed, the label of a setting |
| Text | `text-slate-200`, `text-slate-300` | Row titles, body text |
| Secondary text | `text-slate-400` | Descriptions, values on the right of a row, icons at rest |
| Faint text | `text-slate-500` | Notes under a card, counts, placeholders |
| Accent, filled | `bg-emerald-500` with `text-slate-950` | The primary button, a switch that is on, progress |
| Accent, as text | `text-emerald-300` | What is playing, a changed field |
| Surface | `bg-white/5` with `border-white/10` | Cards. Rows on the page: `bg-white/[0.03]`. Controls: `bg-white/10`, hover `bg-white/20` |
| Inset | `bg-black/20` to `/30` | Code, logs, lists inside a card |

**Meaning colors** are not the accent and stay the same on every tab. Take them from `TEXT`:

| Meaning | `TEXT` | Notes |
|---|---|---|
| It worked | `ok` (green-400) | Not `emerald`: on the Library tab that is pink, and reads as an error |
| Look out | `warn` (amber-300) | Not `yellow` |
| It failed, or destroys something | `error` (red-400) | The danger button is `bg-red-500` |

A state that is neither, such as "Running", is plain `text-slate-200`. The dot of a healthy stream is `.ok-dot`.

Two color classes on one element do not add up: the one later in the stylesheet wins, whatever their order. Pass the color to `iconButton(color)` instead of adding one beside it.

New tab colors go in `lib/tabColors.ts`. Small text on them needs a contrast of 4.5 : 1.

## Text

| Use | Style |
|---|---|
| Title of a part of a page (`h2`) | `SECTION_TITLE`: 18 px semibold. A count beside it is `font-normal text-slate-400` |
| Title of a card (`h3`, `h4`) | `CARD_TITLE`: 20 px bold |
| Title of a part of a card (`h4`) | `PART_TITLE`: 16 px semibold |
| Title over a group of settings | `Group`: 12 px uppercase in the accent |
| Row titles, body, fields | `text-sm` |
| Descriptions, details, small buttons | `text-xs` |
| Paths, commands, file names in a sentence | `font-mono` |

The large titles of the live card ("Start a show", the track on air) and of the full-window player are the only bigger ones.

Titles and names from files are of any length and any script. Give them `dir="auto"`, `truncate` or `line-clamp-2`, a `title` with the full text, and `min-w-0` on the flex parent.

## Space and corners

- Cards: `CARD` (24 px corners). Rows in a card have the padding `CELL` (`px-5 sm:px-8 py-4`) and `divide-y divide-white/10` between them.
- Page parts are `space-y-8` apart in Settings, Help and History; cards on the Party tab `space-y-6`.
- Corners by size: card `rounded-3xl`, block inside a card `rounded-2xl`, row or field `rounded-xl`, cover in a row `rounded-lg`, button and chip `rounded-full`.

## Buttons

`button(tone, size)`. Add only layout classes beside it (`mt-3`, `ml-auto`, `w-full`).

| Tone | When |
|---|---|
| `primary` | The one thing to do here: Go live, Start download, Save to file |
| `secondary` | Any other action; the default |
| `quiet` | Minor or backing out: Cancel, Keep it, Import M3U8 |
| `danger` | Confirms something that removes or cuts off |
| `quietDanger` | Starts something of that kind: Stop stream, Clear queue |

| Size | When |
|---|---|
| `sm` | Inside rows, panels and settings; the default |
| `md` | On the page or alone in a card |
| `lg` | The main button of a tab: Start download, Go live |

Icons in a button: `w-4 h-4` before the words (`w-5 h-5` in `lg`), `aria-hidden`. A button that opens something has `aria-expanded`. A `label` around a hidden file input takes the same classes and shows the input's focus.

**Asking first:** what removes something asks in place, under the row, never in a browser dialog: one sentence saying what happens, then `danger`, then `quiet` to keep it.

### Icon buttons

Always round, always with an `aria-label` that names the thing it acts on, and a short `title`.

| Piece | Size | When |
|---|---|---|
| `ICON_BUTTON` | 36 px | Rows, panels, closing something |
| `SMALL_ICON_BUTTON` | 32 px | Rows with several beside a title: queue, open playlist, search field |
| `iconButton(color, size)` | any | Another color or size, such as the small player's buttons |

The icon is `w-4 h-4` in rows and `w-5 h-5` for a lone close button. Icons are from `react-icons/hi2`, one per meaning:

| Icon | Meaning | Icon | Meaning |
|---|---|---|---|
| `HiPlus` | Add | `HiTrash` | Delete a file or playlist |
| `HiQueueList` | Queue, playlist, tracks | `HiXMark` | Close, cancel, remove from a list |
| `HiArrowDownTray` | Download, export | `HiPencil` | Rename |
| `HiSignal` | Live radio | `HiBars2` | Drag to reorder |

## Fields and choices

- **Text fields, text areas, drop-downs:** `FIELD` with `px-3 py-2 text-sm`; `px-4 py-3 text-base` for the main one of a card. An invalid one has `aria-invalid` and its reason under it.
- **Search:** `SearchField`.
- **Position in a track:** `SeekBar`; in the normal-size player `RingPlayButton`, a ring around play like the listener page's, which the host can drag.
- **Scrolling the page from code:** `pageScroller() ?? window` (`lib/pageScroller.ts`): on an iPhone the window itself never scrolls.
- **On or off:** `Toggle`, a row with a switch. It acts at once, with no Save.
- **One of a few:** `Segmented`. More than five, or long names: a drop-down.
- **Ticking several, then acting on them:** native checkboxes with `accent-emerald-500`, as in Add tracks. Nowhere else.
- **Fields with a button inside** (the link field, the listen link, the chat box) are larger and rounder on purpose; there is one of each.

## Folds

- A row of a card: `<details>`, `<summary className={FOLD_SUMMARY}>`, the label, the current value on the right (so it need not be opened to know), then `<FoldIcon />`.
- A small one inside a row or card: `SMALL_FOLD`, with `<FoldIcon small />` before the label.

The icon turns by itself, with no `group` class.

## Lists

- **Tracks and playlists on the page:** each row `rounded-xl bg-white/[0.03] p-1.5`, `space-y-1` between them. The one in the player has `bg-emerald-400/10` and a semibold `text-emerald-300` title.
- **Entries in a card** (history, requests, past runs): `divide-y divide-white/10`, no background.
- **Covers:** `TILE` around `Thumb`, `w-11` in the Library, `w-10` in the queue and playlists, `w-12` on the air. The player shows its own, large: as tall as the controls beside it. Without a cover it shows a note, never an empty square.
- **Actions** sit at the end of the row, the one that removes last. If a narrow screen has no room they wrap to a line of their own.
- **Long lists** draw in batches (`useRowBatches`) or only what is visible (the queue).
- **Empty:** one line saying so and what to do next. An empty tab is a centered card with a primary button.
- **Loading:** a pulsing `CARD` with `role="status"`; short waits show in the button ("Saving…").

## Messages

- The result of an action: `<Message message={{ text, ok }} />` under the button that started it. It is green or red, and read out by screen readers.
- Problems and warnings of a card: `text-sm` with the color from `TEXT`; `role="alert"` if it needs attention now, `role="status"` if not.
- Say what happened, then what to do: "The files could not be read. Try again".
- **Chips** (`rounded-full bg-white/10 px-3 py-1 text-xs`) show a fact and cannot be pressed. If it can be pressed, it is a `button()`.

## Movement

Transitions take 150 to 300 ms. Things that appear use `panel-swap`, tabs use `view-enter`. Buttons shrink a little when pressed. Move only `transform` and `opacity`, never the layout. `prefers-reduced-motion` stops it all, in one place in `index.css`.

## Words

- Sentence case everywhere: "Add files", "Setup required".
- Plain words, short sentences, no exclamation marks.
- A button says what it does: "Save to file", not "OK".
- The ellipsis character "…" for work in progress, not three dots.
- Middle dots between facts: "MP3 · 3.4 MB · Album".

## Accessibility

- Focus is always visible. `button()`, `iconButton()` and the folds bring an outline (`emerald-300`, as the filled accent is too close to the background); fields and switches a ring.
- Real elements: `button`, `a`, `details`, `input`. Nothing clickable on a `div`.
- What a mouse reveals on hover is always there on a touch screen and with keyboard focus.
- What can be dragged also has buttons for it.

## Before a screen change is done

1. Look at it at 320, 390, 768 and 1100 px, with no sideways scrolling.
2. Try a long title, a right-to-left title, a file without tags or cover, and an empty list.
3. Look on more than one tab, with a cover playing, and with the Dark theme.
4. Go through it with the keyboard.
5. Compare it with the same element on the other tabs.

How to run these checks is in [ARCHITECTURE.md](ARCHITECTURE.md#testing-and-checking-changes).

## Known exceptions

- The switch in the player's panel marks its choice in solid white, like the pressed buttons that open it, not like `Segmented`.
