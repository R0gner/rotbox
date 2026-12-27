/**
 * Runs what one connection has asked for. If that goes wrong, only this connection ends, with one line in the log:
 * the process goes on, and with it the games of everybody else.
 */
export function guarded(run: () => void, end: () => void, log: (line: string) => void = console.error): void {
  try { run(); } catch (e) {
    log(`connection ended: ${String(e instanceof Error ? (e.stack ?? e.message) : typeof e).replace(/\s+/g, ' ').slice(0, 300)}`);
    end();
  }
}
