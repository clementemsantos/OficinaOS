import { z } from "zod";
export const appointmentFields = z
  .object({
    title: z.string().trim().min(1).max(200),
    publicDescription: z.string().max(2000).default(""),
    internalNotes: z.string().max(8000).default(""),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    isPublic: z.boolean(),
    customerId: z.string().min(1).max(100).nullable().default(null),
    jobId: z.string().min(1).max(100).nullable().default(null),
    expectedUpdatedAt: z.iso.datetime().optional(),
  })
  .strict()
  .refine(
    (value) =>
      new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime(),
    { path: ["endsAt"], error: "appointments.invalid_dates" }
  );
export const appointmentRange = z
  .object({
    from: z.iso.datetime(),
    to: z.iso.datetime(),
  })
  .refine((value) => {
    const days =
      (new Date(value.to).getTime() - new Date(value.from).getTime()) /
      86_400_000;
    return days > 0 && days <= 93;
  });
