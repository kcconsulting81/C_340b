// src/components/ui/StickyHeader.tsx
import React from 'react';

export const StickyHeader: React.FC = () => (
  <header className="sticky top-0 z-50 bg-white dark:bg-gray-900 shadow flex items-center justify-between px-4 py-2">
    <div className="flex items-center gap-2">
      <img src="/favicon.ico" alt="Eagle Eye 340B" className="h-8 w-8" />
      <span className="font-bold text-xl text-blue-700 dark:text-blue-300">Eagle Eye 340B</span>
    </div>
    <nav className="flex gap-4">
      <a href="/" className="hover:underline">Dashboard</a>
      <a href="/settings" className="hover:underline">Settings</a>
      <a href="/help" className="hover:underline">Help</a>
    </nav>
    <ThemeSwitcher />
  </header>
);

// ThemeSwitcher stub
const ThemeSwitcher: React.FC = () => {
  const [dark, setDark] = React.useState(false);
  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  return (
    <button
      className="ml-4 px-2 py-1 rounded bg-gray-200 dark:bg-gray-700 text-xs"
      onClick={() => setDark(d => !d)}
      aria-label="Toggle dark mode"
    >
      {dark ? '🌙 Dark' : '☀️ Light'}
    </button>
  );
};
