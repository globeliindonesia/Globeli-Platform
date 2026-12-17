import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** false during server rendering and hydration, true afterwards (for output that depends on the device: time, zone, DOM). */
export function useMounted(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
