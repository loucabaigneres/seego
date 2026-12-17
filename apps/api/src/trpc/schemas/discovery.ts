import { departureCities } from '@seego/database';
import { z } from 'zod';
import { stayDays } from '../../lib/recommendation/session.js';
import { MAX_TRAVELERS, MAX_TRIP_DAYS, travelerAge } from './trip.js';

/** Cards waiting in the client's deck, never sent twice. */
export const upcomingIds = z.array(z.string().uuid()).max(10).default([]);

/** The constraints asked before the swipe; a stay as long as a trip of the trip form. */
export const constraintsInput = z
  .object({
    startDate: z.iso.date().nullable(),
    endDate: z.iso.date().nullable(),
    durationDays: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable(),
    budgetEur: z.number().int().min(50).max(50_000).nullable(),
    departure: z.enum(departureCities).nullable(),
    /** Picked on the home page instead of letting the swipe find the destination. */
    country: z.string().min(1).max(80).nullable().default(null),
    cityId: z.number().int().positive().nullable().default(null),
  })
  .refine((c) => !c.endDate || !!c.startDate, {
    message: 'Indique aussi la date de départ.',
    path: ['startDate'],
  })
  .refine((c) => !c.startDate || !c.endDate || stayDays(c.startDate, c.endDate) >= 1, {
    message: 'La date de retour doit suivre la date de départ.',
    path: ['endDate'],
  })
  .refine((c) => !c.startDate || !c.endDate || stayDays(c.startDate, c.endDate) <= MAX_TRIP_DAYS, {
    message: `Un séjour dure ${MAX_TRIP_DAYS} jours au plus.`,
    path: ['endDate'],
  });

/** Who travels and how, with the same rules as the trip form (`tripFormSchema`). */
export const travelersInput = z
  .object({
    numberOfPeople: z.number().int().min(1).max(MAX_TRAVELERS),
    ages: z.array(travelerAge).max(MAX_TRAVELERS),
    intensity: z.enum(['chill', 'balanced', 'intense']),
    dietaryRestrictions: z.string().trim().max(500).default(''),
    medicalConditions: z.string().trim().max(500).default(''),
  })
  .refine((t) => t.ages.length === t.numberOfPeople, {
    message: 'Indique un âge par voyageur.',
    path: ['ages'],
  });
