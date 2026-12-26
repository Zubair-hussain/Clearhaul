import { vi } from "vitest";

/** Stands in for the browser's audio player, which jsdom does not have. */
export class FakeAudio extends EventTarget {
  static players: FakeAudio[] = [];
  static refusal: Error | null = null;

  static get current() {
    return FakeAudio.players.at(-1)!;
  }

  static install() {
    FakeAudio.players = [];
    FakeAudio.refusal = null;
    vi.stubGlobal("Audio", FakeAudio);
  }

  readonly play = vi.fn(() =>
    FakeAudio.refusal ? Promise.reject(FakeAudio.refusal) : Promise.resolve(),
  );
  readonly pause = vi.fn();
  readonly source: string;

  constructor(source: string) {
    super();
    this.source = source;
    FakeAudio.players.push(this);
  }

  finish() {
    this.dispatchEvent(new Event("ended"));
  }
}
