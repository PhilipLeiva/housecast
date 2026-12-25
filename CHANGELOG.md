# Changelog

All notable changes are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Added
- **Change cover** can search for artwork online (Apple, Deezer and the Cover Art Archive), as well as take a picture from your device.
- **Remove cover**, under **Change cover**, takes the artwork out of an audio file, after asking.
- Settings, Library: **Hide .lrc files** leaves lyric files out of the Library list. Off unless you turn it on; the files stay, and lyrics still show while a song plays.
- Library: look up tags for many tracks at once, with the **Tags** button beside **Add files**. It runs over the files the list shows, then lists what each match would fill in; you untick what you do not want and save.
- **Look up tags** also asks Deezer (no account or key), which fills genre, track and disc number, BPM and label.
- A track tagged with several artists is found more often, and is no longer flagged "Different artist" when a match names one of them.

### Changed
- The notice about downloading only what you have the right to is reworded and now at the foot of the Download tab. The other pages keep only the no-warranty line.
- On a phone, tapping a field no longer zooms the page on an iPhone: field text is 16px on touch screens.
- Listen page: swiping between Player, Playlist and Chat on a phone now takes a clear sideways swipe, and letting go always ends on a screen.
- **Before you update:** downloading is now a plugin that is left out unless you ask for it. To keep the Download tab, put `PLUGINS=download` in `.env` next to `compose.yaml`, then run `docker compose up --build -d`. Without it the image has neither `yt-dlp` nor `deno`. Your files, history and settings stay either way, and Settings shows the line to add.
- Settings and Help open as a list: Housecast, and Download under Plugins. On a phone a row opens its page; on wider screens the list stays beside it. Each menu has its own reset. Help has a new page about Housecast itself, with questions about uploads and the radio.
- Settings are stored in a new form. Yours are taken over by themselves, and settings files you exported before can still be imported.
- The normal-size player has the app's own round buttons instead of the browser's gray bar and worded pills, the position in the track as a ring around play (drag or tap it to seek), a large cover beside them, and takes much less of a phone screen. On a computer it and the full window have a volume slider, which is remembered. Video keeps the browser's controls on the picture.
- One look for the same things on every tab: icon buttons, folded rows, titles, cards, cover squares, and the colors of warnings, errors and successes. Keyboard focus shows on every button.
- On the Download tab, **Check link** is now **Show title and length** and **Preview** is **Play preview**, each with a line saying what it does. Keyboard focus stays with them, and screen readers hear the result.
- What the link check finds is shown as a card: the picture the container kept (with history on), the title, the uploader, and the length or item count.
- The queue, lyrics and details of the player fill the whole screen, instead of a panel over part of it.
- The minimized player also has shuffle, repeat, details and queue buttons; the queue and details open over it. On a phone its buttons sit in a row under the title.
- The player has the colors of its cover, or of the open tab when there is no cover, instead of a dark blue background.

