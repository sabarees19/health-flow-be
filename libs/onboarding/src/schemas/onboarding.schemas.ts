import { z } from 'zod';

export const basicInfoSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  age: z.number().int().min(18),
  country: z.string().min(1),
});

const Condition = z.enum([
  'Diabetes',
  'High Blood Pressure',
  'Sleep Apnea',
  'Heart Disease',
  'None of the above',
]);

export const screeningSchema = z.object({
  conditions: z.array(Condition).min(1),
  diabetesControlled: z.boolean().nullable(),
  recentCardiacEvent: z.boolean().nullable(),
});

export const planSchema = z.object({
  planId: z.enum(['monthly', 'quarterly', 'annual']),
});
