# Contributing

**English** · [Français](CONTRIBUTING.fr.md)

Thank you for helping. You can write issues and pull requests in English or in French.

## Pick something

- Issues labelled `good first issue` are small and independent.
- Comment on the issue before you start, so that two people do not do the same work.
- For a new tool or a large change, open an issue first. For a typo or an obvious bug, go straight to the pull request.

You do not need to code: reviewing a translation in your language is one of the most useful things you can do.

## Set up

Install and start the site as described in the [README](README.md#run-it). Then check that everything passes before you change anything:

```bash
npm run typecheck
npm test
```

Tests that need Ghostscript, LibreOffice or qpdf are skipped when the program is missing. GitHub runs them all on your pull request.

## Find your way around

| Folder | Content |
|---|---|
| `src/config/tools.ts` | the list of tools, with their French texts |
| `src/config/i18n.ts` | the same texts in English, Spanish, Arabic, Chinese and Turkish |
| `src/routes/`, `src/controllers/`, `src/services/` | a request goes through these three, in that order |
| `src/routes/pages.routes.ts` | the HTML of every page |
| `public/app.js` | the tools' interface in the browser, without a framework |
| `public/editor/`, `public/calc/`, `public/docgen/` | visual editors, calculators, templates |
| `tests/` | `unit` for one function, `integration` for a real request |

Code comments are in French, as the project started that way. English comments are fine too.

### Fix a translation

Page texts are in `src/config/i18n.ts`, button and option labels in `public/app.js` and `public/editor/`. **Do not change a `slug`**: it is the address of a page, and links to it would break.

### Add a tool

Follow an existing simple tool, for example `pdf-reverse`:

1. the work itself, in `src/services/`;
2. its handler in `src/controllers/` and its address in `src/routes/`;
3. its form in `public/app.js`;
4. its French page in `src/config/tools.ts`, and the five translations in `src/config/i18n.ts`;
5. its icon in `src/routes/pages.routes.ts`, its search words in `src/config/recherche-synonymes.ts` and its related tools in `src/config/tools-lies.ts`;
6. a test that sends a real file and checks the result.

If a tool can run in the browser, prefer that: the file never leaves the device. If it runs on the server, wrap heavy work in `runHeavy` (`src/utils/concurrency.ts`), or a few large files are enough to exhaust the memory.

A tool that opens a received PDF with pdf-lib must also be declared in `src/services/pdf/apart.ts`. A few bytes can describe billions of pages, so these files are only ever opened in a separate, limited process. A test fails if you forget.

## Send your change

1. Fork the repository and create a branch.
2. Make one change per pull request.
3. Add a test when you fix a bug or change behaviour. It must fail without your change.
4. Run `npm run typecheck`, `npm test` and `npm run build`.
5. Open the pull request and say what changes for the person using the site.

Never add a personal file, a password or a key, even as an example. Build test files in code, as in `tests/fixtures/build-pdf.ts`.

Your contribution is published under the project's licence, [AGPL-3.0-or-later](LICENSE). Please follow the [code of conduct](CODE_OF_CONDUCT.md).
