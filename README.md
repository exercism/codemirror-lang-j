# J language support for CodeMirror

![NPM Version](https://img.shields.io/npm/v/@exercism/codemirror-lang-j)

This repo contains the CodeMirror grammar for the J language.
It starts with a tiny grammar that you can adapt for your language.

⚠️ The Exercism website uses these versions of the shared packages.
Keep them as they are, so that the website can load this package:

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

```ts
import { EditorView, basicSetup } from "codemirror";
import { j } from "@exercism/codemirror-lang-j";

new EditorView({
  doc: "// some code",
  extensions: [basicSetup, j()],
  parent: document.body,
});
```

## Prerequisites

- [Bun](https://bun.sh/)

## Resources

- [CodeMirror](https://codemirror.net/docs/)
- [Lezer](https://lezer.codemirror.net/docs/guide/)
  - [Writing a Grammar](https://lezer.codemirror.net/docs/guide/#writing-a-grammar)
  - [Examples](https://lezer.codemirror.net/examples/)
  - [Existing grammar files](https://github.com/search?q=org%3Alezer-parser+path%3A%2F.grammar%24%2F&type=code)

## Structure

The source files are written in [TypeScript](https://www.typescriptlang.org/).
The repo is laid out like this:

```text
.
├── src
│   ├── index.ts (the main plugin)
│   ├── syntax.grammar (the Lezer grammar)
│   └── syntax.grammar.d.ts (the grammar typings)
├── test
│   ├── cases (test cases)
│   │   └ *.txt (test case)
│   └── grammar.test.ts (test file)
├── index.html (dev server file)
├── rollup.config.js (bundling config)
├── tsconfig.json (TypeScript config)
└── vite.config.js (Vite dev server config)
```

## Setup

Run `bun install` to install the dependencies.
It also builds the package into `dist/`.

## Building

Run `bun run prepare` to build the package into `dist/`.

## Developing

Run `bun run dev` to start a [Vite](https://vite.dev/) dev server (usually at http://localhost:5173/).
It renders `index.html`, which fills the `#editor` element with sample code and highlights it with the grammar in `src/syntax.grammar`.
The page reloads whenever you change the grammar.

## Testing

The `test/cases` directory contains the test files.
Run `bun run test` to build the package and run the tests.
The tests use the built parser in `dist/`, so that grammars with external tokenizers work too.

Keep each test file small, and focus it on one part of the grammar.

## Publishing

The `Publish` workflow publishes the package to npm when you push a version tag.
To release a new version:

1. Set the new `version` in `package.json` and merge that change.
2. Tag the merge commit with `v` and the version (for example `v1.0.1`), and push the tag.

The workflow checks that the tag matches the version, builds and tests the package, and then publishes it.
It needs an `NPM_TOKEN` secret that can publish to the `@exercism` scope.
