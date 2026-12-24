import React from 'react';
import { fileSize } from '../../lib/uploads';
import Group from '../Group';
import { Answer, B, Topic } from '../HelpParts';

interface Props {
  container: boolean;
  /** The largest file the Library takes, in bytes. */
  uploadMax?: number;
}

/** The Housecast page of Help. It names no plugin: each has a page of its own. */
const AppHelpView: React.FC<Props> = ({ container, uploadMax = 2 * 1024 ** 3 }) => (
  <>
    <Group
      title="How Housecast works"
      footer={
        container ? (
          <span className="text-emerald-300">You are connected to your container.</span>
        ) : (
          'This page is not connected to a container, so it only plays files you open on this computer.'
        )
      }
    >
      <Topic title="Library">
        <p>
          Your music and videos, in a folder on the computer that runs Housecast. Play them on any device that can open this page, put them
          in a queue or a playlist, and correct their tags, covers and lyrics.
        </p>
      </Topic>
      <Topic title="Party">
        <p>
          Put a playlist on the air as your own radio. The people you send the listen link to hear it together in their browser, with
          nothing to install.
        </p>
      </Topic>
      <Topic title="Plugins">
        <p>
          Each plugin adds a tab, and has its own page here and in <B>Settings</B>.
        </p>
      </Topic>
    </Group>

    {container && (
      <Group title="Add your own files">
        <Topic title="Upload">
          <p>
            On the <B>Library</B> tab, press <B>Add files</B>, or drop files anywhere on the list. You can go on using the other tabs
            meanwhile; keep the page itself open until they have arrived.
          </p>
        </Topic>
        <Topic title="What it takes">
          <p>
            Sound: mp3, m4a, aac, ogg, oga, opus, flac and wav. Video: mp4, m4v, webm and mkv. One file can be up to {fileSize(uploadMax)},
            and at least 1 GB of the disk stays free. Folders have to be opened first.
          </p>
        </Topic>
        <Topic title="What the messages mean">
          <p>
            <B>Already in your library</B>: the same file is there, maybe under another name, so it was not added twice.{' '}
            <B>Added as Name (2)</B>: another file had that name; nothing is ever overwritten. <B>No sound or video was found</B>: the file
            is damaged, or is something else than its name says. <B>Too large for the proxy or tunnel</B>: the service you reach Housecast
            through has a limit of its own; open Housecast on its own computer for that file.
          </p>
        </Topic>
      </Group>
    )}

    <Group title="Party">
      <Topic title="Playlists">
        <p>
          Name a playlist, add files with Add tracks or with the list button next to a file in the Library, then play, reorder (drag or
          arrows) or export it as M3U8. These are your own lists, not a site's playlists. The search box in the Library, a playlist or the
          queue finds files by name, artist or title, and History and Choose track have one too; a searched playlist plays what it shows,
          and is reordered after clearing the search.{' '}
          {container
            ? 'The container keeps them.'
            : 'Without the container they are kept in this browser by file name: open the files again to play them.'}
        </p>
      </Topic>
      {container && (
        <Topic title="Live radio">
          <p>
            Pick a playlist and press Go live. It repeats until you stop it. Anyone with the listen link can hear it, so send it only to
            people you invite. You are the broadcaster: music licences are up to you.
          </p>
          <p>
            You can change the playlist during the show. The song playing now always finishes, even if you move or remove it, and the show
            goes on from its new place. Deleting or emptying the playlist does not end the show; Stop does.
          </p>
          <p>
            Crossfade blends the end of each track into the next. It is off at first; leave it off for albums that run without gaps. You can
            change it during a show.
          </p>
        </Topic>
      )}
    </Group>

    {container && (
      <Group title="When something goes wrong">
        <Answer q="An upload failed">
          <p>
            The <B>History</B> tab says why, under <B>Failed</B>. The browser does not keep the file, so choose it again on the{' '}
            <B>Library</B> tab.
          </p>
        </Answer>
        <Answer q="A file does not play">
          <p>
            Not every browser knows every format. Press <B>Play anyway</B> in the player: the container makes a copy the browser can play
            and leaves the file as it is.
          </p>
        </Answer>
        <Answer q="A guest cannot open the listen link">
          <p>
            Under <B>Invite listeners</B> on the <B>Party</B> tab it says when the link works on this computer only. For guests it needs a
            public address; the README has the steps.
          </p>
          <p>
            After <B>New link</B> the old one no longer works. Send the one that is shown now.
          </p>
        </Answer>
        <Answer q="The radio is heard a few seconds late">
          <p>That is meant to be: the few seconds in hand bridge a poor connection. A skip is heard that much later too.</p>
        </Answer>
      </Group>
    )}
  </>
);

export default AppHelpView;
