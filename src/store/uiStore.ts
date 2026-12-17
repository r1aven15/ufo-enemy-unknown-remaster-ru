import { create } from 'zustand';

export type BattleMode = 'move' | 'shoot' | 'throw' | 'heal';

interface UIState {
  battleMode: BattleMode;
  aimed: boolean;
  selectedUfoId: string | null;
  showMinimap: boolean;
  showHelp: boolean;
  setBattleMode: (mode: BattleMode) => void;
  setAimed: (v: boolean) => void;
  setSelectedUfo: (id: string | null) => void;
  toggleMinimap: () => void;
  setShowHelp: (v: boolean) => void;
}

export const useUI = create<UIState>()((set) => ({
  battleMode: 'move',
  aimed: true,
  selectedUfoId: null,
  showMinimap: false,
  showHelp: false,
  setBattleMode: (battleMode) => set({ battleMode }),
  setAimed: (aimed) => set({ aimed }),
  setSelectedUfo: (selectedUfoId) => set({ selectedUfoId }),
  toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
  setShowHelp: (showHelp) => set({ showHelp })
}));
