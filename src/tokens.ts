import { SyntaxNode } from "@lezer/common";
import { ContextTracker, ExternalTokenizer, InputStream } from "@lezer/lr";
import {
  Name,
  Argument,
  VerbName,
  AdverbName,
  ConjunctionName,
  NounDefinition,
  VerbDefinition,
  AdverbDefinition,
  ConjunctionDefinition,
  Number,
  PrimitiveNoun,
  PrimitiveVerb,
  PrimitiveAdverb,
  PrimitiveConjunction,
  Copula,
  ExplicitOpen,
  NounOpen,
  NoteOpen,
  ExplicitClose,
  NounText,
  DirectOpen,
  DirectNounOpen,
  DirectClose,
  DirectText,
  BlockOpen,
  BlockMiddle,
  BlockClose,
  Keyword,
  Shebang,
  Explicit,
  Direct,
} from "./syntax.grammar.terms";
import { PartOfSpeech, blockClosers, blockMiddles, blockOpeners, definitionTypes, keywords, primitives } from "./words";
import { library } from "./library";

const enum Ch {
  Tab = 9,
  Newline = 10,
  Return = 13,
  Space = 32,
  Bang = 33,
  Hash = 35,
  Quote = 39,
  ParenOpen = 40,
  ParenClose = 41,
  Dot = 46,
  Colon = 58,
  Equals = 61,
  Underscore = 95,
  BraceOpen = 123,
  BraceClose = 125,
  Nbsp = 160,
}

function isDigit(ch: number) {
  return ch >= 48 && ch <= 57;
}

function isLetter(ch: number) {
  return (ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122);
}

function isWordChar(ch: number) {
  return isLetter(ch) || isDigit(ch) || ch == Ch.Underscore;
}

function isInflection(ch: number) {
  return ch == Ch.Dot || ch == Ch.Colon;
}

function isSpace(ch: number) {
  return ch == Ch.Space || ch == Ch.Tab || ch == Ch.Nbsp;
}

function isLineEnd(ch: number) {
  return ch < 0 || ch == Ch.Newline || ch == Ch.Return;
}

const graphics = new Set(Array.from("=<>_+*-%^$~|.:,;#!/\\[]{}\"`@&?", (ch) => ch.charCodeAt(0)));

function textAt(input: InputStream, from: number, to: number) {
  let text = "";
  for (let i = from; i < to; i++) text += String.fromCharCode(input.peek(i));
  return text;
}

function skipSpace(input: InputStream, offset: number) {
  while (isSpace(input.peek(offset))) offset++;
  return offset;
}

type Word =
  | { type: "space" | "newline" | "comment" | "string" | "(" | ")" | "copula" | "close" | "note" | "other"; length: number }
  | { type: "number" | "name" | "control"; length: number; text: string }
  | { type: "primitive"; length: number; pos: PartOfSpeech }
  | { type: "explicit"; length: number; pos: PartOfSpeech }
  | { type: "open"; length: number; kind: string };

