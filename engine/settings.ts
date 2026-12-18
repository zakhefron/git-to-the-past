import type { AspectId, SoundtrackId, ThemeId } from "@/types/wrapped";

export function isValidTheme(v: unknown): v is ThemeId {
  return v === "wrapped";
}

export function isValidAspect(v: unknown): v is AspectId {
  return v === "landscape" || v === "portrait";
}

export function isSoundtrackId(v: unknown): v is SoundtrackId {
  return v === "wrapped" || v === "neon" || v === "hyper" || v === "sunrise" || v === "midnight" || v === "none";
}

export const SOUNDTRACKS: {
  id: SoundtrackId;
  name: string;
  mood: string;
}[] = [
  { id: "wrapped", name: "Rewind", mood: "Bright synth-pop: plucks, pads and a four-on-the-floor pulse" },
  { id: "neon", name: "Neon", mood: "Synth wave: glowing arpeggios, tight kick and deep sub" },
  { id: "hyper", name: "Hyper", mood: "Fast and maximalist: 150 BPM sixteenth arps and snappy claps" },
  { id: "sunrise", name: "Sunrise", mood: "Festival house: rising arps, warm pads and a four-on-the-floor lift" },
  { id: "midnight", name: "Midnight", mood: "Dark driving synth: square arps, deep sub and a relentless pulse" },
  { id: "none", name: "None", mood: "No score — the story plays silent" },
];
