// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ResetPasswordModal from "../reset-password-modal";

const language = vi.hoisted(() => ({ t: (key: string) => key }));
vi.mock("react-i18next", () => ({ useTranslation: () => language }));
describe("recovered password reset result", () => {
  it("keeps the modal open to hand over the temporary password until explicitly closed", async () => {
    const close = vi.fn();
    const save = vi.fn(async () => undefined);
    render(
      <ResetPasswordModal
        onClose={close}
        onSubmit={save}
        username="test-user"
      />
    );
    fireEvent.change(screen.getByLabelText("reset_password_new"), {
      target: { value: "Temporary-Only-Test123" },
    });
    const form = screen.getByRole("dialog").querySelector("form");
    if (!form) {
      throw new Error("Missing reset form");
    }
    fireEvent.submit(form);
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith("Temporary-Only-Test123")
    );
    expect(
      await screen.findByDisplayValue("Temporary-Only-Test123")
    ).toHaveAttribute("readonly");
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(close).toHaveBeenCalledTimes(1);
  });
});
