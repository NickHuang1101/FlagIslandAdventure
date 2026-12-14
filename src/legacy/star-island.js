"use strict";

export function playStarIsland(canvas, controls, status, win, chefOutfit = false, attach3d = null) {
  const ctx = canvas.getContext("2d");
  const width = 640;
  const height = 340;
  const world = 1320;
  const shore = [[0, 310, 286], [365, 685, 286], [740, 1050, 286], [1105, world, 286]];
  const land = [...shore, [145, 215, 226], [483, 566, 213], [835, 910, 223]];
  const crossings = shore.slice(0, -1).map((platform, index) => [platform[1], shore[index + 1][0]]);
  const stars = [[180, 200], [525, 188], [874, 197]];
  const found = new Set();
  const player = { x: 54, feet: 286, speed: 0, grounded: true, facing: 1 };
  let checkpoint = player.x;
  let frame;
  let previous;
  let finished = false;
  const held = { left: false, right: false };
  const tapUntil = { left: 0, right: 0 };
  let jumpUntil = -Infinity;
  let lastGrounded = -Infinity;
  let shoreHop = 0;

  canvas.width = width;
  canvas.height = height;
  // When a 3D view is attached it draws the level; this file keeps the physics.
  const in3d = Boolean(attach3d?.({
    level: { land, stars, world, crossings },
    snapshot: () => ({ player, found }),
  }));
  const score = () => "星星 " + found.size + " / " + stars.length;
  const report = text => { status.textContent = score() + (text ? "　" + text : ""); };
  report();

  for (const direction of ["left", "right"]) {
    const button = controls[direction];
    button.addEventListener("pointerdown", event => {
      button.setPointerCapture?.(event.pointerId);
      held[direction] = true;
      tapUntil[direction] = performance.now() + 100;
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(type, () => { held[direction] = false; });
    }
    button.addEventListener("click", event => {
      if (!event.detail) tapUntil[direction] = performance.now() + 140;
    });
  }
  const queueJump = () => { jumpUntil = performance.now() + 130; };
  controls.jump.addEventListener("pointerdown", queueJump);
  controls.jump.addEventListener("click", event => {
    if (!event.detail) queueJump();
  });

  const keys = new Set();
  const movementKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyA", "KeyD", "KeyW"];
  function keyDown(event) {
    if (!movementKeys.includes(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
    if (!event.repeat && ["ArrowUp", "Space", "KeyW"].includes(event.code)) queueJump();
  }
  function keyUp(event) { keys.delete(event.code); }
  function clearInput() {
    keys.clear();
    held.left = held.right = false;
    tapUntil.left = tapUntil.right = 0;
    jumpUntil = -Infinity;
  }
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", clearInput);

  function stop() {
    finished = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("keydown", keyDown);
    window.removeEventListener("keyup", keyUp);
    window.removeEventListener("blur", clearInput);
  }

  function step(dt, now) {
    const left = held.left || tapUntil.left > now || keys.has("ArrowLeft") || keys.has("KeyA");
    const right = held.right || tapUntil.right > now || keys.has("ArrowRight") || keys.has("KeyD");
    const direction = Number(right) - Number(left);
    if (direction) {
      player.facing = direction;
      shoreHop = 0;
    }
    if (player.grounded) lastGrounded = now;
    if (now <= jumpUntil && now - lastGrounded <= 105) {
      if (!direction && player.feet >= 270) {
        const nearShore = crossings.some(([west, east]) => player.facing === 1
          ? player.x >= west - 58 && player.x <= west + 26
          : player.x <= east + 58 && player.x >= east - 26);
        if (nearShore) shoreHop = player.facing;
      }
      player.speed = -595;
      lastGrounded = -Infinity;
      jumpUntil = -Infinity;
    }
    player.x = Math.max(13, Math.min(world - 13, player.x + (direction || shoreHop) * 238 * dt));
    const lastFeet = player.feet;
    player.speed += 1470 * dt;
    player.feet += player.speed * dt;
    player.grounded = false;
    if (player.speed >= 0) {
      let surface;
      for (const platform of land) {
        const [start, end, y] = platform;
        if (player.x + 7 >= start && player.x - 7 <= end && lastFeet <= y + .2 && player.feet >= y
          && (!surface || y < surface[2])) surface = platform;
      }
      if (surface) {
        player.feet = surface[2];
        player.speed = 0;
        player.grounded = true;
        shoreHop = 0;
        if (surface[2] === 286) checkpoint = Math.max(checkpoint, surface[0] + 28);
      }
    }
    stars.forEach(([x, y], index) => {
      if (!found.has(index) && Math.abs(player.x - x) < 25 && Math.abs(player.feet - 19 - y) < 27) {
        found.add(index);
        report("拿到一顆星！");
      }
    });
    if (player.feet > height + 42) {
      Object.assign(player, { x: checkpoint, feet: 286, speed: 0, grounded: true });
      shoreHop = 0;
      jumpUntil = -Infinity;
      report("回到安全的地方，繼續跳！");
    }
    if (player.x >= 1250) {
      if (found.size === stars.length) {
        stop();
        win();
      } else {
        report("還差 " + (stars.length - found.size) + " 顆星，往回找找。");
      }
    }
  }

  function star(x, y, radius) {
    ctx.beginPath();
    for (let point = 0; point < 10; point++) {
      const angle = Math.PI * point / 5 - Math.PI / 2;
      const r = point % 2 ? radius * .47 : radius;
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r;
      if (point) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "#ffe485";
    ctx.strokeStyle = "#af6749";
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }

  function draw(now) {
    const camera = Math.min(world - width, Math.max(0, player.x - 220));
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#38356d");
    sky.addColorStop(1, "#b2a9dd");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#fff0b3";
    ctx.beginPath();
    ctx.arc(486 - camera * .12, 76, 29, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 26; i++) {
      const x = (i * 137 + 45 - camera * .17 + width) % width;
      ctx.fillRect(x, 23 + i * 43 % 135, i % 3 ? 2 : 4, i % 3 ? 2 : 4);
    }
    ctx.fillStyle = "#5964a6";
    for (let x = -110; x < width; x += 174) {
      ctx.beginPath();
      ctx.ellipse(x - camera * .09, 271, 138, 90, 0, Math.PI, 2 * Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = "#478ba5";
    ctx.fillRect(0, 310, width, 30);
    ctx.strokeStyle = "#a5d9dc";
    for (let i = 0; i < 18; i++) {
      const x = (i * 57 - camera + world) % width;
      ctx.beginPath();
      ctx.moveTo(x, 314 + i % 3 * 8);
      ctx.lineTo(x + 17, 314 + i % 3 * 8);
      ctx.stroke();
    }
    for (const [start, end, y] of land) {
      const x = start - camera;
      ctx.fillStyle = y === 286 ? "#875b82" : "#ac7b9a";
      ctx.fillRect(x, y, end - start, y === 286 ? height - y : 17);
      ctx.fillStyle = "#9fdbb4";
      ctx.fillRect(x, y, end - start, 8);
    }
    ctx.fillStyle = "#ffdf83";
    for (const [west, east] of crossings) {
      ctx.fillRect(west - camera - 19, 282, 12, 4);
      ctx.fillRect(east - camera + 7, 282, 12, 4);
    }
    stars.forEach(([x, y], index) => {
      if (!found.has(index)) star(x - camera, y + Math.sin(now / 220 + index) * 3, 15);
    });
    const flag = 1254 - camera;
    ctx.fillStyle = "#f8f0df";
    ctx.fillRect(flag, 219, 4, 67);
    ctx.fillStyle = "#ec9cc9";
    ctx.beginPath();
    ctx.moveTo(flag + 4, 219);
    ctx.lineTo(flag + 38, 232);
    ctx.lineTo(flag + 4, 246);
    ctx.fill();

    const x = player.x - camera;
    ctx.fillStyle = "#2b2a53";
    ctx.fillRect(x - 10, player.feet - 6, 8, 6);
    ctx.fillRect(x + 2, player.feet - 6, 8, 6);
    ctx.fillStyle = chefOutfit ? "#fff8ea" : "#67c7bd";
    ctx.fillRect(x - 12, player.feet - 24, 24, 18);
    ctx.fillStyle = "#ffd29c";
    ctx.beginPath();
    ctx.arc(x, player.feet - 29, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#544069";
    if (chefOutfit) {
      ctx.fillStyle = "#fff8ea";
      ctx.fillRect(x - 10, player.feet - 45, 20, 8);
      ctx.beginPath();
      ctx.arc(x, player.feet - 46, 8, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "#544069";
    } else {
      ctx.fillRect(x - 9, player.feet - 40, 17, 6);
    }
    ctx.fillRect(x + player.facing * 5, player.feet - 31, 3, 3);
    ctx.fillStyle = "#ffdc80";
    ctx.fillRect(x - 7, player.feet - 22, 14, 4);
  }

  function tick(now) {
    const dt = Math.min(.025, previous === undefined ? 0 : (now - previous) / 1000);
    previous = now;
    step(dt, now);
    if (finished) return;
    if (!in3d) draw(now);
    frame = requestAnimationFrame(tick);
  }
  if (!in3d) draw(0);
  frame = requestAnimationFrame(tick);
  return stop;
}
