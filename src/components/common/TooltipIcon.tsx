// src/components/common/TooltipIcon.tsx
import React from 'react';

interface TooltipIconProps {
  message: string;
  className?: string;
}

export const TooltipIcon: React.FC<TooltipIconProps> = ({ message, className }) => (
  <span className={`relative group ${className ?? ''}`} tabIndex={0} aria-label={message} role="img">
    <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" className="text-blue-500 inline-block align-middle">
      <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="2" fill="white" />
      <text x="10" y="14" textAnchor="middle" fontSize="12" fill="currentColor">?</text>
    </svg>
    <span className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-max bg-gray-800 text-white text-xs rounded px-2 py-1 opacity-0 group-hover:opacity-100 group-focus:opacity-100 pointer-events-none z-10">
      {message}
    </span>
  </span>
);
