import React from 'react';
import { HiChevronRight } from 'react-icons/hi2';
import type { OS } from '../../constants';
import { fileSize } from '../../lib/uploads';
import CopyButton from '../CopyButton';
import Group from '../Group';
import InstallExtension from '../InstallExtension';
import { button, CELL, FOLD_SUMMARY } from '../ui';

const INSTALL: Record<'mac' | 'windows' | 'linux', { via: string; ytdlp: string; ffmpeg: string }> = {
  mac: { via: 'macOS, with Homebrew', ytdlp: 'brew install yt-dlp', ffmpeg: 'brew install ffmpeg' },
  windows: { via: 'Windows, with Chocolatey', ytdlp: 'choco install yt-dlp', ffmpeg: 'choco install ffmpeg' },
  linux: { via: 'Debian or Ubuntu', ytdlp: 'pipx install yt-dlp', ffmpeg: 'sudo apt install ffmpeg' },
};

const TITLE = 'text-sm font-medium text-slate-100';
const TEXT = 'mt-1 text-sm text-slate-400';

/** One tool to install: what it is for, and its install command with a copy button. */
const Tool: React.FC<{ name: string; blurb: string; cmd: string }> = ({ name, blurb, cmd }) => (
  <div className={CELL}>
    <p className={TITLE}>{name}</p>
    <p className={TEXT}>{blurb}</p>
    <div className="mt-3 flex items-center gap-2 rounded-xl bg-black/20 py-2 pl-3 pr-2">
      <code dir="ltr" className="min-w-0 flex-1 font-mono text-xs text-slate-200 [overflow-wrap:anywhere]">
        {cmd}
      </code>
      <CopyButton text={cmd} label="Copy" done={`${name} install command copied`} />
    </div>
  </div>
);

/** A question that opens to its answer. */
const Answer: React.FC<{ q: string; children: React.ReactNode }> = ({ q, children }) => (
  <details className="group/answer">
    <summary className={FOLD_SUMMARY}>
      <span className="min-w-0 flex-1 font-medium text-slate-200">{q}</span>
      <HiChevronRight
        aria-hidden="true"
        className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/answer:rotate-90"
      />
    </summary>
    <div className="px-5 sm:px-8 pb-5 space-y-2 text-sm text-slate-400">{children}</div>
  </details>
);

const Steps: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ol className="divide-y divide-white/10">
    {items.map((item, i) => (
      <li key={i} className={`${CELL} flex gap-4`}>
        <span
          aria-hidden="true"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-slate-200"
        >
          {i + 1}
        </span>
        <span className="min-w-0 text-sm text-slate-300">{item}</span>
      </li>
    ))}
  </ol>
);

const B: React.FC<{ children: React.ReactNode }> = ({ children }) => <strong className="font-medium text-slate-100">{children}</strong>;

interface HelpViewProps {
  container: boolean;
  /** The largest file the Library takes, in bytes. */
  uploadMax?: number;
  os: OS;
  onConfirmInstall: () => void;
}

