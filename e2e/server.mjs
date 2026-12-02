// Serves the built `dist/` and the e2e page for the Playwright smoke suite — no dependency needed.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const port = Number(process.env.PORT ?? 4173);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.map': 'application/json' };
// Pages served under a Trusted Types CSP: `a11y-elements` is the library's policy, `host-test` the page's own.
const CSP = {
  '/e2e/trusted-types.html': "require-trusted-types-for 'script'; trusted-types a11y-elements host-test",
};
// `?dup`: the same page with 'allow-duplicates', for two copies of the library.
const CSP_ALLOW_DUPLICATES = "require-trusted-types-for 'script'; trusted-types a11y-elements host-test 'allow-duplicates'";
// `?list`: a policy allow-list that leaves a11y-elements out, with nothing enforced.
const CSP_LIST_ONLY = 'trusted-types host-test';

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const path = normalize(decodeURIComponent(url.pathname));
  // Only the built bundle and the e2e page are served.
  if (!/^\/(dist|e2e)\//.test(path)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(join(root, path));
    const headers = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' };
    if (CSP[path]) {
      headers['content-security-policy'] = url.searchParams.has('dup') ? CSP_ALLOW_DUPLICATES : url.searchParams.has('list') ? CSP_LIST_ONLY : CSP[path];
    }
    res.writeHead(200, headers).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, () => console.log(`e2e server on http://localhost:${port}`));
