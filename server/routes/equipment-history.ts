import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requirePermission } from "../middlewares/rbac";
import { parseInput } from "../utils/parse-input";
import { getRole, getUserId } from "../utils/request";
export const equipmentHistoryRoutes: FastifyPluginAsync = (app) => {
  app.get(
    "/history",
    {
      preHandler: [requirePermission({ jobs: ["view"], customers: ["view"] })],
    },
    async (req) => {
      const { customerId, serial, cursor } = parseInput(
        z.object({
          customerId: z.string().min(1).max(100),
          serial: z.string().trim().min(1).max(32),
          cursor: z.string().max(100).optional(),
        }),
        req.query
      );
      const rows = await app.prisma.job.findMany({
        where: {
          customerId,
          imei: { equals: serial, mode: "insensitive" },
          ...(getRole(req) === "TECHNICIAN"
            ? { technicianId: getUserId(req) }
            : {}),
        },
        orderBy: { id: "desc" },
        take: 51,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          jobCode: true,
          status: true,
          createdAt: true,
          reportedProblem: true,
          device: {
            select: { model: true, brand: { select: { name: true } } },
          },
          repairs: { select: { repairName: true } },
          partsUsed: {
            select: {
              partName: true,
              quantity: true,
              rmaQuantity: true,
              warrantyDays: true,
              warrantyCoverage: true,
            },
          },
        },
      });
      return {
        data: rows.slice(0, 50),
        nextCursor: rows.length > 50 ? rows[49].id : null,
      };
    }
  );
  return Promise.resolve();
};
