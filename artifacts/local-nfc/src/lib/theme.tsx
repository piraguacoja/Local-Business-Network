import { createContext, useCallback, useContext, useEffect, useState } from 'react';

/* =============================================================================
   Light, dark, or whatever the phone is set to.

   The choice lives in localStorage and is applied by a small script in
   index.html before the first paint, so a customer opening their card at night
   never gets a white flash. This module keeps React in step with that and
   re-applies on change.

   "System" is the default and stays live: switching the phone to dark at dusk
   moves the app with it.
   ========================================================================== */

export type Theme = 'system' | 'light' | 'dark';

const KEY = 'lnfc_theme';

/** Also inlined in index.html — keep the two in step. */
function apply(theme: Theme) {
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  // Tells the browser which palette to use for form controls and scrollbars.
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

function stored(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* private mode; fall through to system */
  }
  return 'system';
}

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** What is actually on screen right now. */
  resolved: 'light' | 'dark';
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'system',
  setTheme: () => {},
  resolved: 'light',
});

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(stored);
  const [resolved, setResolved] = useState<'light' | 'dark'>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );

  useEffect(() => {
    apply(theme);
    setResolved(document.documentElement.classList.contains('dark') ? 'dark' : 'light');

    if (theme !== 'system') return;
    // Follow the phone while it is on "system".
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      apply('system');
      setResolved(mq.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* private mode: the choice lasts for this session only */
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolved }}>{children}</ThemeContext.Provider>
  );
}
