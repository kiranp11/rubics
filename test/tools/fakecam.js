// A pretend camera for trying the page without a real cube. Import it in the
// browser console, then set __fake.faces and __fake.side.
// The colours a real laptop camera gave in a bright picture, where yellow is nearly white.
const RGB = [[253, 250, 254], [254, 70, 92], [128, 228, 162], [255, 251, 233], [254, 208, 105], [8, 163, 254]];
window.__fake = { side: 0, hide: false, faces: null, size: 45 };
navigator.mediaDevices.getUserMedia = async () => {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  const x = c.getContext('2d');
  let t = 0;
  setInterval(() => {
    t++;
    const f = window.__fake, sway = Math.sin(t / 25) * 25;
    x.fillStyle = '#b9b0a4'; x.fillRect(0, 0, 1280, 720);
    x.fillStyle = '#6d5a48'; x.fillRect(300, 0, 130, 420);
    x.fillStyle = '#d2487a'; x.fillRect(430 + sway, 430, 420, 300);
    x.fillStyle = '#fff'; for (let y = 450; y < 720; y += 50) x.fillRect(430 + sway, y, 420, 14);
    x.fillStyle = '#2d1f1a'; x.beginPath(); x.ellipse(640 + sway, 250, 150, 190, 0, 0, 7); x.fill();
    x.fillStyle = '#b98362'; x.beginPath(); x.ellipse(640 + sway, 280, 115, 150, 0, 0, 7); x.fill();
    x.fillStyle = '#221a18'; for (const e of [-45, 45]) { x.beginPath(); x.arc(640 + sway + e, 255, 14, 0, 7); x.fill(); }
    if (f.hide || !f.faces) return;
    x.save();
    x.translate(730 + Math.sin(t / 9) * 5, 520 + Math.cos(t / 7) * 5); x.rotate(0.15); x.scale(f.size / 190, f.size / 190);
    x.fillStyle = '#b98362'; x.fillRect(-270, -20, 540, 140);
    x.fillStyle = '#1a1a1a'; x.fillRect(-190, -190, 380, 380);
    f.faces[f.side].forEach((k, i) => { x.fillStyle = `rgb(${RGB[k]})`; x.fillRect(i % 2 ? 6 : -180, i > 1 ? 6 : -180, 174, 174); });
    x.restore();
  }, 33);
  return c.captureStream(30);
};
