import React, { useRef } from 'react';
import { HiPause, HiPlay } from 'react-icons/hi2';
import { clock } from '../lib/clock';

interface Props {
  paused: boolean;
  onPlayPause: () => void;
  time: number;
  duration: number;
  /** Without it there is no ring, for a video that has its seek bar on the picture. */
  onSeek?: (time: number) => void;
}

const RADIUS = 25;
const AROUND = 2 * Math.PI * RADIUS;

/** Play and pause, with the position in the track drawn around it, like the listener page. Drag the ring to seek. */
const RingPlayButton: React.FC<Props> = ({ paused, onPlayPause, time, duration, onSeek }) => {
  const played = duration > 0 ? Math.min(time / duration, 1) : 0;
  /** Where the drag was last, as a part of the way around; undefined when there is none. */
  const drag = useRef<number>(undefined);

  const seekTo = (e: React.PointerEvent) => {
    if (drag.current === undefined || !onSeek || !duration) return;
    const box = e.currentTarget.getBoundingClientRect();
    const angle = Math.atan2(e.clientX - box.left - box.width / 2, box.top + box.height / 2 - e.clientY);
    let part = (angle / (2 * Math.PI) + 1) % 1;
    // Dragged past the top: stay at that end instead of jumping to the other one.
    if (drag.current > 0.75 && part < 0.25) part = 1;
    else if (drag.current < 0.25 && part > 0.75) part = 0;
    drag.current = part;
    onSeek(part * duration);
  };

  return (
    <div
      data-testid="ring"
      className={`relative grid size-14 shrink-0 place-items-center rounded-full ${onSeek ? 'cursor-pointer touch-none' : ''}`}
      onPointerDown={(e) => {
        if (!onSeek || (e.target as Element).closest('button')) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId); // the drag goes on outside the ring
        } catch {
          // No such pointer any more: a drag then ends at the edge.
        }
        drag.current = 0.5; // halfway, so a first touch goes where it lands, also just across the top
        seekTo(e);
      }}
      onPointerMove={seekTo}
      onPointerUp={() => (drag.current = undefined)}
      onPointerCancel={() => (drag.current = undefined)}
    >
      {onSeek && (
        <>
          {/* For the keyboard and screen readers. */}
          <input
            type="range"
            aria-label="Seek"
            aria-valuetext={`${clock(time)} of ${clock(duration)}`}
            min={0}
            max={duration || 0}
            step="any"
            value={Math.min(time, duration || 0)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="peer sr-only"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 56 56"
            className="absolute inset-0 -rotate-90 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-emerald-300"
          >
            <circle cx="28" cy="28" r={RADIUS} fill="none" strokeWidth="4" className="stroke-white/15" />
            <circle
              cx="28"
              cy="28"
              r={RADIUS}
              fill="none"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${played * AROUND} ${AROUND}`}
              className="stroke-emerald-400"
            />
            {/* The handle that shows the ring can be dragged. */}
            <circle
              cx={28 + RADIUS * Math.cos(played * 2 * Math.PI)}
              cy={28 + RADIUS * Math.sin(played * 2 * Math.PI)}
              r="3.5"
              className="fill-emerald-300"
            />
          </svg>
        </>
      )}
      <button
        type="button"
        aria-label={paused ? 'Play' : 'Pause'}
        title={paused ? 'Play' : 'Pause'}
        onClick={onPlayPause}
        className="relative grid size-10 place-items-center rounded-full bg-white text-slate-900 cursor-pointer transition hover:scale-105 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
      >
        {paused ? <HiPlay className="w-5 h-5 ml-0.5" /> : <HiPause className="w-5 h-5" />}
      </button>
    </div>
  );
};

export default RingPlayButton;
