import { Link } from 'react-router';

export const SOURCE_URL = 'https://github.com/SARTHAK-KAPOOR17/Sentinel-AI';

export default function Footer() {
  return (
    <footer className="border-t border-line print:hidden">
      <nav aria-label="More" className="mx-auto flex max-w-6xl flex-wrap gap-x-8 px-4 py-4 text-muted sm:px-6">
        <a href={SOURCE_URL} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Source code on GitHub</a>
        <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Privacy</Link>
      </nav>
    </footer>
  );
}
