# taborder

Predict the order of keyboard focus from a local HTML file. The TypeScript CLI runs on Node.js and parses HTML with parse5. Playwright and Chromium are used by the separate judge.

## Run the predictor

Use Node.js 22.12+ in the 22 LTS line or Node.js 24 LTS.

```sh
npm ci
npm run build
npm run predict -- fixtures/signup-form.html
npm run predict -- fixtures/signup-form.html --reverse
```

To install the built command on your PATH, run `npm install -g .` from this directory. Then run `taborder predict page.html` or `taborder predict page.html --reverse`.

Each stop has a number, an element path, a tag, and a label, with tabs between the last three fields. Here is the second input in the signup form.

```text
2. html>body>form>label:nth-of-type(2)>input	input	Password
```

## Run the judge

Run these commands from the project root. The judge opens the HTML in Chromium, so use HTML files you trust.

```sh
PLAYWRIGHT_BROWSERS_PATH="$PWD/.playwright" npx playwright install chromium
npm run judge -- fixtures/signup-form.html
npm run judge:all
npm test
```

The judge uses a fresh page for each direction, presses the keys until focus loops, and compares the observed paths with the prediction. It prints `MATCH` or the first differing stop for each direction. The batch command prints a table and exits nonzero if any direction fails.

## Current results

- Chromium 160.0.8195.19 matched all 20 fixture pages for both Tab and Shift+Tab, for 40 matching sequences.
- All 9 Vitest unit tests passed.

## Decisions

- Natural stops are links with an `href`, buttons, inputs other than hidden inputs, selects, and textareas. A nonnegative `tabindex` can also add a stop. A present `disabled` attribute excludes the element. A present `hidden` attribute excludes its entire subtree.
- Positive `tabindex` values sort numerically before natural stops and zero values. Document order breaks ties. Any negative value excludes that element. Unparseable values fall back to natural focusability.
- Shift+Tab from a fresh page uses the reversed forward sequence. A browser focus transition outside the document is omitted from the judge's sequence.
- Paths use the parsed document tree, including implied elements such as `tbody`. The first sibling of each element type uses the bare tag. Later siblings use `:nth-of-type(n)`, counting skipped siblings.
- Labels are display text. The CLI tries `aria-label`, a matching `label[for]`, a wrapping label, a button-like input's `value`, and descendant text. It collapses whitespace and leaves the label field empty when none is available.
- The pinned Playwright package selects the Chromium version. The judge defaults to the project's ignored `.playwright` directory and honors an explicitly set `PLAYWRIGHT_BROWSERS_PATH`.

## Not handled yet

- CSS hiding through `display` or `visibility`, including inline styles, stylesheets, and classes
- Radio groups
- Dialogs, popups, and focus trapping
- `inert`
- Shadow DOM
- Iframes
- `contenteditable`
- Warnings for unreachable elements
- Shrinking a failing page to a minimal example
- Script-driven focus, inherited disabling through a fieldset, and the full accessible-name algorithm