// Reads one J word, following J's own rules: a word is a name, a number or a
// graphic character, with any `.` and `:` that follow it, so `i.`, `{::` and
// `&.:` are each one word.
function readWord(input: InputStream, offset: number): Word {
  const ch = input.peek(offset);
  if (ch < 0 || ch == Ch.Newline || ch == Ch.Return) return { type: "newline", length: ch < 0 ? 0 : 1 };
  if (isSpace(ch)) {
    let end = offset + 1;
    while (isSpace(input.peek(end))) end++;
    return { type: "space", length: end - offset };
  }
  if (ch == Ch.Quote) {
    let end = offset + 1;
    for (;;) {
      const next = input.peek(end);
      if (isLineEnd(next)) break;
      end++;
      if (next == Ch.Quote) {
        if (input.peek(end) != Ch.Quote) break;
        end++;
      }
    }
    return { type: "string", length: end - offset };
  }
  if (ch == Ch.ParenOpen) return { type: "(", length: 1 };
  if (ch == Ch.ParenClose) return { type: ")", length: 1 };

  // `_` is infinity, `__` minus infinity and `_.` indeterminate.
  if (isDigit(ch) || ch == Ch.Underscore) {
    let end = offset + 1;
    while (isWordChar(input.peek(end)) || input.peek(end) == Ch.Dot) end++;
    if (input.peek(end) == Ch.Colon) {
      const text = textAt(input, offset, end + 1);
      if (primitives.get(text) == "V") return { type: "primitive", length: end + 1 - offset, pos: "V" };
    }
    const text = textAt(input, offset, end);
    const explicit = explicitAfter(input, end, text);
    if (explicit) return { type: "explicit", length: explicit - offset, pos: definitionTypes[text] ?? "V" };
    return { type: "number", length: end - offset, text };
  }

  if (isLetter(ch)) {
    let end = offset + 1;
    while (isWordChar(input.peek(end))) end++;
    const nameEnd = end;
    while (isInflection(input.peek(end))) end++;
    const text = textAt(input, offset, end);
    if (end == nameEnd) {
      const explicit = explicitAfter(input, end, text);
      if (explicit) return { type: "explicit", length: explicit - offset, pos: definitionTypes[text] ?? "V" };
      // `Note 'title'` reads the lines after it as a comment, up to a `)`.
      if (text == "Note" && !copulaAfter(input, end)) return { type: "note", length: 4 };
      return { type: "name", length: end - offset, text };
    }
    if (text.startsWith("NB.")) {
      while (!isLineEnd(input.peek(end))) end++;
      return { type: "comment", length: end - offset };
    }
    if (isControlWord(text)) return { type: "control", length: end - offset, text };
    const pos = primitives.get(text);
    if (pos) return { type: "primitive", length: end - offset, pos };
    // J rejects an inflected word that it doesn't know, such as `abc.`.
    // Reading it as a name keeps the rest of the line in order.
    return { type: "name", length: end - offset, text };
  }

  if (graphics.has(ch)) {
    let end = offset + 1;
    while (isInflection(input.peek(end))) end++;
    if (ch == Ch.BraceOpen && input.peek(offset + 1) == Ch.BraceOpen && !isInflection(input.peek(offset + 2))) {
      // `{{)n` starts a noun, and `{{)m` a monad.
      if (input.peek(offset + 2) == Ch.ParenClose && isLetter(input.peek(offset + 3)))
        return { type: "open", length: 4, kind: String.fromCharCode(input.peek(offset + 3)) };
      return { type: "open", length: 2, kind: "" };
    }
    if (ch == Ch.BraceClose && input.peek(offset + 1) == Ch.BraceClose && !isInflection(input.peek(offset + 2)))
      return { type: "close", length: 2 };
    if (ch == Ch.Equals && end > offset + 1) return { type: "copula", length: 2 };
    for (; end > offset; end--) {
      const pos = primitives.get(textAt(input, offset, end));
      if (pos) return { type: "primitive", length: end - offset, pos };
    }
  }
  return { type: "other", length: 1 };
}

function isControlWord(text: string) {
  return (
    blockOpeners.has(text) ||
    blockMiddles.has(text) ||
    blockClosers.has(text) ||
    keywords.has(text) ||
    /^(for|goto|label)_\w+\.$/.test(text)
  );
}

// Finds the `: 0` or `define` that makes a word such as `3` or `monad` start
// an explicit definition, and returns the offset after it.
function explicitAfter(input: InputStream, offset: number, word: string) {
  if (!(word in definitionTypes)) return 0;
  const start = skipSpace(input, offset);
  if (start == offset) return 0;
  if (input.peek(start) == Ch.Colon && !isInflection(input.peek(start + 1))) {
    const zero = skipSpace(input, start + 1);
    const after = input.peek(zero + 1);
    if (input.peek(zero) == 48 && !isWordChar(after) && !isInflection(after)) return zero + 1;
    return 0;
  }
  if (textAt(input, start, start + 6) == "define") {
    const after = input.peek(start + 6);
    if (!isWordChar(after) && !isInflection(after)) return start + 6;
  }
  return 0;
}

