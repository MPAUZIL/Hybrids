"use client";

import { createContext } from "react";
import type { MechObject, Side } from "@/lib/mechanisms/types";
import type { ScreenState } from "@/lib/phase-b/screen";

/** Step B3: a mechanism opened from the shared screen, with the pair's own objects. Without it (the test pages at /mechanisms) the mechanisms use the fixed objects. */
export interface MechanismSession {
  project: number;
  pair: Record<Side, MechObject>;
  t: Pick<ScreenState["t"], "b3Back" | "b3LeaveQuestion" | "b3Leave" | "b3Stay">;
  /** The approved object is in the bank: back to the menu. */
  onSaved: (state: ScreenState) => void;
  onLeave: () => void;
}

export const Session = createContext<MechanismSession | null>(null);
