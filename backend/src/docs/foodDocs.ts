import { registry, errorSchema } from '../swagger';
import { z } from 'zod';

const errorContent = { 'application/json': { schema: errorSchema } };

const foodSchema = z.object({
    kind: z.enum(['product', 'recipe', 'userRecipe']),
    id: z.string(),
    name: z.string(),
    per100g: z.object({ calories: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() }),
    gramsPerUnit: z.number().nullable(),
    isFavorite: z.boolean(),
});

const foodsResponse = {
    content: { 'application/json': { schema: z.object({ foods: z.array(foodSchema) }) } },
};

registry.registerPath({
    method: 'get',
    path: '/foods/search',
    tags: ['Foods'],
    summary: 'Search products, recipes and own recipes by name, with macros per 100 g',
    security: [{ cookieAuth: [] }],
    request: { query: z.object({ query: z.string() }) },
    responses: {
        200: { description: 'Matching foods', ...foodsResponse },
        400: { description: 'Invalid query', content: errorContent },
        401: { description: 'Unauthorized', content: errorContent },
    },
});

registry.registerPath({
    method: 'get',
    path: '/foods/favorites',
    tags: ['Foods'],
    summary: "The user's favorite products and recipes plus their own recipes, with macros per 100 g",
    security: [{ cookieAuth: [] }],
    responses: {
        200: { description: 'Favorite foods', ...foodsResponse },
        401: { description: 'Unauthorized', content: errorContent },
    },
});
