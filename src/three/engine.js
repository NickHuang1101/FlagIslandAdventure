// One shared WebGL renderer for every 3D view.
//
// The legacy game rebuilds #game with innerHTML on every state change, so a
// view is "mounted" by moving the single renderer canvas into the new
// container.  When the canvas is no longer in the document the render loop
// stops by itself and the view is disposed.
import * as THREE from "three";

let renderer = null;
let unavailable = false;
let current = null;
let observer = null;
const timer = new THREE.Timer();

export const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export function getRenderer() {
  if (renderer || unavailable) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch (error) {
    unavailable = true;
    console.warn("WebGL 無法使用，改用 2D 畫面。", error);
    showNoWebGLNotice();
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = "three-canvas";
  renderer.domElement.setAttribute("aria-hidden", "true");
  return renderer;
}

function stopLoop() {
  renderer?.setAnimationLoop(null);
  observer?.disconnect();
  observer = null;
  current?.view.dispose?.();
  current = null;
}

/**
 * Put the shared canvas into `container` and start rendering `view`.
 * view: { scene, camera, resize(w, h), update(dt, time), dispose() }
 * Returns false when WebGL is not available so the caller can fall back.
 */
export function mount(container, view, before = container.firstChild) {
  const r = getRenderer();
  if (!r) return false;
  if (current && current.view !== view) current.view.dispose?.();
  observer?.disconnect();
  container.insertBefore(r.domElement, before);
  current = { view, container };

  const resize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    r.setSize(width, height, false);
    view.resize(width, height);
  };
  observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  r.setAnimationLoop(timestamp => {
    if (!r.domElement.isConnected) return stopLoop();
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), 0.1);
    try { view.update(dt, timer.getElapsed()); } catch (error) { console.error("3D update failed", error); }
    r.render(view.scene, view.camera);
  });
  return true;
}

/** Standard bright cartoon lighting. */
export function addLights(scene, { sun = 2.4, sky = 1.5, shadowSize = 12 } = {}) {
  const hemi = new THREE.HemisphereLight("#ffffff", "#5aa3c9", sky);
  scene.add(hemi);
  const light = new THREE.DirectionalLight("#fff4dc", sun);
  light.position.set(-6, 12, 8);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  const cam = light.shadow.camera;
  cam.left = cam.bottom = -shadowSize;
  cam.right = cam.top = shadowSize;
  cam.near = 1;
  cam.far = 40;
  light.shadow.bias = -0.0015;
  scene.add(light, light.target);
  return light;
}

const emojiTextures = new Map();
/** A camera-facing sprite that shows an emoji (used for small markers). */
export function emojiSprite(emoji, size = 1) {
  let texture = emojiTextures.get(emoji);
  if (!texture) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.font = "96px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(emoji, 64, 72);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    emojiTextures.set(emoji, texture);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(size, size, size);
  return sprite;
}

export function disposeTree(root) {
  root.traverse(node => {
    if (node.isSprite) node.material.dispose();
    if (node.userData.ownGeometry) node.geometry?.dispose();
    if (node.userData.ownMaterial) node.material?.dispose();
  });
}

/** Tell the player why they see the 2D fallback instead of the 3D world. */
function showNoWebGLNotice() {
  if (document.querySelector(".no-webgl")) return;
  const notice = document.createElement("p");
  notice.className = "no-webgl";
  notice.setAttribute("role", "note");
  notice.innerHTML = "⚠️ 這個瀏覽器沒有開啟 3D（WebGL），所以先顯示 2D 版。<br>"
    + "Chrome／Edge：設定 → 系統 → 開啟「使用圖形加速」（硬體加速），重新啟動瀏覽器後就會看到 3D。";
  document.querySelector("main")?.prepend(notice);
}

const groundTextures = new Map();
/**
 * A soft, seamless ground texture so floors read as one natural surface
 * instead of a checkerboard. kind: "grass" | "wood" | "sand" | "stone" | "dirt" | "water".
 */
export function groundTexture(color, kind = "grass", repeat = 4) {
  const key = color + kind + repeat;
  if (groundTextures.has(key)) return groundTextures.get(key);
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const base = new THREE.Color(color);
  const shade = amount => "#" + base.clone().offsetHSL(0, 0, amount).getHexString();
  ctx.fillStyle = shade(0);
  ctx.fillRect(0, 0, size, size);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // draw a shape at x,y and its wrapped copies so the texture tiles seamlessly
  const wrap = (x, y, draw) => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(x + dx, y + dy);
  };
  if (kind === "wood") {
    for (let y = 0; y < size; y += 32) {
      ctx.fillStyle = shade(random() * 0.06 - 0.03);
      ctx.fillRect(0, y, size, 30);
      ctx.fillStyle = shade(-0.08);
      ctx.fillRect(0, y + 30, size, 2);
      const joint = Math.floor(random() * size);
      ctx.fillRect(joint, y, 2, 30);
    }
  } else if (kind === "stone") {
    for (let i = 0; i < 26; i++) {
      const x = random() * size, y = random() * size, r = 14 + random() * 18;
      ctx.fillStyle = shade(random() * 0.08 - 0.04);
      wrap(x, y, (px, py) => { ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.8, random(), 0, Math.PI * 2); ctx.fill(); });
    }
  } else if (kind === "water") {
    ctx.strokeStyle = shade(0.12);
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      const x = random() * size, y = random() * size;
      wrap(x, y, (px, py) => { ctx.beginPath(); ctx.arc(px, py, 10, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); });
    }
  } else {
    // grass / sand / dirt: soft blotches and tiny specks
    for (let i = 0; i < 40; i++) {
      const x = random() * size, y = random() * size, r = 18 + random() * 30;
      ctx.fillStyle = shade(random() * 0.07 - 0.035);
      ctx.globalAlpha = 0.55;
      wrap(x, y, (px, py) => { ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); });
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 260; i++) {
      const x = random() * size, y = random() * size;
      ctx.fillStyle = shade(kind === "grass" ? (random() < 0.5 ? -0.12 : 0.1) : random() * 0.16 - 0.08);
      if (kind === "grass") ctx.fillRect(x, y, 2, 6);
      else ctx.fillRect(x, y, 2, 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 4;
  groundTextures.set(key, texture);
  return texture;
}
