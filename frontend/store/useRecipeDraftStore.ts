import { create } from "zustand";

// Same shape as one ingredient row in the recipe builder form
export type RecipeDraftProduct = {
  productId: string;
  name: string;
  imageUrl: string;
  quantity: number;
};

interface RecipeDraftState {
  products: RecipeDraftProduct[];
  setDraft: (products: RecipeDraftProduct[]) => void;
  clearDraft: () => void;
}

// Hands ingredients from the diary to the recipe builder. Lives in memory only,
// so a page refresh drops it — the user just clicks "Zapisz jako przepis" again.
export const useRecipeDraftStore = create<RecipeDraftState>((set) => ({
  products: [],
  setDraft: (products) => set({ products }),
  clearDraft: () => set({ products: [] }),
}));