function copulaAfter(input: InputStream, offset: number) {
  const at = skipSpace(input, offset);
  if (input.peek(at) == Ch.Equals && isInflection(input.peek(at + 1)))
    return { after: at + 2, global: input.peek(at + 1) == Ch.Colon };
  return null;
}

function hashName(hash: number, name: string, pos: string) {
  for (let i = 0; i < name.length; i++) hash = (Math.imul(hash, 31) + name.charCodeAt(i)) | 0;
  return (Math.imul(hash, 31) + pos.charCodeAt(0)) | 0;
}

/// The names assigned so far in one definition, or at the top level of the
/// file, with their parts of speech.
class Scope {
  readonly hash: number;

  constructor(
    readonly parent: Scope | null,
    readonly names: ReadonlyMap<string, PartOfSpeech>,
    readonly ownHash: number,
  ) {
    this.hash = parent ? (Math.imul(parent.hash, 17) + ownHash) | 0 : ownHash;
  }

  get inDefinition() {
    return this.parent != null;
  }

  lookup(name: string): PartOfSpeech | undefined {
    for (let scope: Scope | null = this; scope; scope = scope.parent) {
      const found = scope.names.get(name);
      if (found) return found;
    }
    return undefined;
  }

  // `=:` assigns a global name, even inside a definition, so the change goes
  // to the top-level scope and the scopes inside it are rebuilt around it.
  define(name: string, pos: PartOfSpeech, global: boolean): Scope {
    if (global && this.parent) return new Scope(this.parent.define(name, pos, true), this.names, this.ownHash);
    if (this.names.get(name) === pos) return this;
    const names = new Map(this.names);
    names.set(name, pos);
    return new Scope(this.parent, names, hashName(this.ownHash, name, pos));
  }
}

const topScope = new Scope(null, new Map(), 0);

type Readable = { read(from: number, to: number): string };

export const trackScope = new ContextTracker<Scope>({
  start: topScope,
  shift(context, term, _stack, input) {
    if (term == DirectOpen || term == ExplicitOpen) return new Scope(context, new Map(), 7);
    const pos = definitionTerms.get(term);
    if (pos) {
      let end = 0;
      while (isWordChar(input.peek(end))) end++;
      const copula = copulaAfter(input, end);
      return context.define(textAt(input, 0, end), pos, !copula || copula.global);
    }
    return context;
  },
  reduce(context, term) {
    return (term == Direct || term == Explicit) && context.parent ? context.parent : context;
  },
  // When the parser reuses a node from an earlier parse, it doesn't shift the
  // tokens inside it, so this adds the names that the node assigns.
  reuse(context, node, stack, input) {
    // `peek` would extend the lookahead of whatever token the stream is
    // reading, so this uses `read`, which `InputStream` has but doesn't
    // declare.
    const text = (from: number, to: number) => (input as unknown as Readable).read(from, to);
    const start = stack.pos - node.length;
    const read = (from: number, to: number) => text(start + from, start + to);
    const own = definitionTerms.get(node.type.id);
    if (own) {
      const copula = /^[ \t]*=([.:])/.exec(text(stack.pos, stack.pos + 40));
      return context.define(read(0, node.length), own, !copula || copula[1] == ":");
    }
    const visit = (parent: SyntaxNode, depth: number) => {
      for (let child = parent.firstChild; child; child = child.nextSibling) {
        const pos = definitionTerms.get(child.type.id);
        if (pos) {
          const copula = child.nextSibling?.type.id == Copula ? read(child.nextSibling.from, child.nextSibling.to) : "=:";
          if (depth == 0 || copula == "=:") context = context.define(read(child.from, child.to), pos, copula == "=:");
        } else if (child.firstChild) {
          visit(child, depth + (child.type.id == Direct || child.type.id == Explicit ? 1 : 0));
        }
      }
    };
    visit(node.topNode, node.type.id == Direct || node.type.id == Explicit ? 1 : 0);
    return context;
  },
  hash: (context) => context.hash,
});

