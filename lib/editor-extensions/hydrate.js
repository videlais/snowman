// Twine 2.4+ editor extensions for Snowman.
// This file is embedded as the story format `hydrate` property.

const ICON_STYLES = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M2 3h12v2H9v8H7V5H2z"/></svg>';
const ICON_CHECK = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M6.2 11.3 3.4 8.5l1.1-1.1 1.7 1.7 5.3-5.3 1.1 1.1z"/></svg>';
const ICON_HTML = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M5.5 3 0.5 8l5 5 1.4-1.4L3.3 8l3.6-3.6zm5 0L9.1 4.4 12.7 8l-3.6 3.6 1.4 1.4 5-5z"/></svg>';
const ICON_FUNCTION = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M10 1c-2 0-3.2 1.3-3.6 3.5L6.2 6H4v2h1.8l-.9 4.2c-.2 1.2-.6 1.8-1.5 1.8H3v2h.6c2 0 3-1.2 3.4-3.3L8 8h2V6H8.4l.2-1c.2-1.3.7-2 1.7-2h1V1zm1 8 1.4 2-1.5 2h2l.6-1 .6 1h2l-1.6-2 1.4-2h-2l-.4.8-.5-.8z"/></svg>';
const ICON_DOCS = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="currentColor" d="M2 2h5c1 0 1.7.4 2 1 .3-.6 1-1 2-1h3v11h-3c-1 0-1.7.3-2 1-.3-.7-1-1-2-1H2zm1.5 1.5v8H7c.5 0 .9.1 1.2.3V4.5c-.2-.7-.6-1-1.2-1zm6.4 1v7.3c.3-.2.7-.3 1.1-.3h1.5v-8H11c-.6 0-1 .3-1.1 1z"/></svg>';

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

this.editorExtensions = {
  twine: {
    '^2.4.0-alpha1': {
      codeMirror: {
        commands: {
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
                htmlQuote: null,
                htmlValue: false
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
                  state.inHtmlTag = false;
                  state.htmlValue = false;
                  return 'tag';
                }

                if (stream.match('=')) {
                  state.htmlValue = true;
                  return null;
                }

                const quote = stream.match(/^["']/);
                if (quote) {
                  state.htmlQuote = quote[0];
                  state.htmlValue = false;
                  return 'string';
                }

                if (state.htmlValue) {
                  if (stream.match(/^(?:(?!\/>)[^\s<>])+/)) {
                    state.htmlValue = false;
                    return 'string';
                  }
                } else if (stream.match(/^[^\s=<>/"']+/)) {
                  return 'attribute';
                }

                stream.next();
                return null;
              }

              if (stream.match('<!--')) {
                state.inHtmlComment = true;
                return 'comment';
              }

              if (stream.match(/^<\/?[A-Za-z][\w:-]*/)) {
                state.inHtmlTag = true;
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
