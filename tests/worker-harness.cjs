/*
 * Pieces of js/saved-configs.js that tests put together the way the page builds its sandbox worker (newCustomWorker):
 * a top-level function's text, a one-line top-level const's text, and the section switches the worker adds to a
 * strategy's settings (withSectionSwitches) with what they read.
 *
 *   const { text, fnText, switchParts } = require('./worker-harness.cjs');
 */
const fs = require('fs'), path = require('path');

const text = (file) => fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
// A top-level function: from its first line to the first line that is a closing brace alone.
const fnText = (src, name) => {
  const from = src.indexOf(`\nfunction ${name}(`), to = src.indexOf('\n}\n', from);
  if (from < 0 || to < 0) throw new Error('no function ' + name);
  return src.slice(from + 1, to + 2);
};
// A top-level const written on one line.
const constText = (src, name) => {
  const line = src.match(new RegExp(`^const ${name} = [^\\n]*;$`, 'm'));
  if (!line) throw new Error('no one-line const ' + name);
  return line[0];
};
const saved = text('saved-configs.js');
const switchParts = () => [constText(saved, 'FIT_OFF_LABELS'), constText(saved, 'fitStored'), fnText(saved, 'customParamOptions'),
  fnText(saved, 'fitOffValue'), constText(saved, 'SECTION_SWITCH_PREFIX'), constText(saved, 'SECTION_SWITCH_OPTIONS'),
  fnText(saved, 'withSectionSwitches'), fnText(saved, 'applySectionSwitches')].join('\n');

module.exports = { text, fnText, constText, switchParts };
