import React from 'react';

/** For a mouse or trackpad only: phones and tablets have keys for the volume, and iOS ignores a page's setting. */
const VolumeSlider: React.FC<{ volume: number; onVolume: (volume: number) => void }> = ({ volume, onVolume }) => (
  <input
    type="range"
    aria-label="Volume"
    aria-valuetext={`${Math.round(volume * 100)}%`}
    title="Volume"
    min={0}
    max={1}
    step={0.01}
    value={volume}
    onChange={(e) => onVolume(Number(e.target.value))}
    className="hidden h-1 w-24 shrink-0 cursor-pointer accent-emerald-400 sm:pointer-fine:block"
  />
);

export default VolumeSlider;
