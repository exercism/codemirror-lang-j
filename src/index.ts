import { parser } from "./syntax.grammar";
import {
  LRLanguage,
  LanguageSupport,
  TreeIndentContext,
  delimitedIndent,
  foldInside,
  foldNodeProp,
  indentNodeProp,
} from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { SyntaxNode } from "@lezer/common";
import { styleTags, tags as t } from "@lezer/highlight";
import { jCompletionSource } from "./complete";

const blockDivider = /^\s*(?:end|else|elseif|do|case|fcase|catch|catchd|catcht)\./;

// The lines inside a block are indented one unit, and the lines that close or
// divide it line up with the line that opened it.
function blockIndent(closing: RegExp) {
  return (context: TreeIndentContext) =>
    closing.test(context.textAfter) ? context.baseIndent : context.baseIndent + context.unit;
}

// Folding keeps the first line and the closing line in view.
function foldBlock(close: string) {
  return (node: SyntaxNode, state: EditorState) => {
    const line = state.doc.lineAt(node.from);
    const last = node.getChild(close) ?? node.lastChild;
    const to = last && last.from > line.to ? state.doc.lineAt(last.from).from - 1 : node.to;
    return to > line.to ? { from: line.to, to } : null;
  };
}

export const jLanguage = LRLanguage.define({
  name: "j",
  parser: parser.configure({
    props: [
      indentNodeProp.add({
        Explicit: blockIndent(/^\s*\)\s*$/),
        Direct: delimitedIndent({ closing: "}}", align: false }),
        Block: blockIndent(blockDivider),
        Parenthesized: delimitedIndent({ closing: ")", align: false }),
        // Text keeps whatever indentation its author gave it.
        "ExplicitNoun Note DirectNoun": () => null,
      }),
      foldNodeProp.add({
        Explicit: foldBlock("ExplicitClose"),
        "ExplicitNoun Note": foldBlock("ExplicitClose"),
        Block: foldBlock("BlockClose"),
        "Direct DirectNoun": foldInside,
      }),
      styleTags({
        "Comment Shebang": t.lineComment,
        // The whole of a note is a comment, with its title and closing `)`.
        "Note!": t.blockComment,
        "String NounText DirectText": t.string,
        Number: t.number,
        Name: t.variableName,
        NounDefinition: t.definition(t.variableName),
        "VerbDefinition AdverbDefinition ConjunctionDefinition": t.definition(t.function(t.variableName)),
        "VerbName AdverbName ConjunctionName": t.function(t.variableName),
        Argument: t.special(t.variableName),
        PrimitiveNoun: t.atom,
        PrimitiveVerb: t.operator,
        "PrimitiveAdverb PrimitiveConjunction": t.operatorKeyword,
        Copula: t.definitionOperator,
        "BlockOpen BlockMiddle BlockClose Keyword": t.controlKeyword,
        "ExplicitOpen NounOpen ExplicitClose": t.definitionKeyword,
        "DirectOpen DirectNounOpen }}": t.brace,
        "( )": t.paren,
      }),
    ],
  }),
  languageData: {
    commentTokens: { line: "NB." },
    closeBrackets: { brackets: ["(", "'"] },
    indentOnInput: /^\s*(?:\)|\}\}|(?:end|else|elseif|do|case|fcase|catch|catchd|catcht)\.)$/,
  },
});

/// J language support, with completion for the names in the file, the
/// standard library, the control words and snippets.
export function j() {
  return new LanguageSupport(jLanguage, [jLanguage.data.of({ autocomplete: jCompletionSource })]);
}

export { parser };
export { jCompletionSource, controlWordCompletions, libraryCompletions, snippets } from "./complete";
