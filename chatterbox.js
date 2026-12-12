/*! chatterbox.js v0.1.0 | MIT | Go Boldly Forward | https://github.com/GoBoldlyForward/chatterbox */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Chatterbox = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULTS = {
    engine:        'auto',          // 'auto' | 'browser' | 'demo' | a registered name | an engine object
    label:         'Speak to Text',
    look:          'pill',          // 'pill' | 'icon'
    position:      'inside-left',   // 'inside-left' | 'inside-right' | 'below'
    size:          'md',            // 'sm' | 'md' | 'lg'
    accent:        null,            // any CSS color
    attract:       'both',          // idle animation: 'glow' | 'rings' | 'both' | 'none'
    countdown:     3,               // seconds before listening; 0 turns it off
    countdownStep: 800,             // ms per countdown number
    maxSeconds:    180,
    meter:         true,            // level bars while listening
    insert:        'cursor',        // 'cursor' | 'end' | 'replace'
    output:        'cleaned',       // 'cleaned' | 'exact'
    fillers:       true,            // drop um, uh and repeated words
    lists:         true,            // "first, second, third" becomes a numbered list
    note:          true,            // the line under the field with Undo and "Show my exact words"
    autoGrow:      true,            // a textarea grows to fit what was said, up to 60% of the window
    livePreview:   false,           // show words in the note while the person talks
    lang:          null,            // defaults to the page's lang, then the browser's
    languages:     null,            // [['en-US', 'English'], ...] for the settings menu
    menu:          false,           // a settings menu beside the mic for the person using it
    storageKey:    'chatterbox:prefs',
    tidy:          null,            // async (text) => formatted text, e.g. a call to your own AI endpoint
    tidyTimeout:   6000,
    stopTimeout:   8000,
    strings:       {},
    onResult:      null,
    onStateChange: null,
    onError:       null
  };

  var STRINGS = {
    starting:      'Starting',
    countdown:     'Get ready',
    thinking:      'Writing it down',
    finish:        'Tap to finish',
    start:         'Start recording',
    stop:          'Stop recording',
    cancel:        'Cancel',
    added:         'Added what you said.',
    exact:         'These are your exact words.',
    showExact:     'Show my exact words',
    showCleaned:   'Show the cleaned-up version',
    undo:          'Undo',
    clipped:       'This box holds {max} characters, so the end was left out.',
    nothing:       'We did not catch anything. Try again a little closer to the mic.',
    blocked:       'Microphone access is blocked. Allow it in your browser, then try again.',
    noMic:         'No microphone was found on this device.',
    micFailed:     'The microphone could not be started.',
    network:       'The speech service could not be reached. Check your connection and try again.',
    failed:        'Something went wrong while listening. Please try again.',
    settings:      'Speech settings',
    menuCountdown: 'Countdown',
    menuOff:       'Off',
    menuSeconds:   '{n} sec',
    menuExact:     'Use my exact words',
    menuExactHint: 'Skip the clean-up',
    menuLive:      'Show words as I talk',
    menuLang:      'Language'
  };

  var LANGUAGES = [
    ['en-US', 'English'], ['es-US', 'Español'], ['fr-FR', 'Français'],
    ['pt-BR', 'Português'], ['de-DE', 'Deutsch']
  ];

  var PREF_KEYS = ['countdown', 'output', 'livePreview', 'lang'];

  var ICONS = {
    mic:   '<svg class="chatterbox-icon-mic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/><path d="M8.5 21h7"/></svg>',
    stop:  '<svg class="chatterbox-icon-stop" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor"/></svg>',
    tune:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>'
  };

  // ── Text ─────────────────────────────────────────────────────────────

  var COUNTING = {
    one: 1, first: 1, firstly: 1, two: 2, second: 2, secondly: 2, three: 3, third: 3, thirdly: 3,
    four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7,
    eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10, tenth: 10
  };
  // A sentence that opens by counting: "First,", "Two,", "Idea number one,", "And fourth,", "3.".
  var COUNTED_POINT = new RegExp(
    '(^|[.!?:]["”]?\\s+)(?:and\\s+then\\s+|and\\s+|then\\s+)?(?:(?:[a-z]+\\s+)?number\\s+)?(' +
    Object.keys(COUNTING).join('|') + '|\\d{1,2})(?:\\s+of\\s+all)?[,:.]\\s+(?=\\S)',
    'gi'
  );

  // Points counted off in order, starting with one and two, become a numbered list between paragraphs.
  function layoutText(text) {
    var marks = [];
    var match;
    COUNTED_POINT.lastIndex = 0;
    while ((match = COUNTED_POINT.exec(text))) {
      marks.push({
        number: COUNTING[match[2].toLowerCase()] || Number(match[2]),
        start:  match.index + match[1].length,
        end:    match.index + match[0].length
      });
    }
    var first = -1;
    for (var i = 0; i < marks.length - 1; i++) {
      if (marks[i].number === 1 && marks[i + 1].number === 2) { first = i; break; }
    }
    if (first < 0) return text.trim();

    var last = first + 1;
    while (marks[last + 1] && marks[last + 1].number === marks[last].number + 1) last += 1;

    var listEnd = sentenceEnd(text, marks[last].end);
    var run = marks.slice(first, last + 1);
    var items = run.map(function (mark, index) {
      var point = text.slice(mark.end, run[index + 1] ? run[index + 1].start : listEnd).trim();
      return mark.number + '. ' + point.charAt(0).toUpperCase() + point.slice(1);
    });

    var before = text.slice(0, marks[first].start).trim();
    return [before, items.join('\n'), layoutText(text.slice(listEnd).trim())].filter(Boolean).join('\n\n');
  }

  function sentenceEnd(text, from) {
    var rest = text.slice(from);
    var re = /[.!?]["”]?(?=\s|$)/g;
    var match;
    while ((match = re.exec(rest))) {
      if (!/\b(St|Dr|Mr|Mrs|Ms|Jr|Sr|vs)$/.test(rest.slice(0, match.index))) return from + match.index + match[0].length;
    }
    return text.length;
  }

  // Speech models sometimes wrap a whole passage in quotation marks; quotes inside a story are kept.
  function unquote(text) {
    var trimmed = String(text || '').trim();
    var marks = trimmed.match(/["“”]/g) || [];
    var opens = /^["“]/.test(trimmed);
    var closes = /["”]$/.test(trimmed);
    if (marks.length === 2 && opens && closes) return trimmed.slice(1, -1).trim();
    if (marks.length === 1 && (opens || closes)) return (opens ? trimmed.slice(1) : trimmed.slice(0, -1)).trim();
    return trimmed;
  }

  function removeFillers(text) {
    return text
      .replace(/(^|[\s,.!?])(?:u+m+|u+h+|e+r+m+|h+m+)(?:[,.]|(?=\s|$))/gi, '$1')
      .replace(/,\s*you know,/gi, ',')
      .replace(/\b(\w+)(\s+\1\b)+/gi, '$1')
      .replace(/\s+([,.!?])/g, '$1')
      .replace(/,\s*,/g, ',')
      .replace(/^[\s,]+/, '')
      .replace(/([.!?]\s+),\s*/g, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // Capital at the start of each sentence and a closing period, for engines that return bare words.
  function finishSentences(text) {
    var out = text.trim().replace(/(^|[.!?]\s+)([a-z])/g, function (_, lead, letter) { return lead + letter.toUpperCase(); });
    if (out && !/[.!?]["”]?$/.test(out)) out += '.';
    return out;
  }

  function cleanText(text, options) {
    var out = unquote(text);
    if (options.fillers) out = removeFillers(out);
    out = finishSentences(out);
    return options.lists ? layoutText(out) : out;
  }

  // Trix's own convention: paragraphs share one block with a blank line between, numbered lines become a list.
  function editorHtml(text) {
    var blocks = [];
    text.split(/\n+/).map(function (line) { return line.trim(); }).filter(Boolean).forEach(function (line) {
      var item = line.match(/^\d{1,2}\.\s+(.*)$/);
      var last = blocks[blocks.length - 1];
      if (item && last && last.items) last.items.push(item[1]);
      else if (item) blocks.push({ items: [item[1]] });
      else if (last && last.paragraphs) last.paragraphs.push(line);
      else blocks.push({ paragraphs: [line], afterList: Boolean(last) });
    });
    return blocks.map(function (block) {
      if (block.items) return '<ol>' + block.items.map(function (item) { return '<li>' + escapeHtml(item) + '</li>'; }).join('') + '</ol>';
      return '<div>' + (block.afterList ? '<br>' : '') + block.paragraphs.map(escapeHtml).join('<br><br>') + '</div>';
    }).join('');
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  // ── Helpers ──────────────────────────────────────────────────────────

  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var source = arguments[i];
      if (!source) continue;
      for (var key in source) if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) target[key] = source[key];
    }
    return target;
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function withTimeout(promise, ms, code) {
    return Promise.race([
      Promise.resolve(promise),
      wait(ms).then(function () { throw codedError(code || 'failed'); })
    ]);
  }

  function codedError(code) {
    var error = new Error(code);
    error.code = code;
    return error;
  }

  function micCode(error) {
    if (error && error.code) return error.code;
    if (error && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) return 'blocked';
    if (error && error.name === 'NotFoundError') return 'noMic';
    return 'micFailed';
  }

  function format(template, values) {
    return String(template).replace(/\{(\w+)\}/g, function (_, key) { return values[key]; });
  }

  function dataOptions(element) {
    var found = {};
    Object.keys(DEFAULTS).forEach(function (key) {
      var raw = element.dataset[key];
      if (raw === undefined || typeof DEFAULTS[key] === 'function') return;
      if (raw === 'true' || raw === '') found[key] = key === 'engine' || key === 'label' ? raw : true;
      else if (raw === 'false') found[key] = false;
      else if (/^-?\d+(\.\d+)?$/.test(raw) && typeof DEFAULTS[key] === 'number') found[key] = Number(raw);
      else found[key] = raw;
    });
    if (element.dataset.chatterbox && element.dataset.chatterbox !== 'true') found.engine = element.dataset.chatterbox;
    return found;
  }

  function readPrefs(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (_) { return {}; }
  }

  function writePrefs(key, prefs) {
    try { localStorage.setItem(key, JSON.stringify(prefs)); } catch (_) { /* private mode */ }
  }

  // ── Engines ──────────────────────────────────────────────────────────

  var engines = {};

  function registerEngine(name, factory) {
    engines[name] = factory;
    return factory;
  }

  function resolveEngine(spec) {
    if (spec === 'auto') spec = engines.browser && engines.browser.supported() ? 'browser' : null;
    if (!spec) return null;
    if (typeof spec === 'function') return spec;
    if (typeof spec === 'object') return function () { return spec; };
    var factory = engines[spec];
    if (!factory) return null;
    if (factory.supported && !factory.supported()) return null;
    return factory;
  }

  // The browser's own speech recognition (Chrome and Edge send the audio to Google, Safari to Apple).
  var browserEngine = registerEngine('browser', function () {
    var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var recognition = null;
    var committed = [];
    var session = [];
    var interim = '';
    var stopping = false;
    var cancelled = false;
    var whenStopped = null;

    function text() {
      return committed.concat(session, interim ? [interim] : []).join(' ').replace(/\s+/g, ' ').trim();
    }

    return {
      needsStream: false,
      start: function (ctx) {
        return new Promise(function (resolve, reject) {
          var started = false;
          recognition = new Recognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = ctx.lang;

          recognition.onstart = function () {
            if (!started) { started = true; resolve(); }
          };
          recognition.onresult = function (event) {
            session = [];
            interim = '';
            for (var i = 0; i < event.results.length; i++) {
              var piece = event.results[i][0].transcript.trim();
              if (event.results[i].isFinal) session.push(piece);
              else interim += (interim ? ' ' : '') + piece;
            }
            ctx.onPartial(text());
          };
          recognition.onerror = function (event) {
            if (event.error === 'no-speech' || event.error === 'aborted') return;
            var code = /not-allowed|service-not-allowed/.test(event.error) ? 'blocked'
              : event.error === 'audio-capture' ? 'noMic'
              : event.error === 'network' ? 'network' : 'failed';
            if (!started) { started = true; reject(codedError(code)); } else ctx.onError(code);
          };
          // Recognition ends on its own after a pause; it restarts until the person taps stop.
          recognition.onend = function () {
            committed = committed.concat(session);
            session = [];
            if (stopping || cancelled) {
              var last = interim;
              interim = '';
              if (whenStopped) whenStopped(committed.concat(last ? [last] : []).join(' ').trim());
              return;
            }
            interim = '';
            try { recognition.start(); } catch (_) { /* already restarting */ }
          };
          recognition.start();
        });
      },
      stop: function () {
        stopping = true;
        return new Promise(function (resolve) {
          whenStopped = resolve;
          recognition.stop();
        });
      },
      cancel: function () {
        cancelled = true;
        if (recognition) recognition.abort();
      }
    };
  });
  browserEngine.supported = function () {
    return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  };
  browserEngine.usesLang = true;

  var DEMO_SCRIPT = 'Um, so this week was a big one for us. Mom\'s surgery went well and she is home now, resting. ' +
    'There are three ways you can help. First, meals on Wednesday nights. Second, rides to physical therapy in the mornings. ' +
    'And third, just keep the texts coming, they really really lift her up. Thank you, uh, all of you, for showing up.';

  // Plays back a script instead of listening, for demos and tests. options.demoScript replaces the text.
  registerEngine('demo', function (options) {
    var words = String(options.demoScript || DEMO_SCRIPT).split(/\s+/);
    var shown = 0;
    var ticker = null;
    return {
      needsStream: false,
      start: function (ctx) {
        ticker = setInterval(function () {
          if (shown >= words.length) return clearInterval(ticker);
          shown += 1;
          ctx.onPartial(words.slice(0, shown).join(' '));
        }, 260);
        return wait(250);
      },
      stop: function () {
        clearInterval(ticker);
        return wait(700).then(function () { return words.join(' '); });
      },
      cancel: function () {
        clearInterval(ticker);
      }
    };
  });

  // ── The plugin ───────────────────────────────────────────────────────

  var instances = new Set();
  var busy = null;

  function Chatterbox(target, options) {
    if (!(this instanceof Chatterbox)) return new Chatterbox(target, options);
    target = typeof target === 'string' ? document.querySelector(target) : target;
    if (!target) throw new Error('Chatterbox: target not found');
    if (target.chatterbox) {
      target.chatterbox.setOptions(options || {});
      return target.chatterbox;
    }

    this.target = target;
    this.state = 'idle';
    this.options = assign({}, DEFAULTS, dataOptions(target), options);
    target.chatterbox = this;
    this._mount();
  }

  var proto = Chatterbox.prototype;

  proto.setOptions = function (options) {
    var added = this._added;
    this._unmount();
    assign(this.options, options);
    this._mount();
    this._added = null;
    if (added && this.mounted) this._note(added);
    return this;
  };

  proto.start = function () {
    if (this.mounted && (this.state === 'idle' || this.state === 'done')) this._toggle();
  };

  proto.stop = function () {
    if (this.state === 'listening') this._stop();
    else if (this.state === 'countdown' || this.state === 'starting') this._cancel();
  };

  proto.destroy = function () {
    this._unmount();
    delete this.target.chatterbox;
  };

  // Options with the person's saved menu choices laid over them.
  proto._effective = function () {
    var o = assign({}, this.options);
    if (o.menu) {
      var prefs = readPrefs(o.storageKey);
      PREF_KEYS.forEach(function (key) { if (prefs[key] !== undefined) o[key] = prefs[key]; });
    }
    if (!o.lang) o.lang = document.documentElement.lang || navigator.language || 'en-US';
    o.strings = assign({}, STRINGS, this.options.strings);
    return o;
  };

  proto._mount = function () {
    var self = this;
    var target = this.target;
    this.mounted = false;
    this._factory = resolveEngine(this.options.engine);
    this.supported = Boolean(this._factory);
    if (!this.supported) return;

    this.rich = target.localName === 'trix-editor';
    if (this.rich && !target.editor) {
      this._waiting = function () { self._waiting = null; self._mount(); };
      target.addEventListener('trix-initialize', this._waiting, { once: true });
      return;
    }

    var o = this._o = this._effective();

    // A rich text editor rebuilds itself if moved, so its parent becomes the field instead.
    if (this.rich) {
      this.field = target.parentElement;
      this._ownField = false;
    } else {
      this.field = document.createElement('div');
      target.parentNode.insertBefore(this.field, target);
      this.field.appendChild(target);
      this._ownField = true;
    }
    this.field.classList.add('chatterbox-field', 'chatterbox-field--' + o.position);
    target.classList.add('chatterbox-target');

    this.control = document.createElement('div');
    this.control.className = 'chatterbox';
    this.control.dataset.look = o.look;
    this.field.dataset.chatterboxSize = o.size;
    this.control.dataset.attract = o.attract;
    this.control.style.setProperty('--chatterbox-tick', o.countdownStep + 'ms');
    if (o.accent) this.field.style.setProperty('--chatterbox-accent', o.accent);
    this.control.innerHTML =
      '<button class="chatterbox-mic" type="button">' +
        '<span class="chatterbox-glyph">' + ICONS.mic + '<span class="chatterbox-count" aria-hidden="true"></span>' + ICONS.stop + '</span>' +
        '<span class="chatterbox-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
        '<span class="chatterbox-status" role="status" aria-live="polite"></span>' +
      '</button>';
    if (o.look === 'icon') this.control.querySelector('.chatterbox-mic').title = o.label;

    this.mic = this.control.querySelector('.chatterbox-mic');
    this.countEl = this.control.querySelector('.chatterbox-count');
    this.statusEl = this.control.querySelector('.chatterbox-status');
    this.bars = Array.prototype.slice.call(this.control.querySelectorAll('.chatterbox-bars i'));

    this.noteEl = document.createElement('p');
    this.noteEl.className = 'chatterbox-note';
    this.noteEl.hidden = true;

    var anchor = this.rich ? target : this.field;
    anchor.after(this.noteEl);
    if (o.position === 'below') target.after(this.control);
    else this.field.appendChild(this.control);

    if (o.menu) this._buildMenu();

    this._listeners = [];
    this._on(this.mic, 'click', function () { self._toggle(); });
    this._on(this.control, 'keydown', function (event) {
      if (event.key === 'Escape' && (self.state === 'countdown' || self.state === 'listening')) self.stop();
    });
    this._on(target, 'focusin', function () { self._used = true; });
    // Once the person edits the field, the positions of the added text no longer hold.
    this._on(target, 'beforeinput', function () { self._forget(); });

    if (o.position !== 'below') {
      this._resizes = new ResizeObserver(function () { self._align(); });
      this._resizes.observe(this.field);
      this._resizes.observe(target);
      this._align();
    }

    this._sync = function () { self._syncButton(); };
    instances.add(this);
    this.mounted = true;
    this._setState('idle');
  };

  proto._unmount = function () {
    if (this._waiting) {
      this.target.removeEventListener('trix-initialize', this._waiting);
      this._waiting = null;
    }
    if (!this.mounted) return;
    if (this._take && !this._take.finished) this._fail(this._take, null);
    this._closeMenu();
    (this._listeners || []).forEach(function (each) { each[0].removeEventListener(each[1], each[2]); });
    if (this._resizes) this._resizes.disconnect();
    this._resizes = null;

    instances.delete(this);
    if (busy === this) busy = null;
    instances.forEach(function (each) { each._syncButton(); });

    this.control.remove();
    this.noteEl.remove();
    this.target.classList.remove('chatterbox-target');
    this.field.classList.remove('chatterbox-field', 'chatterbox-field--' + this._o.position);
    this.field.style.removeProperty('--chatterbox-accent');
    this.field.style.removeProperty('--chatterbox-inset');
    delete this.field.dataset.chatterbox;
    delete this.field.dataset.chatterboxSize;
    if (this._ownField) {
      this.field.parentNode.insertBefore(this.target, this.field);
      this.field.remove();
    }
    this.mounted = false;
  };

  proto._on = function (element, type, handler) {
    element.addEventListener(type, handler);
    this._listeners.push([element, type, handler]);
  };

  // The button sits as far inside the field's edge as the field's own text does.
  proto._align = function () {
    var outer = this.field.getBoundingClientRect();
    var inner = this.target.getBoundingClientRect();
    var style = getComputedStyle(this.target);
    var inset = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);

    this.field.style.setProperty('--chatterbox-inset', inset + 'px');
    this.control.style.bottom = (outer.bottom - inner.bottom + inset) + 'px';
    if (this._o.position === 'inside-right') {
      this.control.style.left = '';
      this.control.style.right = (outer.right - inner.right + inset) + 'px';
    } else {
      this.control.style.right = '';
      this.control.style.left = (inner.left - outer.left + inset) + 'px';
    }
  };

  // ── States ───────────────────────────────────────────────────────────

  proto._setState = function (next) {
    var o = this._o;
    var s = o.strings;
    this.state = next;
    this.control.dataset.state = next;
    this.field.dataset.chatterbox = next;
    this.mic.setAttribute('aria-label', next === 'listening' ? s.stop : next === 'countdown' ? s.cancel : o.label || s.start);
    if (next !== 'listening') {
      this.statusEl.textContent = next === 'idle' || next === 'done' ? o.label : s[next];
    }

    if (next !== 'idle' && next !== 'done') busy = this;
    else if (busy === this) busy = null;
    instances.forEach(function (each) { each._syncButton(); });

    if (next === 'listening' && this._take && this._take.analyser) requestAnimationFrame(this._meterFrame.bind(this));
    if (o.onStateChange) o.onStateChange(next, this);
    this.target.dispatchEvent(new CustomEvent('chatterbox:state', { bubbles: true, detail: { state: next } }));
  };

  proto._syncButton = function () {
    this.mic.disabled = this.state === 'starting' || this.state === 'thinking' || (busy !== null && busy !== this);
  };

  proto._toggle = function () {
    if (this.mic.disabled) return;
    if (this.state === 'listening') this._stop();
    else if (this.state === 'countdown') this._cancel();
    else this._start();
  };

  // ── A recording ──────────────────────────────────────────────────────

  proto._start = function () {
    var self = this;
    var o = this._o = this._effective();
    var take = this._take = { finished: false };
    this._closeMenu();
    this._forget();
    this._placed = false;
    this._setState('starting');

    take.engine = this._factory(o);
    var wantsStream = take.engine.needsStream || (o.meter && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    // Created inside the click so browsers let it run.
    if (wantsStream && AudioCtx) take.context = new AudioCtx({ latencyHint: 'interactive' });

    var ctx = {
      lang:     o.lang,
      options:  o,
      onPartial: function (text) { if (self._take === take && !take.finished) self._partial(text); },
      onError:   function (code) { self._fail(take, code); }
    };

    (async function () {
      try {
        if (wantsStream) await self._openMic(take);
      } catch (error) {
        if (take.engine.needsStream) return self._fail(take, micCode(error));
        self._release(take);
      }
      if (take.finished) return self._release(take);

      ctx.stream = take.stream || null;
      ctx.audioContext = take.context || null;
      try {
        await take.engine.start(ctx);
      } catch (error) {
        return self._fail(take, micCode(error));
      }
      if (take.finished) return;

      if (o.countdown > 0 && !(await self._countdown(take, o))) return;
      take.startedAt = performance.now();
      self._setState('listening');
      self._startTimer(take);
    })();
  };

  proto._openMic = async function (take) {
    take.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    if (!take.context) return;
    await take.context.resume();
    var analyser = take.context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;
    take.context.createMediaStreamSource(take.stream).connect(analyser);
    take.analyser = analyser;
    take.spectrum = new Uint8Array(128);
  };

  // The engine is already listening during the countdown, so someone who starts early loses nothing.
  proto._countdown = async function (take, o) {
    this._setState('countdown');
    for (var number = o.countdown; number >= 1; number--) {
      this.countEl.textContent = number;
      this.countEl.style.animation = 'none';
      void this.countEl.offsetWidth;
      this.countEl.style.animation = '';
      await wait(o.countdownStep);
      if (take.finished) return false;
    }
    return true;
  };

  proto._cancel = function () {
    var take = this._take;
    if (!take || take.finished) return;
    take.finished = true;
    this._stopTimer();
    if (take.engine.cancel) take.engine.cancel();
    this._release(take);
    this._setState(this._hasResult ? 'done' : 'idle');
    this._forget();
  };

  proto._stop = async function () {
    var take = this._take;
    var o = this._o;
    if (!take || this.state !== 'listening') return;
    this._stopTimer();
    this._setState('thinking');
    take.analyser = null;

    var result;
    try {
      result = await withTimeout(take.engine.stop(), o.stopTimeout);
    } catch (error) {
      this._release(take);
      return this._fail(take, error && error.code);
    }
    this._release(take);
    if (take.finished) return;

    var raw = unquote(typeof result === 'string' ? result : result && result.raw);
    var cleaned = result && typeof result === 'object' && result.cleaned ? result.cleaned : raw;
    if (!raw) {
      take.finished = true;
      this._forget();
      this._setState(this._hasResult ? 'done' : 'idle');
      return this._error('nothing');
    }

    var formatted = null;
    if (o.tidy) {
      formatted = await withTimeout(o.tidy(raw), o.tidyTimeout).catch(function () { return null; });
      if (formatted) formatted = unquote(formatted);
    }
    if (take.finished) return;

    take.finished = true;
    this._hasResult = true;
    this._setState('done');

    var output = { raw: finishSentences(raw), formatted: formatted || cleanText(cleaned, o) };
    this._place(output, o.output === 'exact');
    if (o.onResult) o.onResult(output, this);
    this.target.dispatchEvent(new CustomEvent('chatterbox:result', { bubbles: true, detail: output }));
  };

  proto._fail = function (take, code) {
    if (take.finished) return;
    take.finished = true;
    this._stopTimer();
    if (take.engine && take.engine.cancel) take.engine.cancel();
    this._release(take);
    if (!this.mounted) return;
    this._forget();
    this._setState(this._hasResult ? 'done' : 'idle');
    if (code) this._error(code);
  };

  proto._release = function (take) {
    if (take.stream) take.stream.getTracks().forEach(function (track) { track.stop(); });
    if (take.context && take.context.state !== 'closed') take.context.close();
    take.stream = null;
    take.analyser = null;
  };

  proto._startTimer = function (take) {
    var self = this;
    var o = this._o;
    var tick = function () {
      var elapsed = Math.floor((performance.now() - take.startedAt) / 1000);
      var hint = document.createElement('span');
      hint.textContent = o.strings.finish;
      self.statusEl.replaceChildren(Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0') + ' ', hint);
      if (elapsed >= o.maxSeconds) self._stop();
    };
    tick();
    this._timer = setInterval(tick, 250);
  };

  proto._stopTimer = function () {
    clearInterval(this._timer);
  };

  proto._meterFrame = function () {
    var take = this._take;
    var analyser = this.state === 'listening' && take ? take.analyser : null;
    if (analyser) analyser.getByteFrequencyData(take.spectrum);
    this.bars.forEach(function (bar, index) {
      var value = analyser ? take.spectrum[3 + index * 5] / 255 : 0;
      bar.style.transform = 'scaleY(' + (0.2 + Math.pow(value, 1.3) * 0.8).toFixed(2) + ')';
    });
    if (analyser) requestAnimationFrame(this._meterFrame.bind(this));
  };

  // ── Writing into the field ───────────────────────────────────────────

  proto._fullText = function () {
    return this.rich ? this.target.editor.getDocument().toString().replace(/\n$/, '') : this.target.value;
  };

  proto._range = function () {
    var length = this._fullText().length;
    if (this._o.insert === 'replace') return [0, length];
    if (this._o.insert === 'end' || !this._used) return [length, length];
    return this.rich ? this.target.editor.getSelectedRange() : [this.target.selectionStart, this.target.selectionEnd];
  };

  // New text gets a paragraph of its own, or joins the sentence when the cursor sits inside a line.
  function spacing(before, after) {
    if (/[^\n]$/.test(before) && /^[^\n]/.test(after)) {
      return [/\s$/.test(before) ? '' : ' ', /^\s/.test(after) ? '' : ' '];
    }
    var lead = before.trim() ? Math.max(0, 2 - before.match(/\n*$/)[0].length) : 0;
    return ['\n'.repeat(lead), /^[^\n]/.test(after) ? '\n\n' : ''];
  }

  // Replaces a range with text and returns where the new text ends. Empty text only removes the range.
  proto._write = function (range, text) {
    return this.rich ? this._writeRich(range[0], range[1], text) : this._writePlain(range[0], range[1], text);
  };

  proto._writePlain = function (start, end, text) {
    var target = this.target;
    var gaps = text ? spacing(target.value.slice(0, start), target.value.slice(end)) : ['', ''];
    var room = target.maxLength > 0 ? target.maxLength - target.value.length + (end - start) : Infinity;
    var whole = gaps[0] + text + gaps[1];
    var value = whole.slice(0, Math.max(room, 0));
    this._clipped = value.length < whole.length;

    target.setRangeText(value, start, end, 'end');
    // Frameworks, counters and auto-growing textareas listen for input.
    target.dispatchEvent(new Event('input', { bubbles: true }));
    this._fit();
    return start + value.length;
  };

  proto._fit = function () {
    var target = this.target;
    var limit = window.innerHeight * 0.6;
    if (!this._o.autoGrow || target.scrollHeight <= target.clientHeight || target.offsetHeight >= limit) return;
    target.style.height = Math.min(limit, target.scrollHeight + target.offsetHeight - target.clientHeight) + 'px';
  };

  proto._writeRich = function (start, end, text) {
    var editor = this.target.editor;
    var self = this;
    this._clipped = false;
    editor.setSelectedRange([start, end]);
    if (end > start) editor.deleteInDirection('backward');
    if (!text) return start;

    // Two line breaks leave a list that ends the document, so new text is not part of its last item.
    var inList = function () { return editor.getDocument().getBlockAtPosition(editor.getSelectedRange()[0]).isListItem(); };
    if (start === this._fullText().length) for (var breaks = 0; breaks < 2 && inList(); breaks++) editor.insertLineBreak();

    var at = editor.getSelectedRange()[0];
    var gaps = spacing(self._fullText().slice(0, at), self._fullText().slice(at));
    if (gaps[0]) editor.insertString(gaps[0]);
    editor.insertHTML(editorHtml(text));
    if (gaps[1]) editor.insertString(gaps[1]);
    return editor.getSelectedRange()[0];
  };

  proto._place = function (result, exact) {
    var range = this._added ? [this._added.start, this._added.end] : this._range();
    var end = this._write(range, exact ? result.raw : result.formatted);
    this._added = { start: range[0], end: end, result: result, exact: exact };
    this._note(this._added);
  };

  proto._link = function (label, action) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'chatterbox-note-link';
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  };

  proto._note = function (added) {
    var self = this;
    var s = this._o.strings;
    if (!this._o.note) return;
    this._added = added;
    this.noteEl.hidden = false;
    this.noteEl.classList.remove('is-error', 'is-live');

    var message = this._clipped ? format(s.clipped, { max: this.target.maxLength }) : added.exact ? s.exact : s.added;
    var parts = [message];
    if (added.result.raw !== added.result.formatted) {
      parts.push(this._link(added.exact ? s.showCleaned : s.showExact, function () { self._place(added.result, !added.exact); }));
    }
    parts.push(this._link(s.undo, function () {
      self._write([added.start, added.end], '');
      self._forget();
    }));
    this.noteEl.replaceChildren.apply(this.noteEl, parts);
  };

  proto._partial = function (text) {
    if (!this._o.livePreview || !text) return;
    this.noteEl.hidden = false;
    this.noteEl.classList.add('is-live');
    this.noteEl.classList.remove('is-error');
    this.noteEl.textContent = text.length > 160 ? '…' + text.slice(-160) : text;
  };

  proto._error = function (code) {
    var message = this._o.strings[code] || code;
    this.noteEl.hidden = false;
    this.noteEl.classList.add('is-error');
    this.noteEl.classList.remove('is-live');
    this.noteEl.textContent = message;
    if (this._o.onError) this._o.onError(message, code, this);
    this.target.dispatchEvent(new CustomEvent('chatterbox:error', { bubbles: true, detail: { code: code, message: message } }));
  };

  proto._forget = function () {
    this._added = null;
    if (this.noteEl) this.noteEl.hidden = true;
  };

  // ── Settings menu for the person using it ───────────────────────────

  proto._buildMenu = function () {
    var self = this;
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'chatterbox-more';
    more.setAttribute('aria-label', this._o.strings.settings);
    more.setAttribute('aria-expanded', 'false');
    more.innerHTML = ICONS.tune;
    this.control.appendChild(more);
    this.moreEl = more;
    more.addEventListener('click', function () {
      if (self.menuEl) self._closeMenu(); else self._openMenu();
    });
  };

  proto._openMenu = function () {
    var self = this;
    var o = this._effective();
    var s = o.strings;
    var prefs = readPrefs(o.storageKey);
    var save = function (key, value) {
      prefs[key] = value;
      writePrefs(o.storageKey, prefs);
      self._o = self._effective();
    };

    var menu = document.createElement('div');
    menu.className = 'chatterbox-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', s.settings);

    var countdownRow = row(s.menuCountdown);
    var seg = document.createElement('div');
    seg.className = 'chatterbox-seg';
    [0, 3, 5].forEach(function (n) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = n ? format(s.menuSeconds, { n: n }) : s.menuOff;
      button.setAttribute('aria-pressed', String(o.countdown === n));
      button.addEventListener('click', function () {
        save('countdown', n);
        seg.querySelectorAll('button').forEach(function (each) { each.setAttribute('aria-pressed', String(each === button)); });
      });
      seg.appendChild(button);
    });
    countdownRow.appendChild(seg);
    menu.appendChild(countdownRow);

    menu.appendChild(toggle(s.menuExact, s.menuExactHint, o.output === 'exact', function (on) {
      save('output', on ? 'exact' : 'cleaned');
      if (self._added) self._place(self._added.result, on);
    }));
    menu.appendChild(toggle(s.menuLive, null, o.livePreview, function (on) { save('livePreview', on); }));

    if (this._factory.usesLang) {
      var langRow = row(s.menuLang);
      var select = document.createElement('select');
      (o.languages || LANGUAGES).forEach(function (pair) {
        var option = new Option(pair[1], pair[0], false, pair[0] === o.lang);
        select.appendChild(option);
      });
      if (!select.value) select.prepend(new Option(o.lang, o.lang, true, true));
      select.addEventListener('change', function () { save('lang', select.value); });
      langRow.appendChild(select);
      menu.appendChild(langRow);
    }

    this.control.appendChild(menu);
    this.menuEl = menu;
    this.moreEl.setAttribute('aria-expanded', 'true');

    this._outside = function (event) {
      if (!self.control.contains(event.target)) self._closeMenu();
    };
    this._escape = function (event) {
      if (event.key === 'Escape') { self._closeMenu(); self.moreEl.focus(); }
    };
    setTimeout(function () {
      document.addEventListener('pointerdown', self._outside);
      document.addEventListener('keydown', self._escape);
    });

    function row(label) {
      var wrap = document.createElement('div');
      wrap.className = 'chatterbox-menu-row';
      var span = document.createElement('span');
      span.className = 'chatterbox-menu-label';
      span.textContent = label;
      wrap.appendChild(span);
      return wrap;
    }

    function toggle(label, hint, checked, onChange) {
      var wrap = document.createElement('label');
      wrap.className = 'chatterbox-menu-row chatterbox-menu-toggle';
      var text = document.createElement('span');
      text.className = 'chatterbox-menu-label';
      text.textContent = label;
      if (hint) {
        var small = document.createElement('small');
        small.textContent = hint;
        text.appendChild(small);
      }
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = checked;
      input.addEventListener('change', function () { onChange(input.checked); });
      wrap.append(text, input);
      return wrap;
    }
  };

  proto._closeMenu = function () {
    if (!this.menuEl) return;
    this.menuEl.remove();
    this.menuEl = null;
    this.moreEl.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', this._outside);
    document.removeEventListener('keydown', this._escape);
  };

  // ── Statics ──────────────────────────────────────────────────────────

  Chatterbox.defaults = DEFAULTS;
  Chatterbox.strings = STRINGS;
  Chatterbox.engines = engines;
  Chatterbox.registerEngine = registerEngine;
  Chatterbox.supported = function (engine) { return Boolean(resolveEngine(engine || 'auto')); };
  Chatterbox.text = { layoutText: layoutText, removeFillers: removeFillers, finishSentences: finishSentences, unquote: unquote, clean: cleanText };
  Chatterbox.mountAll = function (root) {
    (root || document).querySelectorAll('[data-chatterbox]').forEach(function (element) {
      if (!element.chatterbox) new Chatterbox(element);
    });
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { Chatterbox.mountAll(); });
    else Chatterbox.mountAll();
  }

  return Chatterbox;
});
