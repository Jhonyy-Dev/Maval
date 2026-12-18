export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : (JSON.parse(v) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or blocked: ignore */
    }
  },
};

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Tiny event bus so any section can open the assistant, send it a message or show the booking card. */
type ChatEvent = { type: 'open' } | { type: 'send'; text: string } | { type: 'book' };
const listeners = new Set<(e: ChatEvent) => void>();
export const chatBus = {
  emit(e: ChatEvent) {
    listeners.forEach((l) => l(e));
  },
  on(l: (e: ChatEvent) => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
