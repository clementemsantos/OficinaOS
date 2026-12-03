import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Prisma, type PrismaClient } from "@generated/client";
import { AppError } from "@shared/errors/app-error";
import type { DeliveryDocument, DeliveryInput } from "@shared/schemas/delivery";
import { createAuditLog } from "./audit.service";

type DeliveryDb = Prisma.TransactionClient;
export const deliveryHash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export async function deliveryPreview(
  db: Pick<DeliveryDb, "job" | "shopSettings">,
  id: string
) {
  const [job, settings] = await Promise.all([
    db.job.findUnique({
      where: { id },
      include: {
        customer: true,
        payments: true,
        device: { include: { brand: true } },
        partsUsed: { orderBy: { id: "asc" } },
        repairs: { orderBy: { id: "asc" }, include: { repair: true } },
      },
    }),
    db.shopSettings.findFirst({
      select: { defaultWarrantyDays: true, currency: true },
    }),
  ]);
  if (!job) {
    throw new AppError("JOB_NOT_FOUND");
  }
  const days = settings?.defaultWarrantyDays ?? 30;
  const items: DeliveryDocument["items"] = [
    ...job.repairs.map((line) => ({
      id: line.id,
      kind: "REPAIR" as const,
      name: line.repairName,
      quantity: 1,
      total: line.price.toFixed(2),
      days: line.repair?.warrantyDays ?? days,
      coverage: "",
    })),
    ...job.partsUsed.map((line) => ({
      id: line.id,
      kind: "PART" as const,
      name: line.partName,
      quantity: Math.max(0, line.quantity - line.rmaQuantity),
      total: line.totalCost.toFixed(2),
      days: line.warrantyDays ?? days,
      coverage: line.warrantyCoverage ?? "",
    })),
  ];
  const total = items.length
    ? items.reduce((sum, item) => sum.add(item.total), new Prisma.Decimal(0))
    : new Prisma.Decimal(job.estimatedCost ?? 0);
  const document: DeliveryDocument = {
    version: 1,
    jobId: job.id,
    jobCode: job.jobCode,
    customer: job.customer.name,
    device: `${job.device.brand.name} ${job.device.model}`,
    serial: job.imei,
    accessories: job.accessories,
    currency: settings?.currency ?? "EUR",
    total: total.toFixed(2),
    statement:
      "Recebi o equipamento e tomei conhecimento dos serviços, peças e condições indicados. Os pagamentos são registados separadamente.",
    items,
  };
  const paid = job.payments.reduce(
    (sum, payment) => sum.add(payment.amount),
    new Prisma.Decimal(job.depositAmount ?? 0)
  );
  const balanceDue = Prisma.Decimal.max(0, total.sub(paid)).toFixed(2);
  return {
    balanceDue,
    document,
    documentHash: deliveryHash(JSON.stringify(document)),
    status: job.status,
  };
}

export async function issuePickup(
  prisma: PrismaClient,
  jobId: string,
  userId: string
) {
  return await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "jobs" WHERE "id"=${jobId} FOR UPDATE`;
    const job = await tx.job.findUnique({
      where: { id: jobId },
      select: { status: true, jobCode: true },
    });
    if (!job) {
      throw new AppError("JOB_NOT_FOUND");
    }
    if (job.status !== "DONE") {
      throw new AppError("CONFLICT_STATUS_TRANSITION");
    }
    const code = randomBytes(8).toString("hex").toUpperCase();
    const expiresAt = new Date(Date.now() + 7 * 86_400_000);
    await tx.pickupChallenge.upsert({
      where: { jobId },
      create: {
        jobId,
        codeHash: deliveryHash(code),
        expiresAt,
        createdById: userId,
      },
      update: {
        codeHash: deliveryHash(code),
        expiresAt,
        createdById: userId,
        createdAt: new Date(),
        consumedAt: null,
      },
    });
    await createAuditLog(tx, {
      action: "API_MUTATION",
      jobId,
      userId,
      metadata: {
        operation: "PICKUP_CODE_ISSUED",
        expiresAt: expiresAt.toISOString(),
      },
    });
    return {
      code,
      qrText: `OFICINAOS-PICKUP:${job.jobCode}:${code}`,
      expiresAt,
    };
  });
}

// Called only inside the status transition's row lock and transaction.
export async function recordDelivery(
  tx: DeliveryDb,
  jobId: string,
  userId: string,
  role: string,
  input: DeliveryInput
) {
  const preview = await deliveryPreview(tx, jobId);
  if (
    preview.status !== "DONE" ||
    preview.documentHash !== input.documentHash
  ) {
    throw new AppError("CONFLICT");
  }
  if (Number(preview.balanceDue) > 0 && !input.acknowledgeUnpaid) {
    throw new AppError("VALIDATION_ERROR");
  }
  const image = Buffer.from(input.signatureDataUrl.split(",")[1], "base64");
  if (
    image.length < 24 ||
    !image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    throw new AppError("VALIDATION_ERROR");
  }
  if (input.manualReason) {
    if (role !== "OWNER") {
      throw new AppError("FORBIDDEN");
    }
  } else {
    const challenge = await tx.pickupChallenge.findUnique({ where: { jobId } });
    const code = input.pickupCode?.split(":").at(-1)?.toUpperCase() ?? "";
    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.expiresAt.getTime() <= Date.now() ||
      !timingSafeEqual(
        Buffer.from(deliveryHash(code)),
        Buffer.from(challenge.codeHash)
      )
    ) {
      throw new AppError("VALIDATION_ERROR");
    }
    const consumed = await tx.pickupChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new AppError("CONFLICT");
    }
  }
  const document = preview.document as unknown as Prisma.InputJsonValue;
  const method = input.manualReason ? "MANUAL" : "CODE";
  const proofHash = deliveryHash(
    JSON.stringify({
      documentHash: input.documentHash,
      recipientName: input.recipientName,
      signature: input.signatureDataUrl,
      method,
      manualReason: input.manualReason ?? null,
    })
  );
  const receipt = await tx.jobDelivery.create({
    data: {
      unpaidBalance: preview.balanceDue,
      jobId,
      createdById: userId,
      recipientName: input.recipientName,
      method,
      manualReason: input.manualReason,
      document,
      documentHash: preview.documentHash,
      signatureDataUrl: input.signatureDataUrl,
      proofHash,
    },
  });
  await createAuditLog(tx, {
    action: "API_MUTATION",
    jobId,
    userId,
    metadata: {
      operation: "DELIVERY_SIGNED",
      receiptId: receipt.id,
      method,
      documentHash: preview.documentHash,
      proofHash,
    },
  });
  return receipt;
}
