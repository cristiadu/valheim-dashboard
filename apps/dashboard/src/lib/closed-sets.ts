/**
 * The words of one closed set, in the order they are written, listed from the union type that names them.
 * The object has to hold every word of the union and nothing else, so the list can't drift from its type.
 */
export const wordsOf = <Word extends string>(words: Record<Word, true>): Word[] => Object.keys(words) as Word[];
