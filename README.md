# Snowman

[![CI](https://github.com/videlais/snowman/actions/workflows/ci.yml/badge.svg?branch=2.X)](https://github.com/videlais/snowman/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/videlais/snowman/branch/2.X/graph/badge.svg)](https://codecov.io/gh/videlais/snowman)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Snowman is an advanced Twine 2 story format designed for people who already know JavaScript and CSS originally created by Chris Klimas. It is currently maintained by Dan Cox.

## What does Snowman offer?

Snowman does not use macros like Harlowe, SugarCube, and other story formats. Instead, it has two global objects, `window.story` and `window.passage`, that expose functionality for working with the overall story and the current passage, respectively.

It also includes the JavaScript libraries [jQuery](https://jquery.com/) and [Underscore](https://underscorejs.org/).

Additional styling options are supplied through the inclusion of the [Marked](https://github.com/markedjs/marked) library.

In Twine 2.4 and later, Snowman also provides passage-editor line numbers, syntax coloring, formatting commands, and a delimiter checker. The checker reports obvious unmatched template and link delimiters; it does not validate JavaScript.

The experimental **Lint JavaScript** button checks JavaScript in the current
passage's template blocks with JSHint without running it. Results include
clickable passage positions and are cleared when the passage changes. Template
blocks are checked together, but story JavaScript and other passages are not
available to the checker, so unknown-variable warnings are disabled. JSHint
may not recognize newer JavaScript syntax; a clean result does not guarantee
that a story will run correctly.

Syntax coloring includes HTML tags, attributes, quoted and unquoted values,
and comments, using Twine's existing editor colors. Multiline tags and attribute
values can contain Snowman template expressions without losing their highlighting.
HTML shorthand is recognized, too. CSS selectors, properties, values, and
comments are colored inside `<style>` elements and inline `style` attributes.

The passage editor's Styles menu formats selected text and lines. HTML
Shorthand wraps selected text (or inserts an example), while Utility Functions
inserts examples after the selection. The `renderToSelector` and `getStyles`
examples are commented out until you adapt them to your story. The Documentation
button opens the Snowman guide.

The experimental Preview button toggles an isolated Markdown preview in the
passage editor. Click it again to return to editing. Template code is shown
without running by default. To execute it, select **Run templates** in the
preview. This runs JavaScript in a sandboxed frame with a fresh, empty `s` state
each time the option is enabled. It cannot access the running story's state,
scripts, jQuery (`$`), or helper functions; errors are displayed in the preview. Story styles,
passage links, and other runtime behavior are not applied. Template code can
still run indefinitely, so only enable it for code you trust. Use Twine's Test
From Here for a full story preview.

## Want to learn more?

The [official Snowman documentation](https://videlais.github.io/snowman/2/) has more details about Snowman including multiple examples of how to do various tasks.

## Installing Snowman in Twine

To use Snowman as a story format in Twine 2:

1. Open Twine 2.
2. Go to **Twine** in the top-level menu.
3. Click on **Story Formats**.
4. In the sidebar, click on **Add**.
5. Enter the JSONP URL for the version you want to use from the [builds page](https://videlais.github.io/snowman/builds/)

For example, to install the latest 2.X version, use:

```url
https://videlais.github.io/snowman/builds/2.X/format.js
```

## Major Branches

Snowman development is organized into major version branches:

- **[1.X Branch](https://github.com/videlais/snowman/tree/1.X)** - Legacy version
- **[2.X Branch](https://github.com/videlais/snowman/tree/2.X)** - Current stable version
- **[Main Branch](https://github.com/videlais/snowman)** - Development version

## Building

To build a new version of Snowman locally:

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Run the complete build pipeline:**

   ```bash
   npm run all
   ```

   This will run linting, all tests, webpack build, and story format compilation.

3. **Individual build steps (optional):**

   ```bash
   npm run lint          # Check code quality
   npm run test:all      # Run core and extended tests  
   npm run build         # Build webpack bundles
   npm run compile       # Compile story format
   ```

4. **Quick development build:**

   ```bash
   npm run dev           # Lint, test, build, and compile
   ```

The compiled story format will be available in the `dist/` directory as `format.js`.

### Testing Twine editor extensions

The Twine integration tests build Snowman, serve it alongside the official
Twine 2.12.1 web release on `127.0.0.1:4178`, and use isolated Playwright
browser contexts to install the format and exercise the passage editor. They
do not use or change your installed Twine stories. The `test:twine` script
requires `TWINE_WEB_DIR` and checks it before building. On macOS or Linux:

```bash
TWINE_TEST_DIR="$(mktemp -d)"
curl -fL https://github.com/klembot/twinejs/releases/download/2.12.1/twine-2.12.1-web.zip -o "$TWINE_TEST_DIR/twine-web.zip"
printf '%s  %s\n' 999ebc7ddad3bfd4929948d6e62f9ce499c0ff97db87fc114bf1c6a6c37512d3 "$TWINE_TEST_DIR/twine-web.zip" | shasum -a 256 -c
unzip -q "$TWINE_TEST_DIR/twine-web.zip" -d "$TWINE_TEST_DIR"
TWINE_WEB_DIR="$TWINE_TEST_DIR/web" npm run test:twine
```

Stop if the checksum verification fails. If Playwright reports that Chromium
is missing, run `npx playwright install chromium` and retry. The tests block
service workers so the local format cannot be served from a stale cache.