### Added
- New mp3 downloads have their comment where Apple's apps read it.
- Saving an mp3 now stores the comment and lyrics where Apple's apps read them, and no longer cuts a full date to the year.
- More tags in **Details**: disc, BPM, label, copyright, description, grouping, compilation, sort names, and work and movement. Only what the file type can keep is offered. Track and disc are a number of a total.
- **Refresh cookies** button on the Download and History tabs and in Settings: your PC writes `cookies.txt` anew from Firefox, without a terminal. Run `scripts/schedule-refresh-cookies.ps1` once to turn it on. A download that fails because the cookies expired now says so.
- **Add to Home Screen** on a phone now opens Housecast as an app of its own, without the browser's bars, under the house icon. The live radio's listener page does the same, and no longer shows a letter for its icon.
- **Search** in the Library, in an open playlist, in the player's queue and in Choose track, by file name, artist or title, and in History by title or link. A searched playlist plays what it shows.
- Choose track: the list shows whole tracks only. It comes to rest on a track, and one that the edge would cut blurs away instead.
- **Upload** your own sound and video files on the Library tab, with **Add files** or by dropping them on the list: progress, cancel, and a history on the History tab, where uploads and downloads can be filtered. A file you already have is not added twice and nothing is overwritten. Up to 2 GB a file (`UPLOAD_MAX_MB`). Needs the container.
- **Library** tab: the files in the container have a place of their own, beside Party and Download. It lists the newest 5,000 files (was 500, in no useful order) and says when there are more. After a download, **Show in Library** opens it with the new files on top. Without the container, this is where you open files from your computer and keep playlists.
- Live stream: **Crossfade** on the Party tab blends the end of each track into the next, over 3, 6 or 9 seconds. Off by default, and then nothing changes. With it on, Skip and Choose track fade out in about a second. Tracks shorter than two fades are played whole.
- Library: each file shows its artist and title from its tags, or its name when it has no title. Hovering shows the file name. No file is renamed.
- Playlists: **Add tracks** in an open playlist lists the files that are not in it yet, with a search, and adds all you tick at once.
- Party tab: **Choose track** plays any track of the playlist on air at once, and the show goes on from there. Approved requests still play next. Listeners can't do this.
- **History** tab: the links you copied or ran, how each run ended and why it failed. "Failed" shows the links still to download, with Run here and Use again; they stay until they download or you remove them.
- Playlists: **Show covers** gives each file of an open playlist its cover, title and artist, and marks the one in the player. The choice is remembered. The player's queue now shows titles and artists from the tags too. Needs the container.
- Party tab: drag a file in an open playlist to reorder it, with a mouse or a finger. The arrow buttons stay.
- Download tab: a link you already have is skipped before anything is downloaded, matched by the video's id, so another form of the same link counts too. The page names the file and can download it again, replacing it. In a playlist only the items you have are skipped. Audio and video count separately, and a deleted or trashed file does not count.
- The container now keeps a record of each file: when it was uploaded, released, downloaded and edited, and the link, site and channel it came from. Nothing shows it yet; it is there for features to come, such as sorting by date. With "Keep history" off, only the dates are recorded.
- Live stream: changes to a playlist reach the show that is playing it at once. Reorder, add or remove tracks and the show and "Up next" follow; the track that is playing is never cut, and approved requests still play next. The playlist on air is marked, with a line about this when you open it, and Help has the details.
- Listener page: tap a track on the Playlist screen for its cover, album, year, where it is in the show and who asked for it, with Like and Dislike. A listener sees the totals only after choosing, and their own thumb then shows in the row. The host gets one line per track in the chat on the Party tab, and can turn this off under Listener page. Totals are kept in `DATA_DIR/ratings.json` without names.
- Settings > Sign-in > Cookie file the container uses: shows when `cookies.txt` was written, how many cookies and sites it has, and each cookie's name, expiry and first characters of its value (never the whole value), so you can check a refresh yourself.
- `scripts/refresh-cookies.ps1` writes `cookies/cookies.txt` from the cookies of Firefox on your PC (YouTube and Google only by default), and `scripts/schedule-refresh-cookies.ps1` runs it every few hours.

