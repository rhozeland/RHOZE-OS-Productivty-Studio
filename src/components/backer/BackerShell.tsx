/**
 * White page with a soft brand wash. The colour pair changes once per visit
 * and then stays put, so a refresh feels new without flickering mid-scroll.
 */
import { useState, type ReactNode } from "react";

const PALETTES = [
  ["330 78% 56%", "268 78% 60%"],
  ["178 72% 42%", "210 100% 55%"],
  ["36 95% 52%", "330 78% 56%"],
  ["268 78% 60%", "175 60% 55%"],
];

function paletteForVisit(): [string, string] {
  const key = "rhozeland-backer-wash";
  try {
    const saved = sessionStorage.getItem(key);
    if (saved != null && PALETTES[Number(saved)]) {
      return PALETTES[Number(saved)] as [string, string];
    }
    const index = Math.floor(Math.random() * PALETTES.length);
    sessionStorage.setItem(key, String(index));
    return PALETTES[index] as [string, string];
  } catch {
    return PALETTES[0] as [string, string];
  }
}

const BackerShell = ({ children }: { children: ReactNode }) => {
  const [palette] = useState(paletteForVisit);

  return (
    <div
      className="backer-wash -mx-4 -mt-4 min-h-[70vh] px-4 pb-10 pt-4 text-neutral-950 md:-mx-8 md:px-8"
      style={{ ["--c1" as string]: palette[0], ["--c2" as string]: palette[1] }}
    >
      <div className="mx-auto max-w-lg md:max-w-3xl">{children}</div>
    </div>
  );
};

export default BackerShell;

