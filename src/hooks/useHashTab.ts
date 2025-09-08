import { useEffect, useState, useMemo } from 'react';

// Keeps a tab value in sync with location.hash (#tabId)
export function useHashTab(defaultTab: string, valid: string[]) {
  const [tab, setTab] = useState(defaultTab);

  const validJoined = useMemo(() => valid.join('|'), [valid]);

  useEffect(() => {
    const apply = () => {
      const h = window.location.hash.slice(1);
      if (h && valid.includes(h)) {
        setTab(h);
      }
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [validJoined]);

  useEffect(() => {
    const current = window.location.hash.slice(1);
    if (current !== tab) {
      history.replaceState(null, '', '#' + tab);
    }
  }, [tab]);

  return [tab, setTab] as const;
}
