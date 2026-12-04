"use client";

import { useMemo, useState } from "react";
import { PageHeader, pageClass } from "@/app/_components/ui/PageHeader";
import { MeasurementChart } from "@/app/_components/progress/MeasurementChart";
import { MeasurementHistoryTable } from "@/app/_components/progress/MeasurementHistoryTable";
import { MeasurementModal } from "@/app/_components/progress/MeasurementModal";
import { WeightPanel } from "@/app/_components/progress/WeightPanel";
import { useMeasurements } from "@/app/_hooks/useMeasurements";
import { useWeightEntries } from "@/app/_hooks/useWeightEntries";
import type {
  Measurement,
  MeasurementFormData,
} from "@/app/_types/measurements";
import type { WeightFormData } from "@/app/_types/weight";
import { apiClient } from "@/app/lib/apiClient";
import { useToastStore } from "@/store/useToastStore";
import { parseLocalDate, toLocalDateString } from "@/utils/date";
import { trendWindowStart } from "@/utils/weightTrend";

const PRESETS = [
  { id: "30d", label: "30 dni", days: 30 },
  { id: "3m", label: "3 mies.", days: 90 },
  { id: "1y", label: "Rok", days: 365 },
  // ~10 years: the backend caps a weight range at 3660 days
  { id: "all", label: "Wszystko", days: 3650 },
] as const;

type PresetId = (typeof PRESETS)[number]["id"];

const currentDate = new Date();

const todayStr = toLocalDateString(currentDate);

const yesterday = new Date(currentDate);
yesterday.setDate(yesterday.getDate() - 1);

const yesterdayStr = toLocalDateString(yesterday);

// Circumferences are measured weekly; after this many days the add button asks for a new one
const MEASUREMENT_INTERVAL_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const daysSince = (isoDate: string): number =>
  Math.round(
    (parseLocalDate(todayStr).getTime() -
      parseLocalDate(isoDate.slice(0, 10)).getTime()) /
      MS_PER_DAY,
  );

const formatDaysAgo = (days: number): string => {
  if (days <= 0) return "dziś";
  if (days === 1) return "wczoraj";
  return `${days} dni temu`;
};

