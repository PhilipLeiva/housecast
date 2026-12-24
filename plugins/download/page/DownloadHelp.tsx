import React from 'react';
import CopyButton from '../../../components/CopyButton';
import Group from '../../../components/Group';
import { Answer, B, Steps, Topic } from '../../../components/HelpParts';
import { button, CELL } from '../../../components/ui';
import type { OS } from '../lib/constants';
import InstallExtension from './InstallExtension';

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

interface Props {
  container: boolean;
  os: OS;
  onConfirmInstall: () => void;
}

/** The Download page of Help. */
const DownloadHelp: React.FC<Props> = ({ container, os, onConfirmInstall }) => {
  const hints = INSTALL[os === 'mac' || os === 'linux' ? os : 'windows'];
  const steps = (
    <Group title="Download, step by step">
      <Steps
        items={[
          <>
            Paste a video or playlist link on the <B>Download</B> tab. To check it is the right one, press <B>Show title and length</B>{' '}
            (needs the container; downloads nothing) or, for YouTube, Vimeo and SoundCloud, <B>Play preview</B> (asks before loading the
            site&apos;s player).
          </>,
          <>
            Pick <B>Video</B> or <B>Audio</B>. Under <B>Options</B>, switch on metadata, the thumbnail as cover art and the rest.
          </>,
          <>
            Choose <B>Run here</B> and press <B>Start download</B>, or <B>Copy to my terminal</B> and paste the command where the page says.
          </>,
          <>
            With <B>Run here</B>, the file is then on the <B>Library</B> tab, to play, tag, put in a playlist or save. After several files
            you can save them all as one playlist.
          </>,
          <>
            File names come from <B>Settings</B>, <B>Download</B>; with the copied command, the folders are under <B>Locations</B>, below
            it.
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
    <>
      <Group
        title="How downloading works"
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
        <Topic title="Run here">
          <p>
            With the Docker container, Housecast downloads for you with its own yt-dlp and ffmpeg and saves next to{' '}
            <span className="font-mono text-slate-300">compose.yaml</span>.
          </p>
        </Topic>
        <Topic title="Copy to my terminal">
          <p>Housecast builds the command; you paste it into a terminal on your computer, where yt-dlp and ffmpeg must be installed.</p>
        </Topic>
      </Group>

      {container ? steps : setup}
      {container ? setup : steps}

      <InstallExtension />

      {container && (
        <Group title="Songs your listeners ask for">
          <Topic title="Requests">
            <p>
              With <B>Take song requests</B> on, under Listeners on the <B>Party</B> tab, guests can ask for a song on the listener page.
              Nothing is downloaded until you approve it there. It then plays next, and the playlist goes on where it was.
            </p>
          </Topic>
        </Group>
      )}

      <Group title="When something goes wrong">
        <Answer q="A site asks me to sign in">
          <p>yt-dlp can reuse your browser login for things your account may already watch.</p>
          <p>
            In <B>Settings</B>, <B>Download</B>, under <B>Sign-in</B>, pick the browser you are logged in with. This changes the copied
            command only.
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
            In <B>Settings</B>, <B>Download</B>, open <B>Fixes for errors</B> under Sign-in and switch on the fix the message names: QuickJS
            for the first, remote solvers for the second.
          </p>
          {container && <p>For Run here leave QuickJS off: the container uses deno instead.</p>}
        </Answer>
      </Group>
    </>
  );
};

export default DownloadHelp;
