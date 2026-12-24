# Market review

First written 2026-12-15 as Download Commander; updated 2026-12-18 after the rename to Housecast and the listener and reliability work. Scores and scenarios are judgement and assumptions, not measured data. Not legal or financial advice. A dashboard version with sliders was made from these numbers.

## Where the project stands (2026-12-18)
- 105 of 113 backlog items done (93%); all security, robustness and quality items closed. Open: #64 (extension signing), #83 (real-device test), #85 to #89 (launch and decisions), #102 (link preview).
- 229 commits, about 18,400 lines of TypeScript, 32 test files. 91 commits landed in the three days after the first review.
- Still no git tag or release (version 0.1.1); every feature since is listed as Unreleased. The demo is private. No outside users are known, and the app has no telemetry by design, so GitHub stars, clones and issues are the only demand signal.
- Since 15 December: renamed to Housecast (#90, #107); listener chat, reactions, nicknames, song requests the host approves, countdown, recently played and up next; stream quality levels with Opus and automatic step-down; a self-restarting stream that resumes after an app restart; LRCLIB lyrics, timed lyrics and right-to-left text; delete to a trash folder; link check with history; notes as a retry list; the server split into modules.

## Narrative
- **Now:** your own music library and private radio in one self-hosted container. The yt-dlp command builder is becoming an add-on plugin, not part of the pitch for the core (#163 to #165). Proof points: shell-safe quoting (add-on), one-command container, localhost by default, no accounts, no telemetry, a stream that restarts itself.
- **Next:** the easiest way to run a private radio for your friends from home. Prove it on real phones (#83), ship and go public (#85, #86), then let stars and issues decide whether a paid layer is worth designing (#87, #89).
- Lead with legitimate sources (own uploads, Creative Commons, lectures, archives), as in [POSITIONING.md](POSITIONING.md). The radio is for invited listeners and is not a public directory.
- Name: Housecast is shared with small home-audio projects and podcasts, and its PyPI, Docker Hub and .com names are taken (#90). A trademark register search is still to do before going public.

## Markets, best fit first (by the default weights)
Self-hosters and homelab users; friend groups and listening parties; music collectors and hobby DJs; creators backing up their own uploads; privacy-minded households; educators, researchers and archivists; community radio and podcasters (lower since the radio is invite-only by design); yt-dlp power users (largest, least willing to pay).

## Revenue scenarios at maturity (about year 5, gross per year)
Unchanged since 2026-12-15: the rename and new features do not change any input, and nothing has been launched to support them.

| Scenario | Within current policy | If gated streams are allowed |
|----------|----------------------|------------------------------|
| Conservative (2,000 installs) | $3k | $6k |
| Base (10,000 installs) | $18k | $59k |
| Ambitious (40,000 installs) | $137k | $489k |

Streams: donations (inside policy), paid support for teams (services only), Pro licence and managed relay (both need a policy change and legal advice). "Active installs" cannot be observed today and is the least certain input.

## Anchors found (2026 snapshots, confidence varies)
- yt-dlp: about 21M PyPI downloads a month (automated installs inflate it); about 447k Homebrew installs in 30 days.
- MeTube, the closest web UI: roughly 13k GitHub stars.
- Plex Pass: $69.99 a year. Navidrome's Open Collective shows $2.88 raised in total; under 40% of GitHub Sponsors profiles had received any gift.
- Not found: unique yt-dlp users, install counts for self-hosted media servers, Docker pulls for MeTube.

## Competitor research (2026-12-19)
Sources are third-party guides and forums; confirm against each project before any public claim.

| Group | Rival | Finding | What it means for Housecast |
|---|---|---|---|
| Radio | AzuraCast | Ships listener requests (public page and API); staff approve, delay or clear them. About 0.5 to 1 GB RAM idle. Listener voting is only a suggestion. | Do not claim song requests as a first. Pitch the light, five-minute, invite-only version. |
| Radio | Icecast + Liquidsoap | Light (30 to 80 MB idle), no interface, all by hand. | Housecast is the friendly front end for this stack. |
| Library | Navidrome | 0.61 added per-disc covers and artist image uploads; 0.64 added an experimental Jellyfin Music API. No radio. | Strong, light and funded by almost nothing; compete on radio plus tag editing, not on playback. |
| Library | Jellyfin | Lyrics built in since 10.10; SyncPlay group playback for music since 10.7. Users report it is unreliable with larger groups and needs listeners signed in. | Closest to shared listening. The no-account link is the difference. |
| Library | Plex / Plexamp | Plexamp needs Plex Pass; no music listen-together found. | Price pressure on the Plex side helps self-hosted pitches. |
| Library | Funkwhale | Federated, heavy (Django, PostgreSQL, Redis), no Subsonic API. | Different goal (sharing publicly). Low overlap. |
| Download UI | MeTube | One-off links; subscriptions added in 2026; no NFO metadata. | Still the main rival for the command-builder story, and it runs yt-dlp too. |
| Download UI | Pinchflat | About 5.0k stars; maintenance-only since Sept 2025. | A gap for subscription users, but Housecast does not do subscriptions. |
| Download UI | Tube Archivist | About 8.1k stars; three containers, 2 to 4 GB RAM. | Heavy; Housecast wins on weight only. |
| Download UI | Youtarr | Channel watching, Plex integration, no built-in player, basic auth only. | Another subscription tool, not a direct rival. |

Takeaways:
- No rival bundles a tag-aware player and a no-account radio link, with downloading as an add-on. That bundle is the claim to test, not any single feature.
- The command builder (now an add-on) is the least contested piece; every other download UI runs yt-dlp for you.
- Subscriptions are the most common feature in the download tools and Housecast has none. Decide if that gap matters before launch (#86).
- Not found: Koito, Airsonic 2026 releases, Plex music listen-together, official AzuraCast 2026 notes.

## Which rival earns the most (2026-12-19)
Plex is the only rival with a large commercial business: Plex Pass at $6.99 a month, $69.99 a year, a 5-year pass at $249.99 and lifetime at $749.99 from 1 July 2026. No official revenue or subscriber count was found. The only figure is a Similarweb estimate of $15M to $25M a year (low confidence; treat as a rough order of magnitude and check before quoting). Emby Premiere ($4.99 a month, $54 a year, $119 lifetime in 2021) and AzuraCast's paid hosting are likely smaller; no figures found. Jellyfin's Open Collective balance is about $35.7k and its team has said donations are closed for now; Navidrome has raised $2.88 there in total. The free self-hosted tools earn close to nothing from donations, which is why the revenue model keeps donations small.

## Legal landscape and how rivals handle it (2026-12-19)
Research notes, not legal advice. Sources are news and commentary; the primary documents were not read.

| Pressure | What is known | How rivals respond |
|---|---|---|
| US anti-circumvention (DMCA 1201) | In 2020 the RIAA claimed youtube-dl breaks YouTube's rolling cipher; GitHub restored it and said such claims get case-by-case expert review. Yout v. RIAA (D. Conn.) and a Feb 2026 California ruling (Cordova v. Huneault, reported as reaction-video ripping) let 1201 claims proceed. Early-stage rulings; not final. | The download UIs (MeTube, Pinchflat, Tube Archivist, Youtarr) wrap yt-dlp and ship as source or images. None found with a hosted service. Their disclaimers were not found in this search. |
| EU | IFPI asked (Sept 2026) for yt-dlp to go on the EU Counterfeit and Piracy Watch List, naming four maintainers. No decision; list due Q2 2027. A German appeals court has held that pointing to stream-ripping tools can be unlawful (commentary only, not read). | yt-dlp stays open source and public domain; the watch list targets services, which a self-hosted container is not. |
| Platform terms | YouTube's terms limit downloading to what the service allows. | Everyone relies on "your own use, your own risk". |
| Music licensing for radio | The station operator needs the licences (in the US a PRO licence plus SoundExchange for commercial music). Talk-only needs none. AzuraCast offers SoundExchange-style reports but grants no licence. | AzuraCast and Icecast leave licensing to the operator. Public stations buy it from vendors (Live365, Zeno). |
| Media server misuse | Plex uses DMCA notices on GitHub for code that shares or hacks libraries and has a copyright policy; Jellyfin's community rules ban piracy talk. | Mainly policy and moderation, not product limits. |

What it means for Housecast:
- The posture in POSITIONING.md (self-hosted only, no bundled yt-dlp or ffmpeg image, no hosted service, no charging for downloading, responsible-use notice) is stricter than the rivals' and fits the pattern that tools escape trouble by not being services.
- The IFPI move is the risk to watch: the maintainers of yt-dlp are named, so a project that bundles it is closer to the line than one that only calls it. Checked (#119): neither the repository nor any published image contains it; each user's own build fetches it ([ARCHITECTURE.md](ARCHITECTURE.md#where-yt-dlp-and-ffmpeg-come-from)).
- The radio is the new exposure: a private link for invited friends is closer to private sharing than public broadcast, but licensing is the operator's job and a public listing would change the position. Keep the invite-only design and get advice before any directory announcement.
- Subscriptions (#117) are repeated automated downloading and will draw the same attention as MeTube and Pinchflat; show the notice where one is created.
- Not found: any rival's own legal disclaimer text, German section 95a enforcement detail, and the primary court opinions.

## Weekly demand log (#86)
| Week of | Stars | Clones | Outside issues or discussions |
|---------|-------|--------|-------------------------------|
