'use strict';
const fs = require('node:fs');
const path = require('node:path');

function load(play) {
  const html = fs.readFileSync(path.join(play, 'index.html'), 'utf8');
  const scripts = [];
  const pattern = /<script([^>]*)\bsrc=["']\.\/([^"'?]+\.js)(?:\?[^"']*)?["'][^>]*><\/script>/gi;
  let match;
  while ((match = pattern.exec(html))) {
    const file = match[2];
    scripts.push({ file, source: fs.readFileSync(path.join(play, file), 'utf8'), offset: match.index });
  }
  return {
    html,
    scripts,
    runtimeSource: scripts.map(item => item.source).join('\n'),
    productionSource: html + '\n' + scripts.map(item => item.source).join('\n'),
    source(file) { return fs.readFileSync(path.join(play, file), 'utf8'); },
    order(file) { return scripts.findIndex(item => item.file === file); },
  };
}
module.exports = { load };