### Changed
- The app opens faster over slow lines: the page is sent packed (about 130 KB instead of 440 KB) and its files are kept by the browser until the next update. It also carries a content policy that limits what it can load.
- Every tab has its own colors: open Help and the page fades to green, History to amber, Settings to sky, Download to blue and Party to pink, each with a second color in the corner of the background and on every other group title. While a show is on, the Party tab still follows the cover. The Dark theme shows the same colors dimmed.
- Party tab: while a show is on, the whole page takes its colors from the cover, fading from track to track, like the page your listeners have. The live card is that player too: a large cover, the title and artist, and Skip as the round button with the time as a ring around it, beside a list of what is up next with covers. Stop stream moved to the top corner, away from Skip. Choose track opens in place of Up next and shows covers, titles and artists. The chat has the listeners' bubbles, with yours at the right, and stays at the newest message.
- Party tab: the listen link is now "Invite listeners": the link with Copy link beside it, Share where your browser offers it, and Open listener page (was Open player). The audio link for radio apps and New link are under Link options, each with what it does. New link asks first and says how many people it cuts off.
- The Notes tab is gone; History takes its place. The links written in Notes are moved into History, and the notes file is kept in the data folder. History is no longer under the Download tab. A link that keeps failing is no longer added to a notepad: every failed run shows in History.
- License: all rights reserved instead of MIT. Release 0.2.0 and other versions published under MIT stay under it.
- Download tab: when a link's file is already in your downloads, the page says "Already downloaded" instead of "Done. Saved to", and **Show in Library** puts the file at the top of the list.
- The target operating system, Windows terminal and the yt-dlp, FFmpeg and output paths moved from Settings to the Download tab, next to the command, so they show only when you copy the command to your own terminal. The paths are folded under "Locations", which also says where files are saved.
- Download tab: a new look for "Copy to my terminal". Pick your computer and terminal with one click, read the command in plain type, and copy it with one large button; a line under it says which app to open and which keys paste there.
- Download tab: the rest of the page in the same calm style. Video or Audio is one switch; Add metadata, Embed thumbnail and the other options are folded into one Options row that says what is on. Run here or Copy to my terminal is one switch with one line under it. Run here has one large Start download button, progress and the result in one place, and the log and past runs folded away; your downloaded files follow as their own list.
- Party tab: a new look in the same style. When nothing is on, the live card says "Off air" and starts a show from a playlist picker and one Go live button; while live it shows the song large with Skip and Stop. The listen link and the licence note sit at the foot of that card. Listeners is one card: who is there, the listener page settings folded into one row of switches, then requests and chat.
- Settings tab: grouped lists like a phone's settings: Appearance (the theme is one switch), Downloads (file names, with presets and parts to add as buttons, and Keep history), Sign-in (your browser login, with the error fixes folded away), and Back up and move. The long note about the container is one line, and Reset to defaults sits on its own at the bottom.
- Help tab: the same grouped style, in plain words for today's pages. How Housecast works (Run here or Copy to my terminal), the download steps, setting up your computer with a copy button for each install command, sending pages here from your browser, Party, and answers to common problems that open when you tap the question. Without a container the setup comes first; with one it is marked optional and comes after the steps.
- Header: a larger title and the same card look as the pages. Each of Help, History and Settings lights up in its own vivid color when you point at it and is filled with it while open, with the same words open or closed so the tabs never change width; Download and Party turn blue and pink. No glows or shadows around them, so the edges stay sharp. Group headings are colorful again: they take turns through sky, violet, emerald, amber and pink down each page, and the Downloads and Playlists headings take their tab's color.
- Notes tab: the same grouped style. Your notes fill one card, with whether they are saved at its foot; the links found in them follow as a list, each with its state and larger Use and Run here buttons.

### Fixed
- Backups no longer include the copies that "Play anyway" makes, which could add up to 3 GB.
- The radio uses far fewer threads, and small cover pictures are made faster on a busy computer.
- The sign-in cookie is only sent over https when you open Housecast over https.
- Radio apps such as VLC show the song title from the start of a show; before, it could be missing until the next track.
- A file that cannot be read while it is sent no longer stops the server, and a live show with it.
- After an update, a tab that was still open gets a clear error for an old file instead of a page in its place.
- No more white or gray strip behind the status bar on an iPhone, on the listener page and in the app: it takes the page's color.
- Library on a phone: file names were squeezed into a few letters a line beside the buttons. The buttons now sit under the name when there is no room.
- Player: removing or moving a track near the top of a long queue froze the page (12 seconds at 500 tracks, longer with more). It is instant now, also with thousands of tracks.
- Visiting another tab while a download runs no longer loses it: back on the Download tab the progress, the log and the final status are still there.
- Timed lyrics now follow the music on the listener page. It only showed the lyrics tag as plain text; it now reads the `.lrc` file beside the track like the host's player, lights the line being sung, and keeps it in view (scroll it yourself and it waits 5 seconds).
- A YouTube Music link downloaded as Video with the thumbnail no longer ends up as an `.mkv`: Run here and the copied command prefer MP4 video and M4A audio at the same resolution, which keep the cover and play everywhere. A Video download of a YouTube Music link offers "Switch to Audio".
- Run here's progress says what it is doing: looking up the link, waiting between requests, part 1 of 2 and 2 of 2 (video and audio) on one bar, joining them, writing metadata and adding the cover. It used to fill twice and then sit at 100% with no word.
- Opening the Party tab no longer makes the screen jump. It used to go blank for a moment, shift sideways as the scrollbar came and went, and then build up piece by piece. Now it shows one placeholder until everything has arrived, and once opened it stays ready, so switching back to it is instant.
- Copy Command works when the app is opened over plain http on your home network, where browsers offer no clipboard. If copying is refused, the command is left selected so you can copy it yourself.

