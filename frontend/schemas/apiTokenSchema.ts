import { z } from "zod";

// Mirrors the backend rule (trim, 1–100 chars). The backend stays the source of truth;
// this only gives instant feedback without a round trip.
export const API_TOKEN_NAME_MAX_LENGTH = 100;

export const createApiTokenSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Podaj nazwę tokenu")
    .max(
      API_TOKEN_NAME_MAX_LENGTH,
      `Nazwa może mieć maksymalnie ${API_TOKEN_NAME_MAX_LENGTH} znaków`,
    ),
  // Opt-in: lets an AI agent add items to the diary. Never edit or delete.
  canWriteDiary: z.boolean(),
});

export type CreateApiTokenInputs = z.infer<typeof createApiTokenSchema>;
