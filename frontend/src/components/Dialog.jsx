import { useId, useLayoutEffect, useRef } from 'react';

// A native dialog: the browser keeps the focus inside, and everything behind it
// cannot be used meanwhile.
export default function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    // Closing it, and not only removing it, returns the focus to where it was.
    return () => dialog.close();
  }, []);

  const cancel = (event) => {
    event.preventDefault();
    onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={cancel}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] animate-rise overflow-y-auto rounded-[18px] border border-line bg-surface p-6 text-ink"
    >
      <h2 id={titleId} className="mb-4 text-2xl font-semibold wrap-anywhere">{title}</h2>
      {children}
    </dialog>
  );
}
