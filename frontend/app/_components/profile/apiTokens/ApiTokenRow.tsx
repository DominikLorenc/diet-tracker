"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/app/lib/apiClient";
import { useToastStore } from "@/store/useToastStore";
import { ApiToken, API_TOKENS_QUERY_KEY } from "./types";

type TokenStatus = "active" | "expired" | "revoked";

const getTokenStatus = (token: ApiToken, now: Date): TokenStatus => {
  if (token.revokedAt) return "revoked";
  if (new Date(token.expiresAt) <= now) return "expired";
  return "active";
};

const STATUS_LABEL: Record<TokenStatus, string> = {
  active: "aktywny",
  expired: "wygasł",
  revoked: "unieważniony",
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

type Props = {
  token: ApiToken;
};

export const ApiTokenRow = ({ token }: Props) => {
  const queryClient = useQueryClient();
  const showToast = useToastStore((state) => state.showToast);
  // Two-step revoke instead of window.confirm: first click arms, second click revokes.
  const [isConfirming, setIsConfirming] = useState(false);

  const status = getTokenStatus(token, new Date());

  const revokeMutation = useMutation({
    mutationFn: async () => {
      const { error } = await apiClient.DELETE("/api-tokens/{id}", {
        params: { path: { id: token.id } },
      });
      if (error) {
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: API_TOKENS_QUERY_KEY });
      showToast("success", "Token unieważniony");
    },
    onError: () => {
      setIsConfirming(false);
      showToast("error", "Nie udało się unieważnić tokenu", "Spróbuj ponownie");
    },
  });

  const handleRevokeClick = () => {
    if (!isConfirming) {
      setIsConfirming(true);
      return;
    }
    revokeMutation.mutate();
  };

  return (
    <li
      className={`flex flex-col sm:flex-row sm:items-center gap-2 py-2.5 border-b border-ink last:border-b-0 ${
        status === "active" ? "" : "text-ink-muted"
      }`}
    >
      <div className="flex-1 min-w-0">
        <p className="font-bold text-sm break-words">{token.name}</p>
        <p className="font-mono text-xs">
          <span className="font-bold uppercase">{STATUS_LABEL[status]}</span>
          {" · "}
          {token.scopes.includes("DIARY_WRITE")
            ? "odczyt + dodawanie"
            : "tylko odczyt"}
          {status === "active" && ` · ważny do ${formatDate(token.expiresAt)}`}
          {status === "revoked" &&
            token.revokedAt &&
            ` · ${formatDate(token.revokedAt)}`}
          {" · "}
          {token.lastUsedAt
            ? `ostatnio użyty ${formatDate(token.lastUsedAt)}`
            : "nigdy nieużyty"}
        </p>
      </div>

      {status === "active" && (
        <button
          type="button"
          onClick={handleRevokeClick}
          onBlur={() => setIsConfirming(false)}
          disabled={revokeMutation.isPending}
          className={`shrink-0 min-h-11 px-3 text-xs font-extrabold uppercase border-2 transition-colors cursor-pointer disabled:opacity-50 ${
            isConfirming
              ? "bg-accent border-accent text-paper"
              : "border-ink text-ink hover:bg-ink hover:text-paper"
          }`}
        >
          {isConfirming ? "Na pewno?" : "Unieważnij"}
        </button>
      )}
    </li>
  );
};
