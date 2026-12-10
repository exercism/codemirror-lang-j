import {
  Completion,
  CompletionContext,
  CompletionResult,
  snippetCompletion as snip,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { SyntaxNode } from "@lezer/common";
import { library } from "./library";
import { PartOfSpeech, blockClosers, blockMiddles, blockOpeners, keywords } from "./words";

const noCompletion = new Set(["Comment", "Shebang", "String", "Number", "NounText", "DirectText"]);

const partNames: { [P in PartOfSpeech]: string } = { N: "noun", V: "verb", A: "adverb", C: "conjunction" };
const partTypes: { [P in PartOfSpeech]: string } = { N: "variable", V: "function", A: "keyword", C: "keyword" };

/// The names in J's standard library, such as `toupper` and `each`.
export const libraryCompletions: readonly Completion[] = Array.from(library, ([label, pos]) => ({
  label,
  detail: partNames[pos],
  type: partTypes[pos],
}));

/// The control words, such as `if.` and `end.`.
export const controlWordCompletions: readonly Completion[] = [
  ...blockOpeners,
  ...blockMiddles,
  ...blockClosers,
  ...keywords,
].map((label) => ({ label, type: "keyword" }));

/// Snippets for the control structures and for definitions.
export const snippets: readonly Completion[] = [
  snip("if. ${condition} do.\n\t${}\nend.", { label: "if.", detail: "do. end.", type: "keyword" }),
  snip("if. ${condition} do.\n\t${}\nelse.\n\t${}\nend.", {
    label: "if.",
    detail: "do. else. end.",
    type: "keyword",
  }),
  snip("for_${item}. ${items} do.\n\t${}\nend.", { label: "for_item.", detail: "do. end.", type: "keyword" }),
  snip("while. ${condition} do.\n\t${}\nend.", { label: "while.", detail: "do. end.", type: "keyword" }),
  snip("select. ${value}\ncase. ${first} do.\n\t${}\ncase. ${second} do.\n\t${}\nend.", {
    label: "select.",
    detail: "case. do. end.",
    type: "keyword",
  }),
  snip("try.\n\t${}\ncatch.\n\t${}\nend.", { label: "try.", detail: "catch. end.", type: "keyword" }),
  snip("${name} =: monad define\n\t${}\n)", { label: "monad define", detail: "name =: monad define", type: "keyword" }),
  snip("${name} =: dyad define\n\t${}\n)", { label: "dyad define", detail: "name =: dyad define", type: "keyword" }),
  snip("${name} =: {{\n\t${}\n}}", { label: "direct", detail: "name =: {{ … }}", type: "keyword" }),
];

const definitionParts: { [name: string]: PartOfSpeech } = {
  NounDefinition: "N",
  VerbDefinition: "V",
  AdverbDefinition: "A",
  ConjunctionDefinition: "C",
};

function closes(node: SyntaxNode) {
  const last = node.lastChild?.name;
  return last == "DirectClose" || last == "ExplicitClose";
}

// Collects the names that code at `pos` can use. Names assigned with `=:`, and
// any names assigned at the top level, are global and are offered everywhere.
// Names assigned with `=.` inside a definition are local to it, so they are
// offered inside that definition, below their assignment.
function namesInScope(state: EditorState, pos: number) {
  const found = new Map<string, { completion: Completion; local: boolean }>();
  // The number of definitions around the node being visited that don't hold
  // the cursor, and the number around it in all.
  let outside = 0;
  let depth = 0;
  const add = (from: number, to: number, label: string, part: PartOfSpeech, global: boolean) => {
    if (from <= pos && to >= pos) return;
    const local = !global && depth > 0;
    if (local && (outside > 0 || from > pos)) return;
    const known = found.get(label);
    if (!known || local || !known.local)
      found.set(label, { completion: { label, detail: partNames[part], type: partTypes[part] }, local });
  };
  const isGlobal = (node: SyntaxNode) => {
    const copula = node.nextSibling;
    return depth == 0 || (copula?.name == "Copula" && state.sliceDoc(copula.from, copula.to) == "=:");
  };
  syntaxTree(state).iterate({
    enter(ref) {
      const node = ref.node;
      if (node.name == "Direct" || node.name == "Explicit") {
        const inside = node.from < pos && (closes(node) ? pos < node.lastChild!.from : pos <= node.to);
        if (!inside) outside++;
        depth++;
        return;
      }
      const part = definitionParts[node.name];
      if (part) {
        add(node.from, node.to, state.sliceDoc(node.from, node.to), part, isGlobal(node));
      } else if (node.name == "String" && node.nextSibling?.name == "Copula") {
        // `'first rest' =. y` assigns two names.
        const text = state.sliceDoc(node.from + 1, node.to - 1).replace(/^`/, "");
        let offset = node.from + 1;
        for (const name of text.split(" ")) {
          if (/^[A-Za-z]\w*$/.test(name)) add(offset, offset + name.length, name, "N", isGlobal(node));
          offset += name.length + 1;
        }
      } else if (node.name == "BlockOpen") {
        const loop = /^for_(\w+)\.$/.exec(state.sliceDoc(node.from, node.to));
        if (loop) {
          add(node.from, node.from, loop[1], "N", false);
          add(node.from, node.from, loop[1] + "_index", "N", false);
        }
      }
      return undefined;
    },
    leave(ref) {
      const node = ref.node;
      if (node.name == "Direct" || node.name == "Explicit") {
        const inside = node.from < pos && (closes(node) ? pos < node.lastChild!.from : pos <= node.to);
        if (!inside) outside--;
        depth--;
      }
    },
  });
  return Array.from(found.values(), ({ completion }) => completion);
}

const wordPattern = /[A-Za-z][A-Za-z0-9_]*\.?$/;
const wordValidFor = /^[A-Za-z][A-Za-z0-9_]*\.?$/;

/// Completes the names assigned in the file that are in scope at the cursor,
/// the names of the standard library, the control words and the snippets.
export function jCompletionSource(context: CompletionContext): CompletionResult | null {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (noCompletion.has(inner.name)) return null;
  const word = context.matchBefore(wordPattern);
  if (!word && !context.explicit) return null;
  const from = word ? word.from : context.pos;
  // A word that runs on from a number, such as the `e3` in `1e3`, is part of
  // the number.
  const before = context.state.sliceDoc(from - 1, from);
  if (/[\w]/.test(before)) return null;
  return {
    from,
    options: [
      ...namesInScope(context.state, context.pos),
      ...libraryCompletions,
      ...controlWordCompletions,
      ...snippets,
    ],
    validFor: wordValidFor,
  };
}
