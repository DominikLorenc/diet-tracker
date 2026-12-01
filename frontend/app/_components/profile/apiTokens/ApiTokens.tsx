"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/app/lib/apiClient";
import { CreateApiTokenForm } from "./CreateApiTokenForm";
import { NewApiTokenPanel } from "./NewApiTokenPanel";
import { ApiTokenRow } from "./ApiTokenRow";
import { API_TOKENS_QUERY_KEY } from "./types";

export const ApiTokens = () => {
  // Lives only in component state: gone on "Gotowe" or when the user leaves the page.
  const [newToken, setNewToken] = useState<string | null>(null);

  const {
    data: tokens = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: API_TOKENS_QUERY_KEY,
    queryFn: async () => {
      const { data, error: fetchError } = await apiClient.GET("/api-tokens");
      if (fetchError) {
        throw new Error(fetchError.message);
      }
      return data.apiTokens;
    },
  });

  return (
    <section
      aria-label="Tokeny API"
      className="border-2 border-ink bg-card px-3 pt-1.5 pb-3 flex flex-col gap-3"
    >
      <div>
        <h2 className="font-display text-[34px] leading-none">Tokeny API</h2>
        <div className="rule-thick mt-2" />
        <p className="text-sm mt-2">
          Pozwalają agentom AI (np. Claude przez MCP) czytać Twój dziennik, a
          jeśli pozwolisz — dodawać do niego posiłki.
        </p>
        <p className="font-mono text-xs text-ink-muted">
          Ważne 90 dni · możesz je unieważnić w każdej chwili
        </p>
      </div>

      {newToken ? (
        <NewApiTokenPanel
          token={newToken}
          onDismiss={() => setNewToken(null)}
        />
      ) : (
        <CreateApiTokenForm onCreated={setNewToken} />
      )}

      {isLoading && <p className="font-mono text-sm">Ładowanie…</p>}
      {error && (
        <p role="alert" className="font-mono text-sm text-accent">
          Nie udało się pobrać tokenów
        </p>
      )}
      {!isLoading && !error && tokens.length === 0 && (
        <p className="font-mono text-sm text-ink-muted">
          Nie masz jeszcze żadnych tokenów.
        </p>
      )}
      {tokens.length > 0 && (
        <ul className="border-t-2 border-ink">
          {tokens.map((token) => (
            <ApiTokenRow key={token.id} token={token} />
          ))}
        </ul>
      )}
    </section>
  );
};
