// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { EquipmentCustody } from "../equipment-custody";
import { UnlockPattern } from "../unlock-pattern";

const t = (key: string) => key;
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t }) }));
function PatternEditor() {
  const [value, setValue] = useState("");
  return <UnlockPattern onChange={setValue} value={value} />;
}
describe("repair credential and custody controls", () => {
  it("supports keyboard selection and inserts the crossed dot before clearing", () => {
    render(<PatternEditor />);
    fireEvent.click(screen.getByLabelText("repair_record.point 1"));
    fireEvent.click(screen.getByLabelText("repair_record.point 3"));
    expect(screen.getByText("1 → 2 → 3")).toBeInTheDocument();
    fireEvent.click(screen.getByText("repair_record.clear_pattern"));
    expect(screen.queryByText("1 → 2 → 3")).not.toBeInTheDocument();
  });
  it("requires custody selection and preserves an explicit no", () => {
    const changed = vi.fn();
    render(<EquipmentCustody onChange={changed} value={null} />);
    const select = screen.getByLabelText("repair_record.custody");
    expect(select).toHaveValue("");
    expect(select).toBeRequired();
    fireEvent.change(select, { target: { value: "false" } });
    expect(changed).toHaveBeenCalledWith(false);
  });
});
