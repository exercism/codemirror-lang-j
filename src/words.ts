/// A part of speech: noun, verb, adverb or conjunction.
export type PartOfSpeech = "N" | "V" | "A" | "C";

function partsOfSpeech(table: { [P in PartOfSpeech]: string }) {
  const map = new Map<string, PartOfSpeech>();
  for (const pos of Object.keys(table) as PartOfSpeech[])
    for (const word of table[pos].trim().split(/\s+/)) map.set(word, pos);
  return map;
}

/// The primitives, by spelling.
export const primitives = partsOfSpeech({
  N: "a. a: _.",
  V: `= < <. <: > >. >: _: + +. +: * *. *: - -. -: % %. %: ^ ^. $ $. $: ~. ~: | |. |:
    , ,. ,: ; ;: # #. #: ! /: \\: [ [: ] { {. {: {:: }. }: ". ": ? ?. A. C. e. E. i. i: I.
    j. L. o. p. p.. p: q: r. s: T. u: x: Z: u. v.
    __: _9: _8: _7: _6: _5: _4: _3: _2: _1: 0: 1: 2: 3: 4: 5: 6: 7: 8: 9:`,
  A: "~ / /. /.. \\ \\. } ]: b. f. M.",
  C: `^: . .. .: : :. :: ;. !. !: [. ]. " \` \`: @ @. @: & &. &: &.: d. D. D: F. F.. F.: F: F:. F:: H. L: S: t. m.`,
});

export const blockOpeners = new Set(["if.", "select.", "while.", "whilst.", "for.", "try."]);
export const blockMiddles = new Set(["do.", "else.", "elseif.", "case.", "fcase.", "catch.", "catchd.", "catcht."]);
export const blockClosers = new Set(["end."]);
export const keywords = new Set(["assert.", "break.", "continue.", "return.", "throw."]);

/// The words that give an explicit definition's type, as in `3 : 0`,
/// `monad define` or `noun define`.
export const definitionTypes: { [word: string]: PartOfSpeech } = {
  "0": "N",
  "1": "A",
  "2": "C",
  "3": "V",
  "4": "V",
  "13": "V",
  noun: "N",
  adverb: "A",
  conjunction: "C",
  verb: "V",
  monad: "V",
  dyad: "V",
};
