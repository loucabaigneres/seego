import { z } from 'zod';

export const feedSchema = z.object({
  sort: z.enum(['likes', 'copies']),
  cursor: z.number().int().min(0).max(10_000).optional(),
});

export const searchCreatorsSchema = z.object({ q: z.string().trim().min(2).max(100) });

export const creatorHandleSchema = z.object({ handle: z.string().trim().toLowerCase().max(30) });
