// Twine 2.4+ editor extensions for Snowman.
// This file is embedded as the story format `hydrate` property.
/* global marked, previewUnderscore, snowmanJSHint */

const ICON_STYLES = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M2 3h12v2H9v8H7V5H2z"/></svg>';
const ICON_CHECK = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M6.2 11.3 3.4 8.5l1.1-1.1 1.7 1.7 5.3-5.3 1.1 1.1z"/></svg>';
const ICON_HTML = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M5.5 3 0.5 8l5 5 1.4-1.4L3.3 8l3.6-3.6zm5 0L9.1 4.4 12.7 8l-3.6 3.6 1.4 1.4 5-5z"/></svg>';
const ICON_FUNCTION = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M10 1c-2 0-3.2 1.3-3.6 3.5L6.2 6H4v2h1.8l-.9 4.2c-.2 1.2-.6 1.8-1.5 1.8H3v2h.6c2 0 3-1.2 3.4-3.3L8 8h2V6H8.4l.2-1c.2-1.3.7-2 1.7-2h1V1zm1 8 1.4 2-1.5 2h2l.6-1 .6 1h2l-1.6-2 1.4-2h-2l-.4.8-.5-.8z"/></svg>';
const ICON_DOCS = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M2 2h5c1 0 1.7.4 2 1 .3-.6 1-1 2-1h3v11h-3c-1 0-1.7.3-2 1-.3-.7-1-1-2-1H2zm1.5 1.5v8H7c.5 0 .9.1 1.2.3V4.5c-.2-.7-.6-1-1.2-1zm6.4 1v7.3c.3-.2.7-.3 1.1-.3h1.5v-8H11c-.6 0-1 .3-1.1 1z"/></svg>';
const ICON_PREVIEW = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M8 3C4 3 1.5 6 1 8c.5 2 3 5 7 5s6.5-3 7-5c-.5-2-3-5-7-5zm0 8a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm0-1.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/></svg>';

const previews = new WeakMap();
const lintResults = new WeakMap();

