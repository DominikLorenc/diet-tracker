"use client";

import { useState, useEffect } from "react";
import { formatAmount, pluralPl } from "@/utils/format";
import { toLocalDateString } from "@/utils/date";
import { DateNavigator } from "./DateNavigator";
import { MacroSummary } from "./MacroSummary";
import Link from "next/link";
import { useToastStore } from "@/store/useToastStore";
import { apiClient } from "@/app/lib/apiClient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookPlus,
  Check,
  ChevronDown,
  Copy,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { EditableQuantity } from "./EditableQuantity";
import { CopyMealModal, type CopyMealSource } from "./CopyMealModal";
import { MealActionsMenu } from "./MealActionsMenu";
import { useRecipeDraftStore } from "@/store/useRecipeDraftStore";
import { buildRecipeDraft } from "@/utils/recipeDraft";

export type MealType = "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK";

export interface Product {
  id: string;
  name: string;
  calories: string;
  carbs: string;
  protein: string;
  fat: string;
  createdAt: string;
  imageUrl: string;
  // Per-piece weight (e.g. one egg = 60 g), null when the product has no piece unit.
  gramsPerUnit: string | null;
}

interface RecipeProduct {
  quantity: string;
  product: Product;
}

interface Recipe {
  id: string;
  name: string;
  products: RecipeProduct[];
  steps: string[];
}

interface UserRecipeIngredient {
  quantity: string;
  product: Product;
}

interface UserRecipe {
  id: string;
  name: string;
  userRecipeIngredients: UserRecipeIngredient[];
  steps: string[];
}

export interface DiaryItem {
  id: string;
  diaryEntryId: string;
  productId: string | null;
  recipeId: string | null;
  userRecipeId: string | null;
  mealType: MealType;
  createdAt: string;
  quantity: string;
  isEaten: boolean;
  product: Product | null;
  recipe: Recipe | null;
  userRecipe: UserRecipe | null;
}

