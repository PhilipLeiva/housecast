import React from 'react';
import { clock } from '../lib/clock';

interface Props {
  time: number;
  duration: number;
  onSeek: (time: number) => void;
  /** Times underneath and a taller touch target, for the full-window player. */
  large?: boolean;
}

const SeekBar: React.FC<Props> = ({ time, duration, onSeek, large }) => {
  const input = (
    <input
      type="range"
      aria-label="Seek"
      aria-valuetext={`${clock(time)} of ${clock(duration)}`}
      min={0}
      max={duration || 0}
      step="any"
      value={Math.min(time, duration || 0)}
      onChange={(e) => onSeek(Number(e.target.value))}
      className={`accent-emerald-400 cursor-pointer ${large ? 'w-full h-2' : 'min-w-0 flex-1 h-1'}`}
    />
  );
  return large ? (
    <div>
      {input}
      <div className="flex justify-between mt-1 text-slate-400 tabular-nums">
        <span>{clock(time)}</span>
        <span>{clock(duration)}</span>
      </div>
    </div>
  ) : (
    <div className="flex items-center gap-2 text-slate-400 tabular-nums">
      <span>{clock(time)}</span>
      {input}
      <span>{clock(duration)}</span>
    </div>
  );
};

export default SeekBar;
