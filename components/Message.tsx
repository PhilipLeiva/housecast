import React from 'react';
import { TEXT } from './ui';

/** What came of an action, under the button that started it. Read out at once when it failed. */
const Message: React.FC<{ message: { text: string; ok: boolean } | null; className?: string }> = ({ message, className = '' }) =>
  message && (
    <p role={message.ok ? 'status' : 'alert'} className={`text-xs break-words ${message.ok ? TEXT.ok : TEXT.error} ${className}`}>
      {message.text}
    </p>
  );

export default Message;
