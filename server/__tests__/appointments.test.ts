import { isAppError } from "@shared/errors/app-error";
import Fastify from "fastify";
import { describe, expect, it, vi } from "vitest";
import {
  appointmentsRoutes,
  publicAppointmentRoutes,
} from "../routes/appointments";

const TOKEN_RE = /^[a-f0-9]{64}$/;
const token = "a".repeat(64);
const fields = {
  title: "Pickup",
  publicDescription: "Customer details",
  internalNotes: "PRIVATE NOTE",
  startsAt: "2027-01-02T10:00:00.000Z",
  endsAt: "2027-01-02T11:00:00.000Z",
  isPublic: false,
  customerId: "c1",
  jobId: null,
};
function build(allowed = true, count = 1) {
  const create = vi.fn(async (_args: unknown) => ({ id: "a1" }));
  const query = vi.fn(async (_args: unknown) => null);
  const update = vi.fn(async (_args: unknown) => ({ count }));
  const tx = {
    appointment: { create, findFirst: query, updateMany: update },
    customer: { findUnique: async () => ({ id: "c1" }) },
    job: { findUnique: async () => ({ customerId: "c1" }) },
    auditLog: { create: vi.fn(async () => ({})) },
  };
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
  app.register(appointmentsRoutes, { prefix: "/staff" });
  app.register(publicAppointmentRoutes, { prefix: "/public" });
  return { app, create, query, update };
}
describe("private and public appointments", () => {
  it("creates a private event with an unguessable share link, without sending anything", async () => {
    const { app, create } = build();
    expect(
      (await app.inject({ method: "POST", url: "/staff/", payload: fields }))
        .statusCode
    ).toBe(200);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isPublic: false,
          createdById: "u1",
          shareToken: expect.stringMatching(TOKEN_RE),
        }),
      })
    );
    await app.close();
  });
  it("requires permissions and increasing dates", async () => {
    const denied = build(false);
    expect(
      (
        await denied.app.inject({
          method: "POST",
          url: "/staff/",
          payload: fields,
        })
      ).statusCode
    ).toBe(403);
    expect(denied.create).not.toHaveBeenCalled();
    await denied.app.close();
    const { app, create } = build();
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/staff/",
          payload: { ...fields, endsAt: fields.startsAt },
        })
      ).statusCode
    ).toBe(400);
    expect(create).not.toHaveBeenCalled();
    await app.close();
  });
  it("refuses an edit based on a stale revision", async () => {
    const { app } = build(true, 0);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: "/staff/a1",
          payload: { ...fields, expectedUpdatedAt: "2026-12-03T10:00:00.000Z" },
        })
      ).statusCode
    ).toBe(409);
    await app.close();
  });
  it("makes private and cancelled events indistinguishable from missing links", async () => {
    const { app, query } = build();
    expect(
      (await app.inject({ url: `/public/appointments/${token}` })).statusCode
    ).toBe(404);
    expect(query).toHaveBeenCalledWith({
      where: { shareToken: token, isPublic: true, cancelledAt: null },
      select: {
        title: true,
        publicDescription: true,
        startsAt: true,
        endsAt: true,
      },
    });
    await app.close();
  });
  it("cancelling also disables customer visibility", async () => {
    const { app, update } = build();
    expect(
      (await app.inject({ method: "DELETE", url: "/staff/a1" })).statusCode
    ).toBe(200);
    expect(update).toHaveBeenCalledWith({
      where: { id: "a1", cancelledAt: null },
      data: { cancelledAt: expect.any(Date), isPublic: false },
    });
    await app.close();
  });
});
