import React, { useRef } from 'react';
import { HiMagnifyingGlass, HiXMark } from 'react-icons/hi2';
import { FIELD } from './ui';

interface Props {
  /** What is searched, such as "Search files". */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What the search found, or that nothing matches. Read out to screen readers. */
  note?: string;
}

/** A search box with a button, and the Escape key, to clear it. */
const SearchField: React.FC<Props> = ({ label, value, onChange, note = '' }) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <div className="relative">
        <HiMagnifyingGlass
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 w-4 h-4 -translate-y-1/2 text-slate-500"
        />
        <input
          ref={input}
          type="search"
          dir="auto"
          aria-label={label}
          placeholder={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || !value) return;
            e.preventDefault();
            e.stopPropagation(); // the panel around it closes on Escape too
            onChange('');
          }}
          className={`${FIELD} w-full py-2 pl-9 pr-10 text-sm [&::-webkit-search-cancel-button]:hidden`}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => {
              onChange('');
              input.current?.focus();
            }}
            className="absolute right-1 top-1/2 grid place-items-center w-8 h-8 -translate-y-1/2 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <HiXMark aria-hidden="true" className="w-4 h-4" />
          </button>
        )}
      </div>
      <p role="status" className="px-1 pt-1 text-xs text-slate-500 empty:hidden">
        {note}
      </p>
    </div>
  );
};

export default SearchField;
