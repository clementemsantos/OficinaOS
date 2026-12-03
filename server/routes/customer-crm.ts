import { AppError } from "@shared/errors/app-error";
import { crmFields } from "@shared/schemas/customer-crm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requirePermission } from "../middlewares/rbac";
import { createAuditLog } from "../services/audit.service";
import { parseInput } from "../utils/parse-input";
import { getUserId } from "../utils/request";

const params = z.object({ id: z.string().min(1).max(100) });
export const customerCrmRoutes: FastifyPluginAsync = (app) => {
  app.get(
    "/crm/followups",
    { preHandler: [requirePermission({ customers: ["edit"] })] },
    async (req) => {
      const { q, tag, days, cursor } = parseInput(
        z.object({
          q: z.string().trim().max(100).default(""),
          tag: z.string().trim().max(40).optional(),
          days: z.coerce.number().int().min(0).max(3650).default(7),
          cursor: z.string().max(100).optional(),
        }),
        req.query
      );
      const rows = await app.prisma.customer.findMany({
        where: {
          nextFollowUpAt: { lte: new Date(Date.now() + days * 86_400_000) },
          ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
          ...(tag ? { crmTags: { has: tag } } : {}),
        },
        select: { id: true, name: true, crmTags: true, nextFollowUpAt: true },
        take: 51,
        orderBy: { id: "asc" },
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      return {
        data: rows.slice(0, 50),
        nextCursor: rows.length > 50 ? rows[49].id : null,
      };
    }
  );
  app.get(
    "/:id/crm",
    { preHandler: [requirePermission({ customers: ["view"] })] },
    async (req) => {
      const row = await app.prisma.customer.findUnique({
        where: { id: parseInput(params, req.params).id },
        select: {
          crmNotes: true,
          crmTags: true,
          nextFollowUpAt: true,
          updatedAt: true,
        },
      });
      if (!row) {
        throw new AppError("CUSTOMER_NOT_FOUND");
      }
      return row;
    }
  );
  app.patch(
    "/:id/crm",
    { preHandler: [requirePermission({ customers: ["edit"] })] },
    async (req) => {
      const id = parseInput(params, req.params).id;
      const { expectedUpdatedAt, nextFollowUpAt, ...fields } = parseInput(
        crmFields,
        req.body
      );
      const next = nextFollowUpAt ? new Date(nextFollowUpAt) : null;
      await app.prisma.$transaction(async (tx) => {
        const old = await tx.customer.findUnique({
          where: { id },
          select: { name: true, nextFollowUpAt: true },
        });
        if (!old) {
          throw new AppError("CUSTOMER_NOT_FOUND");
        }
        const changed = await tx.customer.updateMany({
          where: { id, updatedAt: new Date(expectedUpdatedAt) },
          data: {
            ...fields,
            nextFollowUpAt: next,
            updatedAt: new Date(
              Math.max(Date.now(), new Date(expectedUpdatedAt).getTime() + 1)
            ),
          },
        });
        if (changed.count !== 1) {
          throw new AppError("CONFLICT");
        }
        const triggerKey = `crm-followup:${id}`;
        if (
          (old.nextFollowUpAt?.getTime() ?? null) !== (next?.getTime() ?? null)
        ) {
          if (next) {
            await tx.workshopTask.upsert({
              where: { triggerKey },
              create: {
                triggerKey,
                title: `Contacto: ${old.name}`,
                entityType: "CUSTOMER",
                entityId: id,
                createdById: getUserId(req),
                assigneeId: getUserId(req),
                scheduledAt: next,
                dueAt: next,
              },
              update: {
                assigneeId: getUserId(req),
                title: `Contacto: ${old.name}`,
                scheduledAt: next,
                dueAt: next,
                completedAt: null,
              },
            });
          } else {
            await tx.workshopTask.updateMany({
              where: { triggerKey, completedAt: null },
              data: { completedAt: new Date() },
            });
          }
        }
        await createAuditLog(tx, {
          action: "API_MUTATION",
          jobId: null,
          userId: getUserId(req),
          metadata: {
            operation: "CUSTOMER_CRM_UPDATED",
            customerId: id,
            followUpChanged:
              (old.nextFollowUpAt?.getTime() ?? null) !==
              (next?.getTime() ?? null),
          },
        });
      });
      return { saved: true };
    }
  );
  return Promise.resolve();
};
