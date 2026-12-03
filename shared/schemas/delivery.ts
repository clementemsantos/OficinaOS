import { z } from "zod";
export const deliveryInput = z
  .object({
    acknowledgeUnpaid: z.boolean().default(false),
    documentHash: z.string().regex(/^[a-f0-9]{64}$/),
    recipientName: z.string().trim().min(2).max(160),
    signatureDataUrl: z
      .string()
      .max(500_000)
      .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/),
    pickupCode: z.string().trim().max(160).optional(),
    manualReason: z.string().trim().min(10).max(500).optional(),
  })
  .strict()
  .refine((value) => Boolean(value.pickupCode) !== Boolean(value.manualReason));
export type DeliveryInput = z.infer<typeof deliveryInput>;
export interface DeliveryDocument {
  accessories: string[];
  currency: string;
  customer: string;
  device: string;
  items: {
    id: string;
    kind: "PART" | "REPAIR";
    name: string;
    quantity: number;
    total: string;
    days: number;
    coverage: string;
  }[];
  jobCode: string;
  jobId: string;
  serial: string | null;
  statement: string;
  total: string;
  version: 1;
}
