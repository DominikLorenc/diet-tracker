"use client";

import {
  RECIPE_CATEGORY_LABELS,
  type RecipeCategory,
  type RecipeCategoryCount,
} from "@/app/lib/recipeCategories";

type Props = {
  counts: RecipeCategoryCount[];
  selected: RecipeCategory[];
  onToggle: (category: RecipeCategory) => void;
  onClear: () => void;
};

// Checkbox list of categories with their counts, shown in RecipeSearchBar's filter panel
export const RecipeCategoryList = ({
  counts,
  selected,
  onToggle,
  onClear,
}: Props) => (
  <>
    <ul>
      {counts.map(({ category, count }) => (
        <li key={category} className="border-b border-ink last:border-b-0">
          <label className="flex items-center justify-between gap-3 min-h-11 cursor-pointer">
            <span className="text-[15px]">
              {RECIPE_CATEGORY_LABELS[category]}{" "}
              <span className="font-mono text-ink-muted">({count})</span>
            </span>
            <input
              type="checkbox"
              checked={selected.includes(category)}
              onChange={() => onToggle(category)}
              className="w-5 h-5 accent-ink cursor-pointer"
            />
          </label>
        </li>
      ))}
    </ul>
    {selected.length > 0 && (
      <button
        type="button"
        onClick={onClear}
        className="mt-3 min-h-9 text-xs font-extrabold uppercase underline underline-offset-4 hover:text-accent cursor-pointer"
      >
        Wyczyść filtry
      </button>
    )}
  </>
);
