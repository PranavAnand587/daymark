import { create } from "zustand";

interface UIState {
  selectedTaskId: string | null;
  /** Task whose panel is playing its exit animation. */
  closingTaskId: string | null;
  /** True when the panel opened from closed, so it slides in once rather than on every task switch. */
  panelEnter: boolean;
  captureOpen: boolean;
  searchOpen: boolean;
  openTask: (id: string) => void;
  closeTask: () => void;
  finishCloseTask: () => void;
  openCapture: () => void;
  closeCapture: () => void;
  openSearch: () => void;
  closeSearch: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  selectedTaskId: null,
  closingTaskId: null,
  panelEnter: false,
  captureOpen: false,
  searchOpen: false,
  openTask: (id) => set((state) => ({ selectedTaskId: id, closingTaskId: null, panelEnter: state.selectedTaskId === null })),
  closeTask: () => set((state) => ({ selectedTaskId: null, closingTaskId: state.selectedTaskId })),
  finishCloseTask: () => set({ closingTaskId: null }),
  openCapture: () => set({ captureOpen: true }),
  closeCapture: () => set({ captureOpen: false }),
  openSearch: () => set({ searchOpen: true }),
  closeSearch: () => set({ searchOpen: false }),
}));
