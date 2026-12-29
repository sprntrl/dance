// node words.test.js: what the text model really wrote for the test recordings, and the comment that should be left
const { comment } = require('./engine.js'), assert = require('assert');
for (const [heard, left] of [
  ['Goji go, great job everyone.', 'Great job everyone.'], ['Go and see go good morning from my kitchen.', 'Good morning from my kitchen.'], ['Go gee go I need a short break', 'I need a short break'],
  ['Go! How is everybody doing today?', 'How is everybody doing today?'], ['Hey goadsie, good morning from my kitchen.', 'Good morning from my kitchen.'], ['Ok Gucci, how is everybody doing today?', 'How is everybody doing today?'],
  ['Goachy go well done Maria you looked wonderful', 'Well done Maria you looked wonderful'], ['G. That was fun. Let\'s do it again.', 'That was fun. Let\'s do it again.'], ['Goads you go, I need a short break.', 'I need a short break.'],
  ['Hey, go, G. can we slow down a little please?', 'Can we slow down a little please?'], ['Okay, go, gee, good morning from my kitchen.', 'Good morning from my kitchen.'], ['"Okay, goji, my arms are getting tired."', 'My arms are getting tired.'],
  ['Gojigo, great job everyone.', 'Great job everyone.'], ['Hey goji i love this song', 'I love this song'], ['Go, Gigot. How is everybody doing today?', 'How is everybody doing today?'],
  ['Great job everyone!', 'Great job everyone!'], ['My arms are getting tired.', 'My arms are getting tired.'], ['Good morning', 'Good morning'], ['Can we go slower', 'Can we go slower'], ['Goji go.', ''], ['Hey Goji', ''], ['', ''], ['Okay, go Jig. I love the strap out and fuck.', ''],
]) assert.strictEqual(comment(heard), left, heard);
console.log('ok');
