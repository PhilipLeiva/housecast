import { useId, type ReactNode } from 'react';

export interface Segment<T extends string> {
  value: T;
  label: string;
  /** Full name for screen readers, where the label is a short form. It must contain the label. */
  name?: string;
  icon?: ReactNode;
}

interface Props<T extends string> {
  /** Names the group for screen readers. */
  label: string;
  options: readonly Segment<T>[];
  /** A value that is not among the options selects nothing. */
  value: string;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** lg: the main choice of a screen. */
  size?: 'md' | 'lg';
}

/** One choice out of a few, all in view. Real radio inputs underneath, so arrow keys and screen readers work. */
function Segmented<T extends string>({ label, options, value, onChange, disabled = false, size = 'md' }: Props<T>) {
  const name = useId();
  const index = options.findIndex((o) => o.value === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`relative flex rounded-full bg-white/5 p-1 transition-opacity ${disabled ? 'opacity-40' : ''}`}
    >
      {index >= 0 && (
        <div aria-hidden="true" className="absolute inset-1">
          <div
            className="h-full rounded-full bg-white/15 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${100 / options.length}%`, transform: `translateX(${index * 100}%)` }}
          />
        </div>
      )}
      {options.map((o) => (
        <label key={o.value} className={`relative flex-1 basis-0 min-w-0 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={disabled}
            onChange={() => onChange(o.value)}
            aria-label={o.name}
            className="peer sr-only"
          />
          <span
            className={`flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap text-slate-400 transition-colors peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-400 ${
              disabled ? '' : 'hover:text-slate-200'
            } ${size === 'lg' ? 'min-h-12 text-base' : 'min-h-10 text-xs sm:text-sm'}`}
          >
            {o.icon}
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}

export default Segmented;
