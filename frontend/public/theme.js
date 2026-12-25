// Applies the chosen colours before the page is drawn, so that it does not flash.
// Without a choice, the page follows the system.
try {
  document.documentElement.dataset.theme = localStorage.getItem('theme') ?? '';
} catch {
  // Storage is blocked. The page then always follows the system.
}
