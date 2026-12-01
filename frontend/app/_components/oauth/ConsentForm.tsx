"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/app/lib/apiClient";
import { Button } from "@/app/_components/ui/Button";
import { Spinner } from "@/app/_components/ui/Spinner";

type Props = { requestId: string };

type Decision = "approve" | "deny";

export const ConsentForm = ({ requestId }: Props) => {
  const [canWriteDiary, setCanWriteDiary] = useState(false);

  const requestQuery = useQuery({
    queryKey: ["oauth-request", requestId],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/oauth/requests/{id}", {
        params: { path: { id: requestId } },
      });
      if (error) throw new Error(error.message);
      return data;
    },
    retry: false,
  });

  const decisionMutation = useMutation({
    mutationFn: async (decision: Decision) => {
      const params = { path: { id: requestId } };
      const { data, error } =
        decision === "approve"
          ? await apiClient.POST("/oauth/requests/{id}/approve", {
              params,
              body: { canWriteDiary },
            })
          : await apiClient.POST("/oauth/requests/{id}/deny", { params });
      if (error) throw new Error(error.message);
      return data.redirectTo;
    },
    // The backend built this URL from the client's registered redirect_uri — the browser
    // leaves for Claude with the one-time code (or access_denied).
    onSuccess: (redirectTo) => window.location.assign(redirectTo),
  });

  if (requestQuery.isPending) {
    return <Spinner />;
  }

  if (requestQuery.isError) {
    return (
      <p role="alert" className="font-mono text-sm text-accent">
        {requestQuery.error.message}
      </p>
    );
  }

  const { clientName, redirectHost } = requestQuery.data;
  const isBusy = decisionMutation.isPending || decisionMutation.isSuccess;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px]">
        <strong>{clientName}</strong> chce połączyć się z Twoim kontem Diet
        Tracker. Po zgodzie wrócisz na{" "}
        <span className="font-mono font-bold">{redirectHost}</span>.
      </p>
      <ul className="border-t-2 border-ink text-sm">
        <li className="py-2 border-b border-ink">
          Odczyt dziennika, celów makro i katalogu produktów
        </li>
      </ul>
      <label className="flex items-start gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          className="mt-0.5 w-4 h-4 accent-ink"
          checked={canWriteDiary}
          onChange={(event) => setCanWriteDiary(event.target.checked)}
        />
        <span>
          Pozwól dodawać posiłki do dziennika
          <span className="block font-mono text-xs text-ink-muted">
            Agent zawsze pokaże podgląd i zapisze dopiero po Twoim „tak”. Nie
            może niczego edytować ani usuwać.
          </span>
        </span>
      </label>
      {decisionMutation.isError && (
        <p role="alert" className="font-mono text-sm text-accent">
          {decisionMutation.error.message}
        </p>
      )}
      <div className="flex flex-col sm:flex-row gap-2">
        <Button
          className="flex-1"
          isLoading={
            decisionMutation.isPending &&
            decisionMutation.variables === "approve"
          }
          disabled={isBusy}
          onClick={() => decisionMutation.mutate("approve")}
        >
          Zezwól
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          isLoading={
            decisionMutation.isPending && decisionMutation.variables === "deny"
          }
          disabled={isBusy}
          onClick={() => decisionMutation.mutate("deny")}
        >
          Odmów
        </Button>
      </div>
    </div>
  );
};
