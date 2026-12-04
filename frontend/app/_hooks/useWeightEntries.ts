"use client";
import { useState, useEffect, useCallback } from "react";
import { apiClient } from "@/app/lib/apiClient";
import type { WeightEntry } from "@/app/_types/weight";
import { parseWeightEntry } from "@/app/lib/apiParsers";

export type UseWeightEntriesReturn = {
  weightEntries: WeightEntry[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
};

// Dates are LOCAL calendar days, "YYYY-MM-DD"
export const useWeightEntries = (
  fromStr: string,
  toStr: string,
): UseWeightEntriesReturn => {
  const [weightEntries, setWeightEntries] = useState<WeightEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data, error } = await apiClient.GET("/weight", {
        params: { query: { from: fromStr, to: toStr } },
      });

      if (data) {
        setWeightEntries(data.weightEntries.map(parseWeightEntry));
      }

      if (error) {
        setError(error.message);
      }
    } catch (error) {
      if (error instanceof Error) {
        setError(error.message);
      }
    } finally {
      setLoading(false);
    }
  }, [fromStr, toStr]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { weightEntries, loading, error, refetch: fetchData };
};
