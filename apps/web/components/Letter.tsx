"use client";

import { nameLetter, swapLetter } from "@mf/engine";
import { type ReactNode, createContext, useContext } from "react";

/**
 * The letter of the question on screen (V-SCREENS). The student's page works in x inside, as the grader does, and
 * this is where x turns back into the question's letter, so no component below has to know about other letters.
 */
const Letter = createContext("x");
/** A question with two letters (M11) keeps both as they are: nothing is swapped. */
const Both = createContext(false);

export const TwoLetters = ({ children }: { children: ReactNode }) => <Both.Provider value={true}>{children}</Both.Provider>;

export const LetterProvider = ({ letter, children }: { letter: string; children: ReactNode }) => <Letter.Provider value={letter}>{children}</Letter.Provider>;

export function useLetter() {
  const letter = useContext(Letter);
  const both = useContext(Both);
  return {
    letter,
    /** Every letter that stands for a number on this page. */
    letters: both ? "xy" : letter,
    /** Maths or an answer, between what is typed or shown and the x inside (its own inverse). */
    swap: (text: string) => swapLetter(text, letter),
    /** A sentence of ours that mentions x, said about this letter. */
    say: (sentence: string) => nameLetter(sentence, letter),
  };
}
