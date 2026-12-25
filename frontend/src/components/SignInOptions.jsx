import { useOptions } from '../queries.js';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-8" aria-hidden="true">
      <path d="M23.5 12.3c0-.9-.1-1.5-.2-2.2H12v4.1h6.5a5.6 5.6 0 0 1-2.4 3.7l3.8 2.9c2.3-2.1 3.6-5.2 3.6-8.5z" fill="#4285f4" />
      <path d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.8-3c-1 .8-2.4 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.3v3.1A12 12 0 0 0 12 24z" fill="#34a853" />
      <path d="M5.2 14.3a7.4 7.4 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z" fill="#fbbc05" />
      <path d="M12 4.8c1.8 0 3 .8 3.7 1.4l3.4-3.3A12 12 0 0 0 1.3 6.6l3.9 3.1c1-2.9 3.7-4.9 6.8-4.9z" fill="#ea4335" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-8 fill-current" aria-hidden="true">
      <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38l-.01-1.49c-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48l-.01 2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0z" />
    </svg>
  );
}

const PROVIDERS = [
  { key: 'google', name: 'Google', Mark: GoogleMark, tile: 'bg-white' },
  { key: 'github', name: 'GitHub', Mark: GitHubMark, tile: 'bg-slate-950 text-white' }
];

// Signing in there is a page of its own, so these are links and not buttons.
export default function SignInOptions() {
  const options = useOptions();
  return PROVIDERS.filter(({ key }) => options[key]).map(({ key, name, Mark, tile }) => (
    <a
      key={key}
      href={`/auth/${key}`}
      className="flex min-h-19 items-center gap-4 rounded-[1.75rem] border border-cyan-300/25 bg-slate-950/35 px-5 py-2.5 transition duration-300 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:shadow-[0_18px_60px_rgb(56_189_248/0.22)]"
    >
      <span className={`grid size-14 shrink-0 place-items-center rounded-[20px] ${tile}`}><Mark /></span>
      <span>
        <span className="block font-semibold">Continue with {name}</span>
        <span className="block text-muted">Sign in securely with {name}</span>
      </span>
    </a>
  ));
}
