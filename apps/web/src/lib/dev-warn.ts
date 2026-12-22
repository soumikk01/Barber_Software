/**
 * `console.warn` in development only. Checks `process` existence safely for Vite browser builds.
 */
export function devWarn(...args: unknown[]) {
  if (import.meta.env.PROD) return;
  console.warn(...args);
}
