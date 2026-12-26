/**
 * Method 6: Plus and Minus, after Munari and Belgrano's game Più e meno (1970). Both objects are
 * flattened into semi-transparent sheets; the pair adds sheets to a shared pile, removes them and
 * changes their order. Texts and prompts are in settings (editable at /admin).
 */
export const ID = "plus-and-minus";

/** The scale for the object Gemini makes. The first one is made in between. */
export const FORMS = ["Sculptural", "Leaning sculptural", "Between", "Leaning functional", "Functional"] as const;
export const FIRST_FORM = 2;

/** From this place on the scale the object has a use, and the pair is asked what it is for. */
export const FIRST_USEFUL = 3;
/** Longest use the pair can write. */
export const MAX_USE = 80;

/** Degrees per click on the turn buttons. */
export const TURN = 15;

/** A sheet's size in the pile, as a share of its original size: smallest, largest, and one click. */
export const MIN_SCALE = 0.4;
export const MAX_SCALE = 2.5;
export const GROW = 1.15;

/** Sheets in the pile at most: more than this can't be read, by people or by Gemini. */
export const MAX_SHEETS = 20;
