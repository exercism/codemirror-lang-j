# J language support for CodeMirror

![NPM Version](https://img.shields.io/npm/v/@exercism/codemirror-lang-j)

This package gives the CodeMirror 6 editor a Lezer grammar for J, with highlighting, indentation, folding and autocompletion.
Exercism uses it in the in-browser editor for the J track.

The Exercism website needs these dependency ranges, so keep them as they are in `package.json`:

```json
"@codemirror/language": "^6.10.1",
"@lezer/highlight": "^1.2.0",
"@lezer/lr": "^1.4.0"
```

## Install

- NPM: `npm install @exercism/codemirror-lang-j`
- Yarn: `yarn add @exercism/codemirror-lang-j`
- Bun: `bun add @exercism/codemirror-lang-j`

## Usage

```js
import { EditorView, basicSetup } from "codemirror";
import { j } from "@exercism/codemirror-lang-j";

new EditorView({
  extensions: [basicSetup, j()],
  parent: document.body,
});
```

## What it does

- It highlights comments, strings, numbers, the primitives (with verbs apart from adverbs and conjunctions), the copulas `=.` and `=:`, the names that are assigned, the names that hold verbs, adverbs or conjunctions, the arguments `x`, `y`, `u`, `v`, `m` and `n` inside a definition, and the control words such as `if.` and `end.`.
- It reads the text of `0 : 0`, `noun define` and `{{)n ... }}` as text, and a `Note` block as a comment.
- It indents the lines inside explicit definitions such as `monad define`, direct definitions such as `{{ ... }}`, and control structures such as `if. ... end.`, and it folds the same blocks.
- Its autocompletion offers:
  - the names assigned in the file that are in scope at the cursor. Names assigned with `=:` are offered everywhere. Names assigned with `=.` inside a definition are offered inside that definition, below their assignment. Names in a string before a copula, as in `'year month'=. y`, and the variable of a `for_item.` loop count as well.
  - the names of the standard library, such as `toupper`, `cutopen` and `each`, with their part of speech.
  - the control words, and snippets for `if.`, `for_item.`, `while.`, `select.`, `try.`, `monad define`, `dyad define` and a direct definition (`direct`).

Completion is off in comments, strings, numbers and text.

## How the grammar is built

J decides a name's part of speech when the code runs. `f g` is a hook if `f` and `g` hold verbs, and an error if they hold nouns. The grammar reads a sentence as a flat list of words, and decides from the code around a name what it holds:

- A name before `=.` or `=:` is a definition. The tokenizer reads the rest of the sentence and works out its part of speech with J's own parsing rules. `mean=: +/ % #` is a verb, `twice=: {{ u@u }}` is an adverb and `total=: 0` is a noun.
- If code above a reference assigned a verb, an adverb or a conjunction to that name, the reference is a `VerbName`, an `AdverbName` or a `ConjunctionName`. The standard library's names count too. Every other reference is a `Name`.

`src/tokens.ts` holds the tokenizer that makes these decisions, and the tracker that remembers each definition's names.

Known limits:

- A name used above its definition, such as a helper verb defined lower in the file, is read as a noun.
- A name that nothing in the file or the standard library defines is read as a noun, unless the sentence only makes sense with it as a verb.
- `{{)n` text ends at the first `}}`.
- Locatives such as `name_locale_` are plain names.
- A definition such as `3 : 0` that shares its parentheses with other words, as in `(f 3 : 0)`, gives a parse error. On its own in parentheses, as in `(3 : 0)`, it works.

## Prerequisites

- [Bun](https://bun.sh/)

## Setup

Run `bun install` to install all dependencies.

## Developing

Run `bun run dev` to start a [Vite](https://vite.dev/) dev server (usually at http://localhost:5173/). It shows `index.html` with some sample J code.

The grammar is in `src/syntax.grammar` and `src/tokens.ts`, and the completion is in `src/complete.ts`. The tables of primitives and control words are in `src/words.ts`, and the standard library's names are in `src/library.ts`.

## Building

Run `bun run prepare` to build the package into `dist`.
`bun install` also runs this script.

## Testing

Run `bun run test`. It builds the package and then runs the tests in `test/`.

- `test/cases/*.txt` hold the grammar tests, in [Lezer's test format](https://lezer.codemirror.net/docs/guide/#running-the-grammar).
  `fixtures.txt` and `examples.txt` hold the same J code as the tests of [highlightjs-j](https://github.com/exercism/highlightjs-j).
- `test/completion.test.ts` checks what the completion offers at a given position.
- `test/editor.test.ts` checks highlighting, indentation and folding.

## Resources

- [CodeMirror](https://codemirror.net/docs/)
- [Lezer](https://lezer.codemirror.net/docs/guide/)
- [NuVoc, J's vocabulary](https://code.jsoftware.com/wiki/NuVoc)

## Publishing

To publish a new version, set `version` in `package.json` and commit it.
Then push a git tag named `v` followed by that version, such as `v1.0.1` for version 1.0.1.
The publish workflow builds and tests the package, then publishes it to npm.
