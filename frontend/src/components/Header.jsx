import { Moon, Sun } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';

const page = document.documentElement;
// Many systems switch to dark colours in the evening, while the page is open.
const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)');
function watchSystem(update) {
  systemIsDark.addEventListener('change', update);
  return () => systemIsDark.removeEventListener('change', update);
}

export function ThemeButton() {
  const system = useSyncExternalStore(watchSystem, () => systemIsDark.matches) ? 'dark' : 'light';
  const [choice, setChoice] = useState(page.dataset.theme);
  const next = (choice || system) === 'dark' ? 'light' : 'dark';

  const change = () => {
    // Choosing what the system uses anyway means to follow the system again.
    const chosen = next === system ? '' : next;
    page.dataset.theme = chosen;
    setChoice(chosen);
    try {
      localStorage.setItem('theme', chosen);
    } catch {
      // Storage is blocked, so the choice lasts until the page is closed.
    }
  };

  const Icon = next === 'dark' ? Moon : Sun;
  return (
    <button type="button" onClick={change} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-wash" aria-label={`Use ${next} colours`}>
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}

// One bar stands out, as one server in trouble does.
function Logo() {
  return (
    <svg viewBox="0 0 20 18" className="h-[18px] w-5 shrink-0" aria-hidden="true">
      <path d="M0 18v-6h4v6zM5.3 18v-8h4v8zM16 18v-5h4v5z" className="fill-strip" />
      <path d="M10.7 18V0h4v18z" className="fill-accent" />
    </svg>
  );
}

// With "isCompact", phones show the logo without the name, to make room for the menu.
export default function Header({ home, isCompact = false, children }) {
  return (
    <header className="border-b border-line bg-surface print:hidden">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded-lg focus:bg-surface focus:p-3">Skip to the content</a>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
        <Link to={home} className="flex min-h-11 shrink-0 items-center gap-2.5 text-lg font-bold tracking-tight">
          <Logo />
          <span className={isCompact ? 'max-sm:sr-only' : ''}>Sentinel AI</span>
        </Link>
        {children}
      </div>
    </header>
  );
}
