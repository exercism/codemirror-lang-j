// These tests put the cursor at the `‸` in each snippet of code and ask every
// completion source the language provides what it would offer there.

import { expect, test } from "bun:test";
import { EditorState } from "@codemirror/state";
import { ensureSyntaxTree } from "@codemirror/language";
import { CompletionContext } from "@codemirror/autocomplete";
import type { Completion, CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import { j } from "../dist/index.js";

async function optionsAt(code: string, explicit = false) {
  const pos = code.indexOf("‸");
  const doc = code.slice(0, pos) + code.slice(pos + 1);
  // A new state parses for a short time and then stops, which on a busy machine
  // leaves the tree unfinished. This finishes the parse, and the empty
  // transaction hands the finished tree to the state.
  const created = EditorState.create({ doc, extensions: [j()] });
  ensureSyntaxTree(created, doc.length, 5000);
  const state = created.update({}).state;
  const context = new CompletionContext(state, pos, explicit);
  const sources = state.languageDataAt<CompletionSource>("autocomplete", pos);
  const options: Completion[] = [];
  for (const source of sources) {
    const result = (await source(context)) as CompletionResult | null;
    if (result) options.push(...result.options);
  }
  return options;
}

async function labelsAt(code: string, explicit = false) {
  return (await optionsAt(code, explicit)).map((option) => option.label);
}

async function offers(code: string, ...names: string[]) {
  const labels = await labelsAt(code);
  for (const name of names) expect(labels).toContain(name);
}

async function withholds(code: string, ...names: string[]) {
  const labels = await labelsAt(code);
  for (const name of names) expect(labels).not.toContain(name);
}

test("names assigned at the top level are offered everywhere", async () => {
  await offers("double=: +:\ntotal=: 0\nx=: d‸", "double", "total");
  await offers("f=: {{ h‸ }}\nhelper=: +:", "helper");
  const options = await optionsAt("double=: +:\ntotal=: 0\nx=: ‸", true);
  expect(options.find((o) => o.label == "double")?.type).toBe("function");
  expect(options.find((o) => o.label == "total")?.type).toBe("variable");
});

test("adverbs and conjunctions are offered with their part of speech", async () => {
  const options = await optionsAt("twice=: {{ u@u }}\ncompose=: {{ u@v }}\nt‸");
  expect(options.find((o) => o.label == "twice")?.detail).toBe("adverb");
  expect(options.find((o) => o.label == "compose")?.detail).toBe("conjunction");
});

test("local names are offered inside their definition, below their assignment", async () => {
  const code = "f=: monad define\n  first=. {. y\n  half=. -:\n  f‸\n  later=. 2\n)";
  await offers(code, "first", "half", "f");
  await withholds(code, "later");
});

test("local names are not offered outside their definition", async () => {
  await withholds("f=: {{\n  inner=. y\n  inner\n}}\ni‸", "inner");
  await withholds("f=: {{\n  g=. {{ deep=. 1 }}\n  d‸\n}}", "deep");
});

test("global names assigned inside a definition are offered everywhere", async () => {
  await offers("create=: monad define\n  position=: y\n)\np‸", "position");
});

test("several names assigned at once are all offered", async () => {
  await offers("f=: {{\n  'year month'=. y\n  m‸\n}}", "year", "month");
});

test("the variable of a for loop is offered in its body", async () => {
  await offers("f=: {{\n  for_item. y do.\n    i‸\n  end.\n}}", "item", "item_index");
});

test("the name being typed is not offered as itself", async () => {
  await withholds("tot‸=: 0", "tot");
  await withholds("total=: 0\ntot‸", "tot");
});

test("names from the standard library are offered", async () => {
  await offers("x=: to‸", "toupper", "tolower");
  await offers("x=: e‸", "each", "every", "echo");
  await offers("x=: AR‸", "ARGV");
  const options = await optionsAt("x=: each‸");
  expect(options.find((o) => o.label == "each")?.detail).toBe("adverb");
});

test("control words and their snippets are offered", async () => {
  await offers("f=: {{\n  i‸\n}}", "if.");
  await offers("f=: {{\n  en‸\n}}", "end.");
  const options = await optionsAt("f=: {{\n  if‸\n}}");
  expect(options.filter((o) => o.label == "if.").map((o) => o.detail)).toEqual([
    undefined,
    "do. end.",
    "do. else. end.",
  ]);
});

test("snippets for definitions are offered", async () => {
  await offers("mo‸", "monad define");
  await offers("dy‸", "dyad define");
  await offers("di‸", "direct");
});

test("nothing is offered in strings, comments, numbers and text", async () => {
  expect(await labelsAt("total=: 0\nx=: 'to‸'")).toEqual([]);
  expect(await labelsAt("total=: 0\nNB. to‸")).toEqual([]);
  expect(await labelsAt("e3=: 1\n1e3‸")).toEqual([]);
  expect(await labelsAt("total=: 0\nx=: 0 : 0\nto‸\n)")).toEqual([]);
  expect(await labelsAt("total=: 0\nx=: {{)nto‸}}")).toEqual([]);
  expect(await labelsAt("total=: 0\nNote 'n'\nto‸\n)")).toEqual([]);
});
