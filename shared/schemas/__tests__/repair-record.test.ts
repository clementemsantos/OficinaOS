import { describe, expect, it } from "vitest";
import { buildIntakeDocument, publicDocumentView } from "../../intake-document";
import { createJobSchema } from "../job.schema";
import { appendPatternPoint, unlockPatternSchema } from "../unlock-pattern";

const source = {
  customerName: "Customer",
  customerPhone: "912345678",
  deviceBrand: "Brand",
  deviceModel: "Phone",
  reportedProblem: "Screen",
  equipmentReceived: false,
};
describe("repair intake credentials and custody", () => {
  it("requires an explicit yes or no, never infers custody", () => {
    const { equipmentReceived: _choice, ...missing } = source;
    expect(createJobSchema.safeParse(missing).success).toBe(false);
    expect(
      createJobSchema.safeParse({ ...source, equipmentReceived: null }).success
    ).toBe(false);
    expect(createJobSchema.parse(source).equipmentReceived).toBe(false);
    expect(
      createJobSchema.parse({ ...source, equipmentReceived: true })
        .equipmentReceived
    ).toBe(true);
  });
  it("validates distinct pattern dots and inserts skipped Android dots", () => {
    expect(appendPatternPoint("1", 3)).toBe("123");
    expect(appendPatternPoint("1", 9)).toBe("159");
    expect(appendPatternPoint("123", 1)).toBe("123");
    for (const invalid of ["123", "1123", "0123", "1234567891"]) {
      expect(unlockPatternSchema.safeParse(invalid).success).toBe(false);
    }
    expect(unlockPatternSchema.safeParse("1258").success).toBe(true);
  });
  it("freezes custody without including the secret pattern in signed or public documents", () => {
    const document = buildIntakeDocument(
      { ...source, deviceUnlockPattern: "1258" },
      "Terms",
      "pt"
    );
    expect(document.equipmentReceived).toBe(false);
    expect(document.unlockCodeProvided).toBe(true);
    expect(JSON.stringify(document)).not.toContain("1258");
    expect(JSON.stringify(publicDocumentView(document))).not.toContain("1258");
  });
});
