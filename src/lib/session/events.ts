// Tells open screens that a saved session changed (upload progress, video ready).

const listeners = new Set<() => void>();

export function onSessionChange(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export const notifySessionChange = () => listeners.forEach((fn) => fn());
