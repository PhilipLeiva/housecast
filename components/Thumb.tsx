import React, { useState, useSyncExternalStore } from 'react';
import { HiMusicalNote } from 'react-icons/hi2';
import { freshCover, onCoverChange } from '../lib/coverChanges';

/** Cover art when the file has some, a note when it does not. Loaded only once scrolled into view. */
const Thumb: React.FC<{ src?: string; iconSize?: string }> = ({ src: url, iconSize = 'w-4 h-4' }) => {
  // A replaced cover is fetched again, also where there was none before.
  const src = useSyncExternalStore(onCoverChange, () => freshCover(url));
  const [missing, setMissing] = useState<string | null>(null);
  return !src || missing === src ? (
    <HiMusicalNote aria-hidden="true" className={`${iconSize} text-slate-500`} />
  ) : (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setMissing(src)}
      className="w-full h-full object-cover"
    />
  );
};

export default Thumb;
