// Keeps your reef in this browser so you can come back to it.
const STORE = 'reef-save';
const OFF = 'reef-save-off';
const VERSION = 1;

export function createSaves() {
  let enabled = true;
  try { enabled = localStorage.getItem(OFF) !== '1'; } catch { /* storage blocked */ }
  return {
    get enabled() { return enabled; },
    setEnabled(on) {
      enabled = on;
      try { localStorage.setItem(OFF, on ? '0' : '1'); } catch { /* storage blocked */ }
    },
    /** The saved reef, or null if there is none that can be opened. */
    read() {
      try {
        const data = JSON.parse(localStorage.getItem(STORE));
        return data?.version === VERSION && data.sim?.fish?.length ? data : null;
      } catch {
        return null;
      }
    },
    write(data) {
      if (!enabled) return;
      try { localStorage.setItem(STORE, JSON.stringify({ version: VERSION, ...data })); } catch { /* storage blocked or full */ }
    },
    clear() {
      if (!enabled) return;
      try { localStorage.removeItem(STORE); } catch { /* storage blocked */ }
    },
  };
}
