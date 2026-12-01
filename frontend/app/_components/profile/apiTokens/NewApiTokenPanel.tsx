"use client";

import { useState } from "react";
import { Check, Copy, TriangleAlert } from "lucide-react";
import { Button } from "@/app/_components/ui/Button";

type Props = {
  token: string;
  onDismiss: () => void;
};

// Shown once, right after creation. Once dismissed, the plain token is gone for good —
// the backend only keeps its hash.
export const NewApiTokenPanel = ({ token, onDismiss }: Props) => {
  const [copied, setCopied] = useState(false);

  const [copyFailed, setCopyFailed] = useState(false);

  const copyToken = async () => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      // Clipboard can be blocked (permissions, insecure context) — the token stays selectable.
      setCopyFailed(true);
    }
  };

  return (
    <div
      role="status"
      className="border-2 border-ink bg-paper p-3 flex flex-col gap-3"
    >
      <p className="flex items-start gap-2 text-sm font-extrabold uppercase">
        <TriangleAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
        Skopiuj token teraz — nie zobaczysz go ponownie
      </p>
      <code className="block font-mono text-sm break-all border-2 border-ink bg-card px-2 py-2 select-all">
        {token}
      </code>
      {copyFailed && (
        <p role="alert" className="font-mono text-xs text-accent">
          Nie udało się skopiować — zaznacz token i skopiuj ręcznie.
        </p>
      )}
      <div className="flex flex-col sm:flex-row gap-2">
        <Button type="button" variant="outline" onClick={copyToken}>
          {copied ? (
            <Check className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Copy className="w-4 h-4" aria-hidden="true" />
          )}
          {copied ? "Skopiowano" : "Kopiuj"}
        </Button>
        <Button type="button" onClick={onDismiss}>
          Gotowe
        </Button>
      </div>
    </div>
  );
};
