---
name: translated-message-annotations
description: Create complete localized sentences with safe emphasis, bidi isolation, and named links in Paint.
license: MIT
metadata:
  author: Paint maintainers
  version: "1.0"
---

# Localized rich text and annotations

Use this skill when a Paint translation needs semantic emphasis,
bidirectional isolation, or a named link.

## Contract

- Keep each locale's complete sentence in one message object's `text`.
- For new inline formatting, mark the object `format: 'rich-text'` and use the
  small supported grammar: `strong`, `em`, `bdi`, and named `link:<id>` tags.
- Existing `annotations` metadata remains supported for current callers; do not
  add a second translation key for a phrase's emphasized segment.
- Preserve `t(key)` as a plain-text API for labels, attributes, and status text.
- Rich Text uses the existing `{name}` placeholder syntax. Wrap a value in
  `<bdi>` only when that locale needs directional isolation.
- Use only the shared parser in `js/i18n/richText.js`; do not add arbitrary
  tags, attributes, URL values, or handlers to translations.
- Application code owns and validates named-link destinations.
- Escape literal `<`, `>`, and `&` as `&lt;`, `&gt;`, and `&amp;`.
- Render through DOM text nodes. Never send translated strings to `innerHTML`.

## Workflow

1. Read the English and every ready locale entry for the message.
2. Keep the sentence natural and complete in each locale, including the tags
   needed for emphasis, isolation, and link placement.
3. Keep placeholders and named link IDs consistent across ready locales.
4. Run `npm run check:i18n` and the focused `i18n.test.js` tests.
5. Update the owning UI pattern documentation when the message contract changes.
