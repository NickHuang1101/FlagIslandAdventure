// 3D views for 賽車島 (three-lane race) and 星光跳跳島 (side-scrolling jumps).
//
// The legacy code still runs the rules: the race's steering buttons decide
// every move, and star-island.js keeps its own physics.  These views only draw.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { addLights, disposeTree, mount, reducedMotion } from "./engine.js";
import { instance, loadLibrary } from "./models.js";
import { createPad, KEYS, touchOnly } from "./controls.js";

const LANE = 1.7;
const ROW = 3.2;

function checker(columns = 8, rows = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = columns * 16;
  canvas.height = rows * 16;
  const ctx = canvas.getContext("2d");
  for (let x = 0; x < columns; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = (x + y) % 2 ? "#222" : "#fff";
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function starShape(outer = 0.32, inner = 0.14) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
}

class BaseView {
  constructor(sky) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(sky);
    this.camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 200);
    this.sun = addLights(this.scene, { sun: 2.3, sky: 1.6, shadowSize: 14 });
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.calm = reducedMotion();
    this.ready = Promise.all(["characters", "games", "furniture"].map(loadLibrary))
      .then(([characters, games, furniture]) => { this.libs = { characters, games, furniture }; });
  }

  model(library, name, scale = 1) {
    const object = instance(this.libs[library], name);
    object.scale.setScalar(scale);
    return object;
  }

  clear() {
    for (const child of [...this.root.children]) {
      disposeTree(child);
      this.root.remove(child);
    }
  }

  controlsFor(canvas) {
    if (this.controls?.domElement === canvas) return;
    this.controls?.dispose();
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 20;
    this.controls.maxPolarAngle = 1.45;
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Move camera and target together so the player keeps the chosen view angle. */
  follow(point, dt) {
    const delta = point.clone().sub(this.controls.target).multiplyScalar(Math.min(1, dt * 5));
    this.controls.target.add(delta);
    this.camera.position.add(delta);
  }

  dispose() {
    this.controls?.dispose();
    this.controls = null;
    this.container = null;
    window.removeEventListener("keydown", this.onKey);
  }
}

// ------------------------------------------------------------------ 賽車島

class RaceView extends BaseView {
  constructor() {
    super("#bfe9ff");
    this.scene.fog = new THREE.Fog("#bfe9ff", 25, 70);
    this.input = { up: false, down: false, left: false, right: false };
    this.held = {};
    this.onKey = event => {
      const direction = KEYS[event.code];
      if (!direction || event.repeat || event.target.closest?.("input, textarea, select")) return;
      event.preventDefault();
      this.press(direction);
    };
  }

  attach(holder, data) {
    this.container = holder;
    this.data = data;
    holder.append(createPad(this.input, "開車方向"));
    const help = document.createElement("p");
    help.className = "sail-help";
    help.setAttribute("aria-hidden", "true");
    help.textContent = touchOnly() ? "◀ ▶ 換車道・▲ 直走・拖曳轉視角" : "← → 換車道・↑ 直走・拖曳轉視角";
    holder.append(help);
    window.addEventListener("keydown", this.onKey);
    this.ready.then(() => {
      if (this.container === holder) this.build();
    });
  }

  press(direction) {
    const index = { left: 0, up: 1, right: 2 }[direction];
    const button = this.data?.steering[index];
    if (button && !button.disabled) button.click();
  }