const headerDate = new Date().toLocaleDateString("pl-PL", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export default function ProgressPage() {
  const [dateTo, setDateTo] = useState<string>(todayStr);
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toLocalDateString(d);
  });
  const [activePreset, setActivePreset] = useState<PresetId>("30d");

  const { measurements, loading, error, refetch } = useMeasurements(
    dateFrom,
    dateTo,
  );
  const {
    weightEntries,
    loading: weightLoading,
    error: weightError,
    refetch: refetchWeight,
  } = useWeightEntries(dateFrom, dateTo);
  // The trend panel always needs the last 14 days, whatever range the charts show
  const { weightEntries: trendEntries, refetch: refetchTrend } =
    useWeightEntries(trendWindowStart(todayStr), todayStr);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMeasurement, setEditingMeasurement] =
    useState<Measurement | null>(null);
  const showToast = useToastStore((state) => state.showToast);

  const handlePreset = (preset: (typeof PRESETS)[number]) => {
    setActivePreset(preset.id);
    const from = new Date();
    from.setDate(from.getDate() - preset.days);
    setDateFrom(toLocalDateString(from));
    setDateTo(todayStr);
  };

  const filtered = useMemo(
    () =>
      measurements
        .filter((m) => {
          const d = m.date.split("T")[0];
          return d >= dateFrom && d <= dateTo;
        })
        .sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
        ),
    [measurements, dateFrom, dateTo],
  );

  // Skips measurements without a value (e.g. thigh before it was tracked)
  const chartData = (
    key: keyof Pick<Measurement, "waist" | "hips" | "arm" | "thigh">,
  ) =>
    [...filtered].reverse().flatMap((m) => {
      const value = m[key];
      return value == null ? [] : [{ date: m.date, value }];
    });

  // Entries come sorted oldest first, which is what the chart expects
  const weightChartData = weightEntries.map((entry) => ({
    date: entry.date,
    value: entry.weight,
  }));

  const lastMeasurement = filtered.at(0);
  const daysSinceMeasurement = lastMeasurement
    ? daysSince(lastMeasurement.date)
    : null;
  const measurementDue =
    daysSinceMeasurement === null ||
    daysSinceMeasurement >= MEASUREMENT_INTERVAL_DAYS;

  const handleSaveWeight = async (data: WeightFormData): Promise<boolean> => {
    const { error } = await apiClient.POST("/weight", { body: data });
    if (error) {
      showToast("error", "Nie udało się zapisać wagi", error.message);
      return false;
    }
    showToast("success", "Waga zapisana!", `${data.weight} kg`);
    refetchWeight();
    refetchTrend();
    return true;
  };

  const openAdd = () => {
    setEditingMeasurement(null);
    setModalOpen(true);
  };

  const openEdit = (m: Measurement) => {
    setEditingMeasurement(m);
    setModalOpen(true);
  };

  const saveMeasurement = async (data: MeasurementFormData) => {
    const { error } = editingMeasurement
      ? await apiClient.PATCH("/measurements/{id}", {
          params: { path: { id: editingMeasurement.id } },
          body: data,
        })
      : await apiClient.POST("/measurements", { body: data });
    return !error;
  };

  // One form, two records: circumferences go to the measurement, weight to that day's weigh-in
  const handleSave = async (data: MeasurementFormData, weight?: number) => {
    const isEdit = editingMeasurement !== null;
    const [measurementSaved, weightResult] = await Promise.all([
      saveMeasurement(data),
      weight === undefined
        ? null
        : apiClient.POST("/weight", { body: { date: data.date, weight } }),
    ]);
    const weightSaved = weightResult === null || !weightResult.error;

    if (!measurementSaved) {
      showToast(
        "error",
        isEdit
          ? "Nie udało się zapisać pomiaru"
          : "Nie udało się dodać pomiaru",
        weight !== undefined && weightSaved
          ? "Waga została zapisana"
          : "Spróbuj ponownie",
      );
    } else if (!weightSaved) {
      showToast(
        "error",
        "Pomiar zapisany, ale waga nie",
        "Dodaj wagę ponownie",
      );
    } else {
      showToast(
        "success",
        isEdit ? "Pomiar zmodyfikowany!" : "Pomiar dodany!",
        weight !== undefined ? `Obwody i waga ${weight} kg` : "Obwody zapisane",
      );
    }

    refetch();
    if (weight !== undefined) {
      refetchWeight();
      refetchTrend();
    }
  };

  const handleDelete = async (_id: string) => {
    const { error } = await apiClient.DELETE("/measurements/{id}", {
      params: { path: { id: _id } },
    });
    if (error) {
      showToast("error", "Nie udało się usunąć pomiaru", "Spróbuj ponownie");
      return;
    }
    showToast("success", "Pomiar został usunięty!", "Pomiar usunięty");
    refetch();
  };

  return (
    <div className={pageClass()}>
      <PageHeader title="Postępy" eyebrow={headerDate} />

      {/* Daily action first: weigh-in + trend */}
      <WeightPanel entries={trendEntries} onSave={handleSaveWeight} />

      {/* Chart range: applies to the weight chart and the circumference charts */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-mono text-xs font-bold uppercase tracking-wide">
          Zakres wykresów
        </span>
        {/* improve this logic */}
        {false && (
          <>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-[2px] text-accent">
                  OD
                </span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setActivePreset("all");
                  }}
                  max={yesterdayStr}
                  className="rounded-lg border border-ink bg-paper px-2.5 py-1.5 font-sans text-xs text-ink outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-[2px] text-accent">
                  DO
                </span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setActivePreset("all");
                  }}
                  max={todayStr}
                  className="rounded-lg border border-ink bg-paper px-2.5 py-1.5 font-sans text-xs text-ink outline-none"
                />
              </div>
            </div>

            <div className="h-4 w-px bg-ink" />
          </>
        )}
        <div
          role="group"
          aria-label="Zakres"
          className="flex border-2 border-ink"
        >
          {PRESETS.map((p, idx) => (
            <button
              key={p.id}
              onClick={() => handlePreset(p)}
              aria-pressed={activePreset === p.id}
              className={`min-h-10 px-4 font-mono text-xs font-semibold uppercase cursor-pointer transition-colors ${
                idx > 0 ? "border-l border-ink" : ""
              } ${activePreset === p.id ? "bg-ink text-paper" : "hover:bg-card"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {(error || weightError) && (
        <p role="alert" className="font-mono text-sm text-accent">
          {error ?? weightError}
        </p>
      )}

      {/* Only the first load blanks the page; refetches keep the old data on screen */}
      {weightLoading && weightEntries.length === 0 ? (
        <p className="font-mono text-sm">Ładowanie...</p>
      ) : (
        <MeasurementChart
          label="WAGA"
          unit="kg"
          color="var(--color-ink)"
          data={weightChartData}
        />
      )}

      {/* Weekly action: circumferences */}
      <section
        aria-labelledby="circumferences-heading"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3 border-b-[5px] border-ink pb-1">
          <div className="flex flex-col gap-0.5">
            <h2
              id="circumferences-heading"
              className="font-display text-[34px] leading-none uppercase [font-stretch:75%]"
            >
              Obwody
            </h2>
            <span className="font-mono text-xs text-ink-soft">
              {daysSinceMeasurement === null
                ? "Brak pomiaru w wybranym zakresie"
                : `Ostatni pomiar: ${formatDaysAgo(daysSinceMeasurement)}`}
              {" · "}co {MEASUREMENT_INTERVAL_DAYS} dni
            </span>
          </div>
          <button
            onClick={openAdd}
            className={`flex items-center gap-1.5 min-h-11 px-4 text-sm font-extrabold uppercase transition-colors cursor-pointer ${
              measurementDue
                ? "bg-accent text-white hover:bg-accent-hover"
                : "border-2 border-ink hover:bg-ink hover:text-paper"
            }`}
          >
            <span aria-hidden="true">+</span>
            {measurementDue ? "Czas na pomiar" : "Dodaj pomiar"}
          </button>
        </div>

        {loading && measurements.length === 0 ? (
          <p className="font-mono text-sm">Ładowanie...</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <MeasurementChart
                label="TALIA"
                unit="cm"
                color="var(--color-ink)"
                data={chartData("waist")}
              />
              <MeasurementChart
                label="BIODRA"
                unit="cm"
                color="var(--color-ink)"
                data={chartData("hips")}
              />
              <MeasurementChart
                label="RAMIĘ"
                unit="cm"
                color="var(--color-ink)"
                data={chartData("arm")}
              />
              <MeasurementChart
                label="UDO"
                unit="cm"
                color="var(--color-ink)"
                data={chartData("thigh")}
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between border-b-2 border-ink pb-0.5">
                <h3 className="font-display text-[22px] uppercase">
                  Historia pomiarów
                </h3>
                <span className="font-mono text-xs">cm</span>
              </div>
              <MeasurementHistoryTable
                measurements={filtered}
                onEdit={openEdit}
                onDelete={handleDelete}
              />
            </div>
          </>
        )}
      </section>

      <MeasurementModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        initialData={editingMeasurement ?? undefined}
        // Limited to the selected date range — older measurements won't show up here
        lastMeasurement={lastMeasurement}
        weightEntries={weightEntries}
      />
    </div>
  );
}
