# chatterbox

A speak-to-text button that lives inside any text field. Tap the mic, wait for the countdown, talk. Your words land where the cursor is, tidied up, with Undo one tap away. Bring any speech engine, or use the one built into the browser.

## Demo

[goboldlyforward.github.io/chatterbox](https://goboldlyforward.github.io/chatterbox/): the playground lets you change every setting and copy the code.

## What it does

- Puts a mic button inside a `<textarea>` or Trix `<trix-editor>`, as far in from the edge as the field's own text.
- A 3, 2, 1 countdown before listening. The engine already hears during it, so someone who starts early loses nothing.
- Level bars that move with the voice, a timer, and an automatic stop at `maxSeconds`.
- Writes at the cursor (or the end of a field nobody clicked), in its own paragraph unless the cursor sits mid-sentence. A `maxlength` textarea takes what fits.
- A note under the field: **Undo** and **Show my exact words**.
- Built-in clean-up: drops um and uh, capitalizes sentences, and turns "first, second, third" into a numbered list. Trix gets a real `<ol>`.
- Only one mic records at a time per page.
- An optional settings menu beside the mic, so the person using it picks their own countdown, exact words, live preview and language.

No framework, no build step. The UI needs no backend; your speech engine may.

## Install

```bash
npm install @goboldlyforward/chatterbox
```

```html
<link rel="stylesheet" href="path/to/chatterbox.css">
<script src="path/to/chatterbox.js"></script>

<textarea name="story" data-chatterbox data-label="Say it out loud"></textarea>
```

Or from JavaScript:

```js
const box = new Chatterbox('#story', { engine: 'browser', countdown: 3, menu: true });
box.setOptions({ look: 'icon' });
box.start();
box.stop();
box.destroy();
```

## Options

| Option | Default | |
|---|---|---|
| `engine` | `'auto'` | `'browser'`, `'demo'`, a registered name, or an engine object. `'auto'` uses the browser's engine and leaves the field alone where there is none. |
| `label` | `'Speak to Text'` | Button text. |
| `look` | `'pill'` | `'pill'` or `'icon'`. |
| `size` | `'md'` | `'sm'`, `'md'`, `'lg'`. |
| `position` | `'inside-left'` | `'inside-left'`, `'inside-right'`, `'below'`. |
| `accent` | `null` | Any CSS color, or set `--chatterbox-accent`. |
| `attract` | `'both'` | Idle animation: `'glow'`, `'rings'`, `'both'`, `'none'`. |
| `countdown` | `3` | Seconds; `0` turns it off. |
| `countdownStep` | `800` | Milliseconds per number. |
| `maxSeconds` | `180` | Stops on its own after this long. |
| `meter` | `true` | Level bars while listening. |
| `livePreview` | `false` | Words appear under the field as they're heard. |
| `insert` | `'cursor'` | `'cursor'`, `'end'`, `'replace'`. |
| `output` | `'cleaned'` | `'cleaned'` or `'exact'`. |
| `fillers` | `true` | Drop um, uh and words said twice. |
| `lists` | `true` | Counted points become a numbered list. |
| `note` | `true` | Undo and Show my exact words under the field. |
| `autoGrow` | `true` | A textarea grows to fit, up to 60% of the window. |
| `tidy` | `null` | `async (text) => text`: your own formatting pass. Falls back to the built-in clean-up after `tidyTimeout` (6000 ms). |
| `menu` | `false` | Settings menu for the person using it, saved under `storageKey` in `localStorage`. |
| `lang`, `languages` | page language | Recognition language and the menu's list. |
| `strings` | `{}` | Override any wording; keys in `Chatterbox.strings`. |
| `onResult`, `onStateChange`, `onError` | `null` | Callbacks. The field also fires `chatterbox:result`, `chatterbox:state`, `chatterbox:error`. |

Every option also has a `data-` form: `data-max-seconds="60"`, `data-look="icon"`.

## Engines

Chatterbox is the button, the countdown, the meter and the writing. An engine turns sound into words.

- **browser**: the Web Speech API in Chrome, Edge and Safari. No key and no server. Chrome and Edge send the audio to Google, Safari to Apple. It returns few punctuation marks, so lists and paragraphs come out better from a dedicated service.
- **demo**: plays back a script, for demos and tests. `demoScript` replaces the text.

Write your own with four functions. `start` runs as soon as the mic opens, before the countdown, so connect there and buffer what you hear:

```js
Chatterbox.registerEngine('my-service', (options) => ({
  needsStream: true, // Chatterbox opens the mic and passes the MediaStream

  async start({ stream, audioContext, lang, onPartial, onError }) {
    // get a single-use token from YOUR server, open a socket, send audio
  },

  async stop() {
    return { raw: 'what they said', cleaned: 'optional cleaned version' };
  },

  cancel() {},
}));
```

Never put a service's API key in the browser. Have your server mint a short-lived token and hand it to `start`.

## Tests

```bash
npm test
```

## License

MIT