  build() {
    this.clear();
    const { course } = this.data;
    const length = (course.length + 3) * ROW;
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(80, length + 60), new THREE.MeshStandardMaterial({ color: "#8fd36e", roughness: 1 }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -0.02, -length / 2 + 10);
    grass.receiveShadow = true;
    this.root.add(grass);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 3 + 0.6, length + 10), new THREE.MeshStandardMaterial({ color: "#4a5363", roughness: 0.9 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -length / 2 + 4);
    road.receiveShadow = true;
    this.root.add(road);
    const paint = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
    for (let z = 4; z > -length; z -= 1.6) {
      for (const x of [-LANE / 2, LANE / 2]) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.8), paint);
        dash.position.set(x, 0.01, z);
        this.root.add(dash);
      }
    }
    // red and white kerbs
    for (let i = 0; i * 0.8 < length + 6; i++) {
      for (const side of [-1, 1]) {
        const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.8),
          new THREE.MeshStandardMaterial({ color: i % 2 ? "#ffffff" : "#e8352b" }));
        kerb.position.set(side * (LANE * 1.5 + 0.45), 0.04, 4 - i * 0.8);
        this.root.add(kerb);
      }
    }
    course.forEach((lanes, index) => {
      for (const lane of lanes) {
        const cone = this.model("games", "cone", 1.3);
        cone.position.set((lane - 1) * LANE, 0, -(index + 1) * ROW);
        cone.userData.row = index + 1;
        cone.userData.lane = lane;
        this.root.add(cone);
      }
    });
    const finish = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 3 + 0.6, 1.2), new THREE.MeshStandardMaterial({ map: checker(), roughness: 0.8 }));
    finish.rotation.x = -Math.PI / 2;
    finish.position.set(0, 0.015, -course.length * ROW);
    this.root.add(finish);
    const arch = new THREE.Group();
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.2, 10), new THREE.MeshStandardMaterial({ color: "#ffd23f" }));
      post.position.set(side * (LANE * 1.5 + 0.6), 1.6, 0);
      arch.add(post);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(LANE * 3 + 1.4, 0.6, 0.1), new THREE.MeshStandardMaterial({ map: checker(16, 3) }));
    banner.position.y = 3.1;
    arch.add(banner);
    arch.position.z = -course.length * ROW;
    this.root.add(arch);
    for (let i = 0; i < 26; i++) {
      const tree = this.model("furniture", i % 3 ? "small-tree" : "tree", 1.6);
      const side = i % 2 ? 1 : -1;
      tree.position.set(side * (5.5 + (i % 4) * 1.3), 0, 4 - i * 1.6);
      this.root.add(tree);
    }
    this.car = new THREE.Group();
    const body = this.model("games", "racecar", 1.2);
    body.rotation.y = Math.PI;
    const driver = this.model("characters", this.data.chef ? "chef-hero" : "hero", 0.55);
    driver.position.set(0, 0.22, 0.05);
    driver.rotation.y = Math.PI;
    this.car.add(body, driver);
    this.root.add(this.car);
    const { lane, distance } = this.data.state();
    this.car.position.set((lane - 1) * LANE, 0, -distance * ROW);
    this.shown = { lane, distance };
    this.crash = 0;
    this.camera.position.set(this.car.position.x * 0.5, 4.2, this.car.position.z + 7.5);
    this.controls.target.set(0, 0.6, this.car.position.z - 3);
    this.controls.update();
  }

  update(dt, time) {
    if (!this.car) return;
    for (const direction of ["left", "up", "right"]) {
      if (this.input[direction] && !this.held[direction]) this.press(direction);
      this.held[direction] = this.input[direction];
    }
    const { lane, distance } = this.data.state();
    if (distance > this.shown.distance && this.data.course[distance - 1]?.includes(lane)) this.crash = 1;
    this.shown = { lane, distance };
    const target = new THREE.Vector3((lane - 1) * LANE, 0, -distance * ROW);
    const before = this.car.position.clone();
    this.car.position.lerp(target, Math.min(1, dt * 4));
    const moved = this.car.position.clone().sub(before);
    this.car.rotation.y = THREE.MathUtils.clamp(-moved.x * 6, -0.5, 0.5);
    this.crash = Math.max(0, this.crash - dt * 1.5);
    this.car.rotation.z = Math.sin(time * 30) * 0.12 * this.crash;
    this.car.position.y = this.crash * 0.15 * Math.abs(Math.sin(time * 20));
    for (const cone of this.root.children) {
      if (cone.userData.row === undefined) continue;
      const hit = cone.userData.row <= distance && cone.userData.lane === lane && cone.userData.row === distance;
      cone.rotation.z += ((hit ? 1.2 : 0) - cone.rotation.z) * Math.min(1, dt * 8);
    }
    this.follow(this.car.position.clone().add(new THREE.Vector3(-this.car.position.x * 0.5, 0.6, -3)), dt);
    this.controls.update();
  }
}

// ------------------------------------------------------------------ 星光跳跳島

const SCALE = 1 / 40;
const toX = px => px * SCALE;
const toY = feet => (286 - feet) * SCALE;

class StarView extends BaseView {
  constructor() {
    super("#38356d");
    this.scene.fog = new THREE.Fog("#5a5596", 20, 60);
  }

  attach(holder, data) {
    this.container = holder;
    this.data = data;
    this.ready.then(() => {
      if (this.container === holder) this.build();
    });
  }

