import { Prisma } from "@generated/client";
import { deliveryInput } from "@shared/schemas/delivery";
import { describe, expect, it, vi } from "vitest";
import {
  deliveryHash,
  deliveryPreview,
  issuePickup,
  recordDelivery,
} from "../delivery.service";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5kAAAAASUVORK5CYII=";
function setup() {
  const job = {
    id: "j1",
    jobCode: "OS-1",
    status: "DONE",
    customer: { name: "Customer" },
    device: { model: "Phone", brand: { name: "Brand" } },
    imei: "SERIAL1",
    accessories: ["charger"],
    estimatedCost: null,
    depositAmount: new Prisma.Decimal(0),
    payments: [],
    repairs: [
      {
        id: "r1",
        repairName: "Labour",
        price: new Prisma.Decimal(20),
        repair: { warrantyDays: 60 },
      },
    ],
    partsUsed: [
      {
        id: "p1",
        partName: "Screen",
        quantity: 2,
        rmaQuantity: 1,
        totalCost: new Prisma.Decimal(50),
        warrantyDays: 180,
        warrantyCoverage: "Screen component",
      },
    ],
  };
  const challenge = {
    id: "c1",
    codeHash: deliveryHash("AABBCCDDEEFF0011"),
    expiresAt: new Date(Date.now() + 86_400_000),
    consumedAt: null as Date | null,
  };
  const tx = {
    job: { findUnique: vi.fn(async () => job) },
    shopSettings: {
      findFirst: vi.fn(async () => ({
        currency: "EUR",
        defaultWarrantyDays: 30,
      })),
    },
    pickupChallenge: {
      findUnique: vi.fn(async () => challenge),
      updateMany: vi.fn(async () => ({ count: 1 })),
      upsert: vi.fn(async (_args: { create: { codeHash: string } }) => ({})),
    },
    jobDelivery: {
      create: vi.fn(async ({ data }) => ({ id: "proof1", ...data })),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    $queryRaw: vi.fn(async () => [{ id: "j1" }]),
    $transaction: vi.fn(),
  };
  tx.$transaction.mockImplementation(async (run) => await run(tx));
  return { tx, job, challenge, db: tx as never };
}
async function input(db: Parameters<typeof deliveryPreview>[0]) {
  const preview = await deliveryPreview(db, "j1");
  return deliveryInput.parse({
    documentHash: preview.documentHash,
    recipientName: "Recipient",
    signatureDataUrl: png,
    pickupCode: "AABBCCDDEEFF0011",
    acknowledgeUnpaid: true,
  });
}
describe("signed delivery evidence", () => {
  it("freezes parts and service warranty terms, RMA-effective quantities and the signed document", async () => {
    const { db, tx } = setup();
    const proof = await input(db);
    await recordDelivery(db, "j1", "owner", "OWNER", proof);
    const data = tx.jobDelivery.create.mock.calls[0][0].data;
    expect(data.document).toMatchObject({
      total: "70.00",
      serial: "SERIAL1",
      items: expect.arrayContaining([
        expect.objectContaining({
          id: "p1",
          quantity: 1,
          days: 180,
          coverage: "Screen component",
        }),
      ]),
    });
    expect(data).toMatchObject({
      method: "CODE",
      unpaidBalance: "70.00",
      recipientName: "Recipient",
      documentHash: proof.documentHash,
    });
    expect(data.proofHash).toHaveLength(64);
    expect(tx.pickupChallenge.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "c1", consumedAt: null } })
    );
    expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toContain(png);
    expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toContain(
      proof.pickupCode
    );
  });
  it.each([
    "wrong",
    "expired",
    "used",
  ])("rejects a %s pickup code before storing evidence", async (kind) => {
    const { db, tx, challenge } = setup();
    const data = await input(db);
    if (kind === "wrong") {
      data.pickupCode = "WRONG";
    }
    if (kind === "expired") {
      challenge.expiresAt = new Date(0);
    }
    if (kind === "used") {
      challenge.consumedAt = new Date();
    }
    await expect(
      recordDelivery(db, "j1", "owner", "OWNER", data)
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(tx.jobDelivery.create).not.toHaveBeenCalled();
    expect(tx.pickupChallenge.updateMany).not.toHaveBeenCalled();
  });
  it("rejects stale document signatures when a part or warranty changed", async () => {
    const { db, tx, job } = setup();
    const data = await input(db);
    job.partsUsed[0].warrantyDays = 90;
    await expect(
      recordDelivery(db, "j1", "owner", "OWNER", data)
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(tx.pickupChallenge.updateMany).not.toHaveBeenCalled();
  });
  it("does not silently mark an outstanding amount as paid", async () => {
    const { db, tx } = setup();
    const data = await input(db);
    data.acknowledgeUnpaid = false;
    await expect(
      recordDelivery(db, "j1", "owner", "OWNER", data)
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(tx.jobDelivery.create).not.toHaveBeenCalled();
  });
  it("requires owner permission for a documented manual exception", async () => {
    const { db, tx } = setup();
    const data = deliveryInput.parse({
      ...(await input(db)),
      pickupCode: undefined,
      manualReason: "Customer lost the code",
    });
    await expect(
      recordDelivery(db, "j1", "frontdesk", "FRONT_DESK", data)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await recordDelivery(db, "j1", "owner", "OWNER", data);
    expect(tx.jobDelivery.create.mock.calls[0][0].data.method).toBe("MANUAL");
  });
  it("rejects non-PNG signatures and ambiguous verification methods", async () => {
    const { db, tx } = setup();
    const data = await input(db);
    data.signatureDataUrl = "data:image/png;base64,ZmFrZQ==";
    await expect(
      recordDelivery(db, "j1", "owner", "OWNER", data)
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(tx.pickupChallenge.updateMany).not.toHaveBeenCalled();
    expect(
      deliveryInput.safeParse({ ...data, manualReason: "Customer lost code" })
        .success
    ).toBe(false);
  });
  it("issues only hashed, expiring pickup codes for repairs ready for delivery", async () => {
    const { db, tx, job } = setup();
    const result = await issuePickup(db, "j1", "owner");
    expect(result.qrText).toBe(`OFICINAOS-PICKUP:OS-1:${result.code}`);
    expect(tx.pickupChallenge.upsert.mock.calls[0][0].create.codeHash).toBe(
      deliveryHash(result.code)
    );
    expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toContain(
      result.code
    );
    job.status = "DELIVERED";
    await expect(issuePickup(db, "j1", "owner")).rejects.toMatchObject({
      code: "CONFLICT_STATUS_TRANSITION",
    });
  });
});
