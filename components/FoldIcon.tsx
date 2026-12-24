import React from 'react';
import { HiChevronRight } from 'react-icons/hi2';

/** The chevron of a folded row, straight inside its `summary`: it turns when the row opens. `small`: before a `SMALL_FOLD` label. */
const FoldIcon: React.FC<{ small?: boolean }> = ({ small }) => (
  <HiChevronRight
    aria-hidden="true"
    className={`${small ? 'w-3.5 h-3.5' : 'w-4 h-4 text-slate-400'} shrink-0 transition-transform duration-300 [details[open]>summary>&]:rotate-90`}
  />
);

export default FoldIcon;
