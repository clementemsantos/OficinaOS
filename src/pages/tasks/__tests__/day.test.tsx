// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import DayPage from "../day";

vi.mock("@/hooks/use-technicians", () => ({
  useTechnicians: () => ({ technicians: [] }),
}));
const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ default: { get } }));
vi.mock("@/hooks/use-can", () => ({ useCan: () => true }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
it("loads every page and replaces the summary on date change", async () => {
  const task = {
    id: "a",
    entityType: "GENERAL",
    title: "Telefonar",
    scheduledAt: "2026-03-01T10:00Z",
    dueAt: null,
  };
  get
    .mockResolvedValueOnce({ data: { data: [], nextCursor: "cursor1" } })
    .mockResolvedValueOnce({ data: { data: [task] } })
    .mockResolvedValueOnce({
      data: { data: [{ ...task, id: "b", completedAt: task.scheduledAt }] },
    })
    .mockResolvedValue({ data: { data: [] } });
  render(
    <MemoryRouter>
      <DayPage />
    </MemoryRouter>
  );
  expect(await screen.findByText("Telefonar")).toBeTruthy();
  expect(screen.getByText("50%", { exact: false })).toBeTruthy();
  expect(get.mock.calls[1][1].params.cursor).toBe("cursor1");
  fireEvent.change(
    screen.getByLabelText("dayPanel.title", { selector: "input" }),
    { target: { value: "2028-04-04" } }
  );
  expect(await screen.findByText("dayPanel.empty")).toBeTruthy();
  expect(get.mock.calls[3][1].params.day).toBe("2028-04-04");
});
