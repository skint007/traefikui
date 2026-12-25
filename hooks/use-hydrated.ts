"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/** False while hydrating, when stored choices such as the active server are not known yet. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
