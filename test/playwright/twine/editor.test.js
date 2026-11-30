import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const formatUrl = 'http://127.0.0.1:4178/snowman/format.js';

async function openPassage(page) {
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
  await formatCard.getByRole('button', { name: 'Use As Default Story Format' }).click();
  await formats.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('tab', { name: 'Story' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const newStory = page.getByRole('dialog', { name: 'What should your story be named? You can change this later.' });
  await newStory.getByRole('textbox').fill('Snowman editor test');
  await newStory.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('button', { name: 'Untitled Passage' }).dblclick();
  const passage = page.getByRole('dialog', { name: 'Untitled Passage' });
  await expect(passage.getByRole('button', { name: 'Check Syntax' })).toBeVisible();
  return passage;
}

async function setPassage(page, passage, text) {
  await passage.getByRole('textbox', { name: 'Passage Text' }).focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(text);
}

async function passageText(passage) {
  return passage.locator('.CodeMirror').evaluate(element => element.CodeMirror.getValue());
}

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