function calcRecipeMacros(
  ingredients: { quantity: string; product: Product }[],
  qty: number,
) {
  const totals = ingredients.reduce(
    (sum, rp) => {
      const rpQty = parseFloat(rp.quantity);
      return {
        calories:
          sum.calories + (rpQty / 100) * parseFloat(rp.product.calories),
        protein: sum.protein + (rpQty / 100) * parseFloat(rp.product.protein),
        carbs: sum.carbs + (rpQty / 100) * parseFloat(rp.product.carbs),
        fat: sum.fat + (rpQty / 100) * parseFloat(rp.product.fat),
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  const totalGrams = ingredients.reduce(
    (sum, rp) => sum + parseFloat(rp.quantity),
    0,
  );
  const multiplier = totalGrams > 0 ? qty / totalGrams : 0;
  return {
    calories: totals.calories * multiplier,
    protein: totals.protein * multiplier,
    carbs: totals.carbs * multiplier,
    fat: totals.fat * multiplier,
  };
}

export function getItemMacros(item: DiaryItem) {
  const qty = parseFloat(item.quantity);
  if (item.recipe) return calcRecipeMacros(item.recipe.products, qty);
  if (item.userRecipe)
    return calcRecipeMacros(item.userRecipe.userRecipeIngredients, qty);
  return {
    calories: (qty / 100) * parseFloat(item.product?.calories ?? "0"),
    protein: (qty / 100) * parseFloat(item.product?.protein ?? "0"),
    carbs: (qty / 100) * parseFloat(item.product?.carbs ?? "0"),
    fat: (qty / 100) * parseFloat(item.product?.fat ?? "0"),
  };
}

export interface DiaryEntry {
  id: string;
  date: string;
  userId: string;
  createdAt: string;
  items: DiaryItem[];
}

export type DiaryEntriesResponse = DiaryEntry[];

const MEAL_TYPES: MealType[] = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];

const MEAL_CONFIG: Record<
  MealType,
  { label: string; addTo: string; addEmpty: string }
> = {
  BREAKFAST: {
    label: "Śniadanie",
    addTo: "Dodaj do śniadania",
    addEmpty: "Dodaj śniadanie",
  },
  LUNCH: { label: "Obiad", addTo: "Dodaj do obiadu", addEmpty: "Dodaj obiad" },
  DINNER: {
    label: "Kolacja",
    addTo: "Dodaj do kolacji",
    addEmpty: "Dodaj kolację",
  },
  SNACK: {
    label: "Przekąska",
    addTo: "Dodaj do przekąski",
    addEmpty: "Dodaj przekąskę",
  },
};

const ITEM_FORMS = { one: "pozycja", few: "pozycje", many: "pozycji" };

const OPEN_MEALS_STORAGE_KEY = "diary-open-meals";

export const DiaryDayView = () => {
  const [date, setDate] = useState(new Date());
  // Starts as "all open" so the first client render matches the server-rendered
  // HTML exactly (localStorage doesn't exist on the server). The saved value is
  // applied after mount, see the effect below.
  const [openMeals, setOpenMeals] = useState<Set<MealType>>(
    () => new Set(MEAL_TYPES),
  );
  const [copySource, setCopySource] = useState<CopyMealSource | null>(null);
  // Meal waiting for the "delete whole meal" confirmation (only one at a time)
  const [mealToClear, setMealToClear] = useState<MealType | null>(null);
  const queryClient = useQueryClient();
  const router = useRouter();
  const setRecipeDraft = useRecipeDraftStore((state) => state.setDraft);

  const saveMealAsRecipe = (items: DiaryItem[]) => {
    setRecipeDraft(buildRecipeDraft(items));
    router.push("/dashboard/recipe-builder?userRecipe=true");
  };

  const showToast = useToastStore((state) => state.showToast);

  const dateParam = toLocalDateString(date);

  const {
    data: entries = [],
    isLoading,
    error: queryError,
  } = useQuery({
    queryKey: ["diary", dateParam],
    queryFn: async () => {
      const { data, error: fetchError } = await apiClient.GET("/diary", {
        params: { query: { date: dateParam } },
      });
      if (fetchError) {
        throw new Error(fetchError.message);
      }
      return data.diaryEntries;
    },
  });

  const allItems = entries[0]?.items ?? [];

  // Sync accordion state from localStorage — a client-only API, so this can
  // only happen after mount, not during the lazy useState initializer above
  // (that would run during SSR/hydration and cause a mismatch, see comment there).
  useEffect(() => {
    const saved = localStorage.getItem(OPEN_MEALS_STORAGE_KEY);
    if (!saved) return;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with an external system (localStorage) on mount, not derived render state
      setOpenMeals(new Set(JSON.parse(saved) as MealType[]));
    } catch {
      // ignore malformed stored value, keep default (all open)
    }
  }, []);

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error: deleteError } = await apiClient.DELETE(
        "/diary/{id}/item",
        {
          params: { path: { id } },
        },
      );
      if (deleteError) {
        throw new Error(deleteError.message);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["diary"] });
      showToast("success", "Wpis usunięty");
    },
    onError: () => {
      showToast(
        "error",
        "Nie udało się usunąć wpisu",
        "Spróbuj ponownie lub odśwież stronę",
      );
    },
  });

  const clearMealMutation = useMutation({
    mutationFn: async (mealType: MealType) => {
      const { error: clearError } = await apiClient.DELETE("/diary/meal", {
        params: { query: { date: dateParam, mealType } },
      });
      if (clearError) {
        throw new Error(clearError.message);
      }
    },
    onSuccess: () => {
      setMealToClear(null);
      queryClient.invalidateQueries({ queryKey: ["diary"] });
      showToast("success", "Posiłek usunięty");
    },
    onError: () => {
      showToast(
        "error",
        "Nie udało się usunąć posiłku",
        "Spróbuj ponownie lub odśwież stronę",
      );
    },
  });

  const toggleMeal = (mealType: MealType) => {
    setOpenMeals((prev) => {
      const next = new Set(prev);
      if (next.has(mealType)) {
        next.delete(mealType);
      } else {
        next.add(mealType);
      }
      localStorage.setItem(
        OPEN_MEALS_STORAGE_KEY,
        JSON.stringify(Array.from(next)),
      );
      return next;
    });
  };

  const quantityMutation = useMutation({
    mutationFn: async ({ id, quantity }: { id: string; quantity: number }) => {
      const { error: updateError } = await apiClient.PATCH(
        "/diary/{id}/quantity",
        {
          params: { path: { id } },
          body: { quantity },
        },
      );
      if (updateError) {
        throw new Error(updateError.message);
      }
    },
    // Optimistic update: rewrite the cached quantity right away so the row macros
    // and MacroSummary recalc before the request resolves.
    onMutate: async ({ id, quantity }) => {
      await queryClient.cancelQueries({ queryKey: ["diary", dateParam] });
      const previous = queryClient.getQueryData<DiaryEntriesResponse>([
        "diary",
        dateParam,
      ]);
      queryClient.setQueryData<DiaryEntriesResponse>(
        ["diary", dateParam],
        (old) =>
          old?.map((entry) => ({
            ...entry,
            items: entry.items.map((item) =>
              item.id === id ? { ...item, quantity: String(quantity) } : item,
            ),
          })),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      // Roll back to the exact snapshot taken in onMutate.
      if (context?.previous) {
        queryClient.setQueryData(["diary", dateParam], context.previous);
      }
      showToast(
        "error",
        "Nie udało się zaktualizować ilości",
        "Spróbuj ponownie lub odśwież stronę",
      );
    },
    // Resync with the server regardless of outcome.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["diary", dateParam] });
    },
  });

  const eatenMutation = useMutation({
    mutationFn: async ({ id, isEaten }: { id: string; isEaten: boolean }) => {
      const { error: updateError } = await apiClient.PATCH(
        "/diary/{id}/eaten",
        {
          params: { path: { id } },
          body: { isEaten },
        },
      );
      if (updateError) {
        throw new Error(updateError.message);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["diary"] });
    },
    onError: () => {
      showToast(
        "error",
        "Nie udało się zaktualizować statusu",
        "Spróbuj ponownie lub odśwież stronę",
      );
    },
  });

  return (
    <div className="flex flex-col gap-5 px-4 pt-5 pb-8 sm:px-8 sm:pt-6 max-w-[1280px]">
      <DateNavigator
        title="Dziennik"
        date={date}
        onDateChange={(nextDate) => {
          // A pending "delete meal" confirmation belongs to the day it was opened on
          setMealToClear(null);
          setDate(nextDate);
        }}
      />

      {queryError && (
        <p role="alert" className="font-mono text-sm text-accent">
          {queryError.message}
        </p>
      )}

      <div className="grid gap-6 lg:gap-8 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
        <div className="lg:order-2 lg:sticky lg:top-6">
          <MacroSummary items={allItems.filter((item) => item.isEaten)} />
        </div>

        <div
          className={`grid gap-7 2xl:grid-cols-2 2xl:gap-x-6 content-start transition-opacity ${
            isLoading ? "opacity-50" : ""
          }`}
        >
          {MEAL_TYPES.map((mealType) => {
            const items = allItems.filter((item) => item.mealType === mealType);
            const mealKcal = items.reduce(
              (sum, item) => sum + getItemMacros(item).calories,
              0,
            );
            const eatenCount = items.filter((item) => item.isEaten).length;
            // Recipes are skipped when saving a meal as a recipe, so the action needs at least one product
            const hasProducts = items.some((item) => item.product !== null);
            const config = MEAL_CONFIG[mealType];
            const isOpen = openMeals.has(mealType);
            const addHref = `/dashboard/add?mealType=${mealType}&date=${dateParam}`;
            const headingId = `meal-${mealType}`;
            const listId = `meal-list-${mealType}`;

            return (
              <section key={mealType} aria-labelledby={headingId}>
                <div className="flex items-center gap-2 border-b-[5px] border-ink pb-0.5">
                  <h3
                    id={headingId}
                    className="font-display text-[26px] uppercase flex-1"
                  >
                    {config.label}
                  </h3>
                  <span
                    className={`font-mono text-base font-semibold ${
                      items.length === 0 ? "text-ink-muted" : ""
                    }`}
                  >
                    {items.length > 0 ? mealKcal.toFixed(0) : "—"} kcal
                  </span>
                  {items.length > 0 && (
                    <button
                      onClick={() => toggleMeal(mealType)}
                      aria-expanded={isOpen}
                      aria-controls={listId}
                      aria-label={`${isOpen ? "Zwiń" : "Rozwiń"}: ${config.label}`}
                      className="w-11 h-9 flex items-center justify-end cursor-pointer"
                    >
                      <ChevronDown
                        size={18}
                        strokeWidth={2.5}
                        strokeLinecap="square"
                        className="transition-transform duration-300"
                        style={{
                          transform: isOpen ? "rotate(180deg)" : "none",
                        }}
                      />
                    </button>
                  )}
                </div>

                {items.length === 0 ? (
                  <Link
                    href={addHref}
                    className="flex items-center justify-between min-h-14 mt-2 px-3.5 border-2 border-dashed border-ink text-sm font-extrabold uppercase tracking-wide hover:bg-card transition-colors"
                  >
                    <span>Pusto. {config.addEmpty}</span>
                    <Plus size={18} strokeWidth={3} strokeLinecap="square" />
                  </Link>
                ) : (
                  <>
                    {!isOpen && (
                      <p className="font-mono text-xs py-1.5 border-b border-ink">
                        {pluralPl(items.length, ITEM_FORMS)} ·{" "}
                        {eatenCount === items.length
                          ? "wszystkie zjedzone"
                          : `zjedzone ${eatenCount} z ${items.length}`}
                      </p>
                    )}
                    <div
                      id={listId}
                      className="grid transition-[grid-template-rows] duration-300 ease-in-out"
                      style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                    >
                      <div className="overflow-hidden min-h-0">
                        <ul>
                          {items.map((item) => (
                            <DiaryItemRow
                              key={item.id}
                              item={item}
                              onToggleEaten={() =>
                                eatenMutation.mutate({
                                  id: item.id,
                                  isEaten: !item.isEaten,
                                })
                              }
                              onUpdateQuantity={(quantity) =>
                                quantityMutation.mutate({
                                  id: item.id,
                                  quantity,
                                })
                              }
                              onDelete={() => deleteMutation.mutate(item.id)}
                            />
                          ))}
                        </ul>
                        {/* Meal actions: add is the primary one, the secondary ones live in the "⋯" menu */}
                        <div className="flex items-center justify-between gap-3">
                          <Link
                            href={addHref}
                            className="inline-flex items-center gap-1.5 min-h-11 text-sm font-extrabold uppercase tracking-wide text-accent hover:text-accent-hover"
                          >
                            <Plus
                              size={16}
                              strokeWidth={3}
                              strokeLinecap="square"
                            />
                            {config.addTo}
                          </Link>
                          <MealActionsMenu
                            mealLabel={config.label}
                            actions={[
                              {
                                label: "Kopiuj posiłek",
                                icon: (
                                  <Copy
                                    size={16}
                                    strokeWidth={2.5}
                                    strokeLinecap="square"
                                  />
                                ),
                                onSelect: () =>
                                  setCopySource({
                                    date: dateParam,
                                    mealType,
                                    itemCount: items.length,
                                  }),
                              },
                              ...(hasProducts
                                ? [
                                    {
                                      label: "Zapisz jako przepis",
                                      icon: (
                                        <BookPlus
                                          size={16}
                                          strokeWidth={2.5}
                                          strokeLinecap="square"
                                        />
                                      ),
                                      onSelect: () => saveMealAsRecipe(items),
                                    },
                                  ]
                                : []),
                              {
                                label: "Usuń posiłek",
                                icon: (
                                  <Trash2
                                    size={16}
                                    strokeWidth={2.5}
                                    strokeLinecap="square"
                                  />
                                ),
                                onSelect: () => setMealToClear(mealType),
                              },
                            ]}
                          />
                        </div>
                        {mealToClear === mealType && (
                          <div
                            role="alert"
                            className="flex items-center gap-3 mb-2 border-2 border-accent px-3 py-2 text-sm"
                          >
                            <span className="flex-1 min-w-0 font-bold">
                              Usunąć cały posiłek „{config.label}” (
                              {pluralPl(items.length, ITEM_FORMS)})?
                            </span>
                            <button
                              type="button"
                              onClick={() => clearMealMutation.mutate(mealType)}
                              disabled={clearMealMutation.isPending}
                              className="min-h-10 px-3 bg-accent text-white text-xs font-extrabold uppercase disabled:opacity-60 cursor-pointer"
                            >
                              {clearMealMutation.isPending ? "Usuwam…" : "Usuń"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setMealToClear(null)}
                              disabled={clearMealMutation.isPending}
                              className="min-h-10 px-3 border-2 border-ink text-xs font-extrabold uppercase disabled:opacity-60 cursor-pointer"
                            >
                              Anuluj
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {/* Mounted only while open, so the form starts fresh for every meal */}
      {copySource && (
        <CopyMealModal
          source={copySource}
          onClose={() => setCopySource(null)}
        />
      )}
    </div>
  );
};

type DiaryItemRowProps = {
  item: DiaryItem;
  onToggleEaten: () => void;
  onUpdateQuantity: (quantity: number) => void;
  onDelete: () => void;
};

function DiaryItemRow({
  item,
  onToggleEaten,
  onUpdateQuantity,
  onDelete,
}: DiaryItemRowProps) {
  const macros = getItemMacros(item);
  const name = item.recipe?.name ?? item.userRecipe?.name ?? item.product?.name;
  const isRecipe = Boolean(item.recipe || item.userRecipe);
  const [expanded, setExpanded] = useState(false);
  // Inline confirmation instead of window.confirm: the X arms it, the bar below confirms or cancels
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const macroDetails = [
    `B ${macros.protein.toFixed(0)}`,
    `W ${macros.carbs.toFixed(0)}`,
    `T ${macros.fat.toFixed(0)}`,
  ].join(" · ");

  return (
    <li
      className={`border-b border-ink ${item.isEaten ? "" : "text-ink-muted"}`}
    >
      <div className="group flex items-center gap-2.5 min-h-[52px]">
        <button
          onClick={onToggleEaten}
          aria-pressed={item.isEaten}
          aria-label={
            item.isEaten
              ? `Oznacz jako niezjedzone: ${name}`
              : `Oznacz jako zjedzone: ${name}`
          }
          className="w-11 h-11 -ml-2.5 shrink-0 flex items-center justify-center cursor-pointer"
        >
          <span
            className={`w-6 h-6 border-2 border-ink flex items-center justify-center transition-colors ${
              item.isEaten ? "bg-ink text-paper" : "bg-card"
            }`}
          >
            {item.isEaten && (
              <Check size={14} strokeWidth={4} strokeLinecap="square" />
            )}
          </span>
        </button>
        {isRecipe ? (
          // The whole name area toggles the recipe details, like an accordion
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="flex items-center gap-1.5 flex-1 min-w-0 text-left cursor-pointer"
          >
            <span className="flex flex-col flex-1 min-w-0">
              <span className="text-[15px] font-bold truncate">{name}</span>
              <span className="font-mono text-[11px]">
                {`przepis · ${macroDetails}`}
              </span>
            </span>
            <ChevronDown
              size={16}
              strokeWidth={2.5}
              strokeLinecap="square"
              className={`shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        ) : (
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-[15px] font-bold truncate">{name}</span>
            <span className="font-mono text-[11px]">
              {
                <>
                  <EditableQuantity
                    quantity={item.quantity}
                    gramsPerUnit={item.product?.gramsPerUnit}
                    onSave={onUpdateQuantity}
                  />
                  {` · ${macroDetails}`}
                </>
              }
            </span>
          </div>
        )}
        <span className="font-mono text-[15px] font-semibold">
          {macros.calories.toFixed(0)}
        </span>
        <button
          onClick={() => setConfirmingDelete(true)}
          aria-label={`Usuń: ${name}`}
          aria-expanded={confirmingDelete}
          className={`w-11 h-11 -mr-2 shrink-0 flex items-center justify-center hover:text-accent transition-colors cursor-pointer ${
            confirmingDelete ? "text-accent" : "text-ink-muted"
          }`}
        >
          <X size={16} strokeWidth={2.5} strokeLinecap="square" />
        </button>
      </div>
      {confirmingDelete && (
        <div
          role="alert"
          className="flex items-center gap-3 mb-2 border-2 border-accent px-3 py-2 text-sm text-ink"
        >
          <span className="flex-1 min-w-0 font-bold">
            Usunąć „{name}” z dziennika?
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmingDelete(false);
              onDelete();
            }}
            className="min-h-10 px-3 bg-accent text-white text-xs font-extrabold uppercase cursor-pointer"
          >
            Usuń
          </button>
          <button
            type="button"
            onClick={() => setConfirmingDelete(false)}
            className="min-h-10 px-3 border-2 border-ink text-xs font-extrabold uppercase cursor-pointer"
          >
            Anuluj
          </button>
        </div>
      )}
      {expanded && <DiaryRecipeDetails item={item} />}
    </li>
  );
}

// Ingredients scaled to the eaten amount, plus the cooking steps
function DiaryRecipeDetails({ item }: { item: DiaryItem }) {
  const ingredients =
    item.recipe?.products ?? item.userRecipe?.userRecipeIngredients ?? [];
  const steps = item.recipe?.steps ?? item.userRecipe?.steps ?? [];
  const totalGrams = ingredients.reduce(
    (sum, ing) => sum + parseFloat(ing.quantity),
    0,
  );
  // Diary stores eaten grams of the whole dish, so each ingredient shrinks by the same ratio
  const ratio = totalGrams > 0 ? parseFloat(item.quantity) / totalGrams : 0;

  return (
    <div className="pb-3 pl-9 flex flex-col gap-3 text-ink">
      {ingredients.length > 0 && (
        <div>
          <h4 className="text-xs font-extrabold uppercase border-b-[3px] border-ink pb-0.5">
            Składniki · {formatAmount(parseFloat(item.quantity))} g
          </h4>
          <ul>
            {ingredients.map((ing) => (
              <li
                key={ing.product.id}
                className="flex justify-between gap-3 py-1 border-b border-ink/30 text-sm"
              >
                <span>{ing.product.name}</span>
                <span className="font-mono">
                  {formatAmount(parseFloat(ing.quantity) * ratio)} g
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {steps.length > 0 && (
        <div>
          <h4 className="text-xs font-extrabold uppercase border-b-[3px] border-ink pb-0.5">
            Jak to zrobić
          </h4>
          <ol>
            {steps.map((step, index) => (
              <li key={index} className="flex gap-3 py-1 text-sm">
                <span className="font-mono text-xs font-semibold pt-0.5">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
