"use client";

import { useForm, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/app/lib/apiClient";
import { Button } from "@/app/_components/ui/Button";
import {
  createApiTokenSchema,
  CreateApiTokenInputs,
  API_TOKEN_NAME_MAX_LENGTH,
} from "@/schemas/apiTokenSchema";
import { API_TOKENS_QUERY_KEY } from "./types";

type Props = {
  // The plain token goes straight up to the parent's state — never stored anywhere else.
  onCreated: (token: string) => void;
};

export const CreateApiTokenForm = ({ onCreated }: Props) => {
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateApiTokenInputs>({
    resolver: zodResolver(createApiTokenSchema),
    defaultValues: { name: "", canWriteDiary: false },
  });

  const createMutation = useMutation({
    mutationFn: async ({ name, canWriteDiary }: CreateApiTokenInputs) => {
      const { data, error } = await apiClient.POST("/api-tokens", {
        body: { name, canWriteDiary },
      });
      if (error) {
        throw new Error(error.message);
      }
      return data.token;
    },
    onSuccess: (token) => {
      onCreated(token);
      reset();
      queryClient.invalidateQueries({ queryKey: API_TOKENS_QUERY_KEY });
    },
  });

  const onSubmit: SubmitHandler<CreateApiTokenInputs> = (inputs) =>
    createMutation.mutate(inputs);

  const errorMessage = errors.name?.message ?? createMutation.error?.message;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-1.5"
      noValidate
    >
      <label htmlFor="api-token-name" className="text-xs font-bold uppercase">
        Nazwa nowego tokenu
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id="api-token-name"
          type="text"
          placeholder="np. Claude Code MacBook"
          maxLength={API_TOKEN_NAME_MAX_LENGTH}
          autoComplete="off"
          aria-invalid={errorMessage ? true : undefined}
          aria-describedby={errorMessage ? "api-token-name-error" : undefined}
          className="flex-1 min-w-0 h-11 px-3 bg-card border-2 border-ink font-mono text-sm text-ink placeholder:text-ink-muted focus:outline-2 focus:outline-offset-2 focus:outline-accent"
          {...register("name")}
        />
        <Button type="submit" isLoading={createMutation.isPending}>
          Utwórz
        </Button>
      </div>
      <label className="flex items-start gap-2 text-sm cursor-pointer mt-1">
        <input
          type="checkbox"
          className="mt-0.5 w-4 h-4 accent-ink"
          {...register("canWriteDiary")}
        />
        <span>
          Pozwól dodawać posiłki do dziennika
          <span className="block font-mono text-xs text-ink-muted">
            Agent zawsze pokaże podgląd i zapisze dopiero po Twoim „tak”. Nie
            może niczego edytować ani usuwać.
          </span>
        </span>
      </label>
      {errorMessage && (
        <p
          id="api-token-name-error"
          role="alert"
          className="font-mono text-xs text-accent"
        >
          {errorMessage}
        </p>
      )}
    </form>
  );
};
