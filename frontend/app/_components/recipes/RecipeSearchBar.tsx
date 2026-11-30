"use client";

import { FormEvent, useId, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import {
  RECIPE_CATEGORY_LABELS,
  type RecipeCategory,
  type RecipeCategoryCount,
} from "@/app/lib/recipeCategories";
import { RecipeCategoryList } from "./RecipeCategoryList";

type Props = {
  query: string;
  onQueryChange: (query: string) => void;
  counts: RecipeCategoryCount[];
  selected: RecipeCategory[];
  onToggle: (category: RecipeCategory) => void;
  onClear: () => void;
};

// Hide the on-screen keyboard when the user taps "search" — results are already live
const blurOnSubmit = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
};

/**
 * Search input with the category filter attached to it: a toggle button on
 * the right, a panel that opens under the bar, and removable chips for the
 * categories that are currently applied.
 */
export const RecipeSearchBar = ({
  query,
  onQueryChange,
  counts,
  selected,
  onToggle,
  onClear,
}: Props) => {
  // Open by default when the page was opened with filters already applied (e.g. from the URL)
  const [isFilterOpen, setIsFilterOpen] = useState(selected.length > 0);
  const panelId = useId();

  return (
    <div className="flex flex-col">
      <div className="flex items-stretch">
        <form
          role="search"
          onSubmit={blurOnSubmit}
          className="flex flex-1 min-w-0"
        >
          <label className="flex-1 min-w-0 flex items-center gap-2 h-[52px] px-3 border-2 border-ink bg-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
            <Search
              size={18}
              strokeWidth={2.5}
              strokeLinecap="square"
              aria-hidden="true"
            />
            <span className="sr-only">Szukaj przepisów</span>
            <input
              // "text", not "search": useCollapseOnSearchFocus reacts to text inputs only
              type="text"
              enterKeyHint="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              // Matches the backend limit (recipeListQuerySchema.search max 100)
              maxLength={100}
              placeholder="Szukaj przepisów…"
              className="flex-1 min-w-0 bg-transparent text-base font-semibold text-ink placeholder:text-ink-muted placeholder:font-normal outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Wyczyść wyszukiwanie"
                className="w-8 h-8 -mr-1 shrink-0 flex items-center justify-center cursor-pointer hover:text-accent"
              >
                <X size={16} strokeWidth={2.5} strokeLinecap="square" />
              </button>
            )}
          </label>
        </form>

        <button
          type="button"
          onClick={() => setIsFilterOpen((v) => !v)}
          aria-expanded={isFilterOpen}
          aria-controls={panelId}
          aria-label={
            selected.length > 0
              ? `Filtry, wybrane: ${selected.length}`
              : "Filtry"
          }
          className={`relative shrink-0 w-[52px] border-2 border-l-0 border-ink flex items-center justify-center cursor-pointer transition-colors ${
            isFilterOpen
              ? "bg-ink text-paper"
              : "bg-card hover:bg-ink hover:text-paper"
          }`}
        >
          <SlidersHorizontal
            size={18}
            strokeWidth={2.5}
            strokeLinecap="square"
            aria-hidden="true"
          />
          {selected.length > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 min-w-4 h-4 px-0.5 flex items-center justify-center bg-accent text-white font-mono text-[10px] font-semibold leading-none"
            >
              {selected.length}
            </span>
          )}
        </button>
      </div>

      {isFilterOpen && (
        <div
          id={panelId}
          className="border-2 border-t-0 border-ink bg-card px-3 pb-3"
        >
          <div className="flex items-baseline justify-between pt-3 pb-1">
            <h2 className="text-xs font-extrabold uppercase">
              Kategorie przepisów
            </h2>
            <button
              type="button"
              onClick={() => setIsFilterOpen(false)}
              className="min-h-9 text-xs font-extrabold uppercase underline underline-offset-4 hover:text-accent cursor-pointer"
            >
              Gotowe
            </button>
          </div>
          <RecipeCategoryList
            counts={counts}
            selected={selected}
            onToggle={onToggle}
            onClear={onClear}
          />
        </div>
      )}

      {/* Applied filters stay visible (and removable) while the panel is closed */}
      {!isFilterOpen && selected.length > 0 && (
        <ul
          aria-label="Wybrane kategorie"
          className="flex flex-wrap gap-1.5 pt-2"
        >
          {selected.map((category) => (
            <li key={category}>
              <button
                type="button"
                onClick={() => onToggle(category)}
                aria-label={`Usuń filtr: ${RECIPE_CATEGORY_LABELS[category]}`}
                className="flex items-center gap-1.5 min-h-9 pl-2.5 pr-2 bg-ink text-paper text-xs font-extrabold uppercase cursor-pointer hover:bg-accent transition-colors"
              >
                {RECIPE_CATEGORY_LABELS[category]}
                <X
                  size={14}
                  strokeWidth={3}
                  strokeLinecap="square"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
          {selected.length > 1 && (
            <li>
              <button
                type="button"
                onClick={onClear}
                className="min-h-9 px-1 text-xs font-extrabold uppercase underline underline-offset-4 hover:text-accent cursor-pointer"
              >
                Wyczyść
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
};
