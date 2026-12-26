import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { searchPlaces } from "../api/client";
import type { Place } from "../api/types";
import { seattle, spokane } from "../test/fixtures";
import { PlaceField } from "./PlaceField";

vi.mock("../api/client", () => ({ searchPlaces: vi.fn() }));

const onChange = vi.fn();

function Field({ initial = null, error }: { initial?: Place | null; error?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <PlaceField
      label="From"
      placeholder="City"
      value={value}
      error={error}
      onChange={(place) => {
        onChange(place);
        setValue(place);
      }}
    />
  );
}

beforeEach(() => {
  onChange.mockReset();
  vi.mocked(searchPlaces).mockReset().mockResolvedValue([seattle, spokane]);
});

const field = () => screen.getByRole("combobox", { name: "From" });

it("chooses a suggestion with the mouse", async () => {
  render(<Field />);
  await userEvent.type(field(), "sp");
  await userEvent.click(await screen.findByRole("option", { name: /Spokane/ }));
  expect(onChange).toHaveBeenLastCalledWith(spokane);
  expect(field()).toHaveValue("Spokane, Washington");
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
});

it("chooses a suggestion with the keyboard, wrapping around", async () => {
  render(<Field />);
  await userEvent.type(field(), "s{ArrowDown}e");
  await screen.findAllByRole("option");
  await userEvent.keyboard("{ArrowUp}");
  expect(screen.getByRole("option", { name: /Spokane/ })).toHaveAttribute("aria-selected", "true");
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(onChange).toHaveBeenLastCalledWith(seattle);
});

it("closes on Escape and on leaving the field", async () => {
  render(<Field />);
  await userEvent.type(field(), "se");
  await screen.findAllByRole("option");
  await userEvent.keyboard("{Escape}");
  expect(field()).toHaveAttribute("aria-expanded", "false");
  await userEvent.type(field(), "a");
  expect(field()).toHaveAttribute("aria-expanded", "true");
  await userEvent.tab();
  expect(field()).toHaveAttribute("aria-expanded", "false");
});

it("drops the chosen place when its text is edited", async () => {
  render(<Field initial={{ ...seattle, detail: "" }} />);
  expect(field()).toHaveValue("Seattle");
  await userEvent.type(field(), "x");
  expect(onChange).toHaveBeenCalledWith(null);
});

it("says when nothing matches", async () => {
  vi.mocked(searchPlaces).mockResolvedValue([]);
  render(<Field />);
  await userEvent.type(field(), "zzzz");
  expect(await screen.findByText("No matching place in North America.")).toBeInTheDocument();
});

it("says when search is down", async () => {
  vi.mocked(searchPlaces).mockRejectedValue(new Error("down"));
  render(<Field />);
  await userEvent.type(field(), "sea");
  expect(await screen.findByText(/Place search is unavailable/)).toBeInTheDocument();
});

it("connects an error to the field", () => {
  render(<Field error="Choose a place from the list." />);
  expect(field()).toBeInvalid();
  expect(field()).toHaveAccessibleDescription("Choose a place from the list.");
});