  build() {
    this.clear();
    const { land, stars, world } = this.data.level;
    const width = toX(world);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(width + 60, 40), new THREE.MeshStandardMaterial({ color: "#478ba5", roughness: 0.25 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(width / 2, -0.9, 0);
    this.root.add(water);
    this.water = water;
    const rock = new THREE.MeshStandardMaterial({ color: "#875b82", roughness: 0.9 });
    const ledge = new THREE.MeshStandardMaterial({ color: "#ac7b9a", roughness: 0.9 });
    const grass = new THREE.MeshStandardMaterial({ color: "#9fdbb4", roughness: 0.8 });
    for (const [start, end, y] of land) {
      const shore = y === 286;
      const w = toX(end - start);
      const h = shore ? 2.2 : 0.42;
      const top = toY(y);
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, shore ? 3 : 1.6), shore ? rock : ledge);
      block.position.set(toX(start) + w / 2, top - h / 2, 0);
      block.castShadow = block.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.12, (shore ? 3 : 1.6) + 0.04), grass);
      cap.position.set(block.position.x, top - 0.05, 0);
      cap.receiveShadow = true;
      this.root.add(block, cap);
      if (shore) {
        for (let x = toX(start) + 0.6; x < toX(end) - 0.4; x += 1.7) {
          const plant = this.model("furniture", ["tulip", "flower", "bush"][Math.round(x) % 3], 0.6);
          plant.position.set(x, top, -1.1);
          this.root.add(plant);
        }
      }
    }
    // yellow take-off marks at each shore edge
    const mark = new THREE.MeshStandardMaterial({ color: "#ffdf83", emissive: "#ffdf83", emissiveIntensity: 0.4 });
    for (const [west, east] of this.data.level.crossings) {
      for (const x of [west - 13, east + 13]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 2.8), mark);
        line.position.set(toX(x), 0.02, 0);
        this.root.add(line);
      }
    }
    const geometry = starShape();
    const starMaterial = new THREE.MeshStandardMaterial({ color: "#ffe485", emissive: "#ffcc33", emissiveIntensity: 0.6, roughness: 0.3 });
    this.stars = stars.map(([x, y]) => {
      const star = new THREE.Mesh(geometry, starMaterial);
      star.position.set(toX(x), toY(y + 19), 0);
      this.root.add(star);
      return star;
    });
    // flag at the finish
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 8), new THREE.MeshStandardMaterial({ color: "#f8f0df" }));
    pole.position.set(toX(1256), 0.9, 0);
    const flag = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.9, -0.3, 0), new THREE.Vector3(0, -0.65, 0)]),
    new THREE.MeshStandardMaterial({ color: "#ec9cc9", side: THREE.DoubleSide }));
    flag.position.set(toX(1256) + 0.04, 1.75, 0);
    this.root.add(pole, flag);
    // night sky: moon, stars and distant hills
    const moon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 18, 12), new THREE.MeshBasicMaterial({ color: "#fff0b3" }));
    moon.position.set(width * 0.6, 9, -22);
    this.root.add(moon);
    const dots = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    for (let i = 0; i < 90; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05 + (i % 3) * 0.03, 6, 4), dots);
      dot.position.set((i * 37) % (width + 30) - 15, 3 + ((i * 13) % 12), -20 - (i % 5));
      this.root.add(dot);
    }
    const hill = new THREE.MeshStandardMaterial({ color: "#5964a6", roughness: 1 });
    for (let x = -6; x < width + 10; x += 6) {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), hill);
      bump.scale.y = 0.7;
      bump.position.set(x, -0.9, -12 - (x % 4));
      this.root.add(bump);
    }
    this.hero = this.model("characters", this.data.chef ? "chef-hero" : "hero", 0.85);
    this.root.add(this.hero);
    const { player } = this.data.snapshot();
    this.hero.position.set(toX(player.x), toY(player.feet), 0);
    this.camera.position.set(this.hero.position.x + 1.5, 2.4, 7);
    this.controls.target.set(this.hero.position.x + 1.5, 1, 0);
    this.controls.update();
  }

  update(dt, time) {
    if (!this.hero) return;
    const { player, found } = this.data.snapshot();
    this.hero.position.set(toX(player.x), toY(player.feet), 0);
    const turn = player.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.hero.rotation.y += (turn - this.hero.rotation.y) * Math.min(1, dt * 12);
    this.hero.rotation.x = player.grounded ? 0 : -0.15;
    this.stars.forEach((star, index) => {
      star.visible = !found.has(index);
      star.rotation.y = time * (this.calm ? 0.6 : 2);
      star.position.y = toY(this.data.level.stars[index][1] + 19) + Math.sin(time * 3 + index) * 0.06;
    });
    this.water.position.y = -0.9 + Math.sin(time * 1.5) * 0.04;
    this.follow(new THREE.Vector3(this.hero.position.x + 1.5, 1 + Math.max(0, this.hero.position.y) * 0.4, 0), dt);
    this.controls.update();
  }
}

// ------------------------------------------------------------------ mounting

const views = {};

function stage(before, className) {
  const holder = document.createElement("div");
  holder.className = className;
  before.before(holder);
  return holder;
}

/** 賽車島: 3D race above the game's steering buttons. */
export function mountRace(track, data) {
  views.race ??= new RaceView();
  const holder = stage(track, "game-stage race-stage");
  if (!mount(holder, views.race)) {
    holder.remove();
    return false;
  }
  track.classList.add("three-hidden");
  views.race.controlsFor(holder.querySelector(".three-canvas"));
  views.race.attach(holder, data);
  return true;
}

/**
 * 星光跳跳島: returns a renderer for star-island.js, or null without WebGL.
 * The canvas game keeps running its physics and calls `frame()` instead of drawing.
 */
export function mountStarIsland(canvas, data) {
  views.star ??= new StarView();
  const holder = stage(canvas, "game-stage star-stage");
  if (!mount(holder, views.star)) {
    holder.remove();
    return false;
  }
  canvas.classList.add("three-hidden");
  views.star.controlsFor(holder.querySelector(".three-canvas"));
  const help = document.createElement("p");
  help.className = "sail-help";
  help.setAttribute("aria-hidden", "true");
  help.textContent = "用下面的左右和跳躍玩・拖曳轉視角";
  holder.append(help);
  views.star.attach(holder, data);
  return true;
}
