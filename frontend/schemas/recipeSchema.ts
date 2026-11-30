import { z } from "zod";
import {
  isRecipeCategory,
  type RecipeCategory,
} from "@/app/lib/recipeCategories";

export const recipeFormSchema = z.object({
  // Same rules as the backend recipeNameSchema (trim, 1–200 chars)
  name: z
    .string()
    .trim()
    .min(1, "Nazwa przepisu jest wymagana")
    .max(200, "Nazwa może mieć najwyżej 200 znaków"),
  products: z
    .array(
      z.object({
        productId: z.string(),
        name: z.string(),
        imageUrl: z.string(),
        quantity: z.number().positive("Ilość musi być większa od 0"),
      }),
    )
    .min(1, "Dodaj przynajmniej jeden składnik"),
  steps: z.array(z.object({ value: z.string() })),
  categories: z.array(
    z.custom<RecipeCategory>(
      (value) => typeof value === "string" && isRecipeCategory(value),
    ),
  ),
});
