import { readFileSync } from 'node:fs';
import { marked } from 'marked';
import jshint from 'jshint';

const hydrate = readFileSync('lib/editor-extensions/hydrate.js', 'utf8');
const properties = {};
const { lintTemplate } = new Function('marked', 'previewUnderscore', 'snowmanJSHint',
  hydrate + '\nreturn { lintTemplate };').call(properties, marked, '', jshint);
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

  test('lints template code together without treating passage text as JavaScript', () => {
    const text = '<% if (s.ready) { %>\n# Hello [[Next]]\n<%= ({name: customValue}).name %>\n<% } %>';
    expect(lintTemplate(text)).toEqual({ count: 3, issues: [] });
    expect(lintTemplate('Just **Markdown** and [[links]]')).toEqual({ count: 0, issues: [] });
  });

  test('maps JavaScript diagnostics to the original passage, including expression tags', () => {
    const text = 'Heading\n<% const value = ; %>\n<%= s.value %>';
    const { issues } = lintTemplate(text);
    expect(issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ offset: text.indexOf(';'), severity: 'error' })
    ]));
    const expression = 'Hello <%= s.value + %>';
    expect(lintTemplate(expression).issues.some(issue =>
      issue.severity === 'error' && issue.offset >= expression.indexOf('+')
    )).toBe(true);
  });

  test('keeps JavaScript comments and escaped output blocks separate from passage text', () => {
    const text = '<% // comment %>\n<% const value = 2; %>\n<%- value %>';
    expect(lintTemplate(text)).toEqual({ count: 3, issues: [] });
  });

  test('reports incomplete template delimiters instead of reporting a clean passage', () => {
    const text = 'Text\n<% const value = 1';
    expect(lintTemplate(text).issues).toEqual([
      expect.objectContaining({ offset: 5, message: expect.stringContaining('Unclosed <%') })
    ]);
  });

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

  test('colors HTML elements, attributes and values without coloring their text', () => {
    const mode = extension.mode();
    const state = mode.startState();
    const tokens = tokenize(mode, state, '<my-card disabled data-count=2 title="a > b">Hello</my-card><br/>');
    expect(tokens).toEqual(expect.arrayContaining([
      { text: '<my-card', style: 'tag' },
      { text: 'disabled', style: 'attribute' },
      { text: 'data-count', style: 'attribute' },
      { text: '2', style: 'string' },
      { text: 'a > b', style: 'string' },
      { text: '</my-card', style: 'tag' },
      { text: '/>', style: 'tag' }
    ]));
    expect(tokens.filter(token => token.style === null).map(token => token.text).join('')).toContain('Hello');
    expect(state.inHtmlTag).toBe(false);
    expect(tokenize(mode, state, '1 < 2 and 3 > 2').every(token => token.style === null)).toBe(true);
  });

  test('keeps multiline HTML attributes around template expressions and literal delimiters', () => {
    const mode = extension.mode();
    const state = mode.startState();
    tokenize(mode, state, '<div');
    tokenize(mode, state, ' title="[[not a link]] < literal');
    const tokens = tokenize(mode, state, '<%= s.name %> suffix" data-id=<%= s.id %> disabled>');
    expect(tokens).toEqual(expect.arrayContaining([
      { text: '<%=', style: 'keyword' },
      { text: 'name', style: 'variable' },
      { text: ' suffix', style: 'string' },
      { text: 'data-id', style: 'attribute' },
      { text: 'disabled', style: 'attribute' },
      { text: '>', style: 'tag' }
    ]));
    expect(state.inTemplate).toBe(false);
    expect(state.inTwineLink).toBe(false);
    expect(state.inHtmlTag).toBe(false);
    expect(state.htmlQuote).toBeNull();
    expect(tokenize(mode, state, '[[Next]]')).toContainEqual({ text: '[[', style: 'link' });
  });

  test('colors multiline HTML comments without interpreting embedded syntax', () => {
    const mode = extension.mode();
    const state = mode.startState();
    expect(tokenize(mode, state, '<!-- <div> <% [[Next]]').every(token => token.style === 'comment')).toBe(true);
    const tokens = tokenize(mode, state, 'end --> <span>Text</span> <%= s.name %>');
    expect(tokens).toContainEqual({ text: 'end -->', style: 'comment' });
    expect(tokens).toContainEqual({ text: '<span', style: 'tag' });
    expect(tokens).toContainEqual({ text: '<%=', style: 'keyword' });
    expect(state.inHtmlComment).toBe(false);
    expect(state.inTwineLink).toBe(false);
  });

  test('recognizes HTML shorthand and keeps HTML-looking JavaScript strings as strings', () => {
    const mode = extension.mode();
    const state = mode.startState();
    for (const text of ['<a0>Link</a>', '<div->Hidden</div>', '<div#banner>Banner</div>', '<span.large.green>Styled</span>']) {
      expect(tokenize(mode, state, text).filter(token => token.style === 'tag')).toHaveLength(4);
      expect(state.inHtmlTag).toBe(false);
    }
    const tokens = tokenize(mode, state, '<%= "<div>" %>');
    expect(tokens).toContainEqual({ text: '"<div>"', style: 'string' });
    expect(tokens.some(token => token.style === 'tag')).toBe(false);
  });

  test('colors CSS in style elements and inline style attributes', () => {
    const mode = extension.mode();
    const state = mode.startState();
    const styleElement = tokenize(mode, state, '<style>.card:hover { color: #369; margin: 1.5rem; } @media screen { .compact { color: red; } }');
    expect(styleElement).toEqual(expect.arrayContaining([
      { text: '.card', style: 'qualifier' },
      { text: ':hover', style: 'keyword' },
      { text: 'color', style: 'property' },
      { text: '#369', style: 'atom' },
      { text: '1.5rem', style: 'number' },
      { text: '.compact', style: 'qualifier' },
      { text: 'red', style: 'atom' }
    ]));
    expect(state.inStyleElement).toBe(true);

    const inlineStyle = tokenize(mode, state, '</style><div style="background-color: red; --gap: 2rem">Text</div>');
    expect(inlineStyle).toEqual(expect.arrayContaining([
      { text: 'background-color', style: 'property' },
      { text: 'red', style: 'atom' },
      { text: '--gap', style: 'variable-2' },
      { text: '2rem', style: 'number' }
    ]));
    expect(inlineStyle.filter(token => token.style === null).map(token => token.text).join('')).toContain('Text');
    expect(state.inStyleElement).toBe(false);
    expect(state.inHtmlTag).toBe(false);
    expect(state.htmlQuote).toBeNull();
  });

  test('preserves CSS highlighting across comments and template expressions', () => {
    const mode = extension.mode();
    const state = mode.startState();
    tokenize(mode, state, '<style>/* style comment');
    const tokens = tokenize(mode, state, 'continued */ .card { color: <%= s.color %>; }');
    expect(tokens).toEqual(expect.arrayContaining([
      { text: 'continued */', style: 'comment' },
      { text: '.card', style: 'qualifier' },
      { text: '<%=', style: 'keyword' },
      { text: 'color', style: 'variable' },
      { text: '%>', style: 'keyword' }
    ]));
    expect(state.inStyleElement).toBe(true);
    expect(state.inTemplate).toBe(false);
    expect(state.cssComment).toBe(false);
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

  test('list commands convert existing markers and exclude the unselected last line', () => {
    const lines = ['- First', '* Second', 'Third'];
    const editor = headingEditor(lines, { line: 0, ch: 0 }, { line: 2, ch: 0 });
    extension.commands.smNumberedList(editor);
    expect(lines).toEqual(['1. First', '1. Second', 'Third']);
    extension.commands.smNumberedList(editor);
    expect(lines).toEqual(['First', 'Second', 'Third']);
  });

  test('list commands toggle varied markers of the same kind', () => {
    const lines = ['1. First', '2. Second'];
    const editor = headingEditor(lines, { line: 0, ch: 0 }, { line: 1, ch: 9 });
    extension.commands.smNumberedList(editor);
    expect(lines).toEqual(['First', 'Second']);
  });

  test('shorthand wraps selected content or inserts a descriptive example', () => {
    const doc = { getSelection: jest.fn(), replaceSelection: jest.fn() };
    const editor = { getDoc: () => doc, focus: jest.fn() };
    doc.getSelection.mockReturnValueOnce('Hello').mockReturnValueOnce('');
    extension.commands.smClassSpan(editor);
    extension.commands.smHiddenDiv(editor);
    expect(doc.replaceSelection).toHaveBeenNthCalledWith(1, '<span.large.green>Hello</span>', 'around');
    expect(doc.replaceSelection).toHaveBeenNthCalledWith(2, '<div->Hidden content</div>', 'around');
  });

  test('utility examples preserve selected text and insert after it', () => {
    const doc = {
      getCursor: jest.fn(() => ({ line: 0, ch: 4 })),
      replaceRange: jest.fn()
    };
    const editor = { getDoc: () => doc, focus: jest.fn() };
    extension.commands.smEitherExample(editor);
    expect(doc.getCursor).toHaveBeenCalledWith('to');
    expect(doc.replaceRange).toHaveBeenCalledWith('<%= either("red", "blue") %>', { line: 0, ch: 4 });
  });

  test('documentation command opens the Snowman guide', () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    extension.commands.smDocumentation();
    expect(open).toHaveBeenCalledWith('https://videlais.github.io/snowman/2/', '_blank', 'noopener,noreferrer');
  });

  test('toolbar icons use the Twine foreground color', () => {
    const editor = { getOption: () => true };
    const toolbar = extension.toolbar(editor, { foregroundColor: 'rgb(240, 240, 240)' });
    expect(toolbar.every(item => decodeURIComponent(item.icon).includes('fill="rgb(240, 240, 240)"'))).toBe(true);
  });

  test('enables line numbers only when the editor needs them', () => {
    const editor = {
      getOption: jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true),
      setOption: jest.fn()
    };
    const environment = { foregroundColor: '#000' };
    extension.toolbar(editor, environment);
    extension.toolbar(editor, environment);
    expect(editor.getOption).toHaveBeenCalledWith('lineNumbers');
    expect(editor.setOption).toHaveBeenCalledTimes(1);
    expect(editor.setOption).toHaveBeenCalledWith('lineNumbers', true);
  });
});
