"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { todayLocal } from "@/utils/date";
import type { WeightFormData } from "@/app/_types/weight";

// Same limits as the backend (schemas/weight.ts)
const MIN_WEIGHT_KG = 20;
const MAX_WEIGHT_KG = 500;

const schema = z.object({
  date: z
    .string()
    .min(1, "Wymagana data")
    .refine((date) => date <= todayLocal(), "Data nie może być w przyszłości"),
  weight: z
    .string()
    .min(1, "Wpisz wagę")
    // Accept a comma too: Polish keyboards type "82,4"
    .transform((value) => Number(value.replace(",", ".")))
    .refine(
      (value) => value >= MIN_WEIGHT_KG && value <= MAX_WEIGHT_KG,
      `Waga od ${MIN_WEIGHT_KG} do ${MAX_WEIGHT_KG} kg`,
    ),
});

type Props = {
  onSave: (data: WeightFormData) => Promise<boolean>;
  // Latest logged weight, shown as a hint
  lastWeight?: number;
};

const fieldBoxClass =
  "flex items-center gap-2 h-12 px-3 border-2 border-ink bg-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent";

export const WeightQuickAdd = ({ onSave, lastWeight }: Props) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { date: todayLocal(), weight: "" },
  });

  const onSubmit = async (data: WeightFormData) => {
    const saved = await onSave(data);
    if (saved) {
      // Keep the chosen day, clear only the number
      reset({ date: data.date, weight: "" });
    }
  };

  return (
    <section
      aria-labelledby="weight-quick-add-heading"
      className="border-2 border-ink p-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="weight-quick-add-heading"
          className="text-[13px] font-extrabold uppercase"
        >
          Dodaj wagę
        </h2>
        {lastWeight !== undefined && (
          <span className="font-mono text-[11px] text-ink-muted">
            ost.{" "}
            <span className="font-bold text-ink-soft">
              {lastWeight.toLocaleString("pl-PL")}
            </span>{" "}
            kg
          </span>
        )}
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start"
      >
        <div className="flex flex-col gap-1 sm:w-44">
          <span className={fieldBoxClass}>
            <input
              {...register("date")}
              type="date"
              max={todayLocal()}
              aria-label="Data ważenia"
              aria-invalid={Boolean(errors.date)}
              className="flex-1 min-w-0 bg-transparent font-mono text-[15px] text-ink outline-none"
            />
          </span>
          {errors.date && (
            <span role="alert" className="font-mono text-xs text-accent">
              {errors.date.message}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-1">
          <span className={fieldBoxClass}>
            <input
              {...register("weight")}
              type="text"
              inputMode="decimal"
              placeholder="np. 82,4"
              aria-label="Waga w kilogramach"
              aria-invalid={Boolean(errors.weight)}
              className="flex-1 min-w-0 bg-transparent font-mono text-[15px] text-ink outline-none placeholder:text-ink-muted"
            />
            <span className="font-mono text-sm">kg</span>
          </span>
          {errors.weight && (
            <span role="alert" className="font-mono text-xs text-accent">
              {errors.weight.message}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="min-h-12 px-6 bg-ink text-paper text-sm font-extrabold uppercase hover:bg-accent transition-colors disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting ? "Zapisywanie…" : "Zapisz"}
        </button>
      </form>
    </section>
  );
};
