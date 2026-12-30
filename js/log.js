// Notes about each run, to help improve the page. Only on this computer's test
// server; the public page keeps and sends nothing. No pictures, no sound.

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const run = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
let waiting = [];

export function log(what, details = {}) {
  if (!local) return;
  waiting.push(JSON.stringify({ t: Math.round(performance.now()) / 1000, what, ...details }));
}

function send() {
  if (!waiting.length) return;
  const body = waiting.join('\n');
  waiting = [];
  fetch(`/log/${run}`, { method: 'POST', body, keepalive: body.length < 60000 }).catch(() => {});
}

if (local) {
  setInterval(send, 1000);
  addEventListener('pagehide', send);
  addEventListener('error', (e) => log('error', { message: e.message, at: `${e.filename}:${e.lineno}` }));
  addEventListener('unhandledrejection', (e) => log('error', { message: String(e.reason) }));
  addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) log('button', { id: b.id || b.getAttribute('aria-label') }); }, true);
}
