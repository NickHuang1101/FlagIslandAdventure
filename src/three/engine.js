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
    view.update(dt, timer.getElapsed());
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
