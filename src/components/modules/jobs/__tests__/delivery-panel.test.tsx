// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DeliveryPanel from "../delivery-panel";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  t: (key: string) => key,
}));
vi.mock("@/lib/api", () => ({
  default: mocks,
  getErrorMessage: () => "failed",
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock("@/hooks/use-can", () => ({ useCan: () => true }));
vi.mock("@/components/reports/signature-pad", () => ({
  default: ({ onChange }: { onChange: (value: string) => void }) => (
    <button
      onClick={() => onChange("data:image/png;base64,signature")}
      type="button"
    >
      Sign
    </button>
  ),
}));
vi.mock("qrcode", () => ({
  default: { toDataURL: async () => "data:image/png;base64,qr" },
}));
describe("signed delivery panel", () => {
  it("requires verification and signature, and does not create a payment", async () => {
    mocks.get.mockResolvedValue({
      data: {
        balanceDue: "20.00",
        documentHash: "hash",
        document: {
          customer: "Customer",
          jobCode: "OS-1",
          device: "Phone",
          total: "20.00",
          currency: "EUR",
          statement: "Terms",
          items: [],
        },
      },
    });
    mocks.post.mockResolvedValue({ data: {} });
    const changed = vi.fn();
    render(<DeliveryPanel jobId="j1" onChanged={changed} status="DONE" />);
    expect(mocks.get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("delivery.prepare"));
    const confirm = await screen.findByText("delivery.confirm");
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("delivery.code"), {
      target: { value: "AABBCC" },
    });
    fireEvent.click(screen.getByText("Sign"));
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByLabelText("delivery.ack"));
    expect(confirm).not.toBeDisabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(changed).toHaveBeenCalledOnce());
    expect(mocks.post).toHaveBeenCalledExactlyOnceWith(
      "/jobs/j1/delivery/confirm",
      expect.objectContaining({
        documentHash: "hash",
        recipientName: "Customer",
        pickupCode: "AABBCC",
        acknowledgeUnpaid: true,
      })
    );
  });
});
