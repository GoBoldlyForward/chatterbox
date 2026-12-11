const test = require('node:test');
const assert = require('node:assert');
const { text } = require('../chatterbox.js');

const options = { fillers: true, lists: true };

test('counted points become a numbered list between paragraphs', () => {
  const out = text.clean('There are two things. First, meals on Wednesdays. Second, rides in the mornings. Thank you.', options);
  assert.strictEqual(out, 'There are two things.\n\n1. Meals on Wednesdays.\n2. Rides in the mornings.\n\nThank you.');
});

test('a lone "first" does not start a list', () => {
  assert.strictEqual(text.layoutText('First, we went home. Then we slept.'), 'First, we went home. Then we slept.');
});

test('filler words and repeats are dropped without touching real words', () => {
  assert.strictEqual(text.clean('so um the the umbrella is here, uh, mostly', options), 'So the umbrella is here, mostly.');
});

test('bare words get a capital and a closing period', () => {
  assert.strictEqual(text.finishSentences('we made it home'), 'We made it home.');
  assert.strictEqual(text.finishSentences('Did we?'), 'Did we?');
});

test('quotation marks wrapping the whole passage are removed, inner quotes kept', () => {
  assert.strictEqual(text.unquote('"We are home."'), 'We are home.');
  assert.strictEqual(text.unquote('She said "hi" to us.'), 'She said "hi" to us.');
});

test('lists can be turned off', () => {
  const out = text.clean('First, meals. Second, rides.', { fillers: true, lists: false });
  assert.strictEqual(out, 'First, meals. Second, rides.');
});
