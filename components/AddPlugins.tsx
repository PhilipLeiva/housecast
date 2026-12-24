import React from 'react';
import CopyButton from './CopyButton';
import Group from './Group';
import { CELL } from './ui';

/** The plugins there are. The app knows only what they are called and what they do, to say how to add one. */
const AVAILABLE = [
  {
    id: 'download',
    name: 'Download',
    about: 'Adds a Download tab. It writes yt-dlp commands for links you have the right to download, and can run them in your container.',
  },
];
const BUILD = 'docker compose up --build -d';

const Line: React.FC<{ text: string; done: string }> = ({ text, done }) => (
  <span className="mt-1.5 flex flex-wrap items-center gap-2">
    <code
      dir="ltr"
      className="min-w-0 grow basis-52 rounded-lg bg-black/30 px-3 py-2 text-left font-mono text-xs text-slate-100 wrap-anywhere"
    >
      {text}
    </code>
    <CopyButton text={text} label="Copy" done={done} failed="Could not copy. Select the text and copy it by hand." />
  </span>
);

/** For Settings: each plugin that is not installed, with how to add it. Nothing when all are. */
const AddPlugins: React.FC<{ installed: string[] }> = ({ installed }) => {
  const missing = AVAILABLE.filter((p) => !installed.includes(p.id));
  if (!missing.length) return null;
  return (
    <Group
      title="Plugins"
      footer="Plugins are built in when the app is built, so adding one needs a rebuild. Your files and settings stay."
    >
      {missing.map(({ id, name, about }) => (
        <div key={id} className={CELL}>
          <h4 className="text-sm font-medium text-slate-100">
            {name} <span className="font-normal text-slate-400">· not installed</span>
          </h4>
          <p className="mt-1 text-xs text-slate-400">{about}</p>
          <ol className="mt-3 list-decimal space-y-3 pl-5 rtl:pl-0 rtl:pr-5 text-xs text-slate-300">
            <li>
              Put this line in the file <code>.env</code> next to <code>compose.yaml</code>:
              <Line text={`PLUGINS=${id}`} done="Line copied" />
            </li>
            <li>
              Build and start again, in that folder:
              <Line text={BUILD} done="Command copied" />
            </li>
          </ol>
        </div>
      ))}
    </Group>
  );
};

export default AddPlugins;
