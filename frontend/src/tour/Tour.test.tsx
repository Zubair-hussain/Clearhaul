import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FakeAudio } from "../test/fakeAudio";
import { Tour } from "./Tour";

const onClose = vi.fn();

function open() {
  const opener = document.createElement("button");
  document.body.append(opener);
  return { opener, ...render(<Tour onClose={onClose} opener={{ current: opener }} />) };
}

const heading = () => screen.getByRole("heading").textContent;
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  FakeAudio.install();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  onClose.mockClear();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it("walks forward and back", async () => {
  open();
  expect(heading()).toBe("Welcome to Clearhaul");
  await press("Next");
  expect(heading()).toBe("Describe your trip");
  expect(screen.getByRole("img", { name: "Step 2 of 8" })).toBeInTheDocument();
  await press("Back");
  expect(heading()).toBe("Welcome to Clearhaul");
});

it("moves on by itself when the voice finishes, except at the end", async () => {
  open();
  for (let step = 0; step < 7; step += 1) act(() => FakeAudio.current.finish());
  expect(heading()).toBe("You are ready to go");
  act(() => FakeAudio.current.finish());
  expect(onClose).not.toHaveBeenCalled();
  await press("Start planning");
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("pauses the voice", async () => {
  open();
  await press("Pause voice");
  expect(FakeAudio.current.pause).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Play voice" })).toBeInTheDocument();
});

it("carries on silently when the browser blocks sound", async () => {
  FakeAudio.refusal = new DOMException("blocked", "NotAllowedError");
  open();
  expect(await screen.findByRole("button", { name: "Play voice" })).toBeInTheDocument();
});

it("works from the keyboard", async () => {
  open();
  expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowLeft}");
  expect(heading()).toBe("Describe your trip");
  await userEvent.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("returns the focus when it closes", () => {
  const { opener, unmount } = open();
  unmount();
  expect(opener).toHaveFocus();
});

it("highlights its target and draws an arrow to it", async () => {
  const target = document.createElement("div");
  target.className = "interval";
  target.getBoundingClientRect = () => ({ left: 20, top: 200, width: 300, height: 40 }) as DOMRect;
  target.scrollIntoView = vi.fn();
  document.body.append(target);
  const { container } = open();
  await press("Next");
  await press("Next");
  await vi.waitFor(() => expect(container.querySelector(".tour-arrow")).toBeInTheDocument());
  expect(container.querySelector(".tour-spot")).toHaveStyle({ left: "12px", width: "316px" });
});
