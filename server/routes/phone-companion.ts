import { Prisma } from "@generated/client";
import { phoneSchema } from "@shared/schemas/phone.schema";
import { phoneSearchDigits } from "@shared/utils/phone";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requirePermission } from "../middlewares/rbac";
import { parseInput } from "../utils/parse-input";
export const phoneCompanionRoutes: FastifyPluginAsync = (app) => {
  app.get(
    "/lookup",
    {
      preHandler: [requirePermission({ customers: ["view"], jobs: ["view"] })],
    },
    async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      const { phone } = parseInput(z.object({ phone: phoneSchema }), req.query);
      const digits = phoneSearchDigits(phone);
      const matches = await app.prisma.$queryRaw<
        { id: string; name: string }[]
      >(Prisma.sql`
      WITH numbers AS (SELECT id,name,regexp_replace(phone,'[^0-9]','','g') AS digits FROM customers),
      canonical AS (SELECT id,name,CASE WHEN digits LIKE '00351%' AND length(digits)=14 THEN substr(digits,6) WHEN digits LIKE '351%' AND length(digits)=12 THEN substr(digits,4) WHEN digits LIKE '00%' THEN substr(digits,3) ELSE digits END AS digits FROM numbers)
      SELECT id,name FROM canonical WHERE digits=${digits} ORDER BY id LIMIT 11
    `);
      // Shared household numbers remain ambiguous; never open an arbitrary record.
      return {
        customers: matches.slice(0, 10),
        ambiguous: matches.length !== 1,
        truncated: matches.length > 10,
      };
    }
  );
  return Promise.resolve();
};
