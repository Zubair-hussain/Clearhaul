import { useEffect, useEffectEvent, useRef } from "react";

interface Options {
  /** Address of the recording for the current step. */
  source: string;
  playing: boolean;
  onEnded: () => void;
  /** The browser refused to play sound. */
  onBlocked: () => void;
}

/** Speaks one recording at a time and stops as soon as the source changes. */
export function useNarration({ source, playing, onEnded, onBlocked }: Options) {
  const player = useRef<HTMLAudioElement | null>(null);
  const ended = useEffectEvent(onEnded);
  const blocked = useEffectEvent(onBlocked);

  useEffect(() => {
    const audio = new Audio(source);
    const finish = () => ended();
    audio.addEventListener("ended", finish);
    player.current = audio;
    return () => {
      audio.removeEventListener("ended", finish);
      audio.pause();
      player.current = null;
    };
  }, [source]);

  useEffect(() => {
    const audio = player.current;
    if (!audio) return;
    if (!playing) {
      audio.pause();
      return;
    }
    audio.play().catch((error: unknown) => {
      // Moving on before a recording has started also rejects, and is harmless.
      if (!(error instanceof DOMException && error.name === "AbortError")) blocked();
    });
  }, [source, playing]);
}
