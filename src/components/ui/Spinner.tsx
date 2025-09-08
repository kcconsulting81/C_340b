// src/components/ui/Spinner.tsx
import React from 'react';

export const Spinner: React.FC<{ size?: number; className?: string }> = ({ size = 32, className }) => (
  <svg
    className={`animate-spin text-blue-500 ${className ?? ''}`}
    width={size}
    height={size}
    viewBox="0 0 50 50"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Loading"
  >
    <circle
      cx="25"
      cy="25"
      r="20"
      stroke="currentColor"
      strokeWidth="5"
      strokeDasharray="31.4 31.4"
      strokeLinecap="round"
      opacity="0.2"
    />
    <circle
      cx="25"
      cy="25"
      r="20"
      stroke="currentColor"
      strokeWidth="5"
      strokeDasharray="31.4 31.4"
      strokeLinecap="round"
      strokeDashoffset="15.7"
    />
  </svg>
);