const HelpView: React.FC<HelpViewProps> = ({ container, uploadMax = 2 * 1024 ** 3, os, onConfirmInstall }) => {
  const hints = INSTALL[os === 'mac' || os === 'linux' ? os : 'windows'];
  const steps = (
    <Group title="Download, step by step">
      <Steps
        items={[
          <>
            Paste a video or playlist link on the <B>Download</B> tab. To check it is the right one, press <B>Show title and length</B> (needs
            the container; downloads nothing) or, for YouTube, Vimeo and SoundCloud, <B>Play preview</B> (asks before loading the site&apos;s
            player).
          </>,
          <>
            Pick <B>Video</B> or <B>Audio</B>. Under <B>Options</B>, switch on metadata, the thumbnail as cover art and the rest.
          </>,
          <>
            Choose <B>Run here</B> and press <B>Start download</B>, or <B>Copy to my terminal</B> and paste the command where the page says.
          </>,
          <>
            With <B>Run here</B>, the file is then on the <B>Library</B> tab, to play, tag, put in a playlist or save.
          </>,
          <>
            File names come from <B>Settings</B>; with the copied command, the folders are under <B>Locations</B>, below it.
          </>,
        ]}
      />
    </Group>
  );

  const setup = (
    <Group
      title={container ? 'Your own terminal (optional)' : 'Set up your computer'}
      footer={
        <>
          Installed somewhere else? Give the full paths under <span className="text-slate-300">Locations</span>, below the command on the
          Download tab.
        </>
      }
    >
      <p className={`${CELL} py-3 text-xs text-slate-400`}>
        {container ? 'Only to run copied commands yourself. ' : ''}Commands for {hints.via}.
      </p>
      <Tool name="yt-dlp" blurb="Downloads the video or audio." cmd={hints.ytdlp} />
      <Tool name="FFmpeg" blurb="Converts to mp3 and writes tags and cover art into the file." cmd={hints.ffmpeg} />
      <div className={`${CELL} flex flex-wrap items-center gap-x-6 gap-y-3`}>
        <p className="min-w-0 flex-1 text-sm text-slate-400">Both installed? The header then says yt-dlp ready.</p>
        <button onClick={onConfirmInstall} className={`${button('primary', 'md')} w-full sm:w-auto`}>
          I have installed both
        </button>
      </div>
    </Group>
  );

  return (
    <div className="space-y-8 view-enter">
      <Group
        title="How Housecast works"
        footer={
          container ? (
            <span className="text-emerald-300">
              You are connected to your container, so Run here needs nothing installed on this computer.
            </span>
          ) : (
            'This page is not connected to a container, so it only builds commands.'
          )
        }
      >
        <div className={CELL}>
          <p className={TITLE}>Run here</p>
          <p className={TEXT}>
            With the Docker container, Housecast downloads for you with its own yt-dlp and ffmpeg and saves next to{' '}
            <span className="font-mono text-slate-300">compose.yaml</span>.
          </p>
        </div>
        <div className={CELL}>
          <p className={TITLE}>Copy to my terminal</p>
          <p className={TEXT}>
            Housecast builds the command; you paste it into a terminal on your computer, where yt-dlp and ffmpeg must be installed.
          </p>
        </div>
      </Group>

      {container ? steps : setup}
      {container ? setup : steps}

      {container && (
        <Group title="Add your own files">
          <div className={CELL}>
            <p className={TITLE}>Upload</p>
            <p className={TEXT}>
              On the <B>Library</B> tab, press <B>Add files</B>, or drop files anywhere on the list. You can go on using the other tabs
              meanwhile; keep the page itself open until they have arrived.
            </p>
          </div>
          <div className={CELL}>
            <p className={TITLE}>What it takes</p>
            <p className={TEXT}>
              Sound: mp3, m4a, aac, ogg, oga, opus, flac and wav. Video: mp4, m4v, webm and mkv. One file can be up to {fileSize(uploadMax)}
              , and at least 1 GB of the disk stays free. Folders have to be opened first.
            </p>
          </div>
          <div className={CELL}>
            <p className={TITLE}>What the messages mean</p>
            <p className={TEXT}>
              <B>Already in your library</B>: the same file is there, maybe under another name, so it was not added twice.{' '}
              <B>Added as Name (2)</B>: another file had that name; nothing is ever overwritten. <B>No sound or video was found</B>: the
              file is damaged, or is something else than its name says. <B>Too large for the proxy or tunnel</B>: the service you reach
              Housecast through has a limit of its own; open Housecast on its own computer for that file.
            </p>
          </div>
        </Group>
      )}

      <InstallExtension />

      <Group title="Party">
        <div className={CELL}>
          <p className={TITLE}>Playlists</p>
          <p className={TEXT}>
            Name a playlist, add files with Add tracks or with the list button next to a file in the Library, then play, reorder (drag or
            arrows) or export it as M3U8. These are your own lists, not a site's playlists. The search box in the Library, a playlist or the
            queue finds files by name, artist or title, and History and Choose track have one too; a searched playlist plays what it shows,
            and is reordered after clearing the search.{' '}
            {container
              ? 'The container keeps them, and after a download of several files you can save them all as one.'
              : 'Without the container they are kept in this browser by file name: open the files again to play them.'}
          </p>
        </div>
        {container && (
          <div className={CELL}>
            <p className={TITLE}>Live radio</p>
            <p className={TEXT}>
              Pick a playlist and press Go live. It repeats until you stop it. Anyone with the listen link can hear it, so send it only to
              people you invite. You are the broadcaster: music licences are up to you.
            </p>
            <p className={TEXT}>
              You can change the playlist during the show. The song playing now always finishes, even if you move or remove it, and the show
              goes on from its new place. Approved requests play next, then the playlist goes on where it was. Deleting or emptying the
              playlist does not end the show; Stop does.
            </p>
            <p className={TEXT}>
              Crossfade blends the end of each track into the next. It is off at first; leave it off for albums that run without gaps. You
              can change it during a show.
            </p>
          </div>
        )}
      </Group>

      <Group title="When something goes wrong">
        <Answer q="A site asks me to sign in">
          <p>yt-dlp can reuse your browser login for things your account may already watch.</p>
          <p>
            In <B>Settings</B>, under <B>Sign-in</B>, pick the browser you are logged in with. This changes the copied command only.
          </p>
        </Answer>
        {container && (
          <Answer q={'YouTube says "confirm you\u2019re not a bot"'}>
            <p>
              The container reads your YouTube sign-in from <span className="font-mono">cookies.txt</span>, and YouTube replaces it as you
              go on using the browser. Press <B>Refresh cookies</B> (on the Download tab under Use cookies.txt, on History after such a
              failure, or in Settings), then run the link again.
            </p>
            <p>
              A small helper on your computer does the refresh, because the container cannot read your browser. Turn it on once, in the
              Housecast folder:{' '}
              <code className="font-mono text-slate-200">
                powershell -ExecutionPolicy Bypass -File scripts\schedule-refresh-cookies.ps1
              </code>
              . It needs Windows, Firefox signed in to YouTube, and you signed in to the computer. It also refreshes every 6 hours; the same
              command with <code className="font-mono text-slate-200">-Remove</code> turns both off.
            </p>
          </Answer>
        )}
        <Answer q={'"No supported runtime" or "Signature solving failed"'}>
          <p>
            In <B>Settings</B>, open <B>Fixes for errors</B> under Sign-in and switch on the fix the message names: QuickJS for the first,
            remote solvers for the second.
          </p>
          {container && <p>For Run here leave QuickJS off: the container uses deno instead.</p>}
        </Answer>
      </Group>
    </div>
  );
};

export default HelpView;
