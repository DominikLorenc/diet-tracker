import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SettingsState {
  keepScreenOn: boolean;
  setKeepScreenOn: (keepScreenOn: boolean) => void;
}

// Device-level UI preferences, persisted in localStorage (not tied to the account)
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      keepScreenOn: false,
      setKeepScreenOn: (keepScreenOn) => set({ keepScreenOn }),
    }),
    { name: "diet-tracker-settings" },
  ),
);
