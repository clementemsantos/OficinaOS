import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbClient } from "../repositories/types";
import { recoverAccess } from "../scripts/recover-access";

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  password: vi.fn(),
  forceChange: vi.fn(),
  unlock: vi.fn(),
  sessions: vi.fn(),
  audit: vi.fn(),
  hash: vi.fn(async () => "test-hash"),
}));
vi.mock("../repositories/user.repository.js", () => ({
  findFirst: mocks.find,
  findMany: vi.fn(),
  updateCredentialPassword: mocks.password,
  updateMustChangePassword: mocks.forceChange,
  resetFailedAttempts: mocks.unlock,
  deleteUserSessions: mocks.sessions,
}));
vi.mock("../repositories/audit.repository.js", () => ({ create: mocks.audit }));
vi.mock("better-auth/crypto", () => ({ hashPassword: mocks.hash }));
function database() {
  const db = { $transaction: vi.fn(), user: { update: vi.fn() } };
  db.$transaction.mockImplementation(async (run) => await run(db));
  return db;
}
describe("local owner recovery retained from the running image", () => {
  beforeEach(() => vi.clearAllMocks());
  it.each([
    null,
    { id: "tech", role: "TECHNICIAN", isActive: true },
    { id: "owner", role: "OWNER", isActive: false },
  ])("rejects missing, non-owner and inactive accounts without changing credentials", async (user) => {
    const db = database();
    mocks.find.mockResolvedValue(user);
    await expect(
      recoverAccess(db as unknown as DbClient, "test-user")
    ).rejects.toBeDefined();
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(mocks.password).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("forces rotation, unlocks and revokes sessions for the recovered owner", async () => {
    const db = database();
    mocks.find.mockResolvedValue({
      id: "owner",
      role: "OWNER",
      isActive: true,
    });
    const password = await recoverAccess(
      db as unknown as DbClient,
      "test-owner"
    );
    expect(password).toHaveLength(18);
    expect(mocks.hash).toHaveBeenCalledWith(password);
    expect(mocks.password).toHaveBeenCalledWith(db, "owner", "test-hash");
    expect(mocks.forceChange).toHaveBeenCalledWith(db, "owner", true);
    expect(mocks.unlock).toHaveBeenCalledWith(db, "owner");
    expect(mocks.sessions).toHaveBeenCalledWith(db, "owner");
    expect(db.user.update).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ action: "PASSWORD_RESET", userId: "owner" })
    );
    expect(JSON.stringify(mocks.audit.mock.calls)).not.toContain(password);
  });
  it("reactivates an inactive owner only with the explicit option", async () => {
    const db = database();
    mocks.find.mockResolvedValue({
      id: "owner",
      role: "OWNER",
      isActive: false,
    });
    await recoverAccess(db as unknown as DbClient, "test-owner", {
      reactivate: true,
    });
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: "owner" },
      data: { isActive: true },
    });
  });
});
