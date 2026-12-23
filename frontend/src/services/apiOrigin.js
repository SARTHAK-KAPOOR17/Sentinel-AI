// In development the backend runs on its own port. A production build uses the
// address it was opened from, unless VITE_API_ORIGIN names a separate backend.
export const API_ORIGIN =
  import.meta.env.VITE_API_ORIGIN || (import.meta.env.DEV ? 'http://localhost:5001' : window.location.origin);
