# Backlog

Audit date: 2026-12-09, at version 0.1.1. This is the source of truth for planned work.
Priority: **P0** fix now, **P1** next, **P2** soon, **P3** nice to have.
Size: S (under 1h), M (half a day), L (a day or more).
Model: the best fit for the work, so the strongest model is spent where it matters. A dash means the item is finished.

## Choosing a model

- **opus**: deep reasoning. Correctness and security reviews, irreversible operations, open design questions, privacy trade-offs, decisions with long consequences.
- **sonnet**: well-defined building, refactors, tests for known behaviour, documentation.
- **haiku**: small mechanical work: reading logs, running a checklist, status updates.
- Set it when an item is added or re-prioritised. When starting an item, say if another model would fit better and let the user switch.

## P0: security and correctness

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 1 | ✅ Stop bundling the Gemini key into the client | M | — | `vite.config.ts` uses `define` to inline `GEMINI_API_KEY` into the JS bundle, and the app also reads `VITE_GEMINI_API_KEY`. Any build or deploy ships the key to every visitor. Remove the `define`, keep the key only in user-entered settings (localStorage) or move the call behind a small proxy. |
| 2 | ✅ Key is sent in the URL query string | S | — | `fetch(...?key=${apiKey})` leaks into logs and history. Send it in the `x-goog-api-key` header instead. |
| 3 | ✅ Shell injection in generated commands | M | — | URL, paths and metadata values are wrapped in plain `"..."`. A value containing `"`, `$()`, backticks or `%VAR%` runs arbitrary code when pasted. `TerminalOutput` does no escaping; the ffmpeg command only escapes `"`. Write per-shell quoting helpers (POSIX, cmd, PowerShell) and unit test them. |
| 4 | ✅ Commit history contains a real name and email | M | — | All 48 existing commits carry a personal author identity and are already on `origin/master`. Rewriting needs a force push, so decide first (see "Decisions"). |
| 5 | ✅ `tsc` fails (18 errors) | M | — | Missing `stripUrlParams` and `hasConfirmedInstall` in `CommandConfig`/`AppConfig` types; `@types/react` and `@types/react-dom` not installed (all `className` errors on icons); no `vite/client` types for `import.meta.env`. |
| 6 | ✅ Retired Gemini model | S | — | `gemini-1.5-flash` is hard-coded. Make the model a constant or setting and move to a current model. |

