import React, { useEffect, useRef, useState } from 'react';
import { HiCheck, HiExclamationTriangle } from 'react-icons/hi2';
import { button } from './ui';

/** How long the button shows what happened before it goes back to its label. */
export const COPY_FEEDBACK_MS = 2000;

interface Props {
  text: string;
  label: string;
  /** What a screen reader hears after a successful copy. */
  done: string;
  /** What a screen reader hears when copying failed. */
  failed?: string;
  tone?: 'primary' | 'secondary' | 'quiet';
  size?: 'sm' | 'md' | 'lg';
  title?: string;
  disabled?: boolean;
  /** Another way to copy, for when the browser offers no clipboard or refuses it. Says whether it worked. */
  fallback?: () => boolean;
  onCopied?: () => void;
}

/** Copies `text` and says so on the button itself for a moment. */
const CopyButton: React.FC<Props> = ({
  text,
  label,
  done,
  failed = 'Could not copy. Select the link and copy it by hand.',
  tone = 'secondary',
  size = 'sm',
  title,
  disabled,
  fallback,
  onCopied,
}) => {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = (next: 'copied' | 'failed') => {
    window.clearTimeout(timer.current);
    setState(next);
    timer.current = window.setTimeout(() => setState('idle'), COPY_FEEDBACK_MS);
  };
  const succeed = () => {
    show('copied');
    onCopied?.();
  };
  const tryFallback = () => (fallback?.() ? succeed() : show('failed'));
  const copy = () => {
    // Browsers offer no clipboard at all on a plain http address other than localhost.
    if (!navigator.clipboard) return tryFallback();
    navigator.clipboard.writeText(text).then(succeed, tryFallback);
  };

  const icon = size === 'lg' ? 'w-5 h-5' : 'w-3.5 h-3.5';
  // The three faces share one grid cell, so the button keeps its width while they swap.
  const face = (on: boolean) =>
    `col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 transition duration-300 motion-reduce:transition-none ${
      on ? 'opacity-100 scale-100' : 'opacity-0 scale-75 invisible'
    }`;

  return (
    <>
      <button
        type="button"
        title={title}
        disabled={disabled}
        onClick={copy}
        className={`${button(tone, size)} ${state === 'copied' && tone !== 'primary' ? '!bg-emerald-500/20 !text-emerald-300' : ''} ${
          state === 'failed' ? '!bg-red-500/15 !text-red-300' : ''
        }`}
      >
        <span className="grid">
          <span aria-hidden={state !== 'idle'} className={face(state === 'idle')}>
            {label}
          </span>
          <span aria-hidden={state !== 'copied'} className={face(state === 'copied')}>
            <HiCheck aria-hidden="true" className={icon} /> Copied
          </span>
          <span aria-hidden={state !== 'failed'} className={face(state === 'failed')}>
            <HiExclamationTriangle aria-hidden="true" className={icon} /> Not copied
          </span>
        </span>
      </button>
      <span role="status" className="sr-only">
        {state === 'copied' ? done : state === 'failed' ? failed : ''}
      </span>
    </>
  );
};

export default CopyButton;
