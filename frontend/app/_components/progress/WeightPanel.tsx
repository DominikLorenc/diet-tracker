"use client";

import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { parseLocalDate, todayLocal } from "@/utils/date";
import { computeWeightTrend, type TrendDirection } from "@/utils/weightTrend";
import type { WeightEntry, WeightFormData } from "@/app/_types/weight";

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
  // Entries from at least the last 14 days, oldest first
  entries: WeightEntry[];
  onSave: (data: WeightFormData) => Promise<boolean>;
};

const TREND_LABEL: Record<TrendDirection, string> = {
  up: "Rośnie",
  down: "Spada",
  stable: "Stabilnie",
  insufficient: "Za mało danych",
};

const TREND_ARROW: Record<TrendDirection, string> = {
  up: "▲",
  down: "▼",
  stable: "■",
  insufficient: "?",
};

const formatKg = (value: number | null): string =>
  value === null
    ? "—"
    : value.toLocaleString("pl-PL", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });

const formatSignedKg = (value: number): string =>
  `${value > 0 ? "+" : value < 0 ? "−" : "±"}${formatKg(Math.abs(value))}`;

// e.g. "dziś", "wczoraj", "3 dni temu"
const formatDaysAgo = (day: string): string => {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const days = Math.round(
    (parseLocalDate(todayLocal()).getTime() - parseLocalDate(day).getTime()) /
      MS_PER_DAY,
  );
  if (days <= 0) return "dziś";
  if (days === 1) return "wczoraj";
  return `${days} dni temu`;
};

const formatDayLabel = (day: string): string =>
  day === todayLocal()
    ? "dziś"
    : parseLocalDate(day).toLocaleDateString("pl-PL", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });

// Per-viewer preference only — the panel works the same without storage
const SHOW_TREND_STORAGE_KEY = "progress.showWeightTrend";

