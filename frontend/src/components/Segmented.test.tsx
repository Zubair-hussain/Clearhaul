import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { Segmented } from "./Segmented";

it("marks the current option and reports a new choice", async () => {
  const onChange = vi.fn();
  const options = [
    { value: 10, label: "10 mi" },
    { value: 25, label: "25 mi" },
  ];
  render(<Segmented label="Spacing" name="s" options={options} value={10} onChange={onChange} />);
  expect(screen.getByRole("radiogroup", { name: "Spacing" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "10 mi" })).toBeChecked();
  await userEvent.click(screen.getByRole("radio", { name: "25 mi" }));
  expect(onChange).toHaveBeenCalledWith(25);
});
