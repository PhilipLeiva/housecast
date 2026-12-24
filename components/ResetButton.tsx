import React, { useState } from 'react';
import { button } from './ui';

/** Puts one menu of the settings back to its defaults, after a second press. */
const ResetButton: React.FC<{ what: string; onReset: () => void }> = ({ what, onReset }) => {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="text-center">
      <button
        onClick={() => {
          if (confirming) onReset();
          setConfirming(!confirming);
        }}
        onBlur={() => setConfirming(false)}
        className={button('quietDanger', 'md')}
      >
        {confirming ? 'Click again to confirm reset' : `Reset ${what} settings`}
      </button>
    </div>
  );
};

export default ResetButton;