function scriptString(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function togglePreview(editor) {
  const active = previews.get(editor);
  if (active) {
    active.container.remove();
    active.wrapper.style.display = active.display;
    previews.delete(editor);
    editor.refresh();
    editor.focus();
    return;
  }

  const blocks = [];
  const source = editor.getValue().replace(/<%[-=]?[\s\S]*?%>/g, block => {
    const token = `\uE000SNOWMAN_PREVIEW_${blocks.length}\uE000`;
    blocks.push(block);
    return token;
  });
  const markdown = marked.parse(source, { async: false, breaks: false, gfm: true, pedantic: false });
  const wrapper = editor.getWrapperElement();
  const container = document.createElement('div');
  const label = document.createElement('label');
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  label.append(checkbox, ' Run templates (executes JavaScript in an isolated preview)');
  const frame = document.createElement('iframe');
  frame.title = 'Markdown preview';
  frame.style.cssText = `display: block; width: 100%; height: ${Math.max(wrapper.offsetHeight, 200)}px; border: 0;`;

  function render() {
    let html = markdown;
    blocks.forEach((block, index) => {
      const replacement = checkbox.checked ? block : block.replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      html = html.replaceAll(`\uE000SNOWMAN_PREVIEW_${index}\uE000`, () => replacement);
    });
    frame.setAttribute('sandbox', checkbox.checked ? 'allow-scripts' : '');
    const scripts = checkbox.checked
      ? `<script>try{(0,eval)(${scriptString(previewUnderscore)});document.body.innerHTML=_.template(${scriptString(html)})({s:{}})}catch(error){document.body.textContent='Template preview error: '+error.message}</script>`
      : html;
    const scriptPolicy = checkbox.checked ? " script-src 'unsafe-inline' 'unsafe-eval';" : '';
    frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8">' +
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none';${scriptPolicy} style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">` +
      '<style>body{font:16px/1.5 system-ui,sans-serif;margin:1em;overflow-wrap:anywhere}</style>' +
      '</head><body>' + scripts + '</body></html>';
  }

  checkbox.addEventListener('change', render);
  container.append(label, frame);
  render();
  wrapper.insertAdjacentElement('afterend', container);
  previews.set(editor, { container, wrapper, display: wrapper.style.display });
  wrapper.style.display = 'none';
}

function colorIcon(icon, color) {
  return icon.replace('currentColor', encodeURIComponent(color));
}

function wrapSelection(editor, left, right, placeholder = '') {
  const doc = editor.getDoc();
  const selection = doc.getSelection() || placeholder;
  doc.replaceSelection(left + selection + right, 'around');
  editor.focus();
}

function insertExample(editor, text) {
  const doc = editor.getDoc();
  doc.replaceRange(text, doc.getCursor('to'));
  editor.focus();
}

function toggleLinePrefix(editor, prefix, previousPrefix, activePrefix) {
  const doc = editor.getDoc();
  const from = doc.getCursor('from');
  const to = doc.getCursor('to');
  const startLine = from.line;
  const endLine = to.line > startLine && to.ch === 0 ? to.line - 1 : to.line;

  let allHavePrefix = true;
  for (let line = startLine; line <= endLine; line++) {
    const current = doc.getLine(line);
    if (activePrefix ? !activePrefix.test(current) : !current.startsWith(prefix)) {
      allHavePrefix = false;
      break;
    }
  }

  for (let line = startLine; line <= endLine; line++) {
    const current = doc.getLine(line);
    if (allHavePrefix) {
      doc.replaceRange(current.replace(activePrefix || prefix, ''), { line, ch: 0 }, { line, ch: current.length });
    } else {
      doc.replaceRange(prefix + current.replace(previousPrefix, ''), { line, ch: 0 }, { line, ch: current.length });
    }
  }

  editor.focus();
}

function findSyntaxIssues(text) {
  const issues = [];

  let templateStart = -1;
  const linkStack = [];
  for (let i = 0; i < text.length; i++) {
    if (templateStart !== -1) {
      if (text.startsWith('%>', i)) {
        templateStart = -1;
        i += 1;
      }
      continue;
    }

    if (text.startsWith('<%', i)) {
      templateStart = i;
      i += 1;
      continue;
    }

    if (text.startsWith('%>', i)) {
      issues.push('Unmatched %> at character ' + i + '.');
      i += 1;
    } else if (text.startsWith('[[', i)) {
      linkStack.push(i);
      i += 1;
    } else if (text.startsWith(']]', i)) {
      if (linkStack.length === 0) {
        issues.push('Unmatched ]] at character ' + i + '.');
      } else {
        linkStack.pop();
      }
      i += 1;
    }
  }

  if (templateStart !== -1) {
    issues.push('Unclosed <% block starting at character ' + templateStart + '.');
  }

  for (const pos of linkStack) {
    issues.push('Unclosed [[ link starting at character ' + pos + '.');
  }

  return issues;
}

function lintTemplate(text) {
  const delimiterIssues = findSyntaxIssues(text)
    .filter(issue => issue.startsWith('Unclosed <%') || issue.startsWith('Unmatched %>'))
    .map(message => ({
      offset: Number(message.match(/character (\d+)\./)[1]),
      message,
      severity: 'error'
    }));
  const matcher = /<%-([\s\S]+?)%>|<%=([\s\S]+?)%>|<%([\s\S]+?)%>/g;
  const offsets = [];
  let source = '';
  let match;
  let count = 0;

  function append(value, offset, original = false) {
    source += value;
    for (let i = 0; i < value.length; i++) offsets.push(offset + (original ? i : 0));
  }

  append('function __snowman__() {\n', 0);
  while ((match = matcher.exec(text))) {
    count++;
    const expression = match[1] !== undefined || match[2] !== undefined;
    const code = expression ? (match[1] ?? match[2]) : match[3];
    const start = match.index + (expression ? 3 : 2);
    append('void 0;\n', match.index);
    if (expression) append('void (', start);
    append(code, start, true);
    if (expression) append(');', start + code.length);
    append('\n', start + code.length);
  }
  append('void 0;\n}', text.length);
  if (!count) return { count, issues: delimiterIssues };

  snowmanJSHint.JSHINT(source, { esversion: 11, asi: true, expr: true, undef: false });
  const lineOffsets = [0];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\n') lineOffsets.push(i + 1);
  }
  const issues = snowmanJSHint.JSHINT.errors.filter(Boolean).map(error => {
    const offset = (lineOffsets[error.line - 1] ?? 0) + Math.max(0, error.character - 1);
    return {
      offset: Math.min(text.length, offsets[offset] ?? text.length),
      message: error.reason,
      severity: error.code && error.code.startsWith('W') ? 'warning' : 'error'
    };
  });
  return { count, issues: delimiterIssues.concat(issues) };
}

