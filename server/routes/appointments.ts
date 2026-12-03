import { randomBytes } from "node:crypto";
import type { Prisma } from "@generated/client";
import { AppError } from "@shared/errors/app-error";
import {
  appointmentFields,
  appointmentRange,
} from "@shared/schemas/appointment";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requirePermission } from "../middlewares/rbac";
import { createAuditLog } from "../services/audit.service";
import { parseInput } from "../utils/parse-input";
import { getUserId } from "../utils/request";

const idParams = z.object({ id: z.string().min(1).max(100) });
const TOKEN_RE = /^[a-f0-9]{64}$/;
async function validateLinks(
  tx: Prisma.TransactionClient,
  fields: { customerId: string | null; jobId: string | null }
) {
  if (
    fields.customerId &&
    !(await tx.customer.findUnique({
      where: { id: fields.customerId },
      select: { id: true },
    }))
  ) {
    throw new AppError("CUSTOMER_NOT_FOUND");
  }
  if (fields.jobId) {
    const job = await tx.job.findUnique({
      where: { id: fields.jobId },
      select: { customerId: true },
    });
    if (!job) {
      throw new AppError("JOB_NOT_FOUND");
    }
    if (fields.customerId && fields.customerId !== job.customerId) {
      throw new AppError("VALIDATION_ERROR");
    }
    fields.customerId = job.customerId;
  }
}
export const appointmentsRoutes: FastifyPluginAsync = (app) => {
  app.get(
    "/",
    { preHandler: [requirePermission({ jobs: ["view"] })] },
    async (req) => {
      const { from, to } = parseInput(appointmentRange, req.query);
      const data = await app.prisma.appointment.findMany({
        where: {
          startsAt: { lt: new Date(to) },
          endsAt: { gt: new Date(from) },
          cancelledAt: null,
        },
        include: {
          customer: { select: { id: true, name: true } },
          job: { select: { id: true, jobCode: true } },
        },
        orderBy: [{ startsAt: "asc" }, { id: "asc" }],
        take: 501,
      });
      return { data: data.slice(0, 500), truncated: data.length > 500 };
    }
  );
  for (const method of ["POST", "PATCH"] as const) {
    app.route({
      method,
      url: method === "POST" ? "/" : "/:id",
      preHandler: [requirePermission({ jobs: ["edit"] })],
      handler: async (req) => {
        const { expectedUpdatedAt, ...fields } = parseInput(
          appointmentFields,
          req.body
        );
        if (method === "PATCH" && !expectedUpdatedAt) {
          throw new AppError("VALIDATION_ERROR");
        }
        const id =
          method === "PATCH" ? parseInput(idParams, req.params).id : null;
        return await app.prisma.$transaction(async (tx) => {
          await validateLinks(tx, fields);
          const data = {
            ...fields,
            startsAt: new Date(fields.startsAt),
            endsAt: new Date(fields.endsAt),
          };
          let savedId: string;
          if (id) {
            const changed = await tx.appointment.updateMany({
              where: {
                id,
                updatedAt: new Date(expectedUpdatedAt ?? ""),
                cancelledAt: null,
              },
              data,
            });
            if (changed.count !== 1) {
              throw new AppError("CONFLICT");
            }
            savedId = id;
          } else {
            const created = await tx.appointment.create({
              data: {
                ...data,
                shareToken: randomBytes(32).toString("hex"),
                createdById: getUserId(req),
              },
            });
            savedId = created.id;
          }
          await createAuditLog(tx, {
            userId: getUserId(req),
            jobId: fields.jobId,
            action: "API_MUTATION",
            metadata: {
              operation: id ? "APPOINTMENT_UPDATED" : "APPOINTMENT_CREATED",
              appointmentId: savedId,
              isPublic: fields.isPublic,
            },
          });
          return { saved: true, id: savedId };
        });
      },
    });
  }
  app.delete(
    "/:id",
    { preHandler: [requirePermission({ jobs: ["edit"] })] },
    async (req) => {
      const id = parseInput(idParams, req.params).id;
      await app.prisma.$transaction(async (tx) => {
        const changed = await tx.appointment.updateMany({
          where: { id, cancelledAt: null },
          data: { cancelledAt: new Date(), isPublic: false },
        });
        if (changed.count !== 1) {
          throw new AppError("NOT_FOUND");
        }
        await createAuditLog(tx, {
          userId: getUserId(req),
          jobId: null,
          action: "API_MUTATION",
          metadata: { operation: "APPOINTMENT_CANCELLED", appointmentId: id },
        });
      });
      return { saved: true };
    }
  );
  return Promise.resolve();
};

export const publicAppointmentRoutes: FastifyPluginAsync = (app) => {
  app.get(
    "/appointments/:token",
    { config: { public: true }, preHandler: [] },
    async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      reply.header("Referrer-Policy", "no-referrer");
      const { token } = parseInput(
        z.object({ token: z.string().regex(TOKEN_RE) }),
        req.params
      );
      const row = await app.prisma.appointment.findFirst({
        where: { shareToken: token, isPublic: true, cancelledAt: null },
        select: {
          title: true,
          publicDescription: true,
          startsAt: true,
          endsAt: true,
        },
      });
      if (!row) {
        throw new AppError("NOT_FOUND");
      }
      return row;
    }
  );
  return Promise.resolve();
};
