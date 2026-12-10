// Regenerates data-index.js and data-c-<category>.js from data.js.
// Run: node build-data.js
// data.js stays the single source of truth for the adhkar text; the site loads
// data-index.js first (categories only) and one data-c-*.js per category, so a
// slow connection never has to download the whole book to show the home screen.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = __dirname;
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'data.js'), 'utf8'), sandbox);
const D = sandbox.window.AZKAR;

const index = { categories: D.categories, meta: D.meta };
fs.writeFileSync(path.join(root, 'data-index.js'), 'window.AZKAR_INDEX=' + JSON.stringify(index) + ';\n');

const used = new Set();
D.categories.forEach(function (c) {
  const chapters = D.chapters.filter(function (ch) { return c.chapters.indexOf(ch.n) > -1; });
  fs.writeFileSync(
    path.join(root, 'data-c-' + c.k + '.js'),
    '(window.AZKAR_CHUNKS=window.AZKAR_CHUNKS||{}).' + c.k + '=' + JSON.stringify(chapters) + ';\n'
  );
  used.add(c.k);
});

// remove chunks for categories that no longer exist
fs.readdirSync(root)
  .filter(function (f) { return /^data-c-.*\.js$/.test(f) && !used.has(f.slice(7, -3)); })
  .forEach(function (f) { fs.unlinkSync(path.join(root, f)); });

console.log('wrote data-index.js and ' + used.size + ' category chunks');
