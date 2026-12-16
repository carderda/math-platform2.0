"use client";

import { nameLetter, swapLetter } from "@mf/engine";
import { type ReactNode, createContext, useContext } from "react";

/**
 * The letter of the question on screen (V-SCREENS). The student's page works in x inside, as the grader does, and
 * this is where x turns back into the question's letter, so no component below has to know about other letters.
 */
const Letter = createContext("x");

export const LetterProvider = ({ letter, children }: { letter: string; children: ReactNode }) => <Letter.Provider value={letter}>{children}</Letter.Provider>;

export function useLetter() {
  const letter = useContext(Letter);
  return {
    letter,
    /** Maths or an answer, between what is typed or shown and the x inside (its own inverse). */
    swap: (text: string) => swapLetter(text, letter),
    /** A sentence of ours that mentions x, said about this letter. */
    say: (sentence: string) => nameLetter(sentence, letter),
  };
}