const definitionTerms = new Map<number, PartOfSpeech>([
  [NounDefinition, "N"],
  [VerbDefinition, "V"],
  [AdverbDefinition, "A"],
  [ConjunctionDefinition, "C"],
]);

const definitionOf: { [P in PartOfSpeech]: number } = {
  N: NounDefinition,
  V: VerbDefinition,
  A: AdverbDefinition,
  C: ConjunctionDefinition,
};
const referenceOf: { [P in PartOfSpeech]: number } = { N: Name, V: VerbName, A: AdverbName, C: ConjunctionName };
const primitiveOf: { [P in PartOfSpeech]: number } = {
  N: PrimitiveNoun,
  V: PrimitiveVerb,
  A: PrimitiveAdverb,
  C: PrimitiveConjunction,
};

// The arguments of a definition: `x` and `y` are its nouns, `m` and `n` the
// nouns given to a modifier, and `u` and `v` the verbs given to it.
const argumentNames: { [name: string]: PartOfSpeech } = { x: "N", y: "N", m: "N", n: "N", u: "V", v: "V" };

function partOfName(name: string, scope: Scope): PartOfSpeech | undefined {
  if (scope.inDefinition && argumentNames[name]) return argumentNames[name];
  return scope.lookup(name) ?? library.get(name);
}

// `?` stands for a name that nothing has defined yet, and `G` for `` ` ``,
// the conjunction that makes a list of verbs into a noun.
type Item = PartOfSpeech | "?" | "G" | "E";

// Works out the part of speech of a sentence, from the parts of speech of its
// words, with the rules J itself parses by. J reads from the right, and at
// each step looks at the first four items on its stack for a pattern such as
// `verb noun`, which it replaces with a noun.
function evaluate(words: readonly Item[], unknown: PartOfSpeech): PartOfSpeech | null {
  const queue: Item[] = ["E", ...words.map((w) => (w == "?" ? unknown : w))];
  const stack: Item[] = [];
  const isEdgeAVN = (item: Item | undefined) => item == "E" || item == "A" || item == "V" || item == "N";
  const isVN = (item: Item | undefined) => item == "V" || item == "N";
  const isC = (item: Item | undefined) => item == "C" || item == "G";
  for (let steps = 0; steps < 10000; steps++) {
    const [a, b, c, d] = stack;
    if (a == "E" && b == "V" && c == "N") stack.splice(1, 2, "N");
    else if (isEdgeAVN(a) && b == "V" && c == "V" && d == "N") stack.splice(2, 2, "N");
    else if (isEdgeAVN(a) && b == "N" && c == "V" && d == "N") stack.splice(1, 3, "N");
    else if (isEdgeAVN(a) && isVN(b) && c == "A") stack.splice(1, 2, "V");
    else if (isEdgeAVN(a) && isVN(b) && isC(c) && isVN(d)) stack.splice(1, 3, c == "G" ? "N" : "V");
    else if (isEdgeAVN(a) && isVN(b) && c == "V" && d == "V") stack.splice(1, 3, "V");
    else if (a == "E" && b && c && bident(b, c)) stack.splice(1, 2, bident(b, c)!);
    else if (queue.length) stack.unshift(queue.pop()!);
    else break;
  }
  return stack.length == 2 && stack[0] == "E" ? (stack[1] as PartOfSpeech) : null;
}

// Two items in a row that J joins into one: two verbs make a hook, two
// adverbs an adverb, and a conjunction with one operand an adverb.
function bident(a: Item, b: Item): PartOfSpeech | null {
  if (a == "V" && b == "V") return "V";
  if (a == "A" && b == "A") return "A";
  if ((a == "C" || a == "G") && (b == "N" || b == "V")) return "A";
  if ((a == "N" || a == "V") && (b == "C" || b == "G")) return "A";
  return null;
}

// A name nobody has defined is most often a noun, and failing that a verb
// from a library.
function partOfSentence(words: readonly Item[]): PartOfSpeech | null {
  return evaluate(words, "N") ?? evaluate(words, "V");
}