### Added
- Settings > Sign-in: a Browser identity (user agent) field, for cookies that only work as the browser that exported them (yt-dlp's FAQ on passing cookies advises this). Paste a user agent, or press "Use this browser's". It goes into the copied command and Run here as `--user-agent`, and into the link check. Empty by default (yt-dlp's own).
- Party tab: a notice where you start or plan a broadcast. Music licences are up to you as the broadcaster, and the listen link is for people you invite. The README says more.

### Removed
- The AI Metadata tab, its batch mode and the Gemini API key setting. **Look up tags** and **Find lyrics** in the player's Details panel do the job without a key and save straight to the file. A key saved in the browser by an earlier version is deleted the next time the app opens.

## [0.2.0] - 2026-12-20

The first tagged release. The app is now called Housecast: a self-hosted music library and private radio with a yt-dlp command builder.

### Changed
- Listener page: it fits the screen without scrolling. Swipe, or use the tabs at the bottom, to go between Player, Playlist (up next, recently played, requests) and Chat (chat, nickname, reactions); the play button stays in view on all three. A dot on the Chat tab marks new messages.
- Listener page: a new look for the Playlist screen. The song on now stands at the top, up next and recently played show cover, title and artist, and long titles get a second line.
- Listener page: a new look for the Chat screen. Messages are bubbles, grouped by person, with yours at the right and the host's marked; who is here and your name share one line; a button tells you of new messages while you read further up.
- Listener page: a new volume bar, without a knob, that grows while you use it. The speaker button mutes and brings the sound back, the level is kept for your next visit, and the middle of the bar now sounds about half as loud. It is hidden on iPhone and iPad, where only the buttons of the device can change the volume.
- Listener page: the progress of the song is a ring around the play button, with the times on either side. The button is smaller on the Playlist and Chat screens, which leaves more room for the lists.
- Listener page: the Player screen shows the song title large with the artist under it, in the same type as the Playlist screen, then album and date. The title is shown once, and the moving bars are gone.
- Download page: with a container you now choose how to download, Run here or Copy to my terminal, and only the chosen one is shown (the command box or the run panel). The choice is remembered in the browser; Run here is the default. Without a container the page still just shows the command.
- The server code is split into one module per feature (`server/app.ts` went from 1,380 to about 250 lines: server, sign-in and the route table). No change in behaviour.
- New icon, a house on dark purple, for the app and now also the live radio page.

### Fixed
- The star of a pinned History entry is now yellow, and the tick after adding a file to a playlist is green; both stayed grey.
- A long folder path no longer makes the page wider than a phone screen.
- Live stream: at Low, a restart of Icecast could stop the music with a decoding error.
- Live stream: pressing Skip a few times quickly no longer ends the show.
- Live stream: it no longer ends when Icecast or the encoder fails for a moment. It starts again by itself and listeners stay connected, usually without hearing it. A file that hangs is skipped instead of leaving listeners cut off.
- Listener page: waiting listeners hear the music about a second after the host goes live (it took up to 6), the title changes at once, and the page reconnects by itself after a change of network, a failed status check or a silent stop.
- Downloads and conversions run at a lower priority, so they do not disturb the live stream.
- Live stream: music was sent slightly slower than it plays (about 6% on Docker Desktop, plus a moment per track), so every listener's player ran dry after a minute or so. It now keeps to the clock, and listeners have 8 seconds in hand instead of 4. A skip is heard that much later.
- Listener page: High starts in under a second instead of almost five; the automatic reconnect after the music stops can no longer be cancelled by accident; listeners stay on when the host starts another playlist; the title changes when the song is heard; "Forget my nickname" now really forgets the nickname.
- Listener page: tapping a reaction twice quickly no longer zooms the page on iPhone (`touch-action: manipulation`; pinch zoom still works).
- YouTube "This content isn't available, try again later" (rate limit) on big batches: container downloads now wait 5-10 seconds between videos and 1 second between requests, set in `yt-dlp.conf`.
- Runs that use cookies.txt no longer end in a Python traceback ("Read-only file system"): each run uses a temporary copy of the file.

### Added
- Download tab: "Preview" plays a YouTube, Vimeo or SoundCloud link in the site's own player before you download it. Off by default: it says what the site will learn and asks first, for each site, and forgets the answer when the page is reloaded.
- History: a small picture beside each checked link. The container fetches it once and keeps its own copy, so your browser never contacts the site; it is deleted with the entry.
- Notes: each link shows whether it has downloaded, with every attempt, how it ended and why it failed.
- Notes: a "Run here" button on each link downloads it in the container, without going to the Download tab first.
- Live stream: Medium and Low sound much better (Opus, and Low is now stereo) in browsers that play it. Others, iPhones among them, get MP3 as before. Rebuild both containers (`docker compose up --build -d`).
- Live stream: after a restart, crash or rebuild of the app the show goes on by itself with the same song, if it was away for less than 10 minutes. Stop the stream first to stay off air.
- Party tab: a health line for the live stream. It shows whether the stream is healthy, running low or reconnecting, who listens on a lower quality, and the last problems.
- A link that fails to download three times is saved in Notes to try again later.
- Party tab: "Open player" opens the listener page in a new tab, and both copy buttons now confirm on the button itself, or say that nothing was copied.
- Listener page: settings shows which quality and format (Opus or MP3) is playing.
- Listener page: sound quality. High (128k), Medium (64k), Low (32k, mono) or Automatic, which goes lower on a slow connection and back up when there is room. Rebuild both containers (`docker compose up --build -d`).
- "Find lyrics" in the player's Details panel searches LRCLIB by artist, title and track length. "Use lyrics" fills the lyrics box for review, and "Save timed (.lrc)" writes the timed version beside the track so the player follows along.
- Listener page: a settings button opens a panel with Keep screen on, Colours from the cover, Reduce motion and "Forget my nickname and settings". All kept on the listener's device.
- Container: delete a downloaded file from the file list. It is moved to a `.trash` folder (not erased) and leaves every playlist.
- Player: "Change cover" in Details puts a JPEG or PNG into an audio file's tags.
- Player: "Play anyway" converts a file the browser cannot play (such as .mkv) to MP4 in the container, with progress, then plays it with seeking.
- Lyrics in Arabic, Hebrew and other right-to-left languages are right-aligned line by line, in the player, in the Details box and in lyrics and tag lookup results (each card follows its title), and tag fields follow the direction of what is typed; lyrics with Windows line breaks no longer show stray gaps.
- Container: "Check link" shows the title, uploader and length (or item count) of a link before downloading.
- Saved history: pin links to keep them, see their titles, restore the options they were used with, remove entries; with the container it is shared across devices. New "Keep history" setting (Settings tab).
- Live stream: plan a start time. The listener page counts down and the stream starts by itself, also after a restart of the container.
- Listener page: the songs that were played (also after the show) and what is up next. The host can hide up next.
- Listener page: emoji reactions that float up on everyone's screen.
- Lyrics next to a track: a same-named `.lrc` file (or captions for audio) shows in the Lyrics tab with the current line highlighted; click a line to jump there, or save the words into the file.
- Lyrics saved by iTunes and other taggers with a language code are now shown, and editing them replaces them rather than adding a duplicate.
- Listener page: the background, soft text and play button take the colours of the cover art of the track on now, and fade from one track's colours to the next.
- Listener page: choose a nickname, see who is here, chat with everyone, and request a song by title or link (also while waiting for the stream to start).
- Party tab: see who has the listen page open, chat as Host, remove messages, and approve or decline song requests; an approved song is downloaded into the playlist and plays next. Chat and requests can each be turned off.
- Listener page: a generic link preview ("Live Radio") for group chats, with no track details.
- Listener page: play and pause from the phone's lock screen, picks the stream back up when you return to the page, and an optional "Keep screen on" while listening.
- Listener page: shows artist, album and release date, and a Lyrics button when the track has lyrics.
- Help page: "Send pages here from your browser" offers a draggable bookmark (any desktop browser) beside the Firefox extension, with the pros and cons of each and a copy button for the bookmark code.
### Changed
- The app is now called **Housecast** (it was Download Commander). Saved settings, history, notes, playlists and sign-ins carry over. The Docker image is now `housecast`; the checkout folder should keep its name, because Compose names the data volume after it.
- The Firefox extension is now "Send to Housecast" (1.0.1). The install button looks for `public/send-to-housecast.xpi`, so it stays hidden until a newly signed file is there.
- Live stream: the track title comes from the file's title tag (the file name when there is none); players that show stream info get "Artist - Title".
- Run panel: when a download fails with "Video unavailable" or a sign-in error, it suggests using a signed-in `cookies.txt`.

### Added
- Listener page: join while the stream is off and it starts by itself when you go live; it reconnects after a dropped connection; shows elapsed and remaining time of the track.
- Live stream: tracks are loudness-matched so volume does not jump between them.
- Lyrics: a multi-line text box in the player's Details panel writes lyrics into the file's tags. Tracks that have lyrics get a Lyrics tab and button, and an opt-in checkbox opens them automatically.
- Listener page shows the cover art of the track on now, is titled "Live Radio", and passes the cover to the phone's lock screen.
- Container: broadcast a playlist as a live stream (Icecast) with a listen link to share; skip, stop, or replace the link.
- Playlists with your own names: create, rename and delete them, add, remove and reorder files, play one, and export or import M3U8.
- Container: after a download of several files, save them as a playlist in download order.
- Without the container: play audio and video files from your computer, with playlists kept in the browser.
- Live stream: the listen link now opens a page with a built-in player (play, volume, what is on, listener count). "Copy audio link" gives the plain stream for VLC.
- Two main tabs: Download for everything that fetches files, Party for playlists, live radio and the listen link.
- An "Install extension" button on the Help page in Firefox, shown once a signed copy is in `public/`.
- Send the current page or a link to the app: a Firefox extension (`extension/`) and a bookmarklet, both using the new `#url=` address that fills the URL box.
- Player controls no longer jump when the track changes, including between covers of different shapes, tracks without art and videos.
- Container: "Look up tags" in the player's Details panel finds album, genre, year and track number on Apple and MusicBrainz; you pick a match and save it.
- Notes: a notepad for links and anything else to keep, saved as you type (on the server with the container, otherwise in the browser). Links in it are listed with a button to put one back in the URL box.
- Container: `yt-dlp.conf` (mounted by `compose.yaml`) adds album artist and composer tags when the site states them and no longer writes the site's category as genre.
- Container: a run blocked by YouTube's intermittent "confirm you're not a bot" check is retried automatically (up to 3 tries).
- LICENSE, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, CHANGELOG, CI workflow, issue and PR templates.
- Developer docs: `docs/ARCHITECTURE.md` and `docs/BACKLOG.md`.

### Added
- Docker support: `Dockerfile` and `compose.yaml` with yt-dlp, ffmpeg and deno; a small Node server and a "Run here" panel that runs downloads in the container and streams the log, shows which host folder files are saved to, and lists finished files with download links. `DOWNLOADS_DIR` chooses the host folder.

- "More options" in the generator: video quality and container, playlist mode and items, subtitles (download and embed), SponsorBlock, speed limit, proxy and a download archive. Free-text values are validated; invalid ones are left out of the command and flagged. The container server accepts and validates the same options.
- "Recent" list of copied or run links, stored only in this browser.
- Export and import of settings as JSON (never includes the API key or current link).
- AI Metadata: paste what the site reports (`yt-dlp --dump-single-json`, or just the title) so the model cleans up real data instead of guessing from a link.

- Container: optional sign-in (`AUTH_TOKEN`), `cookies.txt` support, persistent job history (`data` volume) with a "Past runs" list, a progress bar, a confirmation before running a playlist, and a warning when yt-dlp is more than 90 days old. `npm run docker:update` and a weekly CI image check keep yt-dlp current.
- AI Metadata batch mode (up to 10 links).
- "Add to Apple Music after download" checkbox (macOS, audio).

### Added (container UX)
- The page now says whether it is connected to a container (header badge), explains the two ways to use a command (copy to your own terminal, or Run here), tags the Settings that only affect the copied command, and the Help page explains when nothing needs installing.

### Added (demo)
- `npm run build:demo`: a static demo build for hosting (relative paths, no env files read, no AI tab or file export), plus a `claude:search` description in `index.html`.

### Changed (positioning)
- Added a responsible-use notice (page footer and README) and `docs/POSITIONING.md`; wording is now neutral instead of YouTube/music-first (URL placeholder, cookies help text).
- Dropped the Tauri desktop app from the roadmap.

### Fixed
- Cancelling a container job now stops ffmpeg and other child processes too; compose runs an init process to reap them.

### Changed
- The container server is split into `server/app.ts` (testable) and `server/index.ts`, with integration tests against a fake yt-dlp.
- Strict TypeScript, ESLint and Prettier added and enforced in CI.
- The Dark Mode checkbox became a Theme setting (Match system, Vivid, Dark); old settings are migrated.
- Accessibility: labelled fields, keyboard-reachable tooltips and menus, higher text contrast, reduced-motion support.
- Page title, description, theme colour and favicon added; screenshot moved to `docs/`; package metadata filled in; removed the AI Studio `metadata.json`.
- `App.tsx` split into views, a header, a `Checkbox` and a settings hook/module; settings are validated on load and migrated from the old format.
- Paths are remembered per target OS/terminal instead of being overwritten when you switch.
- The Gemini API key is no longer written to the settings blob: it lives for the tab by default, or on the device if "Remember" is ticked.
- Strip URL Parameters now understands YouTube and drops only tracking parameters elsewhere.
- Linux and Git Bash selectable as targets; WSL/Git Bash commands use `/` in output paths.
- Errors and the reset confirmation are shown inline instead of `alert()`/`confirm()`.
- Removed the CDN import map and unused components; `.env.example` uses generic paths.
- Upgraded Vite to 8, @vitejs/plugin-react to 6, Tailwind and Vitest; grouped Dependabot updates; GitHub Actions bumped to v5.
- Generated `yt-dlp` and `ffmpeg` commands are now shell-quoted per terminal (POSIX, cmd, PowerShell); unsafe input is refused with a message. URLs are preceded by `--`.
- The AI Metadata request sends the key in a header and uses a configurable, current model (`gemini-2.5-flash` by default).
- Single `vite.config.ts` (the duplicate `.js` config was removed).

### Fixed
- README Deno install command had stray angle brackets.
- Page went blank when pasting a URL without a `.env.local` (undefined default paths); defaults now fall back to PATH and the current directory, and an error boundary shows errors instead of a blank page.
- Type errors; added `typecheck` and `test` scripts and run them in CI.

### Security
- The Gemini API key is no longer inlined into the bundle or read from `VITE_GEMINI_API_KEY`.

## [0.1.1]

- Initial public version: command generator, Windows/macOS targets, AI metadata assistant, help and settings views.
