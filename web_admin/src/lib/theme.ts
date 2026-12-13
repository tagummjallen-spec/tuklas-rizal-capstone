/** Light / dark theme for the LGU Web Portal. */

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'tuklas:theme';

function prefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** Saved choice first, then the operating-system preference. */
export function readTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Storage blocked: fall back to the system setting.
  }
  return prefersDark() ? 'dark' : 'light';
}

/** Applies the theme to <html>; `dark:` utilities then match. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The theme still applies for this page load.
  }
}
