import { z } from 'zod';

export const oauthRequestIdSchema = z.uuid();

export const approveOAuthRequestSchema = z.object({
    // Opt-in, same as for hand-made tokens: the connector may add diary items only if the user ticks it.
    canWriteDiary: z.boolean().default(false),
});
