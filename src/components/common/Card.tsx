// src/components/common/Card.tsx
import React from 'react';

interface CardProps {
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ title, children, className }) => (
  <div className={`bg-white dark:bg-gray-800 rounded-xl shadow-lg p-4 md:p-6 mb-4 border border-gray-200 dark:border-gray-700 transition-all ${className ?? ''}`}>
    {title && <h2 className="font-bold text-xl mb-3 text-blue-700 dark:text-blue-300 flex items-center gap-2">{title}</h2>}
    <div className="space-y-2">{children}</div>
  </div>
);
