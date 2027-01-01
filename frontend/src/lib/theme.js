import { useState } from 'react';

// Dark is how Sentinel looks. Light is for a bright room or a projector, and each
// browser remembers the choice.
const KEY = 'theme';
function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f5f3fb' : '#0c0820';
}
const read = () => (localStorage.getItem(KEY) === 'light' ? 'light' : 'dark');

export const showTheme = () => apply(read());
export function useTheme() {
  const [theme, setTheme] = useState(read);
  const change = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    localStorage.setItem(KEY, next);
    apply(next);
    setTheme(next);
  };
  return [theme, change];
}
