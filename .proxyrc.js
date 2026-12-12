// `bun run serve` only (Parcel's dev server): /<repo>/api/** of every data repo this app reads (`dataDeps.reads` in
// package.json) is served from its clone in this folder, so the app finds `../<repo>/api/` first, as it does on Pages. A path
// that leaves `<repo>/api` or a file that is not there goes on to Parcel (the app then reads the published address)
const { createReadStream, statSync } = require('node:fs');
const { join, normalize, sep } = require('node:path');

const reads = (require(join(__dirname, 'package.json')).dataDeps || {}).reads || [];

module.exports = function (app) {
  reads.forEach((repo) => {
    const root = join(__dirname, repo, 'api');
    app.use(`/${repo}/api`, (req, res, next) => {
      let rel;
      try { rel = decodeURIComponent((req.url || '/').split('?')[0]); } catch { return next(); }
      const file = normalize(join(root, rel));
      if (!file.startsWith(root + sep)) return next();
      let st;
      try { st = statSync(file); } catch { return next(); }
      if (!st.isFile()) return next();
      res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      createReadStream(file).pipe(res);
    });
  });
};
