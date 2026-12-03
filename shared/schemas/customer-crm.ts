import { z } from "zod";
export const crmFields = z
  .object({
    crmNotes: z.string().max(8000),
    crmTags: z
      .array(z.string().trim().min(1).max(40))
      .max(30)
      .transform((tags) => [
        ...new Map(tags.map((tag) => [tag.toLowerCase(), tag])).values(),
      ]),
    nextFollowUpAt: z.iso.datetime().nullable(),
    expectedUpdatedAt: z.iso.datetime(),
  })
  .strict();
