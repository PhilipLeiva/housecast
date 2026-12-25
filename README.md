<div align="center">
  <br />
  <h1 align="center">Housecast 🚀</h1>
  <p align="center">
    Your own music library and private radio in one self-hosted container.
  </p>
  <br />
</div>
<p align="center">
  <img src="docs/screenshot.png" alt="Housecast Screenshot" width="700">
</p>

## 📋 Table of Contents

* [Why Housecast?](#why-housecast)
* [Key Features](#-key-features)
* [Responsible use](#️-responsible-use)
* [Roadmap](#️-roadmap)
* [Workflow](#️-workflow)
* [Run with Docker](#-run-with-docker)
* [Local Setup](#️-local-setup)
* [Contributing](#-contributing)
* [License](#license)

## ⚖️ Responsible use

Housecast writes a `yt-dlp` command for you to review and run in your own terminal or, if you choose, in a container you build and run on your own machine. This project does not download anything for you, and it does not host, store or distribute any media or any copy of `yt-dlp`. Use it only for content you have the right to download: your own uploads, public-domain or Creative Commons material, or material the law and the site's terms allow you to save. What you download and how you use it is your responsibility. This is an independent project, not affiliated with `yt-dlp`, YouTube or any other site, provided as is with no warranty (see [LICENSE](LICENSE)). Why the project is shaped this way, and what it will not become, is in [docs/POSITIONING.md](docs/POSITIONING.md).

## 🤔 Why Housecast?

**Housecast** started as a way to write `yt-dlp` commands without memorising its options, and has grown into a small home for your own audio: a library you can play, tag and put in playlists, and a private radio for friends.

* **Library:** play and search your files in the browser, edit tags and cover art, find lyrics, keep playlists and export them as M3U8.
* **Radio:** go live from a playlist and share a secret listen link. Listeners need no account and get chat, reactions, song requests (which you approve) and a choice of sound quality. It runs from your own machine and is for people you invite.
* **Downloads (a plugin you can add):** configure a download and get a safely quoted `yt-dlp` command to review and run, or run it in the Docker container. It is left out unless you [ask for it](#-run-with-docker).

Built with React and Vite, with a small Node server in the container. No accounts and no telemetry; the optional lookups (lyrics, tags) only run when you press their button.

## ✨ Key Features

**Library and player** (with the Docker container, or play files from your computer without it)

* **Add your own files:** upload from your computer or phone on the Library tab, with a button or drag and drop, progress and a history. Copies are not added twice and nothing is overwritten. Needs the container.
* **Play your files:** a player that keeps going while you move between tabs, with queue, shuffle, repeat, speed, lock-screen controls and a remembered position. Files the browser cannot play (such as `.mkv`) are converted in the container on request.
* **Tags, cover art and lyrics:** edit title, artist, album, disc, BPM, sort names and more (as far as the file type can keep them), change the cover (from your device, or artwork from Apple, Deezer and the Cover Art Archive), look up tags (Apple, Deezer, MusicBrainz) and lyrics (LRCLIB) and review them before saving, and keep timed lyrics as `.lrc` files that follow the song, including right-to-left languages. Saving never overwrites a file until the copy has been checked.
* **Playlists:** named playlists you can reorder, export and import as M3U8. Deleting a downloaded file moves it to a `.trash` folder instead of erasing it.

**Private radio**

* **Go live from a playlist:** share a secret listen link; nothing is listed publicly. Listeners need no account. The sound is level between tracks, they can blend into each other (crossfade), and you can plan a start time with a countdown.
* **For friends listening together:** nicknames, chat, emoji reactions, likes and dislikes for each track, what is playing, recently played and up next, lyrics, and cover-art colours. Listeners can suggest a song, but nothing downloads or plays until you approve it.
* **Works on a phone:** play and pause from the lock screen, automatic reconnect, and a choice of High, Medium, Low or Automatic sound quality that steps down on a slow connection.

**Downloads** (with the [download plugin](#-run-with-docker))

* **Intuitive command generation:** visually choose audio or video, quality, playlist handling, subtitles, SponsorBlock, speed limit, proxy and more to build a safely quoted `yt-dlp` command for **macOS**, **Windows (CMD, PowerShell, WSL)** or **Linux**, with output paths and filename templates.
* **Run here (container):** run the command inside the container with a live log, a progress bar, cancel, a playlist warning, retries and saved history. Check a link's title and length before downloading.
* **Troubleshooting:** reuse a signed-in `cookies.txt` for content your account can already see, and one-click toggles for `QuickJS` and remote component solvers.

**Around it**

* **Preview a link before downloading** (YouTube, Vimeo, SoundCloud) in the site's own player. Off until you say yes, because it loads that site's scripts and shows it your IP address.
* A **History** tab that shows what failed, to try again, **send pages here** from your browser (Firefox extension or a bookmark), **settings export and import**, **backups** from a button or a weekly script, and optional sign-in for the container.
* No accounts and no telemetry. See [Responsible use](#️-responsible-use).

## 🗺️ Roadmap

The working list is [docs/BACKLOG.md](docs/BACKLOG.md). What is next:

* **A public demo**, so people can try it and tell me what they need. Housecast has no telemetry, so stars, issues and discussions are the only way to learn what is wanted.
* **One-click Firefox extension install:** the button is built and appears once a Mozilla-signed copy of the extension is in `public/`.
* **Testing the radio on more devices:** in particular a phone switching between wifi and mobile data while listening, and the lowest sound quality for long sessions.

What it will not become, and why, is in [docs/POSITIONING.md](docs/POSITIONING.md):

* **Not a hosted download service.** It runs on your own machine, with a `yt-dlp` that your own Docker build fetches. No prebuilt image or installer contains `yt-dlp` or `ffmpeg`.
* **Not a media server or a public radio directory.** The radio is for people you invite, by a secret link.
* **Not a desktop app for now.** The Docker container covers running it locally.

## ⚙️ Workflow

Use any of the three on their own.

**1. Build a command** (any browser, nothing to install)

1. **Paste a link** into the main input field.
2. **Choose what you want:** Audio (a high-quality MP3) or Video, then **Add Metadata** and **Embed Thumbnail** for tags and cover art. **More options** has video quality and container, playlist handling, subtitles, SponsorBlock, speed limit, proxy and a download archive. The `yt-dlp` command updates as you go.
3. **Copy and run** the command in your own terminal.

**2. Download and play with the container** (see [Run with Docker](#-run-with-docker))

1. Add the download plugin, start it with `docker compose up --build` and open <http://localhost:8080>.
2. Paste a link and press **Show title and length** to check it is the right one, then **Run here**. The log streams in the page and the file lands in your `downloads` folder and on the **Library** tab.
3. On the **Library** tab, press play on a file to open the player. Edit its tags, cover art and lyrics in **Details**, and add it to a playlist.

**3. Go live for friends** (needs the container)

1. On the **Party** tab, make a playlist and add files to it.
2. Press the broadcast button, or plan a start time. Copy the **listen link** and send it to the people you want to listen; they need no account.
3. Watch who is listening and which tracks they like, chat as host and approve or decline song requests. Stop the stream when you are done. **New link** (under Link options) makes a fresh listen link and cuts off the old one, if it has gone further than you meant.

> **Music licences are up to you.** When you go live, you are the broadcaster. Playing music to other people can need licences, even through a private link, and Housecast does not include any. In the US, for example, a station playing commercial music usually needs one for the songwriters' rights (from organisations such as ASCAP or BMI) and one for the recordings (through SoundExchange); a show that is only your own talk needs neither. Other countries have their own rules. Send the listen link only to people you invite, and do not post it publicly or list it in a radio directory. This is general information, not legal advice.

## 🐳 Run with Docker

There is no ready-made image to download: you build it on your own machine, and the build fetches `ffmpeg` (and with the download plugin `yt-dlp` and `deno`) from their own sources, so nothing else needs installing. Keep the built image to yourself: do not push it to a public registry.

```bash
docker compose up --build
```

**The download plugin** is not included unless you ask for it. To add it, put this line in a file named `.env` next to `compose.yaml` and run `docker compose up --build` again. It adds the **Download** tab, with a **Run here** button that runs a download inside the container and streams the log. To remove it, take the line out and build again; your files, history and settings stay.

```ini
PLUGINS=download
```

Open <http://localhost:8080>. Files are saved to the `downloads` folder next to `compose.yaml` (a bind mount of `./downloads` onto `/downloads` in the container), and the **Library** tab lists them with a **Download** link, so you never have to look for them (the newest 5,000, if there are more). To save somewhere else, set `DOWNLOADS_DIR`, for example `DOWNLOADS_DIR=D:/Music docker compose up`. In PowerShell: `$env:DOWNLOADS_DIR='D:/Music'; docker compose up`.

* The port is published on `127.0.0.1` only. The server can change your files and start downloads, so do not expose it to your network without a sign-in: set `AUTH_TOKEN` (a long random value, for example `AUTH_TOKEN=$(openssl rand -hex 24) docker compose up`) and the page asks for it before anything can run. Wrong guesses are limited to 5 a minute.
* The page tells you when it is connected to the container (a "Container connected" badge) and explains the two ways to use a command: **copy** it to run in your own terminal (follows the target system chosen and the paths above the command box), or **Run here** (the container's own `yt-dlp` and `ffmpeg`, saved to `./downloads`). The target system, the binary, ffmpeg and output paths and the browser-cookies choice only affect the copied command; the first two are shown only with it, and Settings marks the cookies choice "(copied command only)".
* **Keeping yt-dlp current:** sites change often, so an old yt-dlp stops working. The panel warns when the version is more than 90 days old. Update with `npm run docker:update` (a no-cache rebuild that fetches the newest release and restarts). To pin a release instead: `YTDLP_VERSION=2025.01.15 docker compose build`. A weekly CI job checks that the image still builds against the newest release.
* **Tags:** `yt-dlp.conf` next to `compose.yaml` adds extra yt-dlp options to every "Run here" download. It fills album artist and composer when the site states them and leaves genre empty (sites report a category there). It also waits 5-10 seconds between downloads so YouTube's rate limit ("This content isn't available, try again later") is not hit; delete the `--sleep-*` lines for full speed. Edit it to taste; changes apply from the next download.
* **Look up tags:** in the player's Details panel, this searches Apple, Deezer and MusicBrainz for the title and artist shown (only those two are sent). "Use" fills the form; nothing is written until you press "Save to file". Correct the title or artist and search again if the right song is missing. For many tracks, press **Tags** beside "Add files" on the **Library** tab: it goes through the files the list shows (search first to narrow them), about 5 seconds each, and offers changes only where title and artist both agree. Only empty fields are filled unless you say otherwise.
* **Videos that need a login:** to take the cookies from Firefox on your PC instead of exporting by hand, run `powershell -ExecutionPolicy Bypass -File scripts\refresh-cookies.ps1` (it keeps YouTube and Google cookies only; `-Domain` changes that), and `scripts\schedule-refresh-cookies.ps1` repeats it every 6 hours and turns on the app's **Refresh cookies** button, for when YouTube stops accepting the file between two runs (run it once; `-Remove` undoes it). Settings > Download > Sign-in > "Cookie file the container uses" shows what the container reads (when it was written, each cookie's name and expiry, values hidden) so you can check it. Otherwise: browser cookies are not available inside the container. Export a Netscape-format `cookies.txt` with a browser extension, save it as `cookies/cookies.txt` next to `compose.yaml` (or point `COOKIES_DIR` at another folder), and tick "Use cookies.txt" in the panel. It is mounted read-only, git-ignored and never sent to the browser. Treat it like a password. If the site still says to sign in, set Settings > Download > Sign-in > Browser identity to the user agent of the browser you exported from (the "Use this browser's" button fills it for the browser you are in).
* **Saved history and link details:** with the container, "Show title and length" shows the title, uploader and length of a link (or how many items a playlist has) before you download. Links you copy or run are kept with that title and the options you used, on the container, so every device sees them; pin one to keep it, and "Use again" puts back the link and options. Turn it off with Settings > History > Keep history. The **History** tab shows how each run ended; "Failed" lists the links still to download, which stay until they succeed or you remove them.
* **Upload:** on the **Library** tab press **Add files**, or drop them on the list. Sound and video files up to 2 GB each (`UPLOAD_MAX_MB` changes that), and 1 GB of disk always stays free. A file you already have is not added again, and a name that is taken becomes "Name (2)". The **History** tab keeps the last 200 (Settings > Library > Keep upload history). Through a tunnel or proxy its own size limit applies (Cloudflare's free plan: 100 MB).
* **File records:** the container notes when each file was uploaded, downloaded and edited and where it came from (`library.json` in the `data` volume), for features to come. It stays on your machine, and with "Keep history" off no links are noted. A link you already have is skipped by the Download tab, which can download it again if you ask.
* **Job history:** the list of past runs and their logs is kept in a Docker volume (`data`), so it survives restarts. A run that was in progress during a restart shows as failed.
* **Playlists of your files:** name a playlist, on the Party tab, then add files with **Add tracks** there, or with the list button next to a file on the **Library** tab. Reorder (drag a file, or use its arrows), play, export or import M3U8 (exported paths are relative to the downloads folder, so save the file there for other players). After a download of several files you can save them as one playlist. These are yours, separate from a site's playlists. Without the container, open files from your computer under "Play your files" on the Library tab; those playlists stay in your browser.
* **Live stream:** on the Party tab, press the broadcast button on a playlist. The container plays it round and shows a listen link that opens a page with a play button, so listeners need no player ("Copy audio link", under Link options, gives the plain stream for VLC or another player; the server is Icecast, compatible with SHOUTcast-style players). By default the link works on this computer only. To share it, route a public host name to `http://127.0.0.1:8002` (that port serves the stream and nothing else) and put `STREAM_PUBLIC_URL=https://your-host` in `.env`, then `docker compose up -d`. Listeners can choose the sound quality (128, 64 or 32 kbps) or leave it on Automatic. **Plan a start time** lets it start by itself while the page counts down. **New link** cuts off everyone who has the old one. Listeners can pick a nickname, chat and request songs; you answer, remove messages and approve or decline requests on the Party tab (nothing downloads until you approve it), and can turn chat and requests off there.
* **Cancel** stops yt-dlp and any ffmpeg it started. **Playlists:** the panel asks before running a link that would download a whole playlist, and shows a progress bar while a file downloads.

## 🦊 Send pages from your browser

The app fills the URL box from its own address, `http://localhost:8080/#url=<encoded link>`. It never starts a download by itself: check the options and press Run.

**Bookmarklet (any browser):** make a new bookmark and use this as its address. Change the server address if yours differs.

```text
javascript:(()=>{window.open('http://localhost:8080/#url='+encodeURIComponent(location.href),'_blank','noopener')})()
```

**Firefox extension** (`extension/`, Firefox 140 or newer): a toolbar button and `Alt+Shift+D` send the current page, and right-clicking a page, link, video or audio offers "Send to Housecast". Set a different server address in the add-on's preferences. It reads a page's address only when you use it, and collects nothing.

* **Try it:** open `about:debugging#/runtime/this-firefox`, choose "Load Temporary Add-on" and pick `extension/manifest.json`. It is removed when Firefox restarts.
* **Keep it:** regular Firefox installs only signed add-ons. Zip the folder, then submit it at [addons.mozilla.org/developers](https://addons.mozilla.org/developers/) as "On your own" (not listed publicly), download the signed `.xpi` and open it in Firefox.

* **Bookmark instead:** the Help page also has a drag-to-bookmarks-bar button that works in any desktop browser (no install; sends the current page only).
* **Install button:** save the signed file as `public/send-to-housecast.xpi` and rebuild. The Help page then shows "Install extension" in Firefox.

```powershell
New-Item -ItemType Directory -Force dist-extension | Out-Null; Compress-Archive -Path extension\* -DestinationPath dist-extension\send-to-housecast.zip -Force
```

## 🛠️ Local Setup

**Prerequisites:**

* Node.js
* yt-dlp
* Deno (Required for some YouTube downloads)
* FFmpeg (Required for audio extraction and metadata embedding)

### A Note on YouTube Downloads

YouTube has implemented security measures that require a JavaScript runtime to download high-quality media. `yt-dlp` uses Deno to solve these "JavaScript challenges." Without Deno, you may encounter errors or find that certain audio and video formats are missing.

### Install Dependencies

It is recommended to install `yt-dlp`, `ffmpeg`, and `deno` to ensure full functionality.

#### macOS

```bash
brew install yt-dlp
brew install ffmpeg
brew install deno
```

#### Windows

```bash
winget install yt-dlp
winget install ffmpeg
winget install --id=DenoLand.Deno
```

#### Linux

```bash
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp
sudo chmod a+rx /usr/local/bin/yt-dlp
sudo apt-get install ffmpeg
curl -fsSL https://deno.land/install.sh | sh
```

### Install and Run the App

1. **Install dependencies:**

    ```bash
    npm install
    ```

2. **Set up environment variables:**
    Create a `.env.local` file by copying the example:

    ```bash
    cp .env.example .env.local
    ```

    Next, open the `.env.local` file and pre-configure default paths for your operating system to streamline your workflow.

3. **Run the app:**

    ```bash
    npm run dev
    ```

## 🤝 Contributing
Bug reports and ideas are welcome as [issues](https://github.com/PhilipLeiva/housecast/issues). Code contributions are not accepted at the moment; see [CONTRIBUTING](CONTRIBUTING.md).

## 📜 License

Copyright (c) 2026 PhilipLeiva. All rights reserved. Housecast is developed in public until launch, but it is not open source: using, copying, changing or redistributing it needs written permission. Release v0.2.0 and other versions published with the MIT License stay available under it. See the [LICENSE](LICENSE) file.

See also: [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md), [CHANGELOG](CHANGELOG.md), [backlog](docs/BACKLOG.md), [architecture notes](docs/ARCHITECTURE.md) and [style guide](docs/STYLE_GUIDE.md).
