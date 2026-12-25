# Transcribing lyrics: plan

Status: planned, nothing built. Written 2026-12-25. Backlog items #197 to #203 track the work.

A **Transcribe** button in the player's Details writes down the words of a track, with a time for each line, for songs that **Find lyrics** does not know. Where the words are already known, **Time these lyrics** finds only the times; that is built first. Both run on the owner's own computer: no sound leaves it, and there is no key or account.

Changed 2026-12-25: timing known words (#202) moved from last to first, by the owner.

## What was tested

2026-12-25, outside the repo, on an RTX 4090: nine songs in English that had an `.lrc` file to compare with, and one instrumental. The steps, in order:

1. **Demucs** (`htdemucs`) separates the voice from the music.
2. **Whisper** (`large-v3`, through faster-whisper) writes down the words. Voice detection off, `condition_on_previous_text` off, beam size 5.
3. **WhisperX** finds the time of each word again, on the separated voice.

| Measured against the `.lrc` files | Without the step | With it |
|---|---|---|
| Words that differ, average of 9 songs (separating the voice) | 18% | **12%** |
| Typical distance of a line from its time, 7 songs (WhisperX) | 0.72 s | **0.12 s** |
| Lines within half a second, 7 songs (WhisperX) | 32% | **77%** |

One song's `.lrc` was timed to a faster version and one's to another edit, so those two are not in the timing rows. Only lines that every method matched to the `.lrc` count there.

What it taught:

- **Voice detection must be off while transcribing.** On the full mix it lost most or all of the lines of most songs.
- **It is good for spotting instrumentals.** On the instrumental, Whisper made up lines ("Thank you for watching"); a pass with voice detection on found nothing. One instrumental only.
- **Whisper also makes up lines in the gaps of real songs**, such as "Thank you." in a long break. Nothing filters these yet.
- **Its lines are too long:** it often joins two or three sung lines into one.
- **Do not widen WhisperX's search window.** One more second on each side made the times worse.
- **A song it hears badly stays bad.** The worst one had 25% of its words wrong, and WhisperX did not improve its times.
- **Speed is not known.** Whisper with separation took 30 to 150 seconds a song while other programs kept the GPU fully busy; WhisperX added 2 to 4.

Not tested: timing words that are already known, other languages, the processor instead of a GPU, long mixes, the memory it takes on the GPU, and all three steps in one Python environment.

## Rules

1. **Nothing is saved until the host has read it.** About one word in eight is wrong, and listeners see the lyrics too.
2. **Words written by people come first.** Look them up, or time the ones the track has. Transcribe is for when there are none.
3. **Optional.** Without it the app is as it is now: no button, no larger image.
4. **The sound stays on the computer.** The part that transcribes has no way to the internet.
5. **The radio goes first.** A transcription never disturbs a show.

## What the host sees

**The button.** **Transcribe** stands beside **Find lyrics** in Details, and in the "No lyrics found" message. It is there only if the transcriber is set up.

**Time these lyrics** takes its place when the track has words but no times: in the lyrics tag, or pasted into the Lyrics box. The words are kept exactly as they are and only get times. It covers songs whose `.lrc` was made for another version too, once a file can be replaced (#201).

**While it runs.** The button gives way to the step and a Cancel button: "Separating the voice", "Writing down the words", "Timing the lines". It goes on when the player shows another track or the page is closed.

**The result** is a card like those of Find lyrics, headed "Transcribed on this computer. Check it before saving: some words will be wrong." For known words it says "Timed on this computer. Check the times before saving."

- The timed text is in a box and can be corrected, with its times. Playing the track beside it is how to check.
- **Use lyrics**, **Save timed (.lrc)** and **Save both** do what they do for Find lyrics, with the corrected text.
- **Discard** throws it away.

**Other endings,** each in words of its own: no singing found; another track is being transcribed; the track is too long; the transcriber is not answering; cancelled.

**A track that already has an `.lrc`:** as today, saving never replaces it, and the message says so. Replacing is #201.

## Design

### A second container

| Option | Verdict |
|---|---|
| **Its own container, off by default** | **Recommended.** Several gigabytes of Python and models stay out of the app's image, a crash cannot stop the radio, and it can be cut off from the internet. |
| A plugin in the app's image | The build takes one plugin at a time, the image would grow many times over, and the app's container would need the GPU. |
| A helper on the PC, like Refresh cookies | No GPU setup in Docker, but Python and its packages on the PC are the host's to keep working. |
| An online service | Sends the music away and needs a key. |

- `transcriber/`: a `Dockerfile` and one small Python program. In `compose.yaml` as service `transcriber`, with `profiles: [transcribe]`, so a plain `docker compose up` leaves it out. `COMPOSE_PROFILES=transcribe` and `TRANSCRIBE_URL=http://transcriber:9000` in `.env` turn it on.
- The GPU through `deploy.resources.reservations.devices`. Docker Desktop on the owner's PC already gives a GPU to another container this way.
- A network of its own, `internal: true`, shared with the app only. No published port. Read-only, no capabilities and no new privileges, like the other two.
- **The models go into the image when it is built** (about 3.4 GB: Whisper 3.0, Demucs and WhisperX's English model 0.4). So it needs no internet later, and versions do not change by themselves. Pin every package.
- Models are loaded for the first job and dropped after 5 idle minutes, so the GPU's memory is free for other programs.
- It never sees the library. The app decodes the file with its own ffmpeg and sends plain sound (16-bit, 44.1 kHz, stereo). That also covers videos, and the transcriber never opens a media file.

Its two addresses:

| Address | Does |
|---|---|
| `GET /health` | Ready or not, and the languages it can time |
| `POST /time?language=` | The known lines and the sound in. Out: the same as below, with the lines unchanged. |
| `POST /transcribe?language=` | Sound in. Out: one JSON object per line, `{ stage, percent }` as it goes, then `{ language, lines: [{ time, text }] }` or `{ error }`. Closing the connection cancels it. |

### In the app

`server/transcribe.ts`, `createTranscribe(cfg, { resolveInside, tools })`, close to `server/convert.ts` in its form.

| Address | Does |
|---|---|
| `POST /api/transcribe?path=` | Starts, or reports the job or draft that is there. 429 if another track is running, 413 if too long, 503 if the transcriber is not answering. With `{ words }` it times those words instead of writing them down. |
| `GET /api/transcribe?path=` | `{ state, stage, percent }`, and the `.lrc` text when done |
| `DELETE /api/transcribe?path=` | Cancels, or throws the draft away |

- `/api/health` gets `transcribe: boolean`. The answer is remembered for a short time, so a transcriber that is down does not slow the page.
- **A draft** is kept in `DATA_DIR/transcripts/`, so closing the page loses nothing. It goes when it is discarded, or after 30 days.
- What comes back is text from outside: checked with `parseLrc` and `SIDECAR_MAX_BYTES`, and drawn as text only.
- The `.lrc` starts with `[re:Housecast transcription]`, which `parseLrc` already skips, so a transcribed file can be told from one written by people.
- `TRANSCRIBE_MAX_MINUTES`, 20 by default: a song, not a mix of two hours.
- `hooks/useTranscribe.ts` follows a job like `useConvert`. `TrackDetails.tsx` is long already, so the card is a component of its own.

### Traps to know before building

- **Saving tags changes the file's size.** A draft filed under `cacheKey` (path, size, time) would be lost by **Save both**. File it under the path and the length instead.
- **`POST /api/lyrics` never replaces a file (409).** So corrections must come before the first save.
- **PyAV 19.1 breaks faster-whisper 1.2.1** when it is given a file name (`unexpected keyword argument 'metadata_errors'`). Give it the samples as an array.
- **The packages were tested apart:** Demucs 4.1.0 and faster-whisper with PyTorch 2.11, WhisperX 3.8.6 with PyTorch 2.8. #202 starts by finding one set that works for all three, so that #197 can add Whisper without starting again.
- **WhisperX expects a rough time for each line,** which known words do not have. Try the whole song as one piece first; if that drifts or takes too much memory, take rough times from a Whisper pass.
- **Known words may not match what is sung:** a repeated chorus written once, or another edit of the song. A line that fits badly must be marked in the card, not given a time that looks certain.
- **The language is guessed wrongly on the full mix** (one English song came out as Javanese). Guess on the separated voice.
- **WhisperX needs a model per language.** For others, keep Whisper's times and say that they are rougher.
- **`relay` is not the network to use:** it would let the transcriber reach Icecast.
- **Decoding shares the processor with the radio:** use `yieldToStream`, as the conversions do.

## Order of work

| # | Step | Size | Model | Needs |
|---|---|---|---|---|
| 202 | Time words that are already known: separate the voice, then WhisperX, in the program #197 builds on | M | opus | |
| 197 | Writing down the words: Whisper added to that program, better lines, fewer made-up ones | L | opus | 202 |
| 198 | Its container, and the app's side | L | sonnet | 197 |
| 199 | Both buttons, and the card to correct and save | M | sonnet | 198 |
| 200 | Languages other than English | M | sonnet | 197 |
| 201 | Replace an `.lrc` that is there; the old one goes to the trash | S | sonnet | |
| 203 | Transcribe many tracks at once | M | sonnet | 199, and some use of it |

**First** 202, then 197 to 199: together they are the feature. The rest can wait for use.

- **202** comes first because the words are right from the start, so only the times can be wrong. It is a program and a test at this point; its button comes with #199. If the test fails, the others do not depend on its result, only on its set of packages.
- **197** decides how good the transcribing is, so it comes before any screen. Split lines at pauses and commas from the word times. Drop lines where the separated voice is silent. The first pass with voice detection decides "no singing".

### Done means

- **202:** take the times out of the `.lrc` files of the seven songs with matching ones, time the words again and compare: no worse than 0.12 s and 77% within half a second. The two with an `.lrc` for another version get times that fit the file, checked by ear. Lines that are not sung are marked.
- **197:** on the same nine songs, no worse than 12% and 0.12 s; no made-up lines in the breaks; several instrumentals give "no singing found". Time per song and memory on the GPU are written down here, measured with the GPU otherwise idle.
- **198:** a show plays without a gap during a transcription (`scripts/check-stream.mjs`). The transcriber cannot reach the internet. Stopping it in mid-job gives a message, not a stuck job. The app without it is unchanged.
- **199:** checked at 320, 390, 768 and 1100 px, right-to-left, and with a long text. Closing the page and coming back shows the running job or the draft. The listener page follows a saved result.

## Decisions needed

Building starts with the recommended answer unless the owner says otherwise.

| Decision | Recommended | Why |
|---|---|---|
| Where it runs | **Its own container** | See the table above |
| Computers without an NVIDIA GPU | **Not offered at first** | The speed on a processor is not known. Measure in #197, then decide. |
| Saving without a look | **No**, for known words too | See rule 1 |

**Before the app is sold or an image is shared** (#118): check the terms of the model files themselves, not only of the programs. They have not been checked. As planned, the owner's own build fetches them, as with yt-dlp.

## Left out on purpose

- Lighting up single words: the player drops word times today.
- Translation.
- Transcribing every new file by itself: it would fill the library with unread mistakes.
- Subtitles for speech in videos. The same parts could do it, but the settings here are for singing.
