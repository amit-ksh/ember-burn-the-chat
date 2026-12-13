// Tiny shared state for effects that run every frame (kept out of React to avoid re-renders).
import { Vector3 } from 'three';

export const FIRE_POS = new Vector3(0, 0.42, -2.62); // where things burn (inside the fireplace)

export const fx = {
  flare: 0, // 0..1+, decays every frame; fire height and light follow it
};

export function flare(amount = 1) {
  fx.flare = Math.min(2, fx.flare + amount);
}

/** Last known world position of each live panel, keyed by panel key (for leaving animations). */
export const panelWorldPos = new Map<string, Vector3>();

/** The "what happens if you click this" label shown next to the cursor (null when nothing is hovered). */
let hint: string | null = null;
const hintSubs = new Set<() => void>();
export const hints = {
  get: () => hint,
  set(h: string | null) {
    if (h === hint) return;
    hint = h;
    hintSubs.forEach((f) => f());
  },
  sub(f: () => void) {
    hintSubs.add(f);
    return () => void hintSubs.delete(f);
  },
};