function showTemplateLint(editor) {
  if (previews.has(editor)) togglePreview(editor);
  const previous = lintResults.get(editor);
  if (previous) previous.clear();

  const text = editor.getValue();
  const { count, issues } = lintTemplate(text);
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'JavaScript lint results');
  panel.setAttribute('aria-live', 'polite');
  panel.style.cssText = 'position: absolute; z-index: 10; bottom: 0; left: 0; right: 0; box-sizing: border-box;' +
    ' padding: 0.5em; border: 1px solid currentColor; max-height: 12em; overflow: auto;' +
    ' background: Canvas; color: CanvasText;';
  const summary = document.createElement('div');
  summary.textContent = issues.length
    ? `JavaScript lint: ${issues.length} issue(s).`
    : count ? 'JavaScript lint: no issues found.' : 'No template JavaScript found.';
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = 'Dismiss';
  dismiss.addEventListener('click', clear);
  panel.append(summary, dismiss);
  const marks = [];

  issues.slice(0, 20).forEach(issue => {
    const pos = editor.posFromIndex(issue.offset);
    const line = document.createElement('div');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${issue.severity} at line ${pos.line + 1}, column ${pos.ch + 1}: ${issue.message}`;
    button.addEventListener('click', () => {
      editor.setCursor(pos);
      editor.focus();
    });
    line.append(button);
    panel.append(line);
    if (issue.offset < text.length && text[issue.offset] !== '\n' && text[issue.offset] !== '\r') {
      marks.push(editor.markText(pos, editor.posFromIndex(issue.offset + 1), {
        css: 'text-decoration: underline wavy #d33;',
        attributes: { title: issue.message }
      }));
    }
  });
  if (issues.length > 20) panel.append(document.createTextNode('Showing the first 20 issues.'));
  editor.getWrapperElement().append(panel);

  function clear() {
    marks.forEach(mark => mark.clear());
    panel.remove();
    editor.off('change', clear);
    lintResults.delete(editor);
  }
  lintResults.set(editor, { clear });
  editor.on('change', clear);
}

function openCssBlock(state) {
  state.cssBlockStack.push(state.cssInDeclaration);
  state.cssInDeclaration = ![
    'media',
    'supports',
    'container',
    'layer',
    'scope',
    'document',
    'keyframes',
    '-webkit-keyframes'
  ].includes(state.cssAtRule);
  state.cssInValue = false;
  state.cssAtRule = null;
}

function closeCssBlock(state) {
  state.cssInDeclaration = state.cssBlockStack.length
    ? state.cssBlockStack.pop()
    : false;
  state.cssInValue = false;
  state.cssAtRule = null;
}

function colorizeCss(stream, state, outerQuote = null, unquotedAttribute = false) {
  if (outerQuote && stream.match(outerQuote)) {
    state.htmlQuote = null;
    state.htmlStyleValue = false;
    state.cssQuote = null;
    state.cssComment = false;
    return 'string';
  }

  if (unquotedAttribute && (stream.match('/>') || stream.match('>'))) {
    state.htmlValue = false;
    state.htmlStyleValue = false;
    state.inHtmlTag = false;
    state.htmlTagName = null;
    state.htmlClosingTag = false;
    return 'tag';
  }

  if (unquotedAttribute && stream.match(/^\s+/)) {
    state.htmlValue = false;
    state.htmlStyleValue = false;
    return null;
  }

  if (state.cssComment) {
    const comment = stream.match(/^(?:(?!\*\/).)*(?:\*\/)?/);
    if (comment[0].endsWith('*/')) {
      state.cssComment = false;
    }
    return 'comment';
  }

  if (state.cssQuote) {
    if (stream.match(state.cssQuote)) {
      state.cssQuote = null;
      return 'string';
    }
    if (stream.match(/^\\./)) {
      return 'string';
    }
    stream.next();
    stream.eatWhile(ch => ch !== state.cssQuote && ch !== '\\');
    return 'string';
  }

  if (stream.match(/^\s+/)) return null;

  if (stream.match('/*')) {
    state.cssComment = true;
    return 'comment';
  }

  const quote = stream.match(/^["']/);
  if (quote) {
    state.cssQuote = quote[0];
    return 'string';
  }

  const atRule = stream.match(/^@([\w-]+)/);
  if (atRule) {
    state.cssAtRule = atRule[1].toLowerCase();
    return 'meta';
  }

  if (!state.cssInDeclaration) {
    if (stream.match(/^-?(?:\d*\.)?\d+(?:[a-zA-Z]+|%)?/)) return 'number';
    if (stream.match(/^#[\w-]+/)) return 'builtin';
    if (stream.match(/^\.[\w-]+/)) return 'qualifier';
    if (stream.match(/^::?[A-Za-z_][\w-]*/)) return 'keyword';
    if (stream.match(/^[A-Za-z_][\w-]*/)) return 'tag';
  } else {
    const property = stream.match(/^(?:--)?[A-Za-z_][\w-]*(?=\s*:)/);
    if (property) {
      return property[0].startsWith('--') ? 'variable-2' : 'property';
    }

    if (stream.match('{')) {
      openCssBlock(state);
      return null;
    }

    if (stream.match('}')) {
      closeCssBlock(state);
      return null;
    }

    if (stream.match(':')) {
      state.cssInValue = true;
      return 'operator';
    }

    if (stream.match(';')) {
      state.cssInValue = false;
      state.cssAtRule = null;
      return 'operator';
    }

    if (state.cssInValue) {
      if (stream.match(/^![A-Za-z-]+/)) return 'keyword';
      if (stream.match(/^#[\da-f]{3,8}\b/i)) return 'atom';
      if (stream.match(/^--[\w-]+/)) return 'variable-2';
      if (stream.match(/^-?(?:\d*\.)?\d+(?:[a-zA-Z]+|%)?/)) return 'number';
      if (stream.match(/^[A-Za-z_-][\w-]*(?=\()/)) return 'variable';
      if (stream.match(/^[A-Za-z_-][\w-]*/)) return 'atom';
    }
  }

  if (stream.match('{')) {
    openCssBlock(state);
    return null;
  }

  if (stream.match('}')) {
    closeCssBlock(state);
    return null;
  }

  if (stream.match(';')) {
    state.cssAtRule = null;
    return 'operator';
  }

  if (stream.match(/^[,>+~*()[\]:;]/)) return 'operator';

  stream.next();
  return null;
}

this.editorExtensions = {
  twine: {
    '^2.4.0-alpha1': {
      codeMirror: {
        commands: {
          smPreview(editor) {
            togglePreview(editor);
          },

          smEmphasis(editor) {
            wrapSelection(editor, '*', '*');
          },

          smStrong(editor) {
            wrapSelection(editor, '**', '**');
          },

          smHeader1(editor) {
            toggleLinePrefix(editor, '# ', /^#{1,6}\s+/);
          },

          smHeader2(editor) {
            toggleLinePrefix(editor, '## ', /^#{1,6}\s+/);
          },

          smBulletList(editor) {
            toggleLinePrefix(editor, '- ', /^(?:[-*+]|\d+\.)\s+/, /^[-*+]\s+/);
          },

          smNumberedList(editor) {
            toggleLinePrefix(editor, '1. ', /^(?:[-*+]|\d+\.)\s+/, /^\d+\.\s+/);
          },

          smEmptyLink(editor) {
            wrapSelection(editor, '<a0>', '</a>', 'Link text');
          },

          smHiddenDiv(editor) {
            wrapSelection(editor, '<div->', '</div>', 'Hidden content');
          },

          smIdDiv(editor) {
            wrapSelection(editor, '<div#banner>', '</div>', 'Banner content');
          },

          smClassSpan(editor) {
            wrapSelection(editor, '<span.large.green>', '</span>', 'Styled text');
          },

          smEitherExample(editor) {
            insertExample(editor, '<%= either("red", "blue") %>');
          },

          smHasVisitedExample(editor) {
            insertExample(editor, '<%= hasVisited("Start") %>');
          },

          smVisitedExample(editor) {
            insertExample(editor, '<%= visited("Start") %>');
          },

          smRenderToSelectorExample(editor) {
            insertExample(editor, '<% /* renderToSelector("#playerUI", "UI"); */ %>');
          },

          smGetStylesExample(editor) {
            insertExample(editor, '<% /* getStyles(["https://example.com/styles.css"]); */ %>');
          },

          smDocumentation() {
            window.open('https://videlais.github.io/snowman/2/', '_blank', 'noopener,noreferrer');
          },

          smCheckSyntax(editor) {
            const text = editor.getValue();
            const issues = findSyntaxIssues(text);

            if (issues.length === 0) {
              window.alert('Snowman syntax check: no obvious delimiter issues found.');
              return;
            }

            const lines = issues.slice(0, 8).join('\n- ');
            const summary = 'Snowman syntax check found ' + issues.length + ' issue(s):\n- ' + lines;
            window.alert(summary);
            console.warn(summary);
          },

          smLintJavaScript(editor) {
            showTemplateLint(editor);
          }
        },

        toolbar(editor, environment) {
          // Twine exposes the passage editor through the toolbar factory.
          if (!editor.getOption('lineNumbers')) {
            editor.setOption('lineNumbers', true);
          }
          const color = environment.foregroundColor;
          return [
            {
              type: 'button',
              command: 'smPreview',
              icon: colorIcon(ICON_PREVIEW, color),
              label: 'Preview'
            },
            {
              type: 'menu',
              icon: colorIcon(ICON_STYLES, color),
              label: 'Styles',
              items: [
                {
                  type: 'button',
                  command: 'smEmphasis',
                  label: 'Emphasis (*...*)'
                },
                {
                  type: 'button',
                  command: 'smStrong',
                  label: 'Strong (**...**)'
                },
                {
                  type: 'separator'
                },
                {
                  type: 'button',
                  command: 'smHeader1',
                  label: 'Header 1 (# )'
                },
                {
                  type: 'button',
                  command: 'smHeader2',
                  label: 'Header 2 (## )'
                },
                {
                  type: 'separator'
                },
                {
                  type: 'button',
                  command: 'smBulletList',
                  label: 'Bulleted list (- )'
                },
                {
                  type: 'button',
                  command: 'smNumberedList',
                  label: 'Numbered list (1. )'
                }
              ]
            },
            {
              type: 'menu',
              icon: colorIcon(ICON_HTML, color),
              label: 'HTML Shorthand',
              items: [
                {
                  type: 'button',
                  command: 'smEmptyLink',
                  label: 'Empty link (<a0>)'
                },
                {
                  type: 'button',
                  command: 'smHiddenDiv',
                  label: 'Hidden div (<div->)'
                },
                {
                  type: 'button',
                  command: 'smIdDiv',
                  label: 'Div with ID (<div#banner>)'
                },
                {
                  type: 'button',
                  command: 'smClassSpan',
                  label: 'Span with classes'
                }
              ]
            },
            {
              type: 'menu',
              icon: colorIcon(ICON_FUNCTION, color),
              label: 'Utility Functions',
              items: [
                {
                  type: 'button',
                  command: 'smEitherExample',
                  label: 'Random choice (either)'
                },
                {
                  type: 'button',
                  command: 'smHasVisitedExample',
                  label: 'Has visited (hasVisited)'
                },
                {
                  type: 'button',
                  command: 'smVisitedExample',
                  label: 'Visit count (visited)'
                },
                {
                  type: 'button',
                  command: 'smRenderToSelectorExample',
                  label: 'Render to selector (commented example)'
                },
                {
                  type: 'button',
                  command: 'smGetStylesExample',
                  label: 'Load styles (commented example)'
                }
              ]
            },
            {
              type: 'button',
              command: 'smCheckSyntax',
              icon: colorIcon(ICON_CHECK, color),
              iconOnly: true,
              label: 'Check Syntax'
            },
            {
              type: 'button',
              command: 'smLintJavaScript',
              icon: colorIcon(ICON_CHECK, color),
              label: 'Lint JavaScript'
            },
            {
              type: 'button',
              command: 'smDocumentation',
              icon: colorIcon(ICON_DOCS, color),
              label: 'Documentation'
            }
          ];
        },

        mode() {
          const jsKeywords = /^(?:if|else|for|while|do|switch|case|break|continue|return|const|let|var|function|class|new|this|true|false|null|undefined|try|catch|finally|throw|typeof|instanceof|in|of|await|async)\b/;

          return {
            startState() {
              return {
                inTemplate: false,
                inTwineLink: false,
                inBlockComment: false,
                inHtmlTag: false,
                inHtmlComment: false,
                inStyleElement: false,
                htmlQuote: null,
                htmlValue: false,
                htmlTagName: null,
                htmlClosingTag: false,
                htmlAttributeStyle: false,
                htmlStyleValue: false,
                cssComment: false,
                cssQuote: null,
                cssInDeclaration: false,
                cssInValue: false,
                cssAtRule: null,
                cssBlockStack: []
              };
            },

            token(stream, state) {
              if (state.inTemplate) {
                if (stream.match('%>')) {
                  state.inTemplate = false;
                  state.inBlockComment = false;
                  return 'keyword';
                }

                if (state.inBlockComment) {
                  const comment = stream.match(/^(?:(?!\*\/|%>).)*(?:\*\/)?/);
                  if (comment[0].endsWith('*/')) {
                    state.inBlockComment = false;
                  }
                  return 'comment';
                }

                if (stream.match(/^\/\/(?:(?!%>).)*/)) {
                  return 'comment';
                }

                if (stream.match('/*')) {
                  state.inBlockComment = true;
                  return 'comment';
                }

                if (stream.match(/^"(?:(?!%>)[^"\\]|\\(?!%>).)*"/)) {
                  return 'string';
                }

                if (stream.match(/^'(?:(?!%>)[^'\\]|\\(?!%>).)*'/)) {
                  return 'string';
                }

                if (stream.match(/^`(?:(?!%>)[^`\\]|\\(?!%>).)*`/)) {
                  return 'string';
                }

                if (stream.match(jsKeywords)) {
                  return 'keyword';
                }

                if (stream.match(/^-?\d+(?:\.\d+)?/)) {
                  return 'number';
                }

                if (stream.match(/^[A-Za-z_$][\w$]*/)) {
                  return 'variable';
                }

                stream.next();
                return null;
              }

              if (state.inHtmlComment) {
                if (stream.match(/^(?:(?!-->).)*-->/)) {
                  state.inHtmlComment = false;
                } else {
                  stream.match(/^.+/);
                }
                return 'comment';
              }

              if (stream.match('<%=') || stream.match('<%-') || stream.match('<%')) {
                state.inTemplate = true;
                if (state.inHtmlTag && !state.htmlQuote) state.htmlValue = false;
                return 'keyword';
              }

              if (state.inStyleElement) {
                if (stream.match(/^<\/style\b/i)) {
                  state.inStyleElement = false;
                  state.inHtmlTag = true;
                  state.htmlTagName = 'style';
                  state.htmlClosingTag = true;
                  state.cssComment = false;
                  state.cssQuote = null;
                  state.cssInDeclaration = false;
                  state.cssInValue = false;
                  state.cssAtRule = null;
                  state.cssBlockStack = [];
                  return 'tag';
                }

                return colorizeCss(stream, state);
              }

              if (state.inTwineLink) {
                if (stream.match(']]')) {
                  state.inTwineLink = false;
                  return 'link';
                }

                stream.next();
                stream.eatWhile(ch => ch !== ']' && ch !== '<');
                return 'link';
              }

              // Use the HTML token classes already styled by Twine's CodeMirror theme.
              if (state.inHtmlTag) {
                if (state.htmlQuote) {
                  if (state.htmlStyleValue) {
                    return colorizeCss(stream, state, state.htmlQuote);
                  }

                  if (stream.match(state.htmlQuote)) {
                    state.htmlQuote = null;
                  } else {
                    stream.next();
                    stream.eatWhile(ch => ch !== state.htmlQuote && ch !== '<');
                  }
                  return 'string';
                }

                if (stream.match(/^\s+/)) return null;

                if (stream.match('/>') || stream.match('>')) {
                  if (state.htmlTagName === 'style') {
                    state.inStyleElement = !state.htmlClosingTag;
                    state.cssInDeclaration = false;
                    state.cssInValue = false;
                    state.cssAtRule = null;
                    state.cssBlockStack = [];
                  }
                  state.inHtmlTag = false;
                  state.htmlValue = false;
                  state.htmlTagName = null;
                  state.htmlClosingTag = false;
                  return 'tag';
                }

                if (stream.match('=')) {
                  state.htmlValue = true;
                  state.htmlStyleValue = state.htmlAttributeStyle;
                  if (state.htmlStyleValue) {
                    state.cssInDeclaration = true;
                    state.cssInValue = false;
                    state.cssAtRule = null;
                    state.cssBlockStack = [];
                  }
                  state.htmlAttributeStyle = false;
                  return null;
                }

                const quote = stream.match(/^["']/);
                if (quote) {
                  state.htmlQuote = quote[0];
                  state.htmlValue = false;
                  state.htmlStyleValue = state.htmlStyleValue || state.htmlAttributeStyle;
                  if (state.htmlStyleValue) {
                    state.cssInDeclaration = true;
                    state.cssInValue = false;
                    state.cssAtRule = null;
                    state.cssBlockStack = [];
                  }
                  state.htmlAttributeStyle = false;
                  return 'string';
                }

                if (state.htmlValue) {
                  if (state.htmlStyleValue) {
                    return colorizeCss(stream, state, null, true);
                  }

                  if (stream.match(/^(?:(?!\/>)[^\s<>])+/)) {
                    state.htmlValue = false;
                    return 'string';
                  }
                } else {
                  const attribute = stream.match(/^[^\s=<>/"']+/);
                  if (attribute) {
                    state.htmlAttributeStyle = attribute[0].toLowerCase() === 'style';
                    return 'attribute';
                  }
                }

                stream.next();
                return null;
              }

              if (stream.match('<!--')) {
                state.inHtmlComment = true;
                return 'comment';
              }

              const tag = stream.match(/^<\/?([A-Za-z][\w:-]*)/);
              if (tag) {
                state.inHtmlTag = true;
                state.htmlTagName = tag[1].toLowerCase();
                state.htmlClosingTag = tag[0].startsWith('</');
                return 'tag';
              }

              if (stream.match('[[')) {
                state.inTwineLink = true;
                return 'link';
              }

              stream.next();
              return null;
            }
          };
        }
      }
    }
  }
};
