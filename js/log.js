// Notes about each run, to help improve the page. Only on the test server, on this
// computer or a phone on the same Wi-Fi; the public page keeps and sends nothing. No sound, and no pictures
// unless the test page is opened with ?pictures.

const local = /^(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)$/.test(location.hostname);
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const run = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
let waiting = [];

export function log(what, details = {}) {
  if (!local) return;
  waiting.push(JSON.stringify({ t: Math.round(performance.now()) / 1000, what, ...details }));
}

// Test pictures, to see why a cube was missed. They stay in logs/ on this computer.
const pictures = local && new URLSearchParams(location.search).has('pictures');
let left = 300, last = -1e9;

/** Save the camera's square, now and then: often when no cube was found, rarely when one was. */
export function keepPicture(video, [x, y, size], mode, found) {
  const now = performance.now();
  if (!pictures || !left || now - last < (found ? 4000 : 700)) return;
  last = now;
  left--;
  const c = document.createElement('canvas');
  c.width = c.height = Math.min(size, 720);
  c.getContext('2d').drawImage(video, x, y, size, size, 0, 0, c.width, c.height);
  const name = `${String(Math.round(now / 100)).padStart(5, '0')}-${mode}-${found ? 'found' : 'missed'}`;
  c.toBlob((body) => body && fetch(`log/${run}/${name}.jpg`, { method: 'POST', body }).catch(() => {}), 'image/jpeg', 0.93);
}

function send() {
  if (!waiting.length) return;
  const body = waiting.join('\n');
  waiting = [];
  fetch(`log/${run}`, { method: 'POST', body, keepalive: body.length < 60000 }).catch(() => {});
}

if (pictures) {
  const sign = document.createElement('p');
  sign.textContent = 'Test: saving camera pictures on the Mac';
  sign.style.cssText = 'position:fixed;left:0;right:0;bottom:0;margin:0;padding:4px;font-size:14px;text-align:center;background:#fff;color:#43102c;z-index:9;pointer-events:none';
  document.body.append(sign);
}

if (local) {
  setInterval(send, 1000);
  addEventListener('pagehide', send);
  addEventListener('error', (e) => log('error', { message: e.message, at: `${e.filename}:${e.lineno}` }));
  addEventListener('unhandledrejection', (e) => log('error', { message: String(e.reason) }));
  addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) log('button', { id: b.id || b.getAttribute('aria-label') }); }, true);
}
