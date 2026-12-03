import { AppError, throwIfError } from "@shared/errors/app-error";
import { deliveryInput } from "@shared/schemas/delivery";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requirePermission } from "../middlewares/rbac";
import { deliveryPreview, issuePickup } from "../services/delivery.service";
import { transitionStatus } from "../services/job.service";
import { parseInput } from "../utils/parse-input";
import { getRole, getUserId } from "../utils/request";

const params = z.object({ id: z.string().min(1).max(100) });
export const deliveryRoutes: FastifyPluginAsync = (app) => {
  app.get(
    "/:id/delivery/preview",
    { preHandler: [requirePermission({ jobStatus: ["DELIVERED"] })] },
    async (req) =>
      await deliveryPreview(app.prisma, parseInput(params, req.params).id)
  );
  app.post(
    "/:id/delivery/pickup-code",
    { preHandler: [requirePermission({ jobStatus: ["DELIVERED"] })] },
    async (req) =>
      await issuePickup(
        app.prisma,
        parseInput(params, req.params).id,
        getUserId(req)
      )
  );
  app.post(
    "/:id/delivery/confirm",
    { preHandler: [requirePermission({ jobStatus: ["DELIVERED"] })] },
    async (req) => {
      const input = parseInput(deliveryInput, req.body);
      const id = parseInput(params, req.params).id;
      const result = await transitionStatus(
        app.prisma,
        id,
        "DELIVERED",
        getUserId(req),
        { prisma: app.prisma, wsBroadcast: app.wsBroadcast },
        { requestingRole: getRole(req), deliveryProof: input }
      );
      if (!result) {
        throw new AppError("JOB_NOT_FOUND");
      }
      throwIfError(result);
      return { saved: true };
    }
  );
  app.get(
    "/:id/delivery/receipt",
    { preHandler: [requirePermission({ jobs: ["view"] })] },
    async (req) => {
      const receipt = await app.prisma.jobDelivery.findUnique({
        where: { jobId: parseInput(params, req.params).id },
        include: { createdBy: { select: { name: true, username: true } } },
      });
      if (!receipt) {
        throw new AppError("NOT_FOUND");
      }
      return receipt;
    }
  );
  return Promise.resolve();
};
