// Cloudflare Worker in front of os.nstsdc.org.
//
// 1. Sends every request to the main tracker (Pune cluster) as usual.
// 2. If Pune can't be reached (tunnel down, 502/503/504/52x/530, timeout):
//      - GET/HEAD requests are served from the read-only backup on the
//        Rishihood cluster (BACKUP_HOST), with a banner saying so.
//      - Anything else (sign-in, forms, admin saves) gets a clear 503.
// 3. If the backup is down too, everyone gets a friendly offline page.
//
// Settings (Worker → Settings → Variables):
//   BACKUP_HOST  e.g. os-backup.nstsdc.org   (leave unset = offline page only)
//
// A Cloudflare-wide outage can't be covered by anything running on
// Cloudflare; this handles the much more common case of our own servers
// or tunnel being down.

const DOWN_STATUSES = new Set([502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530]);
const PRIMARY_TIMEOUT_MS = 20000;
const BACKUP_TIMEOUT_MS = 15000;

export default {
  async fetch(request, env) {
    const readOnly = request.method === 'GET' || request.method === 'HEAD';

    // --- 1. main tracker ---------------------------------------------------
    try {
      const res = await fetch(request, { signal: AbortSignal.timeout(PRIMARY_TIMEOUT_MS) });
      if (!DOWN_STATUSES.has(res.status)) return res;
    } catch {
      // network error or timeout: treat as down
    }

    // --- 2. backup (reads only) -------------------------------------------
    if (readOnly && env.BACKUP_HOST) {
      try {
        const res = await fromBackup(request, env.BACKUP_HOST);
        if (res) return res;
      } catch {
        // fall through to the offline page
      }
    }

    // --- 3. offline --------------------------------------------------------
    return offline(request, readOnly);
  },
};

async function fromBackup(request, backupHost) {
  const url = new URL(request.url);
  const mainHost = url.host;
  url.host = backupHost;
  const headers = new Headers(request.headers);
  headers.set('x-forwarded-host', mainHost);
  headers.delete('cookie'); // backup is anonymous and read-only
  const res = await fetch(url.toString(), {
    method: request.method,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(BACKUP_TIMEOUT_MS),
  });
  if (DOWN_STATUSES.has(res.status)) return null;

  const out = new Response(res.body, res);
  out.headers.set('x-tracker-origin', 'backup');
  out.headers.set('cache-control', 'no-store');
  out.headers.delete('set-cookie');
  const loc = out.headers.get('location');
  if (loc) out.headers.set('location', loc.split(backupHost).join(mainHost));

  const type = out.headers.get('content-type') || '';
  if (type.includes('text/html') && typeof HTMLRewriter !== 'undefined') {
    return new HTMLRewriter()
      .on('body', { element: (el) => el.prepend(BANNER, { html: true }) })
      .transform(out);
  }
  return out;
}

function offline(request, readOnly) {
  const accept = request.headers.get('accept') || '';
  const headers = { 'retry-after': '60', 'cache-control': 'no-store', 'x-tracker-origin': 'offline' };
  if (!readOnly || !accept.includes('text/html')) {
    return new Response(
      JSON.stringify({
        error: readOnly
          ? 'The tracker is temporarily unavailable. Please try again in a few minutes.'
          : 'The tracker is in read-only mode right now, so this action could not be saved. Please try again in a few minutes.',
      }),
      { status: 503, headers: { ...headers, 'content-type': 'application/json' } },
    );
  }
  return new Response(OFFLINE_HTML, {
    status: 503,
    headers: { ...headers, 'content-type': 'text/html; charset=utf-8' },
  });
}

const BANNER = `<div style="position:sticky;top:0;z-index:2147483647;background:#7c2d12;color:#fff;font:14px/1.4 system-ui,sans-serif;padding:8px 14px;text-align:center">
Our main server is down, so you're seeing a <b>read-only backup</b>. Numbers may be up to a day old, and sign-in and forms are paused. Everything comes back on its own once the main server is up.
</div>`;

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>NST Open Source Tracker · back soon</title>
<style>
  :root { color-scheme: light dark; }
  body { margin:0; min-height:100vh; display:grid; place-items:center; font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif; background:#0b1020; color:#e6e9f2; }
  main { max-width:560px; padding:32px 24px; }
  .dot { display:inline-block; width:10px; height:10px; border-radius:50%; background:#f59e0b; margin-right:8px; animation:b 1.4s infinite; }
  @keyframes b { 50% { opacity:.25 } }
  h1 { font-size:26px; margin:10px 0 8px; }
  p { color:#b8bfd3; margin:0 0 14px; }
  .card { background:#141b33; border:1px solid #26305a; border-radius:14px; padding:16px 18px; margin:20px 0; }
  .card b { color:#e6e9f2; }
  ul { margin:8px 0 0; padding-left:20px; color:#b8bfd3; }
  a { color:#8ab4ff; }
  small { color:#7d86a3; }
</style>
</head>
<body>
<main>
  <div><span class="dot"></span><small id="s">Checking again in 30 seconds…</small></div>
  <h1>The tracker is taking a short break</h1>
  <p>Our server can't be reached right now. This is usually a network or power issue on our side, and it normally fixes itself within a few minutes. Your data is safe; nothing has been lost.</p>
  <div class="card">
    <b>While you wait</b>
    <ul>
      <li>Read the <a href="https://github.com/nst-sdc/Open-Source-Tracker-NST/blob/main/osguidelines.md">NST open source guide</a></li>
      <li>Browse <a href="https://summerofcode.withgoogle.com/">GSoC</a> and <a href="https://mentorship.lfx.linuxfoundation.org/">LFX Mentorship</a></li>
      <li>Keep contributing: PRs you open now are counted when we're back</li>
    </ul>
  </div>
  <small>This page reloads by itself when the tracker is back.</small>
</main>
<script>
  let n = 30; const s = document.getElementById('s');
  setInterval(async () => {
    n -= 1;
    if (n > 0) { s.textContent = 'Checking again in ' + n + ' seconds…'; return; }
    s.textContent = 'Checking…'; n = 30;
    try {
      const r = await fetch('/api/health', { cache: 'no-store' });
      if (r.ok && r.headers.get('x-tracker-origin') !== 'offline') location.reload();
    } catch {}
  }, 1000);
</script>
</body>
</html>`;

export { OFFLINE_HTML, BANNER, DOWN_STATUSES };
