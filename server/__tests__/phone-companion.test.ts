import { isAppError } from "@shared/errors/app-error";
import Fastify from "fastify";
import { describe, expect, it, vi } from "vitest";
import { phoneCompanionRoutes } from "../routes/phone-companion";

function build(allowed = true, rows: { id: string; name: string }[] = []) {
  const query = vi.fn(async (_sql: unknown) => rows);
  const app = Fastify();
  app.decorate("prisma", { $queryRaw: query } as never);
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
  app.register(phoneCompanionRoutes);
  return { app, query };
}
describe("phone companion customer lookup", () => {
  it("requires customer and job access before querying", async () => {
    const { app, query } = build(false);
    expect(
      (await app.inject({ url: "/lookup?phone=912345678" })).statusCode
    ).toBe(403);
    expect(query).not.toHaveBeenCalled();
    await app.close();
  });
  it("keeps shared phone numbers ambiguous and does not cache customer data", async () => {
    const { app } = build(true, [
      { id: "c1", name: "One" },
      { id: "c2", name: "Two" },
    ]);
    const response = await app.inject({ url: "/lookup?phone=912345678" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toMatchObject({
      ambiguous: true,
      customers: [
        { id: "c1", name: "One" },
        { id: "c2", name: "Two" },
      ],
    });
    await app.close();
  });
  it("rejects malformed or partial numbers", async () => {
    const { app, query } = build();
    expect((await app.inject({ url: "/lookup?phone=123" })).statusCode).toBe(
      400
    );
    expect(query).not.toHaveBeenCalled();
    await app.close();
  });
});
