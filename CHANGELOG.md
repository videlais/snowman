# Changelog

Notable changes to Snowman 2.X are documented here. This changelog follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The entries below
start with version 2.1.1 and do not cover the full history of earlier releases.

## [Unreleased]

### Added

- Expanded 2.X documentation, examples, and Twine Cookbook tests.
- Passage-editor syntax coloring for HTML tags, attributes, values, and comments,
  including multiline tags and embedded Snowman template expressions.
- CSS syntax coloring for `<style>` elements and inline `style` attributes.
- An experimental in-editor Markdown preview with opt-in isolated template execution.
- An experimental passage-editor JavaScript lint command for template blocks.

### Changed

- Updated vulnerable Jest development dependencies using scoped overrides.

### Fixed

- Parse passage links containing template expressions, including the example
  reported in [#1178](https://github.com/videlais/snowman/issues/1178).
- Preserve the previous story state and history when restoring invalid save
  data fails.

## [2.1.5] - 2026-08-25

### Changed

- Updated the documentation to reflect that `window.marked` is not available
  and describe how to use passage methods instead.

### Fixed

- Render Markdown in passages that also contain Underscore template code.

## [2.1.4] - 2026-08-05

### Changed

- Updated dependencies.

### Fixed

- Parse passage links whose names contain dashes
  ([#1167](https://github.com/videlais/snowman/issues/1167)).

## [2.1.3] - 2026-07-11

### Changed

- Set the minimum Node.js version to 20 and updated dependencies and workflows.

### Fixed

- Corrected the label and destination for `[[destination<-label]]` links
  ([#1158](https://github.com/videlais/snowman/issues/1158)).
- Preserve HTML boolean attributes when processing tag shorthand.

## [2.1.2] - 2025-11-16

### Added

- Added Twine Cookbook regression tests.

### Changed

- Switched passage Markdown processing from markdown-it to marked.

### Fixed

- Prevented bundled JavaScript from being escaped during story-format generation
  ([#1112](https://github.com/videlais/snowman/issues/1112)).
- Corrected the displayed label for `[[label|destination]]` links.
- Adjusted passage rendering to avoid double-escaping in cases including
  `renderToSelector()`.

## [2.1.1] - 2025-11-07

### Fixed

- Improved Story JavaScript processing, including handling `</script>` in
  script strings and comments
  ([#526](https://github.com/videlais/snowman/issues/526)).
- Improved HTML shorthand parsing for attributes and custom elements
  ([#834](https://github.com/videlais/snowman/issues/834)).
- Fixed a Markdown rendering regression.

[Unreleased]: https://github.com/videlais/snowman/compare/v2.1.5...2.X
[2.1.5]: https://github.com/videlais/snowman/compare/v2.1.4...v2.1.5
[2.1.4]: https://github.com/videlais/snowman/compare/v2.1.3...v2.1.4
[2.1.3]: https://github.com/videlais/snowman/compare/v2.1.2...v2.1.3
[2.1.2]: https://github.com/videlais/snowman/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/videlais/snowman/releases/tag/v2.1.1
