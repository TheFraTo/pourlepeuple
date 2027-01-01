# PourLePeuple

[![Tests](https://github.com/TheFraTo/pourlepeuple/actions/workflows/tests.yml/badge.svg)](https://github.com/TheFraTo/pourlepeuple/actions/workflows/tests.yml)

**English** · [Français](README.fr.md)

Free, private file tools you can host yourself: 113 tools for PDF, images, documents, audio and QR codes, in six languages.

Try it: **<https://pourlepeuple.fr>**

- **No account, no ads, no third-party tracker.**
- **Files do not stay.** A result is deleted as soon as it has been downloaded, and an automatic sweep leaves nothing longer than 30 minutes.
- **Some tools never upload anything**: merging PDFs, creating QR codes, calculators and document templates run in the browser. Merging falls back to the server when the browser cannot do it.
- **Six languages**: French, English, Spanish, Arabic (right to left), Chinese and Turkish.

| Category | Tools |
|---|---|
| PDF: edit, sign, compress, protect, OCR, convert… | 39 |
| Images: compress, convert, crop, remove background… | 41 |
| Text and documents: Markdown, Excel, CSV, JSON… | 11 |
| Privacy: metadata, checksums, redaction… | 6 |
| Calculators | 6 |
| Templates: invoice, CV, rent receipt… | 4 |
| Audio | 3 |
| QR codes and barcodes | 3 |

## Run it

You need [Node.js](https://nodejs.org) 22 or later and Git. The same commands work on Windows, macOS and Linux:

```bash
git clone https://github.com/TheFraTo/pourlepeuple.git
cd pourlepeuple
npm ci
npm run dev:all
```

Then open <http://localhost:3000>. No `.env` file is needed to start; every setting is described in [.env.example](.env.example).

On Linux, run `export npm_config_onnxruntime_node_install_cuda=skip` before `npm ci` to avoid about 450 MB of graphics card libraries that the site does not use.

### Optional programs

Most tools work with Node.js alone. A tool whose program is missing answers "unavailable"; everything else keeps working.

| Program | Used for |
|---|---|
| Ghostscript | compressing, repairing, PDF/A, comparing, PDF to images or PowerPoint, text extraction, OCR |
| LibreOffice | Office to PDF, PDF to Word or PowerPoint, Markdown to PDF |
| qpdf | protecting and unlocking PDFs |
| Tesseract | OCR |
| Pandoc | Markdown and document conversion |
| FFmpeg | audio |
| dcraw | RAW photos |
| Chromium | web page to PDF or image: `npx playwright install chromium` |

```bash
# Debian / Ubuntu
sudo apt install ghostscript qpdf libreoffice tesseract-ocr tesseract-ocr-fra pandoc ffmpeg dcraw

# macOS
brew install ghostscript qpdf tesseract tesseract-lang pandoc ffmpeg dcraw && brew install --cask libreoffice
```

On Windows, use each program's own installer. LibreOffice and Ghostscript are found in their usual folder; for the others, add them to your `PATH` or give the full path in `.env`.

## Host your own

```bash
npm ci
npm run build
npm start
```

- [deploy/](deploy) has examples for Nginx and systemd, and [ecosystem.config.cjs](ecosystem.config.cjs) one for PM2.
- In `.env`, set `NODE_ENV=production`. Otherwise visitors see internal error messages.
- Host it on Linux with `bubblewrap` installed (`sudo apt install bubblewrap`). Ubuntu 23.10 and later may block it: if the site says "Isolation incomplète" when it starts, allow `bwrap` in AppArmor. Pandoc then sees neither your files nor your network. LibreOffice has no network, and cannot see `/home`, `/root`, `/var`, `/srv`, `/mnt`, `/media`, `/run`, `/tmp` or the site's own folder. The other programs (Ghostscript, FFmpeg, Tesseract, qpdf, dcraw) are not isolated: run the site under its own user, on a machine that holds nothing else sensitive. At startup the site says which protection is missing.
- The site sends an HSTS header that forces HTTPS on your domain **and its subdomains** for a year (`src/plugins/security.ts`). Check that this suits you first.
- Fill in the `SITE_*` settings: the legal pages show who runs the site, how to reach them and who hosts it. **Read those pages before going live**: they were written for pourlepeuple.fr, and say for instance that it is hosted in France.
- The site address `https://pourlepeuple.fr` is still written in the code (`src/app.ts`, `src/routes/pages.routes.ts`). Change it for your own domain.
- The statistics page `/admin` stays closed until you run `npm run admin:set`.

## Use it from an AI assistant

[pourlepeuple-mcp](https://github.com/TheFraTo/pourlepeuple-mcp) gives assistants such as Claude or Codex 15 tools for PDF, images and QR codes. It runs on your own computer, needs no account, and only opens the folders you allow. To add it to Claude Code:

```bash
claude mcp add pourlepeuple -- npx -y pourlepeuple-mcp ~/Documents/files
```

## Contribute

New contributors are welcome, including for translations, tests and documentation. Start with [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## Licence

[AGPL-3.0-or-later](LICENSE). You may use, change and host it. If you offer a modified version over a network, you must offer its source to the people who use it: set `SITE_SOURCE_URL`, and the footer links to it.

Fonts and libraries included in this repository keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
