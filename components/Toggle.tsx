import React from 'react';

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** One quiet line under the label. */
  description?: string;
  disabled?: boolean;
}

/** A settings row: the label on the left, a switch on the right. A real checkbox underneath, announced as a switch. */
const Toggle: React.FC<Props> = ({ checked, onChange, label, description, disabled = false }) => (
  <label className={`flex items-center gap-4 py-3 ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
    <span className="min-w-0 flex-1">
      <span className="block text-sm text-slate-100">{label}</span>
      {description && <span className="block text-xs text-slate-400">{description}</span>}
    </span>
    <input
      type="checkbox"
      role="switch"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className="peer sr-only"
    />
    <span
      aria-hidden="true"
      className="relative h-7 w-12 shrink-0 rounded-full bg-white/15 transition-colors duration-300 peer-checked:bg-emerald-500 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-400 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-slate-900 after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.22,1,0.36,1)] peer-checked:after:translate-x-5"
    />
  </label>
);

export default Toggle;
