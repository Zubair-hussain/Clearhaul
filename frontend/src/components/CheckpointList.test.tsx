import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { makeRoute } from "../test/fixtures";
import { CheckpointList } from "./CheckpointList";

it("lists arrival time, risk and cause, and reports the chosen checkpoint", async () => {
  const onFocus = vi.fn();
  render(<CheckpointList route={makeRoute("A")} focused={1} onFocus={onFocus} />);
  const buttons = screen.getAllByRole("button");
  expect(buttons).toHaveLength(3);
  expect(buttons[1]).toHaveAttribute("aria-current", "true");
  expect(buttons[2]).toHaveTextContent("Mile 100");
  expect(buttons[2]).toHaveTextContent("Thu 8:00 AM PST");
  expect(buttons[2]).toHaveTextContent("Snow 1.4 in/hr");
  await userEvent.click(buttons[2]!);
  expect(onFocus).toHaveBeenCalledWith(2);
});
