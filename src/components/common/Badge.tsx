// src/components/common/Badge.tsx
import React from 'react';

interface BadgeProps {
  color?: 'primary' | 'warning' | 'success' | 'error';
  children: React.ReactNode;
  className?: string;
}

const colorMap = {
  primary: 'bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 border border-blue-300 dark:border-blue-700',
  warning: 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200 border border-yellow-300 dark:border-yellow-700',
  success: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200 border border-green-300 dark:border-green-700',
  error: 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200 border border-red-300 dark:border-red-700',
};

export const Badge: React.FC<BadgeProps> = ({ color = 'primary', children, className }) => (
  <span className={`inline-block px-2 md:px-3 py-1 rounded-full text-xs font-semibold shadow-sm ${colorMap[color]} ${className ?? ''}`}>
    {children}
  </span>
);