const readShowTrend = (): boolean => {
  try {
    return localStorage.getItem(SHOW_TREND_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

const saveShowTrend = (value: boolean) => {
  try {
    localStorage.setItem(SHOW_TREND_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Storage blocked (private mode): the toggle still works for this visit
  }
};

const StatRow = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-ink text-sm">
    <span className="font-bold">{label}</span>
    <span className="font-mono font-semibold">{value}</span>
  </div>
);

export const WeightPanel = ({ entries, onSave }: Props) => {
  const today = todayLocal();
  const headingId = useId();
  const [editingDate, setEditingDate] = useState(false);
  // Hidden by default; read after mount so server and client render the same markup
  const [showTrend, setShowTrend] = useState(false);
  useEffect(() => {
    setShowTrend(readShowTrend());
  }, []);

  const toggleTrend = () => {
    const next = !showTrend;
    setShowTrend(next);
    saveShowTrend(next);
  };

  const latest = entries.at(-1);
  const latestDay = latest?.date.slice(0, 10);
  const trend = computeWeightTrend(entries, today);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { date: today, weight: "" },
  });

  const selectedDate = watch("date");
  const existingForDate = entries.find(
    (entry) => entry.date.slice(0, 10) === selectedDate,
  );

  const onSubmit = async (data: WeightFormData) => {
    const saved = await onSave(data);
    if (saved) {
      // Back to "today" after a save, so the next weigh-in needs only the number
      reset({ date: today, weight: "" });
      setEditingDate(false);
    }
  };

  return (
    <section
      aria-labelledby={headingId}
      className="border-2 border-ink bg-card px-4 pt-2 pb-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id={headingId}
          className="font-display text-[34px] leading-none [font-stretch:75%]"
        >
          Waga
        </h2>
        <button
          type="button"
          role="switch"
          aria-checked={showTrend}
          onClick={toggleTrend}
          className="flex min-h-11 items-center gap-2 font-mono text-xs font-semibold uppercase cursor-pointer"
        >
          Średnia tygodniowa
          <span
            aria-hidden="true"
            className={`relative h-6 w-11 border-2 border-ink transition-colors ${
              showTrend ? "bg-ink" : "bg-paper"
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 transition-all ${
                showTrend ? "left-[22px] bg-paper" : "left-0.5 bg-ink"
              }`}
            />
          </span>
        </button>
      </div>
      <div className="rule-thick mt-2" />

      <div className="mt-3 grid grid-cols-1 gap-6 md:grid-cols-2 *:min-w-0">
        {/* Trend: last 7 days vs the 7 before */}
        <div className="flex flex-col">
          <div className="flex items-end justify-between gap-3">
            {latest ? (
              <span className="font-mono text-[52px] font-semibold leading-none tracking-[-0.04em]">
                {formatKg(latest.weight)}
                <span className="text-lg"> kg</span>
              </span>
            ) : (
              <span className="flex flex-col gap-1 py-1">
                <span className="font-display text-[26px] leading-none uppercase">
                  Brak ważeń
                </span>
                <span className="font-mono text-xs text-ink-muted">
                  z ostatnich 2 tygodni — dodaj pierwsze ważenie
                </span>
              </span>
            )}
            {latestDay && (
              <span className="pb-1 font-mono text-xs text-ink-muted">
                ostatnie ważenie: {formatDaysAgo(latestDay)}
              </span>
            )}
          </div>

          {showTrend && (
            <>
              <div className="mt-3 border-t-2 border-ink">
                <StatRow
                  label="Średnia z 7 dni"
                  value={`${formatKg(trend.recentAverage)} kg`}
                />
                <StatRow
                  label="Poprzednie 7 dni"
                  value={`${formatKg(trend.previousAverage)} kg`}
                />
              </div>

              <div
                className={`mt-3 flex items-center justify-between gap-3 px-3 py-2 ${
                  trend.direction === "insufficient"
                    ? "border-2 border-dashed border-ink-muted"
                    : "bg-ink text-paper"
                }`}
              >
                <span className="text-[13px] font-extrabold uppercase">
                  <span aria-hidden="true">
                    {TREND_ARROW[trend.direction]}{" "}
                  </span>
                  {TREND_LABEL[trend.direction]}
                </span>
                <span className="font-mono text-sm font-semibold">
                  {trend.delta !== null
                    ? `${formatSignedKg(trend.delta)} kg / tydzień`
                    : `ważenia: ${trend.recentCount} + ${trend.previousCount}`}
                </span>
              </div>
              {trend.direction === "insufficient" && (
                <p className="mt-1.5 font-mono text-[11px] text-ink-muted">
                  Potrzeba min. 2 ważeń w każdym z dwóch ostatnich tygodni.
                </p>
              )}
            </>
          )}
        </div>

        {/* Quick add: the daily action, one field + Enter */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          // On phones the daily action comes first, above the stats
          className="order-first flex flex-col gap-2 md:order-none"
          noValidate
        >
          <label
            htmlFor={`${headingId}-weight`}
            className="text-[13px] font-extrabold uppercase"
          >
            Dodaj ważenie
          </label>
          <div className="flex gap-2">
            <span className="flex flex-1 min-w-0 items-center gap-2 h-14 px-3 border-2 border-ink bg-paper focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
              <input
                id={`${headingId}-weight`}
                {...register("weight")}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder={latest ? formatKg(latest.weight) : "np. 82,4"}
                aria-invalid={Boolean(errors.weight)}
                className="flex-1 min-w-0 bg-transparent font-mono text-2xl font-semibold text-ink outline-none placeholder:text-ink-muted placeholder:font-normal"
              />
              <span className="font-mono text-base">kg</span>
            </span>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-14 px-6 bg-ink text-paper text-sm font-extrabold uppercase hover:bg-accent transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? "…" : "Zapisz"}
            </button>
          </div>
          {errors.weight && (
            <span role="alert" className="font-mono text-xs text-accent">
              {errors.weight.message}
            </span>
          )}

          {/* Date stays out of the way: almost every weigh-in is "today" */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs">
            {editingDate ? (
              <>
                <label htmlFor={`${headingId}-date`}>Data:</label>
                <input
                  id={`${headingId}-date`}
                  {...register("date")}
                  type="date"
                  max={today}
                  aria-invalid={Boolean(errors.date)}
                  className="border-2 border-ink bg-paper px-2 py-1 font-mono text-xs text-ink outline-none focus:outline-2 focus:outline-offset-2 focus:outline-accent"
                />
              </>
            ) : (
              <>
                <span>
                  Data:{" "}
                  <span className="font-bold">
                    {formatDayLabel(selectedDate)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingDate(true)}
                  className="min-h-8 underline decoration-dotted underline-offset-2 hover:text-accent hover:decoration-solid cursor-pointer"
                >
                  zmień
                </button>
              </>
            )}
          </div>
          {errors.date && (
            <span role="alert" className="font-mono text-xs text-accent">
              {errors.date.message}
            </span>
          )}

          {existingForDate && (
            <p className="font-mono text-xs text-ink-soft">
              Na ten dzień jest już {formatKg(existingForDate.weight)} kg —
              zapis go nadpisze.
            </p>
          )}
        </form>
      </div>
    </section>
  );
};
