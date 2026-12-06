const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const web = path.join(__dirname, 'web');
const read = (file) => fs.readFileSync(path.join(web, file), 'utf8');
const template = read('index.html');
const stylesheet = read('viewer.css');
const script = read('viewer.js');
const scene = JSON.stringify(JSON.parse(read('map.json'))).replace(/</g, '\u003c');
const styleTag = '<link rel="stylesheet" href="viewer.css">';
const scriptTag = '<script src="viewer.js" defer></script>';
assert(template.includes(styleTag) && template.includes(scriptTag), 'The viewer template is missing its asset tags.');
assert(!/<\/script/i.test(script) && !/<\/style/i.test(stylesheet), 'An inline asset has a closing HTML tag.');

const standalone = template
  .replace(styleTag, () => '<style>\n' + stylesheet + '</style>')
  .replace(scriptTag + '\n', '')
  .replace('</body>', () => '<script type="application/json" id="campus-data">' + scene + '</script>\n' +
    '<script>\n' + script + '</script>\n</body>');
fs.writeFileSync(path.join(__dirname, 'index.html'), standalone);
console.log('Wrote the standalone viewer to viewer/index.html.');
