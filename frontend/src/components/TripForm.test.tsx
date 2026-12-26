import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { searchPlaces } from "../api/client";
import { seattle, spokane } from "../test/fixtures";
import { TripForm } from "./TripForm";

vi.mock("../api/client", () => ({ searchPlaces: vi.fn() }));

const onSubmit = vi.fn();
const show = (props = {}) =>
  render(<TripForm busy={false} serverErrors={{}} showSample onSubmit={onSubmit} {...props} />);

beforeEach(() => {
  onSubmit.mockReset();
  vi.mocked(searchPlaces).mockImplementation((query) =>
    Promise.resolve([query.startsWith("sp") ? spokane : seattle]),
  );
});

async function choosePlaces() {
  await userEvent.type(screen.getByLabelText("From"), "seattle");
  await userEvent.click(await screen.findByRole("option", { name: /Seattle/ }));
  await userEvent.type(screen.getByLabelText("To"), "spokane");
  await userEvent.click(await screen.findByRole("option", { name: /Spokane/ }));
}

it("submits the trip as entered", async () => {
  show();
  await choosePlaces();
  expect(screen.getByText("Pacific Time")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Depart"), { target: { value: "2030-01-10T08:00" } });
  await userEvent.clear(screen.getByLabelText("Load"));
  await userEvent.type(screen.getByLabelText("Load"), "35000");
  await userEvent.click(screen.getByRole("radio", { name: "50 mi" }));
  await userEvent.click(screen.getByRole("button", { name: "Find routes" }));
  expect(onSubmit).toHaveBeenCalledWith({
    origin: seattle,
    destination: spokane,
    departure: "2030-01-10T08:00",
    loadLb: 35_000,
    interval: 50,
  });
});

it("asks for missing places", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "Find routes" }));
  expect(screen.getAllByText("Choose a place from the list.")).toHaveLength(2);
  expect(onSubmit).not.toHaveBeenCalled();
});

it.each(["0", "80001", ""])("rejects a load of %j", async (load) => {
  show();
  await choosePlaces();
  fireEvent.change(screen.getByLabelText("Load"), { target: { value: load } });
  await userEvent.click(screen.getByRole("button", { name: "Find routes" }));
  expect(screen.getByLabelText("Load")).toHaveAccessibleDescription("Enter 1 to 80,000 lb.");
  expect(onSubmit).not.toHaveBeenCalled();
});

it("asks for a departure when it is cleared", async () => {
  show();
  fireEvent.change(screen.getByLabelText("Depart"), { target: { value: "2030-01-10T08:00" } });
  fireEvent.change(screen.getByLabelText("Depart"), { target: { value: "" } });
  await userEvent.click(screen.getByRole("button", { name: "Find routes" }));
  expect(screen.getByText("Choose a date and time.")).toBeInTheDocument();
});

it("fills in and submits the sample trip", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "Try Seattle to Spokane" }));
  expect(screen.getByLabelText("To")).toHaveValue("Spokane, Washington");
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it("shows errors from the server", () => {
  show({ serverErrors: { departure: "Choose a time in the future." }, showSample: false });
  expect(screen.getByLabelText("Depart")).toHaveAccessibleDescription(
    "Choose a time in the future.",
  );
  expect(screen.queryByText("Try Seattle to Spokane")).not.toBeInTheDocument();
});

it("cannot be submitted twice", () => {
  show({ busy: true });
  expect(screen.getByRole("button", { name: "Finding routes" })).toBeDisabled();
});
