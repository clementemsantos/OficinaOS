import { isAppError } from "@shared/errors/app-error";
import Fastify from "fastify";
import { describe, expect, it, vi } from "vitest";
import { customerCrmRoutes } from "../routes/customer-crm";

function build({
  allowed = true,
  count = 1,
  previous = null as Date | null,
} = {}) {
  const customer = {
    findUnique: vi.fn(async () => ({
      name: "Customer",
      nextFollowUpAt: previous,
    })),
    updateMany: vi.fn(async () => ({ count })),
  };
  const task = {
    upsert: vi.fn(async () => ({})),
    updateMany: vi.fn(async () => ({ count: 1 })),
  };
  const audit = vi.fn(async () => ({}));
  const tx = { customer, workshopTask: task, auditLog: { create: audit } };
  const app = Fastify();
  app.decorate("prisma", {
    ...tx,
    $transaction: async (run: (db: unknown) => Promise<unknown>) =>
      await run(tx),
  } as never);
  app.decorate("auth", {
    api: { userHasPermission: async () => ({ success: allowed }) },
  } as never);
  app.addHook("onRequest", (req, _res, done) => {
    req.user = { id: "u1", role: "OWNER" } as never;
    done();
  });
  app.setErrorHandler((error, _req, reply) =>
    reply.code(isAppError(error) ? error.status : 500).send({ error: true })
  );
  app.register(customerCrmRoutes);
  return { app, customer, task, audit };
}
const payload = {
  crmNotes: "Private note",
  crmTags: ["VIP", "vip"],
  nextFollowUpAt: "2027-01-01T10:00:00.000Z",
  expectedUpdatedAt: "2026-12-03T10:00:00.000Z",
};
describe("customer CRM and follow-up tasks", () => {
  it("creates a linked task, deduplicates tags and keeps notes out of the audit", async () => {
    const { app, customer, task, audit } = build();
    const response = await app.inject({
      method: "PATCH",
      url: "/c1/crm",
      payload,
    });
    expect(response.statusCode).toBe(200);
    expect(customer.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "c1", updatedAt: new Date(payload.expectedUpdatedAt) },
        data: expect.objectContaining({ crmTags: ["vip"] }),
      })
    );
    expect(task.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { triggerKey: "crm-followup:c1" },
        create: expect.objectContaining({
          entityType: "CUSTOMER",
          entityId: "c1",
          assigneeId: "u1",
        }),
      })
    );
    expect(JSON.stringify(audit.mock.calls)).not.toContain("Private note");
    await app.close();
  });
  it("does not reopen a completed task when only notes are edited", async () => {
    const { app, task } = build({ previous: new Date(payload.nextFollowUpAt) });
    expect(
      (await app.inject({ method: "PATCH", url: "/c1/crm", payload }))
        .statusCode
    ).toBe(200);
    expect(task.upsert).not.toHaveBeenCalled();
    expect(task.updateMany).not.toHaveBeenCalled();
    await app.close();
  });
  it("completes an open follow-up when its date is removed", async () => {
    const { app, task } = build({ previous: new Date(payload.nextFollowUpAt) });
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: "/c1/crm",
          payload: { ...payload, nextFollowUpAt: null },
        })
      ).statusCode
    ).toBe(200);
    expect(task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { triggerKey: "crm-followup:c1", completedAt: null },
      })
    );
    await app.close();
  });
  it("rejects stale edits before touching a task", async () => {
    const { app, task } = build({ count: 0 });
    expect(
      (await app.inject({ method: "PATCH", url: "/c1/crm", payload }))
        .statusCode
    ).toBe(409);
    expect(task.upsert).not.toHaveBeenCalled();
    await app.close();
  });
  it("requires customer edit permission", async () => {
    const { app, customer } = build({ allowed: false });
    expect(
      (await app.inject({ method: "PATCH", url: "/c1/crm", payload }))
        .statusCode
    ).toBe(403);
    expect(customer.updateMany).not.toHaveBeenCalled();
    await app.close();
  });
});
