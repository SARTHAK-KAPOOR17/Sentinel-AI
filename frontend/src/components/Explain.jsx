// An explanation for whoever wants one. It stays out of the way until then.
export default function Explain({ title = 'How do I read this?', children }) {
  return (
    <details className="mt-5 max-w-[46rem]">
      <summary className="w-fit py-1 text-accent hover:underline">{title}</summary>
      <div className="mt-2 space-y-2 text-muted">{children}</div>
    </details>
  );
}