## P1: robustness and structure

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 7 | ✅ Remove duplicate Vite config | S | — | Both `vite.config.js` and `vite.config.ts` exist. The `.js` one (with Tailwind) wins over `.ts`, so the alias and dev-server settings in `.ts` are dead. Merge into one `.ts` file. |
| 8 | ✅ Remove CDN import map from `index.html` | S | — | Import map points to esm.sh for React while Vite bundles React anyway. It is dead weight and a supply-chain risk. Also the `<link href="/index.css">` is redundant with the import in `index.tsx`. |
| 9 | ✅ Split `App.tsx` (845 lines) | L | — | Extract views (Help, Settings, Metadata, Generator), a `useConfig` hook (localStorage), a Gemini client module and command builders into `src/`. |
| 10 | ✅ Move command building out of the component | M | — | `generateCommand` lives inside `TerminalOutput`. Make it a pure function in a `lib/` module so it can be tested (also needed for #3). |
| 11 | ✅ `components/CommandForm.tsx` is empty; `components/Icons.tsx` is unused | S | — | Delete both (dead code). |
| 12 | ✅ Config effects fight each other | M | — | The effect on `[targetOS, winTerminal]` runs on mount and overwrites saved binary, ffmpeg and output paths with env defaults. Only apply defaults when the user changes OS or terminal, and keep per-OS paths. |
| 13 | ✅ Persist config safely | S | — | Validate parsed localStorage JSON against a schema or defaults; handle storage-disabled browsers. Do not persist the API key unless the user opts in. |
| 14 | ✅ `stripUrlParams` splits on `&` | S | — | Breaks URLs where the video id is not the first param (e.g. `?feature=share&v=ID`) and playlist URLs. Use `URL` and keep only needed params. |
| 15 | ✅ Defaults can be `undefined` | S | — | Fixed: generic fallbacks in `constants.ts`, defensive builder, and an error boundary. Was: `constants.ts` reads `import.meta.env.VITE_*` with no fallback, so without `.env.local` paths render as `undefined`. Provide sane generic fallbacks. |
| 16 | ✅ `alert()`/`confirm()` for errors | S | — | Replace with inline error and confirmation UI. |
| 17 | ✅ Linux support is half-present | S | — | OS type includes `linux` but the settings select only offers macOS and Windows; Linux falls back to macOS paths. Add Linux defaults and the select option. |
| 18 | ✅ `.env.example` leaks local style | S | — | Example path includes a specific conda env name (`tartube`). Use generic placeholders. |

## P2: quality, tooling and docs

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 19 | ✅ Add unit tests (Vitest) | M | — | Done: 43 tests across quoting, command builders, server validation, settings, URL cleaning, Gemini reply parsing and the UI (jsdom + Testing Library). Server HTTP behaviour is still covered only by manual checks (see #47). |
| 20 | ✅ Add ESLint and Prettier | S | — | Match `.editorconfig`; add `lint`, `typecheck`, `format` scripts. |
| 21 | ✅ Run typecheck and tests in CI | S | — | Done in `.github/workflows/ci.yml`; add lint when #20 lands. |
| 22 | ✅ Add `tsc --noEmit` script and enable `strict` | M | — | `tsconfig.json` is not strict; also drop unneeded `experimentalDecorators`, `allowJs`, and the `@types/node` dependency if unused. |
| 23 | ✅ Accessibility pass | M | — | Done: labelled form fields, keyboard-focusable checkboxes, keyboard-reachable tooltip and presets menu, `aria-pressed` tabs, live regions for copy and log, text contrast and minimum size raised, `prefers-reduced-motion` respected. Not done: a manual screen-reader run. |
| 24 | ✅ Fix README | S | — | Broken Deno install line (`<https://...>` inside a code block), license section pastes the full text while a `LICENSE` file now exists, copyright year line, roadmap is listed in the table of contents as missing. |
| 25 | ✅ Rename package/metadata consistently | S | — | Name appears as `dl-commander`, `DL-Commander`, `Download Commander`. `metadata.json` is an AI Studio leftover and says macOS/Conda only. |
| 26 | ✅ Remove stray files | S | — | Done: screenshot moved to `docs/`, favicon to `public/` and linked. `.idea`, `favicon_io.zip` and `.DS_Store` are git-ignored local files and were left alone. |
| 27 | ✅ Refresh dependencies | S | — | Done: Vite 8, plugin-react 6, Tailwind 4.3.5, Vitest 5 together; Dependabot now groups build tooling and React so peer-dependent bumps arrive in one PR. |
| 28 | ✅ Add `<meta>` description, theme colour, favicon link | S | — | `index.html` is minimal. |
| 29 | ✅ Dark mode toggle naming | S | — | `darkMode: true` actually dims the gradient; make behaviour match the label or follow `prefers-color-scheme`. |

## P3: features (from README roadmap and audit)

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 30 | ✅ Video preset: format and quality selector | M | — | `PresetType` exists in `types.ts` but is unused; only MP3 or raw video today. Add `-f`, resolution cap, container. |
| 31 | ✅ Download queue and history | L | — | Roadmap. Store past commands locally. Done: the last 25 copied or run links are kept in this browser ("Recent"). A multi-URL queue is not built; see #32. |
| 32 | ✅ Batch metadata fetching | M | — | Roadmap. |
| 33 | ✅ Playlist handling options | M | — | `--yes-playlist`/`--no-playlist`, `--playlist-items`. |
| 34 | ✅ More yt-dlp options | M | — | Subtitles, SponsorBlock, rate limit, `--download-archive`, proxy. |
| 35 | ✅ Shareable config | S | — | Import/export settings as JSON. |
| 36 | ✅ Tauri desktop app with in-app execution | L | — | Roadmap. Quoting (#3) is done; the container already provides in-app execution (#40), so reassess whether a desktop app is still wanted. Reassessed: the container covers in-app execution, so recommend dropping this unless native file access or an installer is needed. Closed: decided not to build it for now (see [POSITIONING.md](POSITIONING.md)); the container covers running downloads, and a desktop build adds signing and support cost for no legal benefit. Never bundle yt-dlp if revisited. |
| 37 | ✅ "Add to Apple Music" post-download move (macOS) | M | — | Roadmap. |
| 38 | ✅ Hosted demo (static) | S | — | Only after #1; Pages/Workers static deploy. Hosting is decided: a static build only, as a private artifact first. Responsible-use copy is in place (footer, README, POSITIONING.md). Done: `npm run build:demo` builds it (no env files read, no AI tab, no file export) and it is published as a private artifact; making it visible to others is the owner's call. |
| 39 | ✅ Replace AI metadata guesswork | M | — | The prompt only sends the URL, so the model cannot know the title. Fetch real metadata (`yt-dlp --dump-json` output pasted by the user) and ask the model to clean it up. |
| 40 | ✅ Docker/compose with in-container yt-dlp and run panel | L | — | Done: `Dockerfile`, `compose.yaml`, `server/`, `components/RunPanel.tsx`. |
| 41 | ✅ Container: job history and persistence | M | — | Jobs live in memory; persist to a volume and list past downloads and files. |
| 42 | ✅ Container: serve or list finished files | M | — | Done: `/api/files`, `/api/file`, file list in the run panel. Still open: delete files, preview. |
| 43 | ✅ Container: cookies file support | M | — | Browser cookies are unavailable; allow mounting a `cookies.txt` read-only and a `--cookies` option. |
| 44 | ✅ Container: playlist guard and progress parsing | M | — | Warn before running a playlist URL; parse `[download] x%` into a progress bar. |
| 45 | ✅ Container: optional authentication | M | — | Needed before anyone binds it beyond localhost. |
| 46 | ✅ Container: yt-dlp update strategy | S | — | Image pins at build time; document or automate rebuilds (scheduled CI build, or `yt-dlp -U` into a volume). |
| 47 | ✅ Container: server tests and CI image build | M | — | Integration test with a fake `YTDLP_BIN`; build the image in CI. |
| 48 | ✅ Container: cancel only kills yt-dlp, not its ffmpeg child | S | — | Verify process-group cleanup. |
| 49 | ✅ Container-aware UX | S | — | The page said nothing about how copying a command and Run here differ, and Settings paths silently did nothing for Run here. Done: header badge, a notice explaining both ways, a Settings banner with "(copied command only)" tags, container-aware Help. |

## P3: media player, playlists, saved history

Proposal and reasoning in [MEDIA_PLAN.md](MEDIA_PLAN.md). #50 to #56 are done (the embed preview from #55 is now #102).

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 50 | ✅ Container: inline streaming endpoint and play button | M | — | Done: `GET /api/media` with Range requests, media-extension allow-list, `nosniff`, CSP sandbox; HTML/SVG never served inline. "Play" in the file list opens a native audio/video player. |
| 51 | ✅ Mini-player, queue, Media Session, resume position | M | — | Done: bottom bar that keeps playing across tabs; previous/next, shuffle, repeat, speed, queue view with drag or arrow reordering; minimized, normal and full-window sizes (custom controls, bar-free artwork); media keys; files of 5 minutes or more resume. |
| 52 | ✅ Non-container: play local files | M | — | Done: "Play your files" with a picker and drop target, in the static page and demo. Not built: the optional folder memory (Chromium only), so files are chosen again after a reload. |
| 53 | ✅ Playlists with M3U8 export/import | M | — | Done: named playlists (container server-side, browser otherwise), reorder, M3U8 export and import, save a download as a playlist. |
| 54 | ✅ Lookups and saved history | M | — | Done: "Check link" (`/api/linkinfo`) shows title, uploader, length or item count; history keeps titles, a pin (up to 100 pinned beside the last 25), the options used (restored by "Use again"), per-entry remove, and a "Keep history" setting. Container: shared in `data/history.json`; browser: `localStorage`. Not built: thumbnails (#99) and a lookup in copy mode. |
| 55 | ✅ Player extras | L | — | Done (2026-12-16): delete a downloaded file (moved to a `.trash` folder, out of every playlist and the queue); "Play anyway" converts a file the browser cannot play (mkv, odd codecs) to a cached MP4 with ffmpeg, with progress and seeking; "Change cover" in Details writes a JPEG or PNG into an audio file (drawn as a JPEG of at most 1200 px, tags kept). The opt-in embed preview is #102. |
| 56 | ✅ Cover art and tag editing in the player | M | — | Done: embedded art in the bar and Details panel; view and edit title, artist, album, album artist, genre, date, track, composer and comment, written into the file. |
| 57 | ✅ Tag clean-up rules for container downloads | S | — | Done: `yt-dlp.conf` mounted as the system config sets album artist and composer when stated and leaves genre empty. |

## P3: notes

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 58 | ✅ Notepad for links and reference data | S | — | Done: Notes tab, one plain-text notepad saved on the server (container) or in the browser, with its links listed. |
| 59 | ✅ Tag lookup with review | M | — | Done: "Look up tags" in Details searches Apple and MusicBrainz by artist and title; a chosen match fills the form and is written only on "Save to file". Possible next steps: batch lookup, identify by sound (AcoustID), cover art from an open source. |

## P2: operations

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 60 | ✅ Backup script for a self-hosted install | S | — | Done: `scripts/backup.ps1` copies notes, job history, `.env` files and downloads into dated folders. Restore steps in [ARCHITECTURE.md](ARCHITECTURE.md). Scheduled weekly by `scripts/schedule-backup.ps1`; keeps the 2 newest and verifies them. |
| 61 | ✅ "Back up now" button on the Settings tab | M | — | Done: `server/backup.ts` copies notes, job history, downloads and settings to `BACKUP_DIR`, verified, 2 kept. |
| 169 | ✅ Code and infrastructure check-up | M | opus | Done 2026-12-23: the app page has a content policy, gzip and caching (`server/static.ts`); an unreadable file no longer ends the server; a song title that Icecast refuses is sent again; Icecast has a health check; CI starts both containers and checks them; Dependabot watches the base images; tests no longer time out on a busy computer. Checked on a copy of both containers with a show on, and in a browser on every tab with playback and a Vimeo preview. The CI steps have not run on GitHub yet. |
| 182 | ✅ Second code and infrastructure check-up | M | opus | Done 2026-12-24: the radio's encoder uses 1 thread instead of 241, with the same sound; small pictures are drawn with one thread, 3 to 9 times faster on a busy computer; backups leave out the "Play anyway" cache; limits on processes and temporary memory, and Icecast cut off from the internet; the sign-in cookie is secure over https; one function saves all data files; tests hold on a busy computer; CI also builds the demo; packages updated. Checked on a copy of both containers with a show on. |
| 183 | Icecast 2.5 for the radio | M | sonnet | Added 2026-12-24. Dependabot offers Alpine 3.25 for `icecast/`, which brings Icecast 2.5.0 instead of 2.4.4: a new major version, so do not merge it as a routine update. Check the configuration in `icecast/start.sh`, burst sizes, titles, the listener count and joining two streams (see [STREAMING.md](STREAMING.md#measuring)) on a copy, 5 minutes at each level and once in a real browser. Weighed on 2026-12-24: now 2.4.4 on Alpine 3.22.8. Nothing is broken; [Icecast ends 2.4.4 support](https://icecast.org/news) on 2026-12-31 and Alpine 3.22 security support ends 2027-05-01 (third-party date). The 2.5.0 release names no specific security fixes and reads 2.4 configs. Upgrading now stays supported but needs the radio retested; waiting is low risk, as the Icecast port is not published and its network reaches only the app. Recommended: waiting is fine, but no later than April 2027. |
| 184 | ✅ Listener page: swiping between screens should feel like a native phone app | M | - | Added 2026-12-24, reported by the owner: on the listener page's player, the screens (Player, Playlist, Chat) move with the thumb too easily and often get stuck midway. Wanted: a small or mostly vertical movement does not move them; a clear swipe or flick goes exactly one screen; letting go always settles on a screen. Today it is the browser's own scrolling with CSS scroll snap (`#screens` in `server/listener-page.ts`, `scroll-behavior:smooth`, `scroll-snap-stop:always`); cause of the sticking not looked into. Keep the tabs, up-and-down scrolling inside a screen, the volume slider, reduced motion and right-to-left text working. Test on a real iPhone, in Safari and from the Home Screen, not only a desktop browser. **Built 2026-12-24:** the page moves the screens itself for a finger (see [ARCHITECTURE.md](ARCHITECTURE.md)). Tested with unit tests and made-up touch events in a desktop browser at 375 px. The owner tried it on the iPhone and it feels right. |
| 185 | ✅ App: tapping a field on an iPhone must not zoom the page | S | - | Done 2026-12-25, reported by the owner: iPhones zoom in on a field with text under 16px and stay zoomed, so the page slides sideways. On touch devices fields are now 16px (`index.css`); a mouse keeps 14px. Zooming is not blocked (no `maximum-scale`). The listener page's fields were already 16px. Not yet seen on a real iPhone. |
| 186 | ✅ Tag lookup finds more tracks | S | sonnet | Done 2026-12-25, asked for by the owner: Deezer is searched too (no key), filling genre, track, disc, BPM and label, and a tag with several artists is matched by any one of them. On 71 library tracks, an exact match first went from 49 with Apple to 68 with all of it. A Gaana link field was built first and dropped as more work for the user. |
| 187 | ✅ Look up tags for many tracks at once | M | sonnet | Done 2026-12-25, asked for by the owner: **Look up tags** on the Library tab goes through the listed tracks and offers changes to review before saving. Not built: keeping a run across a reload, choosing another match in the review (use the track's Details). |

## P3: sending links from the browser

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 62 | ✅ Send the current page from the browser | S | — | Done: `#url=` pre-fills the URL box; Firefox extension in `extension/` and a bookmarklet. Signing it for a permanent install is the owner's step. |
| 64 | Install the extension from a button in the app | S | haiku | Built. Since the rename (#107) the button looks for `public/send-to-housecast.xpi` and is hidden until that file exists. Left for the owner: have version 1.0.1 signed by Mozilla, save it there, install it from the button in a real Firefox, and decide whether to track the file in git or keep it out (a fork would otherwise serve this extension's id). The old `send-to-download-commander.xpi` can then be deleted. Choose "All Rights Reserved" as the license on Mozilla's site (#147). |

## P2: player polish

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 63 | ✅ Player controls jump when the track changes | S | — | Done: the old cover stays until the next loads, the full window keeps a fixed-size layout, and the open Details panel no longer collapses. |
| 113 | ✅ A long folder path widens the page on a phone | S | — | Done 2026-12-17: folder paths wrap in the Run panel, Settings, the backup panel and the run-on-your-computer notice. Checked in a browser at 320 px (the notice was not on screen there). |
| 148 | ✅ Lyrics lookup: save to the tags and the .lrc in one go | S | sonnet | Done 2026-12-22: in the player's Details the lyrics results now stay open after a choice, with a mark on what was used and a Close button. Timed results have "Save both", which writes the `.lrc` and only the lyrics tag, and says which was saved if one fails. If an `.lrc` is already there it is kept, so the tag can then differ from it. |
| 149 | ✅ Downloads list: show each file's artist and title, with the file name as fallback | M | - | Done 2026-12-23: a media file shows "Artist – Title" from its tags (the title alone without an artist, or when it already starts with it), else its file name; hovering shows the path. Tags are read for rows on screen only. Files and naming settings are unchanged (renaming is #154). The list keeps its order. Screen readers still hear the file path on the row's buttons. |
| 150 | ✅ Skip a link that was already downloaded, before downloading it | M | - | Done 2026-12-22: the container gives yt-dlp a skip list made from the library records, so a link is matched by video id before anything is downloaded, and playlists skip only the matches. The Download tab names the files and offers "Download again and replace the file". Settled: audio and video count separately; with "Keep history" off new links are not noted, so only yt-dlp's same-name check applies to them. See "Library records" in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 151 | ✅ Search in the Library and in playlists | M | - | Done 2026-12-23: a search box in the Library (also the opened files without the container), in each open playlist, in the queue and in Add tracks, by file name and by the artist and title in the tags. A searched playlist or queue cannot be reordered; a searched playlist or Library plays what is shown. Checked at 320 px with made-up files, not the owner's library or a real phone. See "Search" in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 171 | ✅ Search in History and in Choose track | S | - | Done 2026-12-23: the search box of #151 on the History tab (title, uploader or link, and uploaded file names) and in the show's Choose track list (file name, artist, title). History does not offer Clear while searching. Checked at 320 px with made-up files and a stand-in stream, not a real show or phone. |
| 172 | ✅ Player: the colors of its cover, or of the open tab | S | - | Done 2026-12-23: the player had a dark blue background of its own. In every size it now takes the colors of its track's cover, and without a cover those of the open tab (dimmed in the Dark theme). Checked in a browser with test tracks, desktop and 375 px; not on a real phone. |
| 173 | ✅ Minimized player: shuffle, repeat, details and queue icons | S | - | Done 2026-12-23: beside previous, play, next and mute; details and the queue open over the small player, and minimizing closes an open panel. On a phone the icons are a row under the title. Checked in a browser at 320 and 1024 px; not on a real phone. |
| 174 | ✅ Player: queue, lyrics and details fill the screen | S | - | Done 2026-12-23: the panel covered only part of the window, so long content needed scrolling beside unused space. It now fills it in every player size. In the minimized player shuffle and repeat sit together after the forward button. Checked in a browser at desktop and 375 px; not on a real phone. |
| 175 | ✅ Download tab: say what Check link and Preview do, accessibly | S | - | Done 2026-12-23: now "Show title and length" and "Play preview", each with a visible description tied to the button. The check keeps keyboard focus while busy and announces its result; the preview question takes focus and hands it back. Checked at 320, 390 and 1000 px with a long right-to-left title and a stubbed answer; not tried with a real screen reader. |
| 176 | ✅ Style guide, and one look for the same elements | M | - | Done 2026-12-23: [STYLE_GUIDE.md](STYLE_GUIDE.md) describes the look as it is and which shared piece to use. Brought in line: copied fold rows (`FOLD_SUMMARY`, `FoldIcon`), square or odd-sized icon buttons, two yellows and two reds, success messages in the accent (pink on the Library tab, now green everywhere: `TEXT`, `Message`), section and card titles, cover squares, the old gray panels (Your files, sign-in, the error page), the lyrics checkbox (now a switch), and a focus outline on every button. |
| 177 | ✅ Normal-size player: our own controls instead of the browser's | M | - | Done 2026-12-23: seek bar, mute and speed in one row; shuffle, previous, play, next, repeat, then lyrics, details and queue as icons in another. 161 px high at 320 and 390 px wide. Video keeps the browser's controls on the picture. The browser's volume slider went with its bar. Checked at 320, 390 and 1100 px with long and right-to-left titles and a video, on a test copy; not on a real phone. |
| 178 | ✅ Player: a large cover, a shorter seek bar and a volume slider | S | - | Done 2026-12-23: in the normal size the cover of a sound file is as tall as what stands beside it (124 px from 640 px wide; on a phone 140 px, or 104 px below 360 px wide, with the buttons beside it in two rows, where speed now sits with lyrics, details and queue); the seek bar is at most 384 px (before: the whole width); a volume slider for mouse and trackpad in the normal size and full window, kept in this browser. Checked in a browser at 320, 390 and 1024 px, on a test copy. |
| 179 | ✅ Normal-size player: the track position as a ring around play | S | - | Done 2026-12-23: like the listener page, in place of the seek bar (`components/RingPlayButton.tsx`), but the host can drag or tap the ring to seek, and reach it by keyboard. The time stands beside speed. Three rows beside the cover: title, transport, the rest; 153 px high at every width, cover 128 px (88 px below 360 px wide). The minimized player and full window keep the straight bar. Checked in a browser at 320, 390 and 1024 px, on a test copy; not dragged with a finger on a real phone. |
| 180 | ✅ Player: a gap under it in Safari on an iPhone after scrolling | S | sonnet | Reported by the owner 2026-12-23, iPhone 12 mini: after scrolling the Library, the player floats where the address bar was, with the page showing below. Matches reports of an iOS 26 Safari fault with pinned elements ([WebKit 297779](https://bugs.webkit.org/show_bug.cgi?id=297779)). Done so far: the player's color goes on 8rem below it (`box-shadow` in `index.css`), which hides the gap but does not move the player down. **The fill did not work** (owner's screenshots, 2026-12-23): with the address bar folded, the player stops about 60 px above the bottom and list rows show below it. With the bar open it sits flush. No confirmed web fix found. Options put to the owner: scroll the list inside the page on phones, so Safari never folds its bar (costs some height, pull to refresh, maybe tap-status-bar-to-top), or use Add to Home Screen (no browser bars; untested on this phone). A timer that lowered the player by any space under it was tried and removed (2026-12-23): on the phone (screen 812 CSS px) Safari reports the window and visual viewport as 702 with the bar folded, and the player already ends at 702, so there is no gap to measure. The strip below lies outside the viewport; page content shows in it, pinned elements do not. With the bar open (620) the player is flush. The owner chose scrolling inside the page. Done 2026-12-23: iPhone only (`index.css`, the `-webkit-touch-callout` block; `lib/pageScroller.ts` for code that scrolls the page). Cost: the address bar no longer folds, and pull to refresh, and perhaps tap the status bar to go to the top, are gone there. Checked in a desktop browser with the same styles set by hand; close after the owner has checked on the phone. **Still a gap** on the phone (owner, 2026-12-24), with the container serving these styles; not yet known whether the address bar was open or folded. Next: a screenshot; Add to Home Screen (the manifest already asks for `standalone`) has not been tried. **Closed 2026-12-24 as Safari's fault:** the owner confirms the home screen app never shows the gap, with or without these changes, so use that on an iPhone. The scrolling inside the page was removed, since it did not help in Safari and took away pull to refresh. |
| 181 | ✅ mp3 saves: comment and full date in the form Apple reads | S | - | Done 2026-12-24, found in #159: saving an mp3 stored the comment and the lyrics as user text (`TXXX`), which Apple does not show, and writing a 2.4 file as 2.3 cut a full date to the year. Now `COMM` and `USLT`, and the file keeps its ID3 version. Older saves are converted by their next save. Checked on temporary copies of the 71 library mp3s; not in Apple's apps. The owner's 71 files were converted in place the same day (audio and tags verified unchanged; originals backed up outside the repo). New downloads are converted when the run ends; not tried with a real download. |
| 152 | ✅ Expanded playlist view with cover art, artist and title | M | - | Done 2026-12-22: **Show covers** in an open playlist, remembered; the file in the player is marked, and the queue shows tag titles and artists too. The player panel has no playlist list of its own, so the queue is its counterpart. Not offered without the container (no tags there). A track playing only in the live show is not marked. Checked in a browser at 320 px and desktop width with made-up files. See "Playlists" in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 153 | ✅ Replace the Notes tab with a History tab, with a filter for failures | M | - | Done 2026-12-23: the Notes tab is gone and History has its own tab, with how each try ended, a Failed filter, Run here and Use again. The container writes each run and its outcome into the history itself, and keeps failed links (up to 200) until they download or are removed. Links from Notes and the outcomes of the last 50 jobs were moved in once; `notes.json` is kept. The auto-add to Notes is removed, its fault not looked into. See "Saved history and link check" in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 166 | ✅ Listener page: white strip behind the status bar on an iPhone | S | - | Reported 2026-12-23 with a screenshot (iPhone 12 mini): a white band with a blur under it at the top of the listener page. Likely cause: the page set only a gradient, so its background color was transparent and iOS painted its own strip white. Fixed in code the same day: a dark background color under the gradient, `color-scheme: dark`, and a `theme-color` that follows the cover. Done 2026-12-23: the owner confirmed with a second screenshot of the Home Screen app that the strip now matches the page. |
| 167 | App pages: the strip behind a phone's status bar takes the page's color | S | sonnet | Added 2026-12-23, the same fault as #166 on the app's own pages: the body was gray behind colored tabs. The body's background color and `theme-color` are now the color at the top of the page, on every tab, in both themes, with a cover on air and in the full-window player. Checked in a desktop browser at 375 px (the colors, not the strip itself). Left: look at the Home Screen app on the iPhone. 2026-12-25, owner on the iPhone: the strip stayed dark violet on every tab; the listener page changes correctly. Changed the app to match it (no background over `body`, no `theme_color` in the manifest; see ARCHITECTURE.md). Left: the owner adds the Home Screen icon again and checks. |
| 168 | ✅ Add to Home Screen opens the app as a web app with the house icon | S | - | Done 2026-12-23: the Apple icon was already the favicon; added a web app manifest and the web app tags, so the bookmark opens without the browser's bars. Then reported: a bookmark of the listener page still shows a letter. Its icon was served correctly over the public address, so the cause is not known; the page now has the web app tags, a new icon address and the icon at the root addresses a phone tries by itself. Confirmed working on the owner's phone 2026-12-23. |
| 154 | On hold: one fixed "Artist - Title" file name, with existing files renamed | L | sonnet | On hold since 2026-12-23 (owner): renaming is too much work for now. The plan: name every file "Artist - Title", not changeable, and remove the pattern setting and its presets, folder layouts among them. Rename existing files once, with a preview, no overwriting and an undo record, never during a download, updating playlists, library records, `.lrc` files, the queue and the show on air. Let yt-dlp build the names (`--load-info-json`) and test that a second run of a renamed link is skipped. |
| 159 | Details: edit the missing tags (disc, BPM, label and the others Apple Music and iTunes use) | M | sonnet | Added 2026-12-23. The Details panel edits ten tags (`TAG_FIELDS` in `lib/tags.ts`). Add disc number, BPM, label, copyright, description, grouping, compilation, the sort names (title, artist, album, album artist, composer) and work and movement for classical music; check the list against the song info window in iTunes and Apple Music. Keep them under "More fields", in small groups, so the common ones stay uncrowded. Track and disc as "number of total"; compilation as a switch; BPM a number. The hard part is the file formats: the same tag has a different name in mp3, m4a, FLAC, Ogg and Opus, and ffmpeg may not write all of them, so first test each field in each format and check with real files that Apple's app shows it. Offer only what the open file's format can keep, never fail the whole save for one field. iTunes has no field of its own for the label: store it as the label tag where the format has one, and do not overwrite grouping with it. "Look up tags" should fill what the databases give (Apple: disc number; MusicBrainz: label, to check). Five of these fields (disc, BPM, label, copyright, description) were in the AI Metadata tab, removed in #160. **Built 2026-12-24:** the fields are in Details, offered per file type ([ARCHITECTURE.md](ARCHITECTURE.md#container-server) has the table). "Look up tags" fills the disc from Apple; MusicBrainz's search gives no label. Round trips tested with both ffmpeg versions and on temporary copies of the owner's library; checked in a browser at 320 and 1000 px. **Left:** the owner checks in Apple Music or iTunes that the fields show. |
| 160 | ✅ Remove the AI Metadata tab | M | sonnet | Done 2026-12-23: Details in the player looks up tags (Apple, MusicBrainz) and lyrics (LRCLIB) without a key and saves to the file, so the tab is gone, with its batch mode, the Gemini code, the ffmpeg tag command and the key field in Settings. A key kept by an older version is deleted from the browser when the app opens (`forgetApiKey`). Without the container there is no tag editor any more; downloads still embed the site's own tags. Checked at 320, 390 and 768 px and right-to-left. |

## Decisions needed

- **Media scope (items 50 to 55):** decided: lightweight player, not a media server. Embed preview: built, opt-in (#102). See the end of [MEDIA_PLAN.md](MEDIA_PLAN.md).
- **Git history (item 4):** rewrite and force-push `master` to replace the personal author identity, or leave it. Existing clones and forks would need to re-clone.
- **Gemini integration (items 1, 39):** decided 2026-12-23: dropped (#160). Details in the player looks up tags and lyrics without a key and saves them to the file.

## P2: live streaming

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 65 | ✅ Live streaming server in the container | M | — | Done: Icecast built by compose, not published. |
| 66 | ✅ Go live: stream a playlist from the app | M | — | Done: go live, skip, stop. Not built: broadcasting from an outside program. |
| 67 | ✅ Share a listen link for the live stream | M | — | Done: secret link on a listen-only port (8002), published through the tunnel and tested from the public address 2026-12-14. |

## P2: data normalization

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 106 | ✅ Lyrics lookup from an online source | M | — | Done: "Find lyrics" in Details asks LRCLIB (open API, no key) with artist, title and length; results are ranked, shown with a preview, and either fill the lyrics box for review or save a timed `.lrc` beside the track (never over an existing one). Also fixed: tag saves were capped at 16 KB of JSON, so lyrics near the 20,000-character limit failed. Not built: other lyrics sources, lyrics for many files at once, offering lyrics when a track has none. |
| 95 | ✅ Lyrics with a language code, and lyrics from `.lrc` files | M | — | Done: lyrics stored the iTunes way (`lyrics-eng` and other `USLT` languages) are now read, and saving replaces that frame instead of adding a second one. `GET /api/lyrics` returns the `.lrc` (or `.srt`/`.vtt`, audio only) that shares the track's name; the Lyrics panel follows timed lines, jumps on click, and offers "Save into the file" to put the words in the tag. Not built: `SYLT` (timed lyrics inside the file), choosing among several languages, editing timings. |
| 68 | ✅ Lyrics in file metadata, with an option to show them | M | — | Done: a multi-line `lyrics` tag (up to 20,000 characters) is read and written like the other tags (ID3 USLT, m4a, FLAC and Ogg/Opus comments) from a text box in Details. A Lyrics tab and button appear in the player only for a track that has lyrics, and an opt-in checkbox ("Open lyrics when a track has them") opens the panel by itself. Not built: synced (timed) lyrics, a lyrics lookup, lyrics on the live listener page. |

## P2: live listener experience

Ideas for friends listening together, in the order to build them. See the marks below for what is done. Limits: listeners are within a few seconds of each other but not frame-exact (each browser buffers differently), and reactions, nicknames, chat and requests need a small realtime channel on the sign-in-free listener port, so each needs rate limits and text written only with `textContent`.

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 69 | ✅ Listener page: waiting room | S | — | Done: the play button works while off air; the page says it is waiting and starts the audio when the stream goes live. |
| 70 | ✅ Listener page: auto-reconnect | S | — | Done: on an error, end or 12 s stall it retries after 1, 2, 4 ... 10 s and shows "Reconnecting..."; a stream that stops makes the page wait for it to return. |
| 71 | ✅ Live stream: even volume between tracks | S | — | Done: every file goes through ffmpeg `loudnorm` (-16 LUFS) before the encoder. Single-pass, so the first second of a very quiet file can sound slightly different. |
| 72 | ✅ Listener page: track progress bar and time | S | — | Done: `.json` carries `elapsed` and `length` (ffprobe); the page ticks between polls. |
| 73 | ✅ Listener page: phone keep-alive | S | — | Done: play and pause from the lock screen and headphones (Media Session), and the button follows a pause made from outside; coming back to the page after the phone let go of the stream reconnects; an opt-in "Keep screen on" (Screen Wake Lock, remembered on the device, shown only where supported). Not verified on a real phone; iOS Safari has no wake lock, so there it is the lock-screen controls and background audio only. |
| 74 | ✅ Listener page: emoji reactions | M | — | Done: six reactions (flame, heart, raised hands, heart eyes, party, clap); a tap floats the emoji up on every listener's screen with the sender's name if they gave one. Sent as a number, rate limited per person and per room, over a server-sent-events channel on the listener port (`server/party.ts`). |
| 75 | ✅ Listener page: nicknames and who is here | M | — | Done: a nickname kept on the listener's device; names plus a guest count, shown to everyone with the page open, also while waiting for the stream. |
| 76 | ✅ Listener page: short chat and shout-outs | M | — | Done: one-line messages, rate limited; the host answers, removes messages or turns it off in the Party tab. |
| 77 | ✅ Listener requests | M | — | Done: a link or title; on approval the host's server downloads it (a title takes the first YouTube match) into the chosen playlist, and it plays next if that playlist is on air. |
| 78 | ✅ Listener page: recently played and up next | M | — | Done: the last 5 tracks with how long ago (also after the show) and the next 3; the host can hide up next in the Party tab. |
| 79 | ✅ Listener page: colours from the cover art | S | — | Done: the cover's own main colours tint the background and soft text and fade between tracks; a grey cover gives a grey page, missing art the default purple. The play button takes the cover's strongest colour. |
| 80 | ✅ Live stream: scheduled start with countdown | M | — | Done: pick a playlist and a time (up to 14 days ahead) in the Party tab; the page counts down and the music starts for everyone who pressed play. Survives a restart. One plan at a time; not repeating. |
| 81 | ✅ Listen link: generic preview in group chats | S | — | Done: Open Graph tags that say "Live Radio" only, with no track data, image or `og:url` because the link is the secret. |
| 82 | ✅ Party tab: see who is listening | S | — | Done by the Listeners panel (#76, #77): "On the page now: Sam, Ann, 2 guests", including people waiting for the stream. Join times were left out on purpose: they add little for a group of friends, and the server keeps less about people. |
| 83 | ✅ Verify the live listener changes on real devices | S | haiku | Done 2026-12-21: the owner checked the listener page on a real phone and reports that automatic quality selection works as expected. Not recorded as checked, so still untried unless noted: the exact 10-minute `#opus` Low run with the screen locked (#112), the wifi to mobile data reconnect (#109), and loudness matching on the real library (#71). Reopen as a new item if any of those misbehave. |
| 84 | ✅ Listener page: artist, album, release date and lyrics | S | — | Done: `.json` carries artist, album, date and whether there are lyrics; a Lyrics button loads them from `<token>.lyrics`. |

## P1: launch and validation

From the market review of 2026-12-15 (see [MARKET.md](MARKET.md)). The build is ahead of the go-to-market: no tag or release exists, the demo is private and no outside demand has been measured. Do #85 and #86 before more features.

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 85 | ✅ Ship a first tagged release (0.2.0) | S | — | Done 2026-12-20: tagged `v0.2.0` with the changelog notes. Source only, no image published. The signed extension file is still open (#64). |
| 86 | Go public to measure demand | M | opus | Owner's call: make the demo visible, add a short screen recording to the README, enable GitHub Discussions, post where self-hosters gather. Log stars, clones and issues weekly in MARKET.md; there is no telemetry. Since #147 it is not open source: do not present it as such, and say on what terms people may try it. |
| 87 | Set go or no-go gates for any paid layer | S | opus | Proposed, to confirm: 500 stars and 50 outside issues or discussions within 90 days of #86. Below that, stay a free project. To rethink since the commercial decision of 2026-12-22 (#89, #147): the gate was meant for a free open-source project. |
| 88 | ✅ Reorder the listener extras by word-of-mouth effect | S | — | Closed 2026-12-18: overtaken. All listener extras (#73 to #82) were built before launch, so the lead pitch now rests on #83. #54 and #55 are done as well. |
| 89 | Decide how the project will earn money | S | opus | Decided 2026-12-22: it will be a commercial project. Still open: what is sold and how (a license for the app, support, a managed listen-link relay), and whether the yt-dlp part can be in a paid product; [POSITIONING.md](POSITIONING.md#commercial-plan) still says not to charge for the tool. Needs legal advice first (#118). |
| 90 | ✅ Decide whether to rename the project | S | — | Decided 2026-12-15: rename to **Housecast**, accepting the overlaps below. The work is #107. "Download Commander" frames the product as a downloader, its riskiest part. Test a name without "Download" before any launch. Checked 2026-12-15 (registries, GitHub, app stores and web; no trademark register): Housecast was the first pick, but at least three small whole-house audio projects on GitHub use it, as do several podcasts, and its PyPI and Docker Hub names and .com are taken. Cratecast is used by a shared listening room on GitHub and a DJ mix series; Hearthcast by a long-running podcast. Tunehearth had no matches, but its .com was registered by someone in 2026-08 (.app is free). Still to do by the owner: a trademark register search before going public (#86). |
| 91 | ✅ Live stream: use the title tag, else the file name | S | — | Done: read before each file starts (3 s limit); the page, lock screen and Icecast announcement use it ("Artist - Title" for Icecast). |
| 92 | ✅ Run panel: suggest cookies.txt on "Video unavailable" | S | — | Done: a failed run whose log has an unavailable or sign-in error shows what to do, with different wording when a cookies file is already mounted. |
| 93 | ✅ Send-to-app bookmark beside the Firefox extension | S | — | Done: the Help card offers a draggable bookmark for any desktop browser, with pros and cons of each option and a copy button. |
| 94 | ✅ Cookies: run with a private copy of cookies.txt | S | — | Done: yt-dlp rewrites the cookie file it is given, which crashed on the read-only mount after the real error. Each run now gets a temporary copy, removed when it ends. A rotated login still needs a fresh export. |
| 107 | ✅ Rename the app to Housecast | M | — | Done 2026-12-15: interface, README, docs, package, images, CI, backup task and extension. Names kept on purpose are listed in [ARCHITECTURE.md](ARCHITECTURE.md) ("Old names kept on purpose"). The GitHub repository is now `PhilipLeiva/housecast`; the old address redirects, so never create a new repository called `download.commander`. |
| 108 | ✅ Notes: save a link that keeps failing | S | sonnet | Done: after 3 failed tries in a row in Run here, the server adds the link to the notes with the date, once. |

## P2: live stream controls

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 96 | ✅ Party tab: nicer feedback when copying the listen link | S | sonnet | "Copy link" and "Copy audio link" should confirm clearly when clicked (a check mark style change that fades back), and say so to screen readers. Done 2026-12-16: the button shows a check mark for 2 seconds, or "Not copied" if the browser refuses (`components/CopyButton.tsx`). |
| 97 | ✅ Party tab: open the live player in a new tab | S | sonnet | A button or link beside "Copy link" that opens the listener page in a new tab, so the host does not paste it by hand. Done 2026-12-16: "Open player". |
| 98 | ✅ Listener page: double-tapping a reaction zooms the screen on iPhone | S | - | Done: `touch-action: manipulation` on every element of the page, so no button or text zooms on a double tap; pinch zoom is kept. Not yet tried on the phone. Bug, reported on an iPhone 12 mini: tapping a reaction emoji twice quickly zooms the page in on it. Rapid taps on the reaction buttons must never zoom; check the other listener-page buttons (play, lyrics, chat, requests) for the same. |
| 99 | ✅ History thumbnails | S | - | Done: checking a link also keeps a small picture of it on the container, shown in History; removed with the entry. Links checked before need "Check again". Show the picture of a checked link in History. Needs a safe way: the browser must not load the site's image (it would tell that site the user's address), so the container would fetch it once through yt-dlp and serve a small copy from its data folder. |

## P2: notes as a retry list

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 100 | ✅ Notes: history of download attempts and their status per saved track | M | - | Done: each link shows Downloaded, Running, Failed, Cancelled, "Tried, result unknown" or "Not tried yet", with an expandable list of attempts and the failure reason. Limited to the jobs (last 50) and history entries (25 unpinned, repeats merged) that are still kept, so an old download can drop off. Notes is where failed downloads are kept to try again later. For each link saved in a note, show every attempt (when, run in the container or copied, and how it ended: done, failed with the reason, cancelled) so it is clear what has been tried and what is still outstanding. Uses the saved history (#54) and the container's job list. |
| 101 | ✅ Notes: show that "Use" can run it in the container | S | - | Done: each link has "Run here" (shown when signed in to the container) beside "Use"; it opens the Download tab and starts the run there with the current options, still asking first about a playlist. Most runs happen in the container. The "Use" button on a note's link should signal that the command can be run there (for example a second "Run here" button, or "Use" that offers it), so the user does not have to go back to the Download tab and press Run. |
| 102 | ✅ Preview a link before downloading (opt-in) | M | — | Done (2026-12-18): "Preview" under the link box for YouTube, Vimeo and SoundCloud. Nothing is loaded until a warning is accepted; the yes covers one site, lives in memory and ends with a reload or "Stop previews". Dailymotion refuses its player on other pages, so it is not offered. The fourth piece of #55. Show the site's own embedded player for the pasted link, off by default, with a clear warning that it loads that site's scripts and tells it the user's address. Per-session switch, never remembered silently. |
| 103 | ✅ Listener page: a settings button for personal options | M | — | Done (2026-12-16): a round button at the top right opens a settings dialog with Keep screen on (moved in), Colours from the cover, Reduce motion (follows the phone until chosen) and "Forget my nickname and settings". All on the listener's device. Not yet in it: notifications and the stream quality choice (#104). How to add an option is in [ARCHITECTURE.md](ARCHITECTURE.md). The nickname stays where it is, beside chat, because people use it while listening. |
| 104 | ✅ Live stream: 32k, 64k and 128k at once, chosen by the listener (and switched automatically on a slow connection) | L | — | Done (2026-12-16): Automatic, High, Medium and Low in the settings panel. Automatic goes down only when the music keeps stopping and a speed test shows the listener's line is slow, and comes back up carefully. Tests in a real browser also found that the station sent music about 6% too slowly (every listener ran dry after a minute) and that the 12 s stall reconnect could be cancelled; both fixed. Details in [ARCHITECTURE.md](ARCHITECTURE.md), "Live stream". Not checked on a phone yet (#83). |
| 105 | ✅ Split `server/app.ts` (1,240 lines) into modules | L | - | Done: `app.ts` is about 250 lines (server, sign-in, Host/Origin check, static files, route table); 13 modules each own one feature, one per commit with the suite green after each (`server/config.ts`, `http.ts`, `notes.ts`, `playlists.ts`, `history.ts`, `backup-api.ts`, `lookups.ts`, `files.ts`, `playback.ts`, `tag-api.ts`, `lyrics.ts`, `jobs.ts`, `live.ts`; layout and how to add a route in ARCHITECTURE.md). Tests are unchanged, so behaviour is as before. Before: | There is no `app.js`; the file that has grown is `server/app.ts`: one `createApp` function holding 14 sections (notes, playlists, live stream, auth, jobs, files, tags and cover art, play anyway, lyrics, tag lookup, history and link check, backup, routes). Worth doing: it was edited in about 20 commits in three days, so parallel sessions keep colliding on it ("changed on disk"), and every change to one section means reading or searching a 1,200-line file, which costs time and tokens. Plan: pull each section out into `server/<name>.ts` as a factory that takes one small shared context (config, `send`, `resolveInside`, the data folder), so `app.ts` keeps only the server, auth and the route table (aim for under 300 lines). One section per commit, tests green after each (the server tests already cover every section, so they are the safety net). Do it when no other session is editing `app.ts`. `App.tsx` (125 lines) and the other server files are fine as they are. |

## P1: stream reliability

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 109 | ✅ Live stream: survive failures and answer at once | L | — | Done 2026-12-16: the encoder is restarted by itself and listeners stay connected, silence covers a file that hangs, pages hear at once that the host is live, and the page reconnects after a silent stop or a change of network. Targets, lessons and how to measure are in [STREAMING.md](STREAMING.md). |
| 110 | ✅ Live stream: go on after a restart of the app | M | — | Done 2026-12-16: the same song goes on from where it was, unless the host stopped the show, the app was away for more than 10 minutes, or it keeps failing. Listeners reconnect by themselves. Details in [STREAMING.md](STREAMING.md). |
| 111 | ✅ Party tab: show how healthy the stream is | S | — | Done 2026-12-16: healthy, running low or reconnecting, with the seconds in hand, how many listen on a lower quality, and the last problems. Also fixed: a few quick skips could end the show. Details in [STREAMING.md](STREAMING.md). |
| 112 | ✅ Live stream: better sound at the low levels | M | — | Done 2026-12-16: Medium and Low are also sent as Opus, with full treble and Low in stereo, to browsers that play it. MP3 stays for Apple devices (until tried, see #83) and as the way back. Details in [STREAMING.md](STREAMING.md#formats-opus-beside-mp3). |

## P2: simpler Download page

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 114 | ✅ Download page: choose Run here or Copy to my terminal | S | - | Done: with a container the page asks how to download and shows only that way (the run panel, or the command box); the choice is kept in the browser (`downloadMode`, default Run here). Without a container only the command shows. Checked at 320 px and after a reload. |
| 125 | ✅ Download page: redesign the "Copy to my terminal" view | S | opus | Done 2026-12-20: one card with the system and terminal as segmented controls, the command in plain type, one large copy button, paste steps per terminal, and the paths folded under Locations. Copying also works on plain http. Checked at 320, 390, 768 and 1200 px with a long link and a long folder path. |
| 126 | ✅ Download page: redesign the rest in the style of #125 | M | opus | Done 2026-12-20: link field without the glow; Video or Audio as one switch with what it gets under it; the four options and More options folded into one Options row of switches that says what is on; Run here or Copy to my terminal as one switch; Run here as one card with a large Start download button, progress and the result, the log and past runs folded; Downloads and History as their own sections. Checked at 320, 390, 768 and 1000 px, with a long link, a long folder path and a failed run. |
| 127 | ✅ Party tab: redesign in the style of #125 | M | opus | Done 2026-12-20: the live card says Off air or On air; off air it starts a show from a playlist picker and one Go live button, live it shows the song large with Skip and Stop and the stream health; the listen link and licence note sit at its foot. Listeners is one card with the page settings as switches folded under one row, then requests and chat; Playlists has a heading like Downloads. Checked at 320, 390 and 768 px with every fold open, off air and on air. Not checked with real listeners, requests or chat messages. |
| 128 | ✅ Settings tab: redesign in the style of #125 | S | opus | Done 2026-12-20: grouped lists (Appearance, Downloads, Sign-in, AI Metadata, Back up and move) with switches; theme as a segmented control; file name presets and parts as buttons instead of a hover menu; the error fixes folded; the container note cut to one line; Reset to defaults alone at the bottom. The unused Checkbox component is gone. Checked at 320, 390 and 768 px with every fold open, the theme switch and Back up now. |
| 129 | ✅ AI Metadata tab: redesign in the style of #125 | S | opus | Done 2026-12-21: groups Ask the AI (link, Suggest tags, the key field only when none is set, "What the site says" folded with a copyable command), Tags (plain labels, count, Clear all) and Write them into the file (the ffmpeg command in plain type with a Copy command button, new); batch as a folded card. `Group` and `FOLD_SUMMARY` are shared with Settings. Checked at 320, 390 and 768 px with every fold open and long tags. Not checked: a real Gemini answer. |
| 130 | ✅ Help tab: redesign in the style of #125 | S | opus | Done 2026-12-21: groups How Housecast works, Download step by step (numbered rows), Set up your computer (install commands with Copy buttons; "I have installed both"; after the steps and marked optional with a container), Send pages here (InstallExtension as a group, pros and cons folded), Party, and When something goes wrong (folded questions, including the two errors fixed in Settings). Text updated for the redesigned tabs. Checked at 320, 390 and 768 px with every fold open. |
| 131 | ✅ Sign-in: a browser identity (user agent) setting | S | sonnet | Done 2026-12-21: asked for after yt-dlp's FAQ on passing cookies, which says a cookies.txt works best with the user agent of the browser that exported it. Settings > Sign-in has a text field (printable ASCII, 300 characters, trimmed) and a "Use this browser's" button; `userAgent` goes into the copied command, Run here (`parseRunRequest`) and the link check as `--user-agent`. Empty leaves yt-dlp's own. Not part of the History options snapshot. |
| 132 | ✅ Header: redesign in the style of #125, with vivid accents | S | opus | Done 2026-12-21: larger gradient title; status chip and tabs in the card style; each tab has its own color as a tint on hover and a fill when open, with no glow or shadow (they blurred the edges) (no "Close" prefix: it widened the open tab and shifted the others; the label is fixed per screen size); the main Download/Party switch as a card. Group headings cycle vivid colors again (`.accent-heading` in index.css), and Downloads and Playlists take their tab's color. Checked at 320, 390, 768 and 1100 px and in the Vivid theme. |
| 133 | ✅ Party tab: no glitch when switching to it | S | opus | Done 2026-12-21: the view rendered nothing until each part's data came back (live card, listeners, playlists, each on its own), so the page went blank, the scrollbar vanished (a 15 px sideways shift), then the parts popped in one by one. Now: `scrollbar-gutter: stable`; one placeholder until the station, the listener room and the playlists have all answered (at most 1.5 s); and Party stays mounted, hidden, once opened, with its polling paused while hidden. Measured frame by frame in the browser before and after. |
| 134 | ✅ Notes tab: redesign in the style of #125 | S | opus | Done 2026-12-21: two `Group`s. Your notes: the text area fills the card, the save state (and Try again, Load the other version, Keep mine) at its foot. Links N: one row per link with its state and attempts, Use and Run here; the explanation as the group's note. Checked at 320, 390 and 768 px with long links and every fold open. |
| 137 | ✅ Run here: no MKV from a music link, and progress that says what it is doing | S | sonnet | Done 2026-12-21: a YouTube Music link run as Video with Embed thumbnail gave VP9/AV1 video + Opus audio, which yt-dlp merges into WebM and then remuxes to MKV because WebM cannot hold a cover. With Embed thumbnail on and the container on Automatic, video now adds `-S res,ext:mp4:m4a` (resolution first, MP4/M4A only as a tie-break; checked on the reported link: `399+140 mp4` at the same 1080x1080 instead of `399+251` MKV). A Video download of a `music.youtube.com` link shows "Switch to Audio" under the switch. The progress line (`runStage` in `lib/progress.ts`) now names the step (looking up, pacing wait, part 1 of 2 / 2 of 2 on one bar, joining, metadata, cover, converting, playlist item N of M); it used to run 0-100 % twice and then sit at 100 % or "Starting...". Above 1080p YouTube may only offer WebM video, which still ends in MKV with a cover. |
| 139 | ✅ A download keeps its log and status when you visit another tab | S | sonnet | Done 2026-12-21: leaving the Download tab dropped the running download's log and status, because the tab unmounts and `RunPanel` held them. They now live in `useRunJob`, held by `App`, so the log stream goes on and the page shows it again on return (`tests/download-tab-state.test.tsx`). |
| 115 | ✅ Purge the old screenshot from GitHub's cache | S | haiku | Done 2026-12-19: instead of asking Support, the GitHub repo was deleted and recreated with the rewritten history (same name, description and settings; no forks, releases or secrets existed). Dependabot reopened its 7 PRs and CI passes. The old CI history (119 runs) was exported first to a folder outside the repo. Still to do locally: delete the `backup-pre-rewrite` and `v1-root` branches once nothing needs them, since they still hold the old image. Details in [ARCHITECTURE.md](ARCHITECTURE.md#history-rewrite-2026-12-19). |

## P2: listener page layout

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 116 | ✅ Listener page: fit one screen, with swipeable Player, Playlist and Chat | M | — | Done 2026-12-19: no page scrolling at any size checked (320x568 to 1280x720, phones on their side, long and right-to-left titles); title shown once; fake spectrum removed. Not yet tried on a real iPhone: the swipe, and typing in the chat with the keyboard open. Layout notes in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 122 | ✅ Listener page: redesign the Playlist screen | M | opus | Done 2026-12-19: now playing card, covers in up next and recently played, clear levels of text, an empty state, and a fade instead of a hard edge. Small covers come from a new listener address. Checked from 320x568 to 1280x720, on its side, with long and right-to-left titles and without covers. Works well on a real iPhone. The Player screen's title and artist then got the same type, and the play button shrinks on Playlist and Chat. Layout notes in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 124 | ✅ Listener page: redesign the volume control | S | opus | Done 2026-12-19: a bar without a knob that grows while used, a mute button, the level kept between visits. Hidden on iPhone and iPad, where a page cannot set the volume. Checked from 320x568 to 1280x720 with mouse, touch size and keyboard; not yet seen on a real iPhone. Notes in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 123 | ✅ Listener page: redesign the Chat screen | M | opus | Done 2026-12-19: bubbles grouped by person, your own at the right, the host marked, large emoji, one line for who is here and your name, a "New messages" button, and proper empty and chat-off screens. Checked from 320x568 to 1280x720, on its side, with long and right-to-left messages. Not yet tried on a real iPhone, above all typing with the keyboard open. Layout notes in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 140 | ✅ Listener page: tap a track for its details, and like or dislike it | M | - | Done 2026-12-22, built as planned below, with one change: on a phone on its side the sheet leaves out the cover. Checked in a real browser at 320x568, 375x812, 768x1024, 1280x720 and 740x360 with long and right-to-left titles, and the Party tab at 320 and 768 px. Not yet tried on a real iPhone. |

### Plan for #140: a sheet for each track, with like and dislike

The goal: listeners feel part of the show and the host learns what they enjoy, without a busier page. So the list stays as it is, and everything new lives in a sheet opened by a tap. (A first plan put the buttons and totals in the rows; dropped on 2026-12-22 because it crowded them.)

**The list**

- The whole row is a button (now playing, up next, recently played), with a highlight while pressed. No counts and no rating buttons in it.
- The now playing card has a quiet "more" sign (three dots) in its empty right side, as the hint that tracks can be opened.
- A track you have rated shows a small thumb in the `.side` slot, beside "3 min ago" on played rows. It is your own choice only, never totals.

**The sheet**

- Slides up from the bottom over the player; the music goes on. On a wide screen it is a centered card.
- Shows the cover, title, artist, album and year; "Playing now", "Up next" or "Played 12 min ago"; "Requested by Ana" if a listener asked for it. A line with nothing to say is left out.
- Like and Dislike as two large buttons, at least 44 px high. After a choice each shows its total beside its icon, and yours is filled in. Tapping the other one switches; tapping yours again takes it back and hides the totals.
- A short line under them says that the host sees who chose what.
- Closes with a Close button, a tap outside or Escape. Dragging it down can come later; it must not be the only way.
- Stays on the track it was opened for when the song changes, and its "Playing now" line follows. If the track leaves the list, the sheet stays open and the buttons are disabled.

**What the host sees**

- One line per track inside the chat on the Party tab, such as `Ana and 3 others liked "Song title" · 1 dislike`. It is rewritten in place, and moves to the end when somebody new rates the track. The full list of who chose what is in its tooltip and accessible description.
- Only the host gets these lines. In the listeners' chat they would give the totals away before a person has chosen, and make a dislike public.
- They are kept apart from the 40 chat messages, so ratings never push out what people wrote, and they still show when the chat is off.
- A fourth switch under Listener page, "Likes and dislikes", on by default. Off, the sheet still opens, with the details only.

**Rules**

- The server keeps the secret, not the page: totals are sent only to a person who has a choice on that track. Nothing about other tracks is sent, not even that ratings exist.
- A rating never changes what plays. Listeners do not choose the music ([POSITIONING.md](POSITIONING.md#live-stream-of-your-own-playlists)).
- A track gets a random id for the page. The file name and path are never sent.

**Build steps**

1. `server/ratings.ts` (new): the store. File in the library -> `{ id, votes: { <SHA-256 of the listener key>: 1 or -1 } }`, with no names. Kept in `DATA_DIR/ratings.json` with the write-then-rename used by `party.json`, so totals survive a rebuild; "Back up now" already copies `data/`. Limits: 500 votes per track, 2000 tracks, the longest unused dropped first. An unreadable file starts empty.
2. `server/stream.ts`: `Listed` keeps its file and gets `id`, `album` and `date` (from the tags already read for the title). They go into `.json` for the song on now, `next` and `recent`, with `by` for who requested it. Expose the tracks a page lists now (as for `.cover`), so only those can be rated and hiding up next also blocks rating it.
3. `server/live.ts`: when a request becomes a file, remember file -> nickname, in memory only.
4. `server/party.ts`: `type: "rate"` in `say`, with the id and 1, -1 or 0 (take back). Refuse when the switch is off (403), the value is wrong (400), the track is no longer listed (409) or the limits are passed (429: 10 in 10 s per person, 60 in 10 s in all). New event `ratings`, per person: `{ <id>: { mine, up, down } }` for listed tracks they have rated. Send it on connecting, when the station changes, and to those with a choice on a track when its totals change. The names for the host's line are kept in memory; after a restart it says "4 people".
5. `lib/party.ts`, `server/live.ts`: message kind `rating` (host only, merged into `status()` by time) and the `ratings` switch. An older `party.json` without it means on.
6. `server/listener-page.ts`: rows as buttons, the sheet, and the event. Give the settings panel's focus trap, Escape and return of focus to both instead of writing it twice. Use the id in the row's key, so the 5 s poll keeps the row and its focus; if the row is gone on closing, focus goes to the list. Reduce motion turns the slide off. The buttons are disabled while the event stream is down; a refusal puts the old state back and says why.
7. `components/ListenerRoom.tsx`: the rating lines (removable like any other) and the switch.
8. Docs: ARCHITECTURE.md (Playlist screen, Listeners together, the API table), CHANGELOG.md, README.

**Checks**

- Server tests: totals never reach someone without a choice, in any event or in `.json`, also after taking it back; the listeners' chat never holds a rating line; switching moves one vote and leaves one line; a second tab of the same person shows the same choice; unlisted ids, floods and the switch off are refused; totals survive a restart; no path in anything sent.
- Page tests: a tap and the Enter key open the sheet for the right track; totals appear only after the server agrees; labels such as "Like, 12 likes, chosen"; focus stays in the sheet and returns to the row, also across a poll; the sheet survives a song change.
- In a browser: 320, 390, 768 and 1280 px and a phone on its side, long and right-to-left titles, no cover, totals over 999 (shown as 1.2k). Swiping between screens and scrolling the list must not open a sheet. The rows must look as before when nothing is rated, apart from the three dots.

**Known limit:** whoever clears the page's storage gets a new key and can vote again. That is the same trust as the rest of the listener page, where the link is the only key.

## P2: hosting from the Party tab

Decided 2026-12-22 by the owner: changes to a playlist reach the show that is playing it at once. That was #145, done; then #144, #141, #143, and #142 last, all done.

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 145 | ✅ Radio: playlist edits reach the show on air | M | - | Done 2026-12-22: saving a playlist updates the show that plays it, without cutting the track on now; approved requests stay next, a deleted or emptied playlist does not end the show, and a restart goes on with the edited list. Tested with a fake Icecast and real ffmpeg, not yet tried by hand in a real show. Rules in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 141 | ✅ Party playlists: drag and drop to reorder | M | - | Done 2026-12-22: each file of an open playlist has a drag handle (mouse and touch); the arrows stay for the keyboard. The queue's drag code is now `hooks/useDragReorder.ts`, used by both. Checked in a browser, also at 320 px; not tried with a finger on a real phone. |
| 142 | ✅ Radio: crossfade between tracks | L | - | Done 2026-12-23: Off (default), 3, 6 or 9 seconds, set on the live card, also during a show. Skip and Choose track fade out in a second; short tracks are played whole; a late track lets the song end as it is. Checked with recorded tones, for 5 minutes on copies of both containers (cushion as big at the end as at the start), and in a real browser with a skip and a jump. Not yet judged by ear with real music. How it works, and where it differs from the plan below: [STREAMING.md](STREAMING.md#crossfade). |
| 143 | ✅ Radio: skip to a chosen track | M | - | Done 2026-12-23: "Choose track" in the live card lists the playlist, marks the track on, and plays the one pressed at once (`jump` on `/api/stream`). The show goes on from there; approved requests stay next, and picking a waiting one plays it now without moving the playlist's place. Checked in a browser at phone width with test files; not on a real phone or with real listeners. |
| 144 | ✅ Party playlists: add tracks from the Party tab | M | - | Done 2026-12-23: **Add tracks** in an open playlist lists the files not in it yet, with a search, and adds the ticked ones in one save. Also there without the container, for the files opened in the browser. The search matches file and folder names, not tags; its matching is `lib/search.ts`, for #151 to share. Checked in a browser at 320 px with made-up files, not tried on a real phone. |
| 155 | ✅ Party tab: redesign the live card while on air | M | opus | Done 2026-12-23: cover, artist and time of the track, "Up next" as a list with covers, Stop stream in the top corner away from Skip, and Choose track opening in place of Up next. Right after a skip the card already names the new track. Checked at 320, 390, 768 and 1100 px in both themes, with long and right-to-left titles and a file without tags or cover, on a test station. Not checked with real listeners or a planned start going off. |
| 156 | ✅ Party tab: the look of the listener page, with the colors of the cover | M | opus | Done 2026-12-23: while a show is on, the background, text, buttons and switches of the Party view take the colors of the cover, worked out by the same code as on the listener page. The live card has that page's player and song lists, the chat its bubbles. Checked at 320, 390, 768 and 1100 px with bright, gray, dark and missing covers and a listener page open beside it. Not there: the emoji reactions, which the server does not send to the Party tab. |
| 157 | ✅ Party tab: a clearer place for the listen link | S | opus | Done 2026-12-23: "Invite listeners" has the link with Copy link in one field, Share where the browser has it, and Open listener page. The audio link and New link are folded under Link options with a line each; New link asks first, as it cuts off everyone and clears the chat. Checked at 320, 390, 768 and 1100 px, on and off air. |
| 158 | ✅ Every tab: the color effect of the Party tab, in the tab's own color | M | opus | Done 2026-12-23: opening a tab fades the background, text, buttons and group titles to its color with a second one beside it: Download blue and purple, Party fuchsia and violet (a cover on air goes first), Help green and sky, History amber and pink, AI Metadata purple and pink, Settings sky and green. The Dark theme shows them dimmed. Checked at 320, 390, 768 and 1000 px, in the Dark theme at 390 and 1000, with a simulated show for the change between cover and tab. |

### Plan for #142: crossfade

**Where it happens.** Every track already passes through `server/stream.ts` as raw audio (16-bit stereo, 44.1 kHz) between its own ffmpeg and the encoder, so the server mixes there. Icecast only passes the stream on and has no part in it.

**How.** The last seconds of a track are held back instead of sent. When its decoder ends, they are mixed with the first seconds of the next track, which was started early enough to be ready. No track length has to be known. A 6-second fade holds about 1 MB.

**Behavior**

- A setting on the Party tab: Off (default), 3, 6 or 9 seconds. Off must send exactly what is sent today, for albums that run without gaps.
- Equal-power fade, with the sum limited so that it cannot clip. Tracks are already brought to one loudness (`loudnorm`).
- Skip: a quick fade of about 1 second. A track shorter than twice the fade gets none.
- Title, cover, timed lyrics and "recently played" change halfway through the fade.
- If the next track is missing, slow or gives no sound, the held seconds are played out as they are and the show goes on as today.
- Playlist edits (#145) and approved requests count until the next track is started; after that they apply to the one following.

**Must stay true** ([STREAMING.md](STREAMING.md)): the pacer counts what is sent, never what is held back; stall detection watches both decoders; silence still fills in when nothing is due; the place saved in `onair.json` is that of audio really sent; stop and a new show end both decoders.

**Checks**

- Tests: mixing on known samples (levels, no clipping, whole sample frames), Off gives the same bytes as before, skip during a fade, short tracks, a next track that is missing or hangs, an edit during a fade, restart during a fade.
- `scripts/check-stream.mjs` for at least 5 minutes over several track changes, on copies of the images and never on the station on air: the cushion is as big at the end as at the start. Then by ear, in a real browser.

**Considered and not chosen**

| Option | Why not |
|---|---|
| ffmpeg `acrossfade` | Needs both tracks fixed up front in one process, which clashes with skip and with edits during a show. |
| Liquidsoap | Does crossfades and queues, but would replace most of the streaming code, whose recovery, timing and lyrics would have to be rebuilt; GPL, so check it against the license (#147). Look again if live microphone, jingles or several stations are wanted. |
| `sc_trans` | Reported as no longer supported; newest build found is from 2011. |
| `sc_serv` instead of Icecast | Does not mix tracks, and is closed source. |

## P1: uploads, and downloading as a plugin

Asked for 2026-12-23 by the owner: files can be uploaded, and downloading becomes a plugin that can be installed later. Settings and Help each get one menu for the app and one per plugin, and History shows uploads as well as downloads. Build in this order; each step can be released alone.

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 161 | ✅ Library tab: the file list gets its own place | M | sonnet | Done 2026-12-23: new main tab, the newest 5,000 files with a notice when there are more, Show in Library after a run. Long lists and queues are drawn in parts; removing a track from a long queue no longer freezes the page. |
| 162 | ✅ Upload files into the library, with a history | L | - | Done 2026-12-23: Add files or drag and drop on the Library tab, with progress, cancel and copy detection; uploads on the History tab with filters; Settings and Help parts. Checked in a browser with made-up files at 320, 390, 768 and 1100 px, long and right-to-left names. Not tried: an upload into the running container (it needs sign-in), a real phone, a large file through a tunnel. See "Uploads" in [ARCHITECTURE.md](ARCHITECTURE.md). |
| 163 | ✅ Downloading as a plugin: the server part | L | - | Done 2026-12-24: jobs, link check, history, cookies and listeners' requests are in `plugins/download/server/`, behind `server/plugin.ts`; lint rules hold the line between the two. Addresses and data files are unchanged; `/api/health` lists the plugin. The app also starts without it, tested in a container of each kind with a real download, but nothing switches it off yet (#165) and the page would still show the Download tab (#164). Differs from the plan: small helpers come from the contract file instead of being passed in. See "Plugins" in [ARCHITECTURE.md](ARCHITECTURE.md#plugins). |
| 164 | ✅ Downloading as a plugin: the page part, with a Settings and a Help menu per plugin | L | - | Done 2026-12-24: the Download tab, its rows in History, its help, its settings and the notice at the foot come from `plugins/download/page/`, behind `lib/pagePlugin.ts`. Settings and Help open as a list with Housecast and one row per plugin. Settings are stored in parts under a new key; old ones and old export files are taken over. Checked in a container with a real download and an upload, at 320, 768 and 1024 px and right-to-left. The page without the plugin is checked by tests only, until #165 can build it. Differs from the plan: the Plugins row without plugins does not say how to add one yet (#165). See "Plugins" in [ARCHITECTURE.md](ARCHITECTURE.md#plugins). |
| 165 | ✅ Install or leave out the download plugin | M | - | Done 2026-12-24: `PLUGINS=download` in `.env` and a rebuild. Without it, the default, the image has no Download tab, yt-dlp or deno and is about 230 MB smaller; Settings then shows how to add it. CI builds, starts and checks both. Checked with both images running, a real download in the one with it, and the page without it at 320, 390 and 1024 px and right-to-left. See "Plugins" in [ARCHITECTURE.md](ARCHITECTURE.md#plugins). |

### Plan for #161 to #165: uploads and the download plugin

**The app without the plugin:** library, uploads, player, tags, lyrics, playlists, Party and backup. ffmpeg stays in the app, which needs it for the radio, tags and covers. Only yt-dlp and deno belong to the plugin.

| Stays in the app | Moves to `plugins/download/` |
|---|---|
| Library, Party, History, Settings and Help tabs, with the app's own part of each | Download tab, and its part of History, Settings and Help |
| Upload history, `files`, `library`, `tags`, `lyrics`, `lookups`, `playback`, `playlists`, `stream`, `backup` | `jobs`, `linkinfo`, `history` (links), `cookie-view`, `validate`, link pictures |
| Theme, settings file, backup | Settings groups **Downloads** and **Sign-in**, the command builder, `#url=` links and the browser extension |

**#161 Library tab**

- Main tabs: Library, Party, Download. The app still opens on Download while the plugin is there, else on Library.
- The Download tab keeps the result of a run, with a link to the file in the Library.
- `server/files.ts` stops at 500 files, in folder order and without saying so. Raise it to 5,000 and say so when the list is cut.
- Without the container, Library shows the files opened in the browser (`LocalLibrary`), as Party does today.
- #151 (search) belongs on this tab: build it after this step.

**#162 Upload**

- One request per file: `POST /api/upload?name=`, the file itself as the body, written to disk as it arrives (never held in memory). Two at a time.
- Content type `application/octet-stream`, so another site cannot send one without the browser asking first; sign-in and the Host/Origin check apply as elsewhere.
- Written under a hidden name ending in `.part`, which the file list and the backup already skip; check that the library records skip it too. Removed on failure, on cancel and at the next start.
- Accepted: the types in `lib/media.ts`, and only if ffprobe finds sound or video in the file. Names are cleaned; no path from the browser is used.
- Never overwrites: a second file of the same name becomes "Name (2)". The same content (same size, then SHA-256) is reported as already there and not kept twice.
- Limits: `UPLOAD_MAX_MB` (2048 by default), and refused if it would leave less than 1 GB free.
- Library record: `addedAt` and `source.from: 'upload'`. **Not** `uploadedAt`: that already means the day a site published the item.
- Progress per file, cancel, and a summary. Uploads go on while visiting other tabs; leaving the page asks first. Needs `XMLHttpRequest`, as `fetch` reports no upload progress.
- Two traps: Node ends any request after 5 minutes (`requestTimeout`), so raise that for slow lines while keeping `headersTimeout`; and a tunnel or proxy can have its own size limit (Cloudflare: 100 MB on the free plan), so error 413 needs a clear message.
- History: see below. Help gets an "Add your own files" part: how to upload, which types, the size limit, and what the messages mean.
- Later, not now: uploads that resume, folders, `.lrc` files.

**History, for uploads and downloads (#162, then #164)**

- The History tab belongs to the app. The app supplies the uploads, the plugin supplies the links. One list, newest first, pinned links on top as now.
- An upload row: file name, size, when, and how it ended: added, added as "Name (2)", already in the library, cancelled, or failed with the reason. Pressing an added one opens it in the Library; a file deleted since then says so. A failed upload cannot be run again from here, since the browser does not keep the file: the row says to choose it again.
- Files uploaded together are one row that opens to its files, so an album does not push everything else out.
- Filters: All, Uploads, Downloads, Failed. Uploads and Downloads show only when both kinds can occur, so without the plugin it is All and Failed.
- Stored apart, in `/data/uploads.json` (the last 200 files), not in `history.json`, whose rows are links with commands. Without the plugin the links are hidden, not deleted.
- "Clear history" says what it clears and follows the filter. It never deletes files from the library.
- "Keep history" in the Download menu goes on covering links only. Uploads get their own switch, "Keep upload history", in the Housecast menu, on by default. It is in the container only: nothing can be uploaded without one.

**#163 Server part**

- A plugin is a folder with an id, a name, its routes, its part of `/api/health`, and `close`. It gets the app's services passed in (config, library records, files, process priority) and imports nothing else from `server/`.
- Routes keep their addresses (`/api/jobs`, `/api/history`, `/api/linkinfo`, `/api/cookies`, `/api/thumb`); without the plugin they answer 404. Data files stay where they are in `/data`, so nothing is converted and reinstalling brings everything back.
- `/api/health` lists the plugins, and `ytDlp` and `cookiesFile` move under the plugin's entry.
- Ties to cut: `server/live.ts` starts a download when a listener's request is approved, so the app asks for "something that can fetch a request". `server/library.ts` waits for running jobs and asks the history whether links may be kept. `drawThumb` in `server/thumbs.ts` is also used by the radio, so it stays in the app.
- Without the plugin, listeners are not offered requests, and the host does not see that switch. Waiting ones can still be declined.
- A lint rule forbids the app to import from `plugins/`, except in the one file that lists them.

**#164 Page part and Settings**

- The plugin lists its main tab, its history rows, its help page and its settings page; `App.tsx` and `Header.tsx` build the tabs from that instead of naming them.
- Settings opens as a list, like Settings on a phone: **Housecast** (Appearance, Keep upload history, Back up and move), then **Plugins** with one row each. A row opens that menu; from tablet width the list stays beside it.
- The **Download** menu has the groups Downloads and Sign-in exactly as they are now, Keep history included.
- **Help works the same way**, with the same list component: **Housecast**, then **Plugins** with one row each.
  - Housecast: How Housecast works (new text: today's covers only downloading), Add your own files, Party, and When something goes wrong with upload and radio questions.
  - Download: Run here and Copy to my terminal (today's How Housecast works), Download step by step, Set up your computer (or Your own terminal), Send pages here, and today's two questions under When something goes wrong, which are both about downloading.
  - The app's help and the line under the title do not name yt-dlp; the plugin's help does. "Setup Required" in the header comes from the plugin and opens its help page directly.
- With no plugin there is no list to choose from: Settings and Help open straight on the Housecast page, with a Plugins row that says how to add one (#165).
- Reset works per menu. One settings file still holds everything, and old files can still be imported.
- Saved settings: a new format with an `app` part and one part per plugin, under a new key. The old key is read once and left alone, so going back a version loses nothing. Settings of a plugin that is not installed are kept, also on export.

**#165 Installing it**

Decided 2026-12-23 by the owner: a setting and a rebuild for now, no Install button. To look at again if Housecast is sold as a ready-made image; the button would then turn on a separate download container, so that the app itself still never runs code it fetched.

- `PLUGINS=download` in `.env`, then `docker compose up --build -d`. The image build then includes the plugin's page and server parts and fetches yt-dlp and deno. Removing the word removes them; data and settings stay.
- Settings, Plugins shows what is installed, and for the download plugin when it is not, this line to add.
- The owner's `.env` gets the line in the same step, before the next rebuild, or Download would vanish from the running copy. The default for new installs is without.
- CI builds and tests both ways, and checks that the image without the plugin has neither yt-dlp nor deno.
- Update README, [ARCHITECTURE.md](ARCHITECTURE.md) and [POSITIONING.md](POSITIONING.md). It keeps the yt-dlp part separable from a paid app, which is a question for #118, not an answer to it.

**Considered and not chosen**

| Option | Why not |
|---|---|
| An Install button that fetches the plugin into the running app | The app would download and run code with full access to the library. The container is read-only, and the rule that the server never fetches a program while it runs ([ARCHITECTURE.md](ARCHITECTURE.md#where-yt-dlp-and-ffmpeg-come-from)) would fall. |
| The plugin as its own container | Best separation, but its page would need to be loaded from there and it needs an API between the two. Look again if Housecast is ever sold as a ready-made image, which customers cannot rebuild. The contract in #163 is the first step either way. |
| Only a switch that hides downloading | Not a plugin: yt-dlp would still be in every copy. |
| Plugins by others | A public contract has to stay stable, and a plugin can do anything the app can. Only the project's own for now. |

**Checks:** all existing tests pass with the plugin, and the app's own without it. Uploads: too large, wrong type with a media name, cut off midway, a full disk, the same file twice, names in other scripts, during a live show (`scripts/check-stream.mjs`), and from a real iPhone. History with uploads only, downloads only and both, an upload of 100 files, and after the plugin is removed and put back. Settings from an older version and an older settings file. Screens at 320, 390, 768 and 1100 px, with three main tabs and with two.

## P2: library records

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 146 | ✅ Keep a record of each file: dates and where it came from | M | - | Done 2026-12-22: `DATA_DIR/library.json`, written by the server when a download ends, a file is deleted or its tags are saved, and compared with the folder at the start and after each run. Holds upload, release, download, first seen and edit dates, link, site, id, channel and playlist. Follows renamed, deleted and restored files; files from before are marked, with their date tag and link. With "Keep history" off only dates are kept. Read it with `GET /api/library`; nothing in the app uses it yet. Open: a way to remove the recorded links. Details in [ARCHITECTURE.md](ARCHITECTURE.md#library-records). |

## P2: listener analytics

Planned 2026-12-25: what the host, the listener and the creator each need to know, where each part is kept, the design, traps and decisions are in [ANALYTICS.md](ANALYTICS.md). Order: #188 and #189 first (what is not recorded is lost), with the GitHub half of #195; then #190 and #191; the rest after real use. #86 and #118 stay ahead of #190 and later.

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 188 | Record each show and its tracks | M | sonnet | One JSON file per show in `DATA_DIR/shows/`: when, which tracks, how long each was heard and why it ended. A resumed show goes on in its file. Never in the way of the music. |
| 189 | Record the audience of a show | L | opus | Needs #188. Listeners who stayed, joined and left per track, with reconnects joined; people turned away at 25. No names, keys or addresses, and no link between two shows. Includes "What the host sees" and the switch to be left out on the listener page: do not ship one without the other. |
| 190 | Past shows and the show report | L | sonnet | Needs #188 and #189. A card on the Party tab: audience curve with the tracks under it, numbers per track, trouble; delete and CSV. |
| 191 | On air: audience over the last hour, and people turned away | S | sonnet | Needs #189. Today the host is never told that the stream was full. |
| 192 | Playback quality as listeners have it | M | sonnet | Needs #189. The page sends sums once a minute: time to first sound, stops, drops in quality. |
| 193 | Listener page: "Your listening" | M | sonnet | Songs heard, own likes and total time, kept on the listener's device only; export and delete. |
| 194 | Across shows: best times, returning listeners, tracks | M | sonnet | Needs #190 and about 10 recorded shows. |
| 195 | Creator: weekly GitHub numbers, and "Copy a report" | M | sonnet | GitHub keeps clone numbers for 14 days and the log in [MARKET.md](MARKET.md) has no rows, so record them weekly now. Clones may include CI's own checkouts: say so beside the numbers. The report is text the host reads and pastes into an issue; the app sends nothing. Needs #188 for the report. |
| 196 | Creator: decide on an opt-in weekly ping | S | opus | Needs #86, #89 and #118. The only way to count active installs, and the end of "no telemetry" as it reads now. Recommended: not now. |

## P3: transcribing lyrics

Planned 2026-12-25 after a test on ten library tracks: words and times for songs that Find lyrics does not know, made on the owner's own computer. Test results, design, traps and decisions are in [TRANSCRIPTION.md](TRANSCRIPTION.md). Order: #202 first (changed by the owner 2026-12-25), then #197 to #199, which together are the feature; the rest after some use.

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 202 | Time words that are already known | M | opus | First. For tracks with lyrics in the tags but no times, or an `.lrc` made for another version. Demucs and WhisperX in one program with pinned versions, tested against the `.lrc` files; its button comes with #199. |
| 197 | Transcriber: words and times from a song | L | opus | Needs #202: adds Whisper to its program. Split long lines, drop made-up ones, spot instrumentals. Measure time per song and GPU memory. No worse than the test: 12% of words, 0.12 s. |
| 198 | Transcriber container, and the app's side | L | sonnet | Needs #197. Off by default (Compose profile), no internet, no access to the library. `/api/transcribe` with progress, cancel and a kept draft. Must not disturb a show. |
| 199 | Transcribe and Time these lyrics buttons, and a card to correct and save | M | sonnet | Needs #198. Beside Find lyrics in Details, only when set up. Nothing is saved before the host has read it. |
| 200 | Transcribe languages other than English | M | sonnet | Needs #197. Only English was tested; WhisperX needs a model for each language. |
| 201 | Replace an `.lrc` that is already there | S | sonnet | Today saving is refused (409), also for Find lyrics. Ask first, and move the old file to the trash. |
| 203 | Transcribe many tracks at once | M | sonnet | Needs #199 and some use of it. Review before saving, as with Look up tags for many tracks (#187). |

## Library view

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 204 | ✅ Hide .lrc files in the library | S | sonnet | Done 2026-12-25: a switch in Settings, Library (container only), off by default, saved as `hideLrc` with the app's settings. The list, its count and its search leave the files out; the files are not touched and lyrics still load from them. |
| 205 | ✅ Change cover: find artwork online | M | — | Done 2026-12-25: asked for by the owner. **Change cover** offers a picture from the device or a search of Apple, Deezer and the Cover Art Archive; the pick is saved only after **Use this cover**. **Remove cover** takes the artwork out, after asking. Pictures go through the server ([ARCHITECTURE.md](ARCHITECTURE.md)). Apple's and Deezer's artwork is licensed, which #118 has to cover. |

## P2: subscriptions

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 117 | Subscriptions: check a channel or playlist on a schedule and download new items | L | opus | Added 2026-12-19 after the competitor research ([MARKET.md](MARKET.md)): MeTube (2026), Pinchflat, Youtarr and Tube Archivist all watch channels; Housecast only downloads links you paste. Open design questions first: scope (playlists and channels, audio only?), schedule and rate limits (be gentle, avoid bot checks), where new files land and how they reach the library, and a stop switch. Check [POSITIONING.md](POSITIONING.md): it must stay a self-hosted convenience for the owner's own container, with the responsible-use notice shown where a subscription is created, no hosted service and no bundled yt-dlp image. Switch to sonnet for the build once the design is written. |

## P1: legal risks

From the competitor legal research in [MARKET.md](MARKET.md#legal-landscape-and-how-rivals-handle-it-2026-12-19). Not legal advice; the point is to get advice before launch.

| # | Item | Size | Model | Notes |
|---|------|------|-------|-------|
| 147 | ✅ Change the license to a more restrictive one | S | — | Done 2026-12-22: all rights reserved, decided by the owner because Housecast will be a commercial project, developed in public until launch. `LICENSE`, `package.json` (`UNLICENSED`), README, footer, CONTRIBUTING.md (no code contributions for now) and [POSITIONING.md](POSITIONING.md#commercial-plan). Versions already published under MIT stay MIT. The wording has not been checked by a lawyer (#118). Open: whether to make the repository private, since GitHub's terms let anyone fork a public one. |
| 118 | Get legal advice before going public (#86) | S | opus | Added 2026-12-19. Questions to take to a lawyer: yt-dlp and the US ban on breaking digital locks (the 2020 youtube-dl claim, Yout v. RIAA, Cordova v. Huneault Feb 2026); the EU watch-list request naming yt-dlp's maintainers (IFPI, Sept 2026; decision due Q2 2027); whether a self-hosted container is a service; who is liable for the radio. Do it before #86, and feed the answer into #87 and #89. Added 2026-12-22: check the wording of the new `LICENSE`, terms of use for customers, and whether a paid product may include the yt-dlp part (#89, #147). Added 2026-12-25: whether the cover search (#205) may offer Apple's and Deezer's artwork in a paid product, under their API terms. Added 2026-12-25: what a host must tell listeners in the EU when shows are recorded, and which fields a licence report needs ([ANALYTICS.md](ANALYTICS.md)). |
| 119 | ✅ Check how the container gets yt-dlp and ffmpeg | S | opus | Done 2026-12-20: nothing the project distributes contains either one (git history, releases, CI artifacts, public packages). The owner's own image build fetches both. CI tokens are now read-only, `tests/distribution.test.ts` guards the rule, and the README no longer suggests a ready-made image. Details in [ARCHITECTURE.md](ARCHITECTURE.md#where-yt-dlp-and-ffmpeg-come-from). |
| 120 | ✅ Radio: tell the host that licensing is theirs | S | sonnet | Done 2026-12-20: a notice in the Live stream card on the Party tab, where a show is started or planned, and matching text in the README and [POSITIONING.md](POSITIONING.md#live-stream-of-your-own-playlists). The wording still has to be checked by a lawyer under #118. |
| 121 | Watch the legal calendar | S | haiku | Added 2026-12-19. Check about every quarter and note changes in MARKET.md: the EU watch-list decision (due Q2 2027), the Yout v. RIAA appeal, and any DMCA claim against yt-dlp or its forks. A change to any of them can reopen #87 and #89. |
| 135 | ✅ Refresh cookies.txt from Firefox on the host | S | sonnet | Done 2026-12-21: `scripts/refresh-cookies.ps1` has yt-dlp read Firefox's cookies on the PC and writes only YouTube and Google ones (`-Domain` changes that) to `cookies/cookies.txt`; `schedule-refresh-cookies.ps1` runs it every 6 hours. The container cannot read the profile itself. Tested against a temp file, not the real one. |
| 136 | ✅ Settings: show what the cookie file says | S | sonnet | Done 2026-12-21: Settings > Sign-in > "Cookie file the container uses" (container with a cookies file only) loads `GET /api/cookies` when opened: when the file was written (amber after 12 hours), count of cookies and sites, and a table of site, name, value cut to 3 characters with its length, and expiry (expired ones flagged). Whole values are never sent. |
| 170 | ✅ A button to refresh the cookies from the app | M | - | Done 2026-12-23: asked for after a download failed on cookies YouTube had rotated 68 minutes after their export. "Refresh cookies" on Download, History (after a sign-in failure) and Settings; a helper on the PC does the work ("Cookies from Firefox on the host" in [ARCHITECTURE.md](ARCHITECTURE.md)). The helper needs `scripts/schedule-refresh-cookies.ps1` run once. |
| 138 | ✅ Listener page: follow timed lyrics | S | sonnet | Done 2026-12-21: the host's player followed the `.lrc` beside a track, but the listener page only showed the lyrics tag as plain text. The stream now reads the `.lrc` when a track starts (`timedLines`), says `synced` in `.json`, serves `<token>.synced`, and the page lights the current line from the server's elapsed time and keeps it in view. Not tried: a real listener on a phone with a real `.lrc`. |
