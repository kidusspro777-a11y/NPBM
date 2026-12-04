// Run: node server.js  (Node 18+)  then open http://localhost:3000
// Fast proxy for the OFFICIAL Roblox APIs: caches responses and gzips output.
const http = require("http"), fs = require("fs"), path = require("path"), zlib = require("zlib");
const ALLOWED = ["users", "friends", "thumbnails", "groups", "games", "badges", "avatar", "economy"];
const TTL = 60000, cache = new Map();
const page = fs.readFileSync(path.join(__dirname, "index.html"));
const pageGz = zlib.gzipSync(page, { level: 9 });
function send(req, res, status, body, type, extra = {}) {
  const gz = /gzip/.test(req.headers["accept-encoding"] || "") && body.length > 512;
  res.writeHead(status, { "Content-Type": type, ...(gz ? { "Content-Encoding": "gzip" } : {}), ...extra });
  res.end(gz ? (body === page ? pageGz : zlib.gzipSync(body)) : body);
}
http.createServer(async (req, res) => {
  const m = req.url.match(/^\/api\/([a-z]+)\/(.*)$/);
  if (!m) return send(req, res, 200, page, "text/html; charset=utf-8", { "Cache-Control": "no-cache" });
  if (!ALLOWED.includes(m[1])) { res.writeHead(403); return res.end("blocked"); }
  try {
    let body;
    if (req.method === "POST") { const c = []; for await (const x of req) c.push(x); body = Buffer.concat(c); }
    const key = req.method + req.url + (body ? body.toString() : "");
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < TTL) return send(req, res, hit.s, hit.b, "application/json", { "X-Cache": "HIT" });
    const r = await fetch(`https://${m[1]}.roblox.com/${m[2]}`, { method: req.method, headers: { "Content-Type": "application/json" }, body });
    const buf = Buffer.from(await r.arrayBuffer());
    if (r.ok) { cache.set(key, { t: Date.now(), s: r.status, b: buf }); if (cache.size > 500) cache.delete(cache.keys().next().value); }
    send(req, res, r.status, buf, "application/json");
  } catch (e) { res.writeHead(502); res.end("{}"); }
}).listen(process.env.PORT || 3000, () => console.log("running"));
