"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Note = readonly [frequency: number, start: number, duration: number, shape?: OscillatorType];

// The expedition sounds use short, low-register motifs. The rare-find bells
// climb out of that register so they are easy to distinguish during a run.
const CUES = {
  start: [[110, 0, 0.11], [164.81, 0.12, 0.11], [220, 0.24, 0.21]],
  pick: [[130.81, 0, 0.05, "square"]],
  hit: [[164.81, 0, 0.1], [246.94, 0.08, 0.16]],
  rare: [[220, 0, 0.14], [329.63, 0.09, 0.16], [440, 0.18, 0.17, "sine"], [659.25, 0.28, 0.3, "sine"]],
  danger: [[130.81, 0, 0.14, "sawtooth"], [116.54, 0.19, 0.2, "triangle"]],
  clear: [[146.83, 0, 0.18], [220, 0.1, 0.24], [293.66, 0.23, 0.45], [369.99, 0.23, 0.42], [440, 0.23, 0.48, "sine"]],
  fail: [[164.81, 0, 0.13], [130.81, 0.13, 0.13], [82.41, 0.26, 0.34]],
} as const satisfies Record<string, readonly Note[]>;

const SOUND_KEY = "deeppick:expedition-sound";

export function useExpeditionAudio() {
  const [muted, setMuted] = useState(true);
  const enabled = useRef(false);
  const audio = useRef<{ context: AudioContext; volume: GainNode } | null>(null);

  useEffect(() => {
    try {
      enabled.current = localStorage.getItem(SOUND_KEY) === "on";
      setMuted(!enabled.current);
    } catch {
      // The game still works with storage disabled.
    }
    return () => {
      const active = audio.current;
      audio.current = null;
      if (active) void active.context.close().catch(() => {});
    };
  }, []);

  const play = useCallback((cue: keyof typeof CUES) => {
    if (!enabled.current || typeof AudioContext === "undefined") return;
    try {
      if (!audio.current) {
        const context = new AudioContext();
        const volume = context.createGain();
        volume.gain.value = 0.15;
        volume.connect(context.destination);
        audio.current = { context, volume };
      }
      const { context, volume } = audio.current;
      if (context.state !== "running") void context.resume().catch(() => {});
      const time = context.currentTime;
      volume.gain.setTargetAtTime(0.15, time, 0.01);
      for (const note of CUES[cue] as readonly Note[]) {
        const [frequency, offset, duration, shape = "triangle"] = note;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        const start = time + offset + 0.01;
        const peak = shape === "square" || shape === "sawtooth" ? 0.18 : 0.42;
        oscillator.type = shape;
        oscillator.frequency.value = frequency;
        envelope.gain.setValueAtTime(0.001, start);
        envelope.gain.exponentialRampToValueAtTime(peak, start + 0.015);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
        oscillator.connect(envelope).connect(volume);
        oscillator.start(start);
        oscillator.stop(start + duration);
        oscillator.onended = () => {
          oscillator.disconnect();
          envelope.disconnect();
        };
      }
    } catch {
      // Audio is optional, including when a device cannot open an audio context.
    }
  }, []);

  const toggleMute = useCallback(() => {
    enabled.current = !enabled.current;
    setMuted(!enabled.current);
    try {
      localStorage.setItem(SOUND_KEY, enabled.current ? "on" : "off");
    } catch {
      // Keep the preference for this session.
    }
    if (enabled.current) {
      play("pick");
    } else if (audio.current) {
      const { context, volume } = audio.current;
      volume.gain.setTargetAtTime(0, context.currentTime, 0.01);
    }
  }, [play]);

  return { muted, toggleMute, play };
}
