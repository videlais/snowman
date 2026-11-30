import { readFileSync } from 'node:fs';

const hydrate = readFileSync('lib/editor-extensions/hydrate.js', 'utf8');
const properties = {};
new Function(hydrate).call(properties);
const extension = properties.editorExtensions.twine['^2.4.0-alpha1'].codeMirror;

function tokenize(mode, state, line) {
  let position = 0;
  const stream = {
    match(pattern) {
      const match = typeof pattern === 'string'
        ? (line.startsWith(pattern, position) ? [pattern] : null)
        : line.slice(position).match(pattern);
      if (match && match.index !== undefined && match.index !== 0) return false;
      if (!match) return false;
      position += match[0].length;
      return match;
    },
    next() {
      return line[position++];
    },
    eatWhile(predicate) {
      while (position < line.length && predicate(line[position])) position++;
    }
  };
  const tokens = [];
  while (position < line.length) {
    const start = position;
    const style = mode.token(stream, state);
    if (position === start) throw new Error('Mode did not advance');
    tokens.push({ text: line.slice(start, position), style });
  }
  return tokens;
}

function headingEditor(lines, from, to) {
  const doc = {
    getCursor: end => end === 'from' ? from : to,
    getLine: line => lines[line],
    replaceRange: (text, start) => { lines[start.line] = text; }
  };
  return { getDoc: () => doc, focus: jest.fn() };
}

describe('Twine editor extensions', () => {
  afterEach(() => jest.restoreAllMocks());

  test('stops line comments at the template delimiter', () => {
    const mode = extension.mode();
    const state = mode.startState();
    expect(tokenize(mode, state, '<% // comment %>').slice(-1)).toEqual([
      { text: '%>', style: 'keyword' }
    ]);
    expect(tokenize(mode, state, 'Hello [[Next]]')).toContainEqual({ text: '[[', style: 'link' });
    expect(state.inTemplate).toBe(false);
  });

  test('colors multiline comments and returns to JavaScript afterward', () => {
    const mode = extension.mode();
    const state = mode.startState();
    tokenize(mode, state, '<% /* comment');
    expect(tokenize(mode, state, 'continued */ const value = 1; %>')).toContainEqual({
      text: 'const', style: 'keyword'
    });
    expect(state.inTemplate).toBe(false);
    expect(state.inBlockComment).toBe(false);
  });

  test('colors template expressions inside links and resumes link coloring', () => {
    const mode = extension.mode();
    const state = mode.startState();
    const tokens = tokenize(mode, state, '[[Hello <%= s.name %>->Next]]');
    expect(tokens).toContainEqual({ text: '<%=', style: 'keyword' });
    expect(tokens).toContainEqual({ text: 's', style: 'variable' });
    expect(tokens).toContainEqual({ text: ']]', style: 'link' });
    expect(state.inTwineLink).toBe(false);
  });

  test('checks link delimiters outside template code only', () => {
    const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});
    extension.commands.smCheckSyntax({
      getValue: () => '<% const x = [[1], [2] ]; %> [[<%= "[[" %>->Next]]'
    });
    expect(alert).toHaveBeenCalledWith('Snowman syntax check: no obvious delimiter issues found.');
  });

  test('still reports unclosed templates and links', () => {
    const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    extension.commands.smCheckSyntax({ getValue: () => '[[Next <%= s.name' });
    expect(alert.mock.calls[0][0]).toContain('Unclosed <% block');
    expect(alert.mock.calls[0][0]).toContain('Unclosed [[ link');
  });

  test('heading commands exclude the unselected last line', () => {
    const lines = ['First', 'Second', 'Third'];
    const editor = headingEditor(lines, { line: 0, ch: 0 }, { line: 2, ch: 0 });
    extension.commands.smHeader1(editor);
    expect(lines).toEqual(['# First', '# Second', 'Third']);
    extension.commands.smHeader1(editor);
    expect(lines).toEqual(['First', 'Second', 'Third']);
  });

  test('heading commands replace an existing heading level', () => {
    const lines = ['## Title'];
    const editor = headingEditor(lines, { line: 0, ch: 4 }, { line: 0, ch: 4 });
    extension.commands.smHeader1(editor);
    expect(lines).toEqual(['# Title']);
  });
});