// Reads the rest of the sentence after a copula, and works out the part of
// speech of what it assigns.
function assignedPart(input: InputStream, offset: number, scope: Scope): PartOfSpeech {
  const groups: Item[][] = [[]];
  let lastWasNumber = false;
  scan: for (;;) {
    const word = readWord(input, offset);
    const group = groups[groups.length - 1];
    let isNumber = false;
    if ((word.type == "number" || word.type == "name") && word.text in definitionTypes) {
      // `1 : 'u/'` defines an adverb, as `1 : 0` does.
      const colon = skipSpace(input, offset + word.length);
      const quote = skipSpace(input, colon + 1);
      if (input.peek(colon) == Ch.Colon && !isInflection(input.peek(colon + 1)) && input.peek(quote) == Ch.Quote) {
        group.push(definitionTypes[word.text]);
        offset = quote + readWord(input, quote).length;
        lastWasNumber = false;
        continue;
      }
    }
    switch (word.type) {
      case "newline":
      case "comment":
      case "control":
      case "close":
        break scan;
      case "space":
        offset += word.length;
        continue;
      case "string":
        group.push("N");
        break;
      case "number":
        // J reads a list of numbers such as `1 2 3` as one word.
        if (!lastWasNumber) group.push("N");
        isNumber = true;
        break;
      case "name": {
        // In `a =: b =: 3`, the value of `b =: 3` is 3.
        const copula = copulaAfter(input, offset + word.length);
        if (copula) {
          offset = copula.after;
          continue;
        }
        group.push(partOfName(word.text, scope) ?? "?");
        break;
      }
      case "primitive":
        group.push(word.pos == "C" && word.length == 1 && input.peek(offset) == 96 ? "G" : word.pos);
        break;
      case "copula":
        group.pop();
        break;
      case "explicit":
        group.push(word.pos);
        break;
      case "open": {
        const { part, end } = directPart(input, offset, word.kind);
        group.push(part);
        offset = end;
        lastWasNumber = false;
        continue;
      }
      case "(":
        groups.push([]);
        break;
      case ")":
        if (groups.length == 1) break scan;
        groups.pop();
        groups[groups.length - 1].push(partOfSentence(group) ?? "N");
        break;
      case "note":
        group.push("V");
        break;
      case "other":
        break;
    }
    lastWasNumber = isNumber;
    offset += word.length;
  }
  while (groups.length > 1) {
    const group = groups.pop()!;
    groups[groups.length - 1].push(partOfSentence(group) ?? "N");
  }
  return partOfSentence(groups[0]) ?? "N";
}

const directKinds: { [kind: string]: PartOfSpeech } = { n: "N", a: "A", c: "C", m: "V", d: "V", v: "V" };

// Finds the end of a direct definition such as `{{ x + y }}` and its part of
// speech. Without a `)n`-style marker, the definition is a conjunction if it
// refers to `v` or `n`, an adverb if it refers to `u` or `m`, and otherwise a
// verb.
function directPart(input: InputStream, offset: number, kind: string) {
  offset += kind ? 4 : 2;
  if (kind == "n") return { part: "N" as PartOfSpeech, end: endOfDirectText(input, offset) + 2 };
  let part: PartOfSpeech = directKinds[kind] ?? "V";
  let depth = 0;
  for (;;) {
    const word = readWord(input, offset);
    if (word.type == "newline" && word.length == 0) return { part, end: offset };
    if (word.type == "close") {
      if (depth == 0) return { part, end: offset + 2 };
      depth--;
    } else if (word.type == "open") {
      if (word.kind == "n") {
        offset = endOfDirectText(input, offset + 4) + 2;
        continue;
      }
      depth++;
    } else if (word.type == "name" && depth == 0 && !kind) {
      if (word.text == "v" || word.text == "n") part = "C";
      else if ((word.text == "u" || word.text == "m") && part != "C") part = "A";
    }
    offset += word.length;
  }
}

