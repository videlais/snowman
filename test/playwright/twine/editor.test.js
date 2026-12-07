import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const formatUrl = 'http://127.0.0.1:4178/snowman/format.js';

async function openPassage(page, { extensionsEnabled = true } = {}) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await page.getByRole('tab', { name: 'Twine' }).click();
  await page.getByRole('button', { name: 'Story Formats' }).click();

  const formats = page.getByRole('dialog', { name: 'Story Formats' });
  await formats.getByRole('button', { name: 'Add', exact: true }).click();
  const addFormat = page.getByRole('dialog', { name: 'To add a story format, enter its address below.' });
  await addFormat.getByRole('textbox').fill(formatUrl);
  const formatResponse = page.waitForResponse(response => response.url().startsWith(formatUrl));
  await addFormat.getByRole('button', { name: 'Add', exact: true }).click();
  const response = await formatResponse;
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe(readFileSync('dist/format.js', 'utf8'));

  const formatCard = formats.locator('.story-format-item').filter({
    has: page.getByRole('heading', { name: `Snowman ${version}` })
  });
  await expect(formatCard).toBeVisible();
  if (!extensionsEnabled) {
    await formatCard.getByRole('checkbox', { name: 'Use Editor Extensions' }).uncheck();
  }
  await formatCard.getByRole('button', { name: 'Use As Default Story Format' }).click();
  await formats.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('tab', { name: 'Story' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const newStory = page.getByRole('dialog', { name: 'What should your story be named? You can change this later.' });
  await newStory.getByRole('textbox').fill('Snowman editor test');
  await newStory.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('button', { name: 'Untitled Passage' }).dblclick();
  const passage = page.getByRole('dialog', { name: 'Untitled Passage' });
  if (extensionsEnabled) {
    await expect(passage.getByRole('button', { name: 'Check Syntax' })).toBeVisible();
  }
  return passage;
}

async function setPassage(page, passage, text) {
  await passage.getByRole('textbox', { name: 'Passage Text' }).focus();
  await page.keyboard.press('ControlOrMeta+A');
  if (text) {
    await page.keyboard.insertText(text);
  } else {
    await page.keyboard.press('Backspace');
  }
}

async function passageText(passage) {
  return passage.locator('.CodeMirror').evaluate(element => element.CodeMirror.getValue());
}

test('shows and updates line numbers in the passage editor', async ({ page }) => {
  const passage = await openPassage(page);
  await setPassage(page, passage, 'First\nSecond\nThird');
  const lineNumbers = passage.locator('.CodeMirror-code .CodeMirror-linenumber:visible');
  await expect(lineNumbers).toHaveText(['1', '2', '3']);

  await setPassage(page, passage, 'Only one line');
  await expect(lineNumbers).toHaveText(['1']);
  await expect.poll(() => passageText(passage)).toBe('Only one line');
  await passage.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Untitled Passage' }).dblclick();
  await expect(lineNumbers).toHaveText(['1']);
});

test('does not enable line numbers when editor extensions are disabled', async ({ page }) => {
  const passage = await openPassage(page, { extensionsEnabled: false });
  await setPassage(page, passage, 'First\nSecond');
  await expect(passage.locator('.CodeMirror-code .CodeMirror-linenumber:visible')).toHaveCount(0);
  await expect(passage.getByRole('button', { name: 'Check Syntax' })).toHaveCount(0);
});

test('toggles an isolated Markdown preview without changing the passage or selection', async ({ page }) => {
  const passage = await openPassage(page);
  const text = '# Header 1\n\nSome **bold** and *italic* text.\n\n- One\n- Two\n\n<%= s.name %>\n\n<script>parent.previewExecuted = true</script>';
  await setPassage(page, passage, text);
  await passage.locator('.CodeMirror').evaluate(element => {
    element.CodeMirror.setSelection({ line: 0, ch: 2 }, { line: 0, ch: 8 });
  });

  await passage.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(passage.getByRole('textbox', { name: 'Passage Text' })).toBeHidden();
  const preview = passage.frameLocator('iframe[title="Markdown preview"]');
  await expect(preview.getByRole('heading', { name: 'Header 1', level: 1 })).toBeVisible();
  await expect(preview.locator('strong')).toHaveText('bold');
  await expect(preview.locator('em')).toHaveText('italic');
  await expect(preview.locator('li')).toHaveText(['One', 'Two']);
  await expect(preview.locator('body')).toContainText('<%= s.name %>');
  expect(await page.evaluate(() => window.previewExecuted)).toBeUndefined();
  await expect(passage.getByRole('button', { name: 'Test From Here' })).toBeVisible();

  await passage.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(passage.getByRole('textbox', { name: 'Passage Text' })).toBeVisible();
  await expect.poll(() => passageText(passage)).toBe(text);
  const selection = await passage.locator('.CodeMirror').evaluate(element => element.CodeMirror.getSelection());
  expect(selection).toBe('Header');

  await setPassage(page, passage, '## Updated');
  await passage.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(preview.getByRole('heading', { name: 'Updated', level: 2 })).toBeVisible();
});

test('runs preview templates only when opted in, with isolated fresh state and visible errors', async ({ page }) => {
  const passage = await openPassage(page);
  const text = '<% s.count = (s.count || 0) + 1; print("Printed"); %>\n\n# Count <%= s.count %>\n\n<%- "</script><b>escaped</b>" %>';
  await setPassage(page, passage, text);
  await passage.getByRole('button', { name: 'Preview', exact: true }).click();
  const toggle = passage.getByRole('checkbox', { name: /Run templates/ });
  const preview = passage.frameLocator('iframe[title="Markdown preview"]');
  await expect(toggle).not.toBeChecked();
  await expect(preview.locator('body')).toContainText('<%= s.count %>');

  await toggle.check();
  await expect(preview.getByRole('heading', { name: 'Count 1', level: 1 })).toBeVisible();
  await expect(preview.locator('body')).toContainText('Printed');
  await expect(preview.locator('body')).toContainText('</script><b>escaped</b>');
  await expect(preview.locator('b')).toHaveCount(0);
  await toggle.uncheck();
  await expect(preview.locator('body')).toContainText('<%= s.count %>');
  await toggle.check();
  await expect(preview.getByRole('heading', { name: 'Count 1', level: 1 })).toBeVisible();

  await passage.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect.poll(() => passageText(passage)).toBe(text);
  await setPassage(page, passage, '<%= parent.document.title %>');
  await passage.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(preview.locator('body')).toContainText('Template preview error:');
  await expect.poll(() => passageText(passage)).toBe('<%= parent.document.title %>');
});

test('lints template JavaScript in the passage editor and clears stale diagnostics', async ({ page }) => {
  const passage = await openPassage(page);
  const text = '# Title\n<% if (s.ready) { %>\nHello <%= s.name %>\n<% } %>';
  await setPassage(page, passage, text);
  await passage.getByRole('button', { name: 'Lint JavaScript' }).click();
  const results = passage.getByRole('region', { name: 'JavaScript lint results' });
  await expect(results).toContainText('no issues found');
  await expect.poll(() => passageText(passage)).toBe(text);

  const invalid = '# Title\n<% const value = ; %>';
  await setPassage(page, passage, invalid);
  await expect(results).toHaveCount(0);
  await passage.getByRole('button', { name: 'Lint JavaScript' }).click();
  const diagnostic = results.getByRole('button', { name: /error at line 2, column 18/ });
  await expect(diagnostic).toBeVisible();
  await diagnostic.click();
  await expect.poll(() => passage.locator('.CodeMirror').evaluate(element => element.CodeMirror.getCursor()))
    .toEqual(expect.objectContaining({ line: 1, ch: 17 }));
  await expect.poll(() => passageText(passage)).toBe(invalid);
  await setPassage(page, passage, '<%= customStoryValue %>');
  await passage.getByRole('button', { name: 'Lint JavaScript' }).click();
  await expect(results).toContainText('no issues found');
});

test('loads the built JSONP format and colors passage syntax in Twine', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const passage = await openPassage(page);
  const text = '<% // comment %>\nHello [[Next]]\n<% /* comment\ncontinued */ const value = 42; %>\n[[Hi <%= s.name %>->Next]]';
  await setPassage(page, passage, text);

  const code = passage.locator('.CodeMirror-code');
  await expect(code.locator('.cm-comment').filter({ hasText: '// comment' })).toHaveText('// comment ');
  await expect(code.locator('.cm-comment').filter({ hasText: 'continued */' })).toBeVisible();
  await expect(code.locator('.cm-keyword').first()).toHaveText('<%');
  await expect(code.locator('.cm-keyword').filter({ hasText: 'const' })).toBeVisible();
  await expect(code.locator('.cm-keyword').filter({ hasText: '<%=' })).toBeVisible();
  await expect(code.locator('.cm-link').filter({ hasText: '[[Next]]' })).toBeVisible();
  await expect(code.locator('.cm-variable').filter({ hasText: 'name' })).toBeVisible();
  const colors = await code.evaluate(element => {
    const color = selector => getComputedStyle(element.querySelector(selector)).color;
    return { keyword: color('.cm-keyword'), comment: color('.cm-comment'), link: color('.cm-link') };
  });
  expect(new Set(Object.values(colors)).size).toBe(3);

  await passage.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Untitled Passage' }).dblclick();
  await expect.poll(() => passageText(passage)).toBe(text);
  await expect(passage.locator('.cm-link').filter({ hasText: '[[Next]]' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('formatting commands edit only selected lines and replace heading levels', async ({ page }) => {
  const passage = await openPassage(page);
  await setPassage(page, passage, 'First\nSecond\nThird');
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await passage.getByRole('button', { name: 'Styles' }).click();
  await passage.getByRole('button', { name: 'Header 1 (# )' }).click();
  await expect.poll(() => passageText(passage)).toBe('# First\n# Second\nThird');

  await setPassage(page, passage, '## Title');
  await passage.getByRole('button', { name: 'Styles' }).click();
  await passage.getByRole('button', { name: 'Header 1 (# )' }).click();
  await expect.poll(() => passageText(passage)).toBe('# Title');
});

test('colors HTML using Twine theme colors and preserves highlighting after edits', async ({ page }) => {
  const passage = await openPassage(page);
  const text = '<div\n class="banner" title="<%= s.name %>">Hello</div>\n<!-- <span>not a tag</span> -->\n<br/>\n[[Next]]';
  await setPassage(page, passage, text);
  const code = passage.locator('.CodeMirror-code');
  await expect(code.locator('.cm-tag').filter({ hasText: '<div' })).toBeVisible();
  await expect(code.locator('.cm-attribute').filter({ hasText: 'class' })).toBeVisible();
  await expect(code.locator('.cm-string').filter({ hasText: 'banner' })).toBeVisible();
  await expect(code.locator('.cm-variable').filter({ hasText: 'name' })).toBeVisible();
  await expect(code.locator('.cm-comment').filter({ hasText: 'not a tag' })).toBeVisible();
  await expect(code.locator('.cm-tag').filter({ hasText: 'span' })).toHaveCount(0);
  await expect(code.locator('.cm-link')).toHaveText('[[Next]]');
  const colors = await code.evaluate(element => {
    const color = selector => getComputedStyle(element.querySelector(selector)).color;
    return [color('.cm-tag'), color('.cm-attribute'), color('.cm-string')];
  });
  expect(new Set(colors).size).toBe(3);

  await setPassage(page, passage, '<div title="unfinished');
  await setPassage(page, passage, '<span id=message>Hello</span>\n[[Next]]');
  await expect(code.locator('.cm-tag').first()).toHaveText('<span');
  await expect(code.locator('.cm-attribute')).toHaveText('id');
  await expect(code.locator('.cm-string')).toHaveText('message');
  await expect(code.locator('.cm-link')).toHaveText('[[Next]]');
  await passage.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Untitled Passage' }).dblclick();
  await expect(code.locator('.cm-attribute')).toHaveText('id');
});

test('colors CSS in style elements and inline style attributes', async ({ page }) => {
  const passage = await openPassage(page);
  const text = '<style>\n.card:hover { color: #369; margin: 1.5rem; }\n</style>\n<div style="background-color: red; --gap: 2rem">Styled</div>';
  await setPassage(page, passage, text);

  const code = passage.locator('.CodeMirror-code');
  await expect(code.locator('.cm-qualifier')).toHaveText('.card');
  await expect(code.locator('.cm-keyword').filter({ hasText: ':hover' })).toBeVisible();
  await expect(code.locator('.cm-property').filter({ hasText: /^color$/ })).toBeVisible();
  await expect(code.locator('.cm-atom').filter({ hasText: '#369' })).toBeVisible();
  await expect(code.locator('.cm-number').filter({ hasText: '1.5rem' })).toBeVisible();
  await expect(code.locator('.cm-property').filter({ hasText: 'background-color' })).toBeVisible();
  await expect(code.locator('.cm-atom').filter({ hasText: 'red' })).toBeVisible();
  await expect(code.locator('.cm-variable-2').filter({ hasText: '--gap' })).toBeVisible();
  await expect(code.locator('.cm-number').filter({ hasText: '2rem' })).toBeVisible();

  const colors = await code.evaluate(element => {
    const color = selector => getComputedStyle(element.querySelector(selector)).color;
    return ['.cm-qualifier', '.cm-property', '.cm-atom', '.cm-number'].map(color);
  });
  expect(new Set(colors).size).toBeGreaterThan(1);
});

test('toolbar menus insert styles, HTML shorthand and utility examples', async ({ page }) => {
  const passage = await openPassage(page);
  await setPassage(page, passage, 'First\nSecond\nThird');
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await passage.getByRole('button', { name: 'Styles' }).click();
  await passage.getByRole('button', { name: 'Bulleted list (- )' }).click();
  await expect.poll(() => passageText(passage)).toBe('- First\n- Second\nThird');

  await setPassage(page, passage, 'Hello');
  await page.keyboard.press('ControlOrMeta+A');
  await passage.getByRole('button', { name: 'HTML Shorthand' }).click();
  await passage.getByRole('button', { name: 'Span with classes' }).click();
  await expect.poll(() => passageText(passage)).toBe('<span.large.green>Hello</span>');

  await setPassage(page, passage, 'Keep');
  await page.keyboard.press('ControlOrMeta+A');
  await passage.getByRole('button', { name: 'Utility Functions' }).click();
  await passage.getByRole('button', { name: 'Random choice (either)' }).click();
  await expect.poll(() => passageText(passage)).toBe('Keep<%= either("red", "blue") %>');

  await setPassage(page, passage, '');
  await passage.getByRole('button', { name: 'Utility Functions' }).click();
  await passage.getByRole('button', { name: 'Load styles (commented example)' }).click();
  await expect.poll(() => passageText(passage)).toBe('<% /* getStyles(["https://example.com/styles.css"]); */ %>');
});

test('documentation button opens the Snowman guide', async ({ page, context }) => {
  const passage = await openPassage(page);
  await context.route('https://videlais.github.io/snowman/2/', route =>
    route.fulfill({ contentType: 'text/html', body: 'Documentation' })
  );
  const popup = page.waitForEvent('popup');
  await passage.getByRole('button', { name: 'Documentation' }).click();
  const documentation = await popup;
  await expect(documentation).toHaveURL('https://videlais.github.io/snowman/2/');
});

test('inserted examples render in a running Snowman story', async ({ page }) => {
  const passage = await openPassage(page);
  await setPassage(page, passage, 'Hello');
  await page.keyboard.press('ControlOrMeta+A');
  await passage.getByRole('button', { name: 'HTML Shorthand' }).click();
  await passage.getByRole('button', { name: 'Div with ID (<div#banner>)' }).click();
  await passage.getByRole('textbox', { name: 'Passage Text' }).focus();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText('\n');
  await passage.getByRole('button', { name: 'Utility Functions' }).click();
  await passage.getByRole('button', { name: 'Random choice (either)' }).click();
  await expect.poll(() => passageText(passage)).toBe('<div#banner>Hello</div>\n<%= either("red", "blue") %>');

  const popup = page.waitForEvent('popup');
  await passage.getByRole('button', { name: 'Test From Here' }).click();
  const story = await popup;
  await expect(story.locator('#banner')).toHaveText('Hello');
  await expect(story.locator('tw-passage')).toContainText(/red|blue/);
});

test('syntax checker ignores JavaScript arrays but reports unclosed links', async ({ page }) => {
  const passage = await openPassage(page);
  await setPassage(page, passage, '<% const x = [[1], [2] ]; %>');
  let alert = page.waitForEvent('dialog').then(async dialog => {
    const message = dialog.message();
    await dialog.accept();
    return message;
  });
  await passage.getByRole('button', { name: 'Check Syntax' }).click();
  expect(await alert).toContain('no obvious delimiter issues');

  await setPassage(page, passage, '[[Next');
  alert = page.waitForEvent('dialog').then(async dialog => {
    const message = dialog.message();
    await dialog.accept();
    return message;
  });
  await passage.getByRole('button', { name: 'Check Syntax' }).click();
  expect(await alert).toContain('Unclosed [[ link');
});
