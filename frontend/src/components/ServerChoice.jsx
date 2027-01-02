import Pill from './Pill.jsx';

// Chooses the server that a page is about.
export default function ServerChoice({ servers, chosen, onChoose }) {
  if (servers.length < 2) return null;
  return (
    <div role="group" aria-label="Server" className="grid max-h-56 w-full grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-1.5 overflow-y-auto">
      {servers.map((server) => (
        <button key={server.id} type="button" aria-pressed={server.id === chosen.id} onClick={() => onChoose(server.id)} className="min-w-0 rounded-[10px] border-l-4 border-transparent bg-surface px-3 py-2 text-left leading-snug -outline-offset-3 transition-colors hover:bg-wash aria-pressed:border-accent aria-pressed:bg-wash">
          <span className="block truncate">{server.name}</span>
          <span className="flex items-center gap-1 text-lg"><Pill state={server.status} isShort /><strong>{server.risk ?? '–'}</strong></span>
        </button>
      ))}
    </div>
  );
}
