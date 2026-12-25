import { create } from "zustand";

interface Departure {
  proceed: () => void;
  confirmLabel: string;
}

interface DraftGuard {
  dirty: boolean;
  /** An action waiting for the user to give up their draft. */
  pending: Departure | null;
  setDirty: (dirty: boolean) => void;
  /** Runs the action now, or asks first when a draft would be lost. */
  leave: (proceed: () => void, confirmLabel: string) => void;
  stay: () => void;
  discard: () => void;
}

export const useDraftGuard = create<DraftGuard>()((set, get) => ({
  dirty: false,
  pending: null,
  setDirty: (dirty) => set({ dirty }),
  leave: (proceed, confirmLabel) => {
    if (get().dirty) set({ pending: { proceed, confirmLabel } });
    else proceed();
  },
  stay: () => set({ pending: null }),
  discard: () => {
    const { pending } = get();
    set({ pending: null, dirty: false });
    pending?.proceed();
  },
}));
