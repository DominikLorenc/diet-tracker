import { z } from 'zod';
import { WeightEntry } from '../generated/prisma';
import prisma from '../lib/prisma';
import { weightSchema } from '../schemas/weight';
import { toDecimalSafe } from '../utils/toDecimalSafe';

type WeightEntryInput = z.infer<typeof weightSchema>;

/**
 * Saves the user's weight for a given day.
 * If that day already has an entry, its weight is overwritten (one entry per day).
 */
export const upsertWeightEntry = async (userId: string, input: WeightEntryInput): Promise<WeightEntry> => {
    return await prisma.weightEntry.upsert({
        where: {
            userId_date: { userId, date: input.date },
        },
        create: toDecimalSafe({ userId, date: input.date, weight: input.weight }, ['weight']),
        update: toDecimalSafe({ weight: input.weight }, ['weight']),
    });
};

/**
 * Returns the user's weight entries between two days (inclusive), oldest first.
 */
export const getWeightEntries = async (userId: string, startDate: Date, endDate: Date): Promise<WeightEntry[]> => {
    const weightEntries = await prisma.weightEntry.findMany({
        where: {
            userId,
            date: {
                gte: startDate,
                lte: endDate,
            },
        },
        orderBy: {
            date: 'asc',
        },
    });

    return weightEntries;
};
