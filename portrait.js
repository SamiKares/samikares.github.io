window.SKPage.register('portrait', scope => {
  'use strict';
  const plate = document.querySelector('.portrait-plate');
  if (!plate || !window.SKFractalGeometry || !window.Path2D) return;
  const image = plate.querySelector('img');
  const canvas = plate.querySelector('canvas');
  const button = plate.querySelector('button');
  const ctx = canvas.getContext('2d');
  const source = document.createElement('canvas');
  const ink = source.getContext('2d');
  if (!ctx || !ink) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 700px)').matches;
  const density = mobile ? 1.5 : 2;
  const width = 620, height = 560;
  source.width = canvas.width = width * density;
  source.height = canvas.height = height * density;
  ctx.scale(density, density);
  const {create, random} = window.SKFractalGeometry;
  const rng = random(32987);
  const clamp = value => Math.max(0, Math.min(1, value));

  function makePrint() {
    // Outline in the original portrait's 480 × 640 coordinate space.
    ink.setTransform(density, 0, 0, density, 0, 0);
    ink.save();
    ink.translate(6, -13);
    ink.scale(1.13, 1.13);
    ink.clip(new Path2D('M0 591 L22 523 Q38 431 84 397 L191 345 L185 309 Q172 289 166 264 Q153 251 151 217 Q147 181 158 188 Q153 109 193 73 Q219 46 258 46 Q301 50 331 91 Q349 124 349 187 Q365 182 362 211 Q351 270 336 265 L329 304 Q327 325 344 331 L380 348 L427 379 L480 408 L480 640 L0 640Z'));
    ink.drawImage(image, 0, 0, 480, 640);
    ink.restore();
    // Two diagonal waves simulate a halftone screen in the middle tones.
    const pixels = ink.getImageData(0, 0, source.width, source.height);
    const data = pixels.data;
    const wave = Array.from({length: source.width + source.height + 1}, (_, i) =>
      Math.cos(i * 2 * Math.PI / (density * 4.7)));
    for (let y = 0; y < source.height; y++) {
      for (let x = 0; x < source.width; x++) {
        const pos = (y * source.width + x) * 4;
        if (!data[pos + 3]) continue;
        const light = (data[pos] * .26 + data[pos + 1] * .62 + data[pos + 2] * .12) / 255;
        const tone = clamp((light - .34) * 1.61);
        const dots = (wave[x + y] + wave[x - y + source.height]) * .5;
        const grey = 12 + tone * 229 + dots * (13 + 115 * tone * (1 - tone)) + (rng() - .5) * 16;
        data[pos] = grey + 3;
        data[pos + 1] = grey + 2;
        data[pos + 2] = grey - 2;
      }
    }
    ink.putImageData(pixels, 0, 0);
  }
  const facets = create(width, height, 8025, mobile ? 220 : 320).map(leaf => {
    const {x, y} = leaf.centroid;
    const path = new Path2D();
    for (const point of leaf.points) path.lineTo(point.x, point.y);
    path.closePath();
    const breakLine = 409 + Math.sin(y / 63) * 19 - Math.max(0, y - 300) * .42;
    const side = clamp((x - breakLine + 46) / 130);
    const scattered = side > 0 && rng() < .28 + side * .72;
    const offset = scattered ? (8 + 140 * rng()) * side : 0;
    return {
      path, x, y, offset, spin: (rng() - .5) * 2.4, dy: (rng() - .65) * 146,
      fall: .34 + rng() * .65, scale: .32 + rng() * .57,
      distance: Math.hypot(x - 295, y - 238), delay: rng() * .27,
      accent: scattered && rng() < .22
    };
  });
  const loose = Array.from({length: 104}, () => {
    const x = 385 + rng() * 211;
    return { x, y: 50 + rng() * 480, radius: 1 + (1 - (x - 385) / 235) * rng() * 20,
      turn: rng() * 6.28, color: rng() < .54 ? '#ff5427' : rng() < .45 ? '#eeeeea' : '#191918' };
  });
  let active = false, amount = 0, frame = 0, lastTime = 0;
  let pointerX = -999, pointerY = -999, hover = 0, desiredHover = 0;
  function draw() {
    ctx.clearRect(0, 0, width, height);
    // Keep resting facets seamless by clipping only the pieces in motion.
    const lifted = [];
    const holes = new Path2D();
    for (const f of facets) {
      const travel = clamp((amount - f.delay) / .73);
      const near = clamp(1 - Math.hypot(pointerX - f.x, pointerY - f.y) / 107) * hover;
      const shift = f.offset + travel * (72 + f.distance * .52) * f.fall + near * 26;
      if (shift < .35) continue;
      lifted.push({ f, shift, travel, near });
      holes.addPath(f.path);
    }
    ctx.drawImage(source, 0, 0, width, height);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill(holes);
    ctx.restore();
    for (const { f, shift, travel, near } of lifted) {
      const fraction = Math.min(1, f.offset / 85 + travel + near * .28);
      const angle = Math.atan2(f.y - 238, f.x - 295) * travel;
      const zoom = 1 - (1 - f.scale) * fraction;
      ctx.save();
      ctx.translate(f.x + Math.cos(angle) * shift, f.y + f.dy * fraction + Math.sin(angle) * shift);
      ctx.rotate(f.spin * fraction);
      ctx.scale(zoom, zoom);
      ctx.translate(-f.x, -f.y);
      ctx.clip(f.path);
      if (f.accent) {
        ctx.fillStyle = '#ff5427';
        ctx.fill(f.path);
      } else ctx.drawImage(source, 0, 0, width, height);
      ctx.restore();
    }
    for (const flake of loose) {
      const r = flake.radius;
      ctx.save();
      ctx.translate(flake.x + amount * 42, flake.y - amount * r * 2);
      ctx.rotate(flake.turn + amount);
      ctx.fillStyle = flake.color;
      ctx.beginPath();
      ctx.moveTo(-r * .7, -r * .5);
      ctx.lineTo(r, -r * .7);
      ctx.lineTo(-r * .15, r * .8);
      ctx.fill();
      ctx.restore();
    }
  }
  function tick(time) {
    frame = 0;
    const step = Math.min(48, time - lastTime || 16);
    lastTime = time;
    const target = active ? 1 : 0;
    const speed = reduced.matches ? 1 : 1 - Math.exp(-step / 162);
    amount += (target - amount) * speed;
    hover += (desiredHover - hover) * Math.min(1, speed * 2.9);
    if (Math.abs(target - amount) < .002) amount = target;
    if (Math.abs(desiredHover - hover) < .002) hover = desiredHover;
    draw();
    if (target !== amount || hover !== desiredHover) schedule();
  }
  function schedule() {
    if (!frame) frame = scope.frame(tick);
  }
  function ready() {
    if (scope.signal.aborted || !image.naturalWidth || !canvas.hidden) return;
    try { makePrint(); draw(); } catch { return; }
    plate.classList.add('printed');
    canvas.hidden = button.hidden = false;
  }
  button.addEventListener('click', () => {
    active = !active;
    desiredHover = 0;
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? 'Kokoa kuva' : 'Hajota kuva';
    schedule();
  });
  plate.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduced.matches || active || event.target.closest('button')) return;
    const rect = canvas.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) * width / rect.width;
    pointerY = (event.clientY - rect.top) * height / rect.height;
    desiredHover = 1;
    schedule();
  });
  function rest() { desiredHover = 0; schedule(); }
  plate.addEventListener('pointerleave', rest);
  button.addEventListener('pointerenter', rest);
  reduced.addEventListener('change', rest);
  if (image.complete) ready();
  else image.addEventListener('load', ready, { once: true });
});
