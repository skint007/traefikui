import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_POLLING_INTERVAL_MS } from "@/hooks/refresh-policy";

interface UIState {
  sidebarOpen: boolean;
  pollingInterval: number;
  /** The stored choice, which may no longer exist. Read the active server with useServerScope. */
  activeServerId: string | null | undefined;
  toggleSidebar: () => void;
  setActiveServerId: (id: string | null) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      pollingInterval: DEFAULT_POLLING_INTERVAL_MS,
      activeServerId: undefined,
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setActiveServerId: (id) => set({ activeServerId: id }),
    }),
    {
      name: "traefikui-store",
      partialize: (state) => ({
        activeServerId: state.activeServerId,
        pollingInterval: state.pollingInterval,
      }),
    }
  )
);
