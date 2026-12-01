"use client";

import { useId } from "react";
import { X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Modal } from "@/app/_components/shared/Modal";
import { apiClient } from "@/app/lib/apiClient";
import { MEAL_LABELS } from "@/app/lib/mealTypes";
import { useToastStore } from "@/store/useToastStore";
import { pluralPl } from "@/utils/format";
import { parseLocalDate, toLocalDateString, todayLocal } from "@/utils/date";
import type { MealType } from "./DiaryDayView";

const MEAL_TYPES: MealType[] = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];
const ITEM_FORMS = { one: "pozycję", few: "pozycje", many: "pozycji" };

export type CopyMealSource = {
  date: string; // "YYYY-MM-DD", local
  mealType: MealType;
  itemCount: number;
};

type Props = {
  source: CopyMealSource;
  onClose: () => void;
};

// Mirrors the backend rule: the only invalid target is the source meal itself
const buildSchema = (source: CopyMealSource) =>
  z
    .object({
      targetDate: z.string().min(1, "Wybierz datę"),
      targetMealType: z.enum(MEAL_TYPES),
    })
    .refine(
      (data) =>
        data.targetDate !== source.date ||
        data.targetMealType !== source.mealType,
      {
        message: "Wybierz inny dzień lub inny posiłek",
        path: ["targetMealType"],
      },
    );

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

const nextDay = (date: string): string => {
  const day = parseLocalDate(date);
  day.setDate(day.getDate() + 1);
  return toLocalDateString(day);
};

// e.g. "śr., 2 gru"
const formatDay = (date: string): string =>
  parseLocalDate(date).toLocaleDateString("pl-PL", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

const fieldBoxClass =
  "flex items-center gap-2 h-12 px-3 border-2 border-ink bg-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent";

export const CopyMealModal = ({ source, onClose }: Props) => {
  const titleId = useId();
  const queryClient = useQueryClient();
  const showToast = useToastStore((state) => state.showToast);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(buildSchema(source)),
    defaultValues: {
      targetDate: nextDay(source.date),
      targetMealType: source.mealType,
    },
  });

  const copyMutation = useMutation({
    mutationFn: async ({ targetDate, targetMealType }: FormValues) => {
      const { data, error } = await apiClient.POST("/diary/copy-meal", {
        body: {
          sourceDate: source.date,
          sourceMealType: source.mealType,
          targetDate,
          targetMealType,
          // Same rule as adding a product: today counts as eaten, other days as planned
          isEaten: targetDate === todayLocal(),
        },
      });
      if (error) throw new Error(error.message);
      return data.copiedCount;
    },
    onSuccess: (copiedCount, { targetDate, targetMealType }) => {
      queryClient.invalidateQueries({ queryKey: ["diary"] });
      showToast(
        "success",
        "Skopiowano!",
        `${pluralPl(copiedCount, ITEM_FORMS)} → ${MEAL_LABELS[targetMealType]}, ${formatDay(targetDate)}`,
      );
      onClose();
    },
    onError: () => {
      showToast(
        "error",
        "Nie udało się skopiować posiłku",
        "Spróbuj ponownie lub odśwież stronę",
      );
    },
  });

  return (
    <Modal open onClose={onClose} labelledBy={titleId}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="font-display text-[34px] leading-none">
          Kopiuj posiłek
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="w-11 h-11 shrink-0 flex items-center justify-center border-2 border-ink hover:bg-ink hover:text-paper transition-colors cursor-pointer"
          aria-label="Zamknij"
        >
          <X size={18} strokeWidth={2.5} strokeLinecap="square" />
        </button>
      </div>
      <div className="rule-thick mt-3 mb-4" />

      <p className="font-mono text-xs mb-4">
        {MEAL_LABELS[source.mealType]} · {formatDay(source.date)} ·{" "}
        {pluralPl(source.itemCount, ITEM_FORMS)}
      </p>

      <form
        onSubmit={handleSubmit((values) => copyMutation.mutate(values))}
        className="flex flex-col gap-4"
      >
        <label className="flex flex-col gap-1">
          <span className="text-[13px] font-extrabold uppercase">
            Na który dzień
          </span>
          <span className={fieldBoxClass}>
            <input
              {...register("targetDate")}
              type="date"
              aria-invalid={Boolean(errors.targetDate)}
              className="flex-1 min-w-0 bg-transparent font-mono text-[15px] text-ink outline-none"
            />
          </span>
          {errors.targetDate && (
            <span role="alert" className="font-mono text-xs text-accent">
              {errors.targetDate.message}
            </span>
          )}
        </label>

        <fieldset className="flex flex-col gap-1">
          <legend className="text-[13px] font-extrabold uppercase mb-1">
            Do którego posiłku
          </legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MEAL_TYPES.map((mealType) => (
              <label
                key={mealType}
                className="flex items-center justify-center min-h-12 px-2 border-2 border-ink text-sm font-extrabold uppercase cursor-pointer hover:bg-card has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent transition-colors"
              >
                <input
                  {...register("targetMealType")}
                  type="radio"
                  value={mealType}
                  className="sr-only"
                />
                {MEAL_LABELS[mealType]}
              </label>
            ))}
          </div>
          {errors.targetMealType && (
            <span role="alert" className="font-mono text-xs text-accent">
              {errors.targetMealType.message}
            </span>
          )}
        </fieldset>

        <div className="rule-medium mt-1" />

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-12 border-2 border-ink text-sm font-extrabold uppercase hover:bg-card transition-colors cursor-pointer"
          >
            Anuluj
          </button>
          <button
            type="submit"
            disabled={copyMutation.isPending}
            className="flex-[2] min-h-12 bg-ink text-paper text-sm font-extrabold uppercase hover:bg-accent transition-colors disabled:opacity-50 cursor-pointer"
          >
            {copyMutation.isPending ? "Kopiowanie…" : "Kopiuj"}
          </button>
        </div>
      </form>
    </Modal>
  );
};