function endOfDirectText(input: InputStream, offset: number) {
  for (;;) {
    const ch = input.peek(offset);
    if (ch < 0 || (ch == Ch.BraceClose && input.peek(offset + 1) == Ch.BraceClose)) return offset;
    offset++;
  }
}

// A line that holds only `)` ends an explicit definition.
function isLoneParen(input: InputStream) {
  for (let offset = -1; ; offset--) {
    const ch = input.peek(offset);
    if (isLineEnd(ch)) break;
    if (!isSpace(ch)) return false;
  }
  return isLineEnd(input.peek(skipSpace(input, 1)));
}

// Reads the lines of an explicit noun, from the end of its first line up to
// the line that closes it.
function readNounText(input: InputStream) {
  let offset = 0;
  for (;;) {
    const ch = input.peek(offset);
    if (ch < 0) return offset;
    offset++;
    if (ch == Ch.Return && input.peek(offset) == Ch.Newline) offset++;
    if (ch == Ch.Newline || ch == Ch.Return) {
      const paren = skipSpace(input, offset);
      if (input.peek(paren) == Ch.ParenClose && isLineEnd(input.peek(skipSpace(input, paren + 1)))) return offset;
    }
  }
}

export const jTokens = new ExternalTokenizer(
  (input, stack) => {
    const next = input.next;
    const scope = stack.context as Scope;

    if (stack.canShift(DirectText)) {
      const end = endOfDirectText(input, 0);
      if (end > 0) input.acceptToken(DirectText, end);
      return;
    }
    if ((next == Ch.Newline || next == Ch.Return) && stack.canShift(NounText)) {
      input.acceptToken(NounText, readNounText(input));
      return;
    }
    if (next == Ch.ParenOpen) {
      // `(0 : 0)` is a common way to start a definition inside a sentence.
      const start = skipSpace(input, 1);
      const word = readWord(input, start);
      if (word.type == "explicit") {
        const end = skipSpace(input, start + word.length);
        if (input.peek(end) == Ch.ParenClose) input.acceptToken(word.pos == "N" ? NounOpen : ExplicitOpen, end + 1);
      }
      return;
    }
    if (next == Ch.ParenClose) {
      if (isLoneParen(input) && stack.canShift(ExplicitClose)) input.acceptToken(ExplicitClose, 1);
      return;
    }
    if (next == Ch.Hash && input.pos == 0 && input.peek(1) == Ch.Bang) {
      let end = 2;
      while (!isLineEnd(input.peek(end))) end++;
      input.acceptToken(Shebang, end);
      return;
    }

    const word = readWord(input, 0);
    switch (word.type) {
      case "name": {
        const copula = copulaAfter(input, word.length);
        if (copula) {
          input.acceptToken(definitionOf[assignedPart(input, copula.after, scope)], word.length);
        } else {
          const pos = partOfName(word.text, scope);
          const isArgument = scope.inDefinition && argumentNames[word.text];
          input.acceptToken(isArgument ? Argument : referenceOf[pos ?? "N"], word.length);
        }
        return;
      }
      case "number":
        return input.acceptToken(Number, word.length);
      case "primitive":
        return input.acceptToken(primitiveOf[word.pos], word.length);
      case "copula":
        return input.acceptToken(Copula, word.length);
      case "explicit":
        return input.acceptToken(word.pos == "N" ? NounOpen : ExplicitOpen, word.length);
      case "note":
        return input.acceptToken(NoteOpen, word.length);
      case "open":
        return input.acceptToken(word.kind == "n" ? DirectNounOpen : DirectOpen, word.length);
      case "close":
        if (stack.canShift(DirectClose)) return input.acceptToken(DirectClose, 2);
        return input.acceptToken(PrimitiveAdverb, 1);
      case "control": {
        const term = blockOpeners.has(word.text) || word.text.startsWith("for_")
          ? BlockOpen
          : blockMiddles.has(word.text)
            ? BlockMiddle
            : blockClosers.has(word.text)
              ? BlockClose
              : Keyword;
        return input.acceptToken(stack.canShift(term) ? term : Keyword, word.length);
      }
    }
  },
  { contextual: true },
);
