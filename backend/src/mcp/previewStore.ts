import { randomUUID } from 'node:crypto';

// A confirmed save can only write exactly what was previewed: save_diary_entries takes
// a preview id, never a list of items, so nothing can be swapped between "show" and "save".
const PREVIEW_TTL_MS = 30 * 60 * 1000;
const MAX_PENDING_PREVIEWS = 200;

export type BatchItem = {
    date: string;
    mealType: 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
    productId?: string;
    recipeId?: string;
    userRecipeId?: string;
    quantity: number;
    isEaten: boolean;
};

// ownerKey ties a preview to the token that made it: one shared server serves many users,
// so a preview id alone must never let one user save another user's items.
type PendingPreview = { ownerKey: string; items: BatchItem[]; createdAt: number };

const pending = new Map<string, PendingPreview>();

const isExpired = (preview: PendingPreview) => Date.now() - preview.createdAt > PREVIEW_TTL_MS;

const removeExpired = () => {
    for (const [id, preview] of pending) {
        if (isExpired(preview)) pending.delete(id);
    }
};

export const storePreview = (ownerKey: string, items: BatchItem[]): string => {
    removeExpired();
    if (pending.size >= MAX_PENDING_PREVIEWS) {
        const oldestId = pending.keys().next().value;
        if (oldestId) pending.delete(oldestId);
    }
    const id = randomUUID();
    pending.set(id, { ownerKey, items, createdAt: Date.now() });
    return id;
};

// One-shot: a preview can be saved once, then it is gone (no accidental double save).
export const takePreview = (ownerKey: string, id: string): BatchItem[] | null => {
    const preview = pending.get(id);
    if (!preview || preview.ownerKey !== ownerKey) return null;
    pending.delete(id);
    return isExpired(preview) ? null : preview.items;
};
