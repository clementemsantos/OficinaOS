import { isAppError } from "@shared/errors/app-error";
import Fastify from "fastify";
import { describe, expect, it, vi } from "vitest";
import { equipmentHistoryRoutes } from "../routes/equipment-history";

function build(role = "TECHNICIAN", allowed = true) {
  const query = vi.fn(async (_args: unknown) => []);
  const app = Fastify();
  app.decorate("prisma", { job: { findMany: query } } as never);
  app.decorate("auth", {
    api: { userHasPermission: async () => ({ success: allowed }) },
  } as never);
  app.addHook("onRequest", (req, _res, done) => {
    req.user = { id: "u1", role } as never;
    done();
  });
  app.setErrorHandler((error, _req, reply) =>
    reply.code(isAppError(error) ? error.status : 500).send({ error: true })
  );
  app.register(equipmentHistoryRoutes);
  return { app, query };
}
describe("equipment technical history", () => {
  it("requires a customer and exact identifier, and scopes technicians to their own jobs", async () => {
    const { app, query } = build();
    expect(
      (await app.inject({ url: "/history?customerId=c1&serial=ABC" }))
        .statusCode
    ).toBe(200);
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          customerId: "c1",
          imei: { equals: "ABC", mode: "insensitive" },
          technicianId: "u1",
        },
      })
    );
    expect((await app.inject({ url: "/history?serial=ABC" })).statusCode).toBe(
      400
    );
    await app.close();
  });
  it("rejects unauthorized users before reading technical history", async () => {
    const { app, query } = build("FRONT_DESK", false);
    expect(
      (await app.inject({ url: "/history?customerId=c1&serial=ABC" }))
        .statusCode
    ).toBe(403);
    expect(query).not.toHaveBeenCalled();
    await app.close();
  });
});
