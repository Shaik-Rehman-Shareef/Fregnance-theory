/* The catalogue on the server: runs the shop's own assets/js/data.js and
   pricing.js in a sandbox with a set of store settings, so the server prices an
   order exactly the way the bag showed it. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

module.exports = function catalog(root) {
  const files = ['data.js', 'pricing.js'].map((f) => path.join(root, 'assets', 'js', f));
  let scripts = null, stamp = '';

  // re-read the two files if they change on disk (after an update of the site)
  function load() {
    const now = files.map((f) => { const s = fs.statSync(f); return s.size + ':' + s.mtimeMs; }).join('|');
    if (scripts && now === stamp) return scripts;
    scripts = files.map((f) => new vm.Script(fs.readFileSync(f, 'utf8'), { filename: path.basename(f) }));
    stamp = now;
    return scripts;
  }

  /* Build the catalogue for these settings (null = the built-in one) as of `now`. */
  function build(settings, now) {
    const money = (n) => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
    const sandbox = {
      FT: { money },
      FT_SETTINGS: settings ? JSON.parse(JSON.stringify(settings)) : null,
      FT_CLOCK: now || Date.now(),
      console: { log() {}, warn() {}, error() {} },
    };
    sandbox.window = sandbox;
    const ctx = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
    load().forEach((s) => s.runInContext(ctx, { timeout: 2000 }));
    const FT = sandbox.FT;
    if (!FT || !FT.pricing || !Array.isArray(FT.allProducts)) throw new Error('The catalogue did not load.');
    FT.builtAt = sandbox.FT_CLOCK;
    return FT;
  }

  // cached per settings object, rebuilt every 30 s so sales start and end on time
  let memo = { key: null, at: 0, FT: null };
  function get(settings, key) {
    const now = Date.now();
    if (memo.FT && memo.key === key && now - memo.at < 30e3) return memo.FT;
    const FT = build(settings, now);
    memo = { key, at: now, FT };
    return FT;
  }
  const forget = () => { memo = { key: null, at: 0, FT: null }; };

  return { build, get, forget };
};
