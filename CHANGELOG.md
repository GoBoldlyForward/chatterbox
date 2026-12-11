# Changelog

## 0.1.0 (unreleased)

### Added
- Mic button inside a textarea or Trix editor, mounted with `data-chatterbox` or `new Chatterbox()`.
- Countdown before listening, level bars, timer, `maxSeconds` cap, one mic at a time per page.
- Writes at the cursor (or the end, or replaces), in its own paragraph unless the cursor is mid-sentence.
- Note under the field with Undo and "Show my exact words".
- Built-in clean-up: filler words, sentence capitals, numbered lists from counted points.
- Optional `tidy(text)` hook for a server-side formatting pass.
- Engines: `browser` (Web Speech API), `demo` (scripted), and `Chatterbox.registerEngine()` for any service.
- Optional settings menu for end users (countdown, exact words, live preview, language), saved in `localStorage`.
- Look, size, position, accent and idle animation options.
