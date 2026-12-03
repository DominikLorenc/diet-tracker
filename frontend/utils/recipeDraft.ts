import type { RecipeDraftProduct } from "@/store/useRecipeDraftStore";

type DiaryItemLike = {
  quantity: string;
  product: { id: string; name: string; imageUrl: string } | null;
};

// Turns the items of one meal into recipe ingredients:
// - recipes logged in the meal are skipped (only plain products become ingredients),
// - the same product logged twice is merged into one ingredient with summed grams,
// - grams are rounded to whole numbers, min 1, because the recipe API accepts integers only.
export const buildRecipeDraft = (
  items: DiaryItemLike[],
): RecipeDraftProduct[] => {
  const byProductId = new Map<string, RecipeDraftProduct>();

  for (const item of items) {
    if (!item.product) continue;
    const grams = parseFloat(item.quantity);
    const existing = byProductId.get(item.product.id);
    if (existing) {
      existing.quantity += grams;
    } else {
      byProductId.set(item.product.id, {
        productId: item.product.id,
        name: item.product.name,
        imageUrl: item.product.imageUrl ?? "",
        quantity: grams,
      });
    }
  }

  return [...byProductId.values()].map((ingredient) => ({
    ...ingredient,
    quantity: Math.max(1, Math.round(ingredient.quantity)),
  }));
};
