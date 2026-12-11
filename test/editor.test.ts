// The grammar tests check the tree. These check what the tree is for: that the
// highlighter tags the right nodes, that new lines are indented, and that
// blocks fold.

import { expect, test } from "bun:test";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree, foldable, getIndentation, indentUnit } from "@codemirror/language";
import { j, jLanguage } from "../dist/index.js";

const probe = tagHighlighter([
  { tag: t.lineComment, class: "comment" },
  { tag: t.blockComment, class: "note" },
  { tag: t.string, class: "string" },
  { tag: t.number, class: "number" },
  { tag: t.atom, class: "atom" },
  { tag: t.definition(t.function(t.variableName)), class: "defFunction" },
  { tag: t.definition(t.variableName), class: "defVariable" },
  { tag: t.function(t.variableName), class: "call" },
  { tag: t.special(t.variableName), class: "argument" },
  { tag: t.variableName, class: "variable" },
  { tag: t.operator, class: "verb" },
  { tag: t.operatorKeyword, class: "modifier" },
  { tag: t.definitionOperator, class: "assign" },
  { tag: t.controlKeyword, class: "keyword" },
  { tag: t.definitionKeyword, class: "define" },
  { tag: t.brace, class: "brace" },
]);

function classes(code: string) {
  const tree = jLanguage.parser.parse(code);
  const found: { [text: string]: string } = {};
  highlightTree(tree, probe, (from, to, cls) => {
    found[code.slice(from, to)] = cls;
  });
  return found;
}

test("the highlighter tags each kind of token", () => {
  const code = [
    "NB. note",
    "mean=: +/ % #",
    "scores=: 3 _1.5 'ten' a:",
    "top=: mean scores",
    "twice=: {{ u@u }}",
    "f=: monad define",
    "  if. y do. 1 else. 0 end.",
    ")",
  ].join("\n");
  const found = classes(code);
  expect(found["NB. note"]).toBe("comment");
  expect(found["mean"]).toBe("call");
  expect(found["scores"]).toBe("variable");
  expect(found["top"]).toBe("defVariable");
  expect(found["twice"]).toBe("defFunction");
  expect(found["3"]).toBe("number");
  expect(found["_1.5"]).toBe("number");
  expect(found["'ten'"]).toBe("string");
  expect(found["a:"]).toBe("atom");
  expect(found["u"]).toBe("argument");
  expect(found["y"]).toBe("argument");
  expect(found["+"]).toBe("verb");
  expect(found["%"]).toBe("verb");
  expect(found["/"]).toBe("modifier");
  expect(found["@"]).toBe("modifier");
  expect(found["=:"]).toBe("assign");
  expect(found["{{"]).toBe("brace");
  expect(found["}}"]).toBe("brace");
  expect(found["monad define"]).toBe("define");
  expect(found[")"]).toBe("define");
  expect(found["if."]).toBe("keyword");
  expect(found["end."]).toBe("keyword");
});

test("a name is tagged as a definition where it is assigned", () => {
  expect(classes("total=: 0")["total"]).toBe("defVariable");
  expect(classes("sum=: +/")["sum"]).toBe("defFunction");
  expect(classes("f=: 3 : 0\n)")["f"]).toBe("defFunction");
  expect(classes("text=: 0 : 0\nwords\n)")["\nwords\n"]).toBe("string");
  expect(classes("fly=: {{)nI know\n}}")["I know\n"]).toBe("string");
});

test("the whole of a note is tagged as a comment", () => {
  const code = "Note 'about'\nFree text\n)";
  expect(classes(code)).toEqual({ [code]: "note" });
});

test("indeterminate is tagged as a number", () => {
  expect(classes("a=: 1 _. 2")["_."]).toBe("number");
});

function indentAt(code: string) {
  const pos = code.indexOf("‸");
  const doc = code.slice(0, pos) + code.slice(pos + 1);
  const state = EditorState.create({ doc, extensions: [j(), indentUnit.of("  ")] });
  ensureSyntaxTree(state, doc.length, 5000);
  return getIndentation(state.update({}).state, pos);
}

test("the lines of a definition or block are indented and its closing line is not", () => {
  expect(indentAt("f=: monad define\n‸y\n)")).toBe(2);
  expect(indentAt("f=: monad define\n  y\n‸)")).toBe(0);
  expect(indentAt("f=: {{\n‸y\n}}")).toBe(2);
  expect(indentAt("f=: {{\n  y\n‸}}")).toBe(0);
  expect(indentAt("f=: {{\n  g=. {{\n‸y\n  }}\n}}")).toBe(4);
  expect(indentAt("f=: {{\n  if. y do.\n‸1\n  end.\n}}")).toBe(4);
  expect(indentAt("f=: {{\n  if. y do.\n    1\n  ‸else.\n    0\n  end.\n}}")).toBe(2);
  expect(indentAt("f=: {{\n  if. y do.\n    1\n‸end.\n}}")).toBe(2);
});

test("definitions, blocks and text fold", () => {
  const code = "f=: monad define\n  y\n)\ng=: {{\n  y\n}}\nh=: {{\n  if. y do.\n    1\n  end.\n}}\nt=: 0 : 0\ntext\n)\nNote 'n'\ntext\n)\n";
  const state = EditorState.create({ doc: code, extensions: [j()] });
  ensureSyntaxTree(state, code.length, 5000);
  const s = state.update({}).state;
  for (const line of [1, 4, 7, 8, 12, 15]) expect(foldable(s, s.doc.line(line).from, s.doc.line(line).to)).not.toBeNull();
  expect(foldable(s, s.doc.line(1).from, s.doc.line(1).to)).toEqual({ from: 16, to: 20 });
});
