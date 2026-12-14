// 3D boards for the grid mini games: 夜島 (clovers), 甜島 (rolling candy),
// 果島 (fruit), 水島 (rowing) and 花島 (planting).
//
// The game's own `.field` buttons still decide every move; this view draws
// them in 3D, moves the hero to the `.walker`, and turns taps, arrow keys and
// the touch pad into clicks on the right cell button.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { addLights, disposeTree, emojiSprite, mount, reducedMotion } from "./engine.js";
import { instance, loadCharacters, loadLibrary } from "./models.js";
import { createPad, KEYS, touchOnly } from "./controls.js";

// emoji -> [library, model, scale]
const MODELS = {
  "🍀": ["games", "clover4", 2.2], "☘️": ["games", "clover3", 1.4], "⚠️": ["games", "warning", 1],
  "🌳": ["world", "prop_fruit", 1.1], "🍎": ["games", "apple", 1.6], "🏁": ["games", "dock", 1],
  "🪨": ["furniture", "rock", 1], "🪣": ["games", "well", 1], "🟫": ["games", "soil", 1],
  "🌱": ["games", "sprout", 1], "🌸": ["games", "bloom", 1],
  "🧰": ["games", "chest", 1], "×": "xmark", "⛏️": "mound", "·": "hole", "🕳️": "hole", "✓": "hole",
};
// simple shapes drawn directly in Three.js
const SHAPES = {
  xmark() {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ color: "#e8352b", roughness: 0.6 });
    for (const angle of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.14), material);
      bar.rotation.y = angle;
      bar.position.y = 0.03;
      group.add(bar);
    }
    return group;
  },
  mound() {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: "#e2b878", roughness: 1 }));
    mound.scale.y = 0.45;
    mound.castShadow = true;
    return mound;
  },
  hole() {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshStandardMaterial({ color: "#4a3020", roughness: 1 }));
    hole.rotation.x = -Math.PI / 2;
    hole.position.y = 0.02;
    return hole;
  },
};
const BOARDS = {
  night: { tiles: ["#3f7a5a", "#376e51"], sky: "#1d2b52", ground: "#2c5a43", dark: true },
  sweet: { tiles: ["#ffd1e6", "#ffbcd9"], sky: "#ffe6f2", ground: "#f7a8cc" },
  fruit: { tiles: ["#a6dd82", "#97d274"], sky: "#d9f5c4", ground: "#7cbf5e" },
  water: { tiles: ["#4fb8f0", "#46a9e0"], sky: "#c9f1ff", ground: "#3a86d4", water: true },
  flower: { tiles: ["#c8a46a", "#bb9660"], sky: "#e9f7d8", ground: "#8fcf6a" },
  cabin: { tiles: ["#c58a52", "#b77d48"], sky: "#bfe9ff", ground: "#3a9ad9", water: true, deck: true },
  treasure: { tiles: ["#8fd16a", "#82c45e"], sky: "#d4f3ff", ground: "#7cc957", under: ["#8a6040", "#7d5638"] },
  dig: { tiles: ["#e8c27e", "#dfb672"], sky: "#c9efff", ground: "#f3d9a0", beach: true },
};
const tileGeometry = new THREE.BoxGeometry(0.98, 0.14, 0.98);
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

class FieldView {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 100);
    this.sun = addLights(this.scene, { shadowSize: 7 });
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.input = { up: false, down: false, left: false, right: false };
    this.held = {};
    this.calm = reducedMotion();
    this.ready = Promise.all([loadLibrary("games"), loadLibrary("world"), loadLibrary("furniture"), loadCharacters()])
      .then(([games, world, furniture, characters]) => { this.libs = { games, world, furniture, characters }; });
    this.onKeyDown = event => this.key(event, true);
    this.onKeyUp = event => this.key(event, false);
  }

  attach(field, id, options = {}) {
    this.field = field;
    this.cellsEl = [...field.querySelectorAll(":scope > button")];
    this.marker = options.marker === null ? null : field.querySelector(options.marker ?? ".walker");
    this.candyEl = field.querySelector(".rolling-candy");
    this.columns = options.columns ?? (Number(field.style.getPropertyValue("--columns")) || 5);
    this.rows = options.rows ?? (Number(field.style.getPropertyValue("--rows")) || 5);
    this.rowY = options.rowY ?? [];
    this.avatar = options.avatar;
    if (this.id !== id) this.lastCell = null;
    const help = document.createElement("p");
    help.className = "sail-help";
    help.setAttribute("aria-hidden", "true");
    help.textContent = touchOnly() ? "點格子或按方向鍵移動・一指拖曳轉視角" : "點格子或方向鍵移動・拖曳轉視角・滾輪縮放";
    field.append(createPad(this.input, "移動方向"), help);
    this.cellsEl.forEach((cell, index) => cell.addEventListener("click", () => {
      if (!this.marker) this.lastCell = index;
    }));
    const fresh = this.id !== id;
    this.id = id;
    this.ready.then(() => {
      if (this.field === field) this.build(fresh);
    });
  }

  center(index) {
    const row = Math.floor(index / this.columns);
    return new THREE.Vector3(index % this.columns + 0.5 - this.columns / 2, this.rowY[row] ?? 0, row + 0.5 - this.rows / 2);
  }

  markerPosition() {
    if (!this.marker) {
      if (this.lastCell != null) return this.center(this.lastCell).add(new THREE.Vector3(0, 0, 0.42));
      return new THREE.Vector3(0, 0, this.rows / 2 + 0.6);
    }
    const left = parseFloat(this.marker.style.left) / 100;
    const top = parseFloat(this.marker.style.top) / 100;
    return new THREE.Vector3(left * this.columns - this.columns / 2, this.rowY[Math.floor(top * this.rows)] ?? 0, top * this.rows - this.rows / 2);
  }

  /** Click a cell for the player, remembering it when the board has no walker of its own. */
  press(index) {
    const cell = this.cellsEl[index];
    if (!cell) return;
    cell.click();
  }

  model(spec) {
    if (typeof spec === "string") return SHAPES[spec]();
    const [library, name, scale] = spec;
    const object = instance(this.libs[library], name);
    object.scale.setScalar(scale);
    return object;
  }

  build(fresh) {
    const heroPosition = this.hero?.position.clone();
    for (const child of [...this.root.children]) {
      disposeTree(child);
      this.root.remove(child);
    }
    const style = BOARDS[this.id] ?? BOARDS.fruit;
    this.scene.background = new THREE.Color(style.sky);
    this.scene.fog = new THREE.Fog(style.sky, 16, 40);
    this.sun.intensity = style.dark ? 0.9 : 2.3;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.MeshStandardMaterial({ color: style.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = style.under ? (this.rowY[1] ?? 0) - 0.46 : -0.15;
    ground.receiveShadow = true;
    this.root.add(ground);
    if (style.dark) {
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), new THREE.MeshBasicMaterial({ color: "#fff3a8" }));
      moon.position.set(-5, 6, -9);
      this.root.add(moon);
    }
    this.style = style;
    this.buildTiles();
    if (style.deck) this.addDeck();
    if (style.beach) this.addBeach();
    if (style.under) this.addCave();

    if (this.id === "water") {
      this.hero = new THREE.Group();
      const canoe = this.model(["world", "canoe", 1.3]);
      const rower = this.model(["characters", "hero", 0.55]);
      rower.position.y = 0.05;
      this.hero.add(canoe, rower);
    } else {
      this.hero = this.model(["characters", (this.marker?.textContent ?? this.avatar) === "🧑‍🍳" ? "chef-hero" : "hero", 0.75]);
    }
    this.hero.position.copy(heroPosition && !fresh ? heroPosition : this.markerPosition());
    this.root.add(this.hero);
    this.candy = null;
    if (this.candyEl) {
      this.candy = this.model(["games", "candy", 0.9]);
      this.root.add(this.candy);
    }
    this.placeCamera(fresh);
  }

  signature() {
    return this.cellsEl.map(cell => cell.textContent).join("|");
  }

  buildTiles() {
    if (this.tiles) {
      disposeTree(this.tiles);
      this.root.remove(this.tiles);
    }
    const style = this.style;
    const materials = style.tiles.map(color => new THREE.MeshStandardMaterial({ color, roughness: style.water && !style.deck ? 0.3 : 0.9 }));
    const under = style.under?.map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    this.tiles = new THREE.Group();
    this.cellsEl.forEach((button, index) => {
      const row = Math.floor(index / this.columns);
      const set = under && row > 0 ? under : materials;
      const tile = new THREE.Mesh(tileGeometry, set[(index % this.columns + row) % 2]);
      tile.position.copy(this.center(index)).add(new THREE.Vector3(0, -0.07, 0));
      tile.receiveShadow = true;
      tile.userData.cell = index;
      this.tiles.add(tile);
      const icon = button.textContent.trim();
      const spec = MODELS[icon];
      let object = null;
      if (spec) object = this.model(spec);
      else if (icon) {
        object = new THREE.Group();
        const sprite = emojiSprite(icon, 0.75);
        sprite.position.y = 0.45;
        object.add(sprite);
      }
      if (object) {
        object.position.copy(this.center(index));
        object.userData.cell = index;
        object.userData.phase = index;
        object.userData.still = typeof spec === "string";
        this.tiles.add(object);
      }
    });
    this.root.add(this.tiles);
    this.shown = this.signature();
  }

  /** The chest ship: a wooden hull and railing around the deck. */
  addDeck() {
    const wood = new THREE.MeshStandardMaterial({ color: "#8a5a2b", roughness: 0.9 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(this.columns + 0.8, 0.9, this.rows + 0.8), wood);
    hull.position.y = -0.6;
    this.root.add(hull);
    const rail = new THREE.MeshStandardMaterial({ color: "#f3e2c0", roughness: 0.8 });
    const w = this.columns / 2 + 0.3, d = this.rows / 2 + 0.3;
    for (const [x, z, sx, sz] of [[0, -d, w * 2, 0.08], [0, d, w * 2, 0.08], [-w, 0, 0.08, d * 2], [w, 0, 0.08, d * 2]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.07, sz), rail);
      bar.position.set(x, 0.45, z);
      this.root.add(bar);
    }
    const post = new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8);
    for (let x = -w; x <= w + 0.01; x += (w * 2) / Math.round(w * 2)) {
      for (const z of [-d, d]) {
        const p = new THREE.Mesh(post, rail);
        p.position.set(x, 0.22, z);
        this.root.add(p);
      }
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4, 10), wood);
    mast.position.set(0, 1.4, -d - 0.25);
    this.root.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), new THREE.MeshStandardMaterial({ color: "#ffffff", side: THREE.DoubleSide }));
    sail.position.set(0, 2.1, -d - 0.15);
    this.root.add(sail);
  }

  addBeach() {
    const sea = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshStandardMaterial({ color: "#4fb8f0", roughness: 0.3 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -0.2, -36);
    this.root.add(sea);
    for (const [x, z] of [[-this.columns / 2 - 1.5, -1], [this.columns / 2 + 1.5, 0.5], [-this.columns / 2 - 1.2, 2.5]]) {
      const tree = this.model(["furniture", "tree", 1.4]);
      tree.position.set(x, 0, z);
      this.root.add(tree);
    }
  }

  /** Underground for 尋寶島: the second row sits in a dug-out cave below the lawn. */
  addCave() {
    const depth = -(this.rowY[1] ?? 0);
    const dirt = new THREE.MeshStandardMaterial({ color: "#6b4a30", roughness: 1 });
    // the lawn row stands on a block of earth; the underground row is the cave in front of it
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(this.columns, depth, 1), dirt);
    cliff.position.set(0, -depth / 2 - 0.14, -0.5);
    cliff.receiveShadow = true;
    this.root.add(cliff);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(this.columns + 0.4, 0.3, 1.4), dirt);
    floor.position.set(0, -depth - 0.3, 0.6);
    this.root.add(floor);
    for (let x = -this.columns / 2 + 1; x < this.columns / 2; x += 3) {
      const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12), new THREE.MeshStandardMaterial({ color: "#ffd23f", roughness: 0.4 }));
      ore.position.set(x + 0.3, -depth * 0.45, -0.02);
      this.root.add(ore);
    }
    const lamp = new THREE.PointLight("#ffd27a", 6, 8);
    lamp.position.set(0, -depth + 1.2, 1);
    this.root.add(lamp);
  }

  placeCamera(fresh) {
    if (!this.controls) {
      this.controls = new OrbitControls(this.camera, this.canvas);
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.minDistance = 4;
      this.controls.maxDistance = 18;
      this.controls.maxPolarAngle = 1.3;
      fresh = true;
    }
    if (fresh) {
      const size = Math.max(this.columns, this.rows);
      if (this.style?.under) {
        this.camera.position.set(0, 2.2, 7.5);
        this.controls.target.set(0, -0.8, 0);
      } else {
        this.camera.position.set(0, size * 0.95, size * 0.85);
        this.controls.target.set(0, 0, 0.3);
      }
    }
    this.controls.update();
  }

  /** Arrow / pad press -> click the neighbouring cell in that screen direction. */
  step(direction) {
    if (!this.hero) return;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const move = { up: forward, down: forward.clone().negate(), right, left: right.clone().negate() }[direction];
    const [dx, dz] = Math.abs(move.x) > Math.abs(move.z) ? [Math.sign(move.x), 0] : [0, Math.sign(move.z)];
    if (!this.marker && this.lastCell == null) return this.press((this.rows - 1) * this.columns + Math.floor(this.columns / 2));
    const here = this.markerPosition();
    const col = Math.floor(here.x + this.columns / 2) + dx;
    const row = Math.floor(here.z - (this.marker ? 0 : 0.42) + this.rows / 2) + dz;
    if (col < 0 || row < 0 || col >= this.columns || row >= this.rows) return;
    this.press(row * this.columns + col);
  }

  key(event, down) {
    const direction = KEYS[event.code];
    if (!direction || event.target.closest?.("input, textarea")) return;
    event.preventDefault();
    if (down && !event.repeat) this.step(direction);
  }

  tap(event) {
    const rect = this.canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, this.camera);
    for (const hit of raycaster.intersectObjects(this.tiles.children, true)) {
      let node = hit.object;
      while (node && node.userData.cell === undefined) node = node.parent;
      if (node) return this.press(node.userData.cell);
    }
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time) {
    if (!this.hero || !this.controls) return;
    const calm = this.calm ? 0.3 : 1;
    for (const direction of Object.keys(this.input)) {
      if (this.input[direction] && !this.held[direction]) this.step(direction);
      this.held[direction] = this.input[direction];
    }
    if (this.signature() !== this.shown) this.buildTiles();
    const target = this.markerPosition();
    const delta = target.clone().sub(this.hero.position).setY(0);
    const moving = delta.length() > 0.02;
    if (moving) {
      this.hero.position.addScaledVector(delta, Math.min(1, dt * 9));
      const heading = Math.atan2(delta.x, delta.z);
      const diff = Math.atan2(Math.sin(heading - this.hero.rotation.y), Math.cos(heading - this.hero.rotation.y));
      this.hero.rotation.y += diff * Math.min(1, dt * 12);
    }
    const action = this.marker?.getAttribute("data-action");
    this.baseY ??= target.y;
    this.baseY += (target.y - this.baseY) * Math.min(1, dt * 6);
    this.hero.position.y = this.id === "water" ? Math.sin(time * 2.4) * 0.04
      : this.baseY + (action === "jump" ? 0.6 : action === "dig" ? Math.abs(Math.sin(time * 20)) * 0.12
        : moving ? Math.abs(Math.sin(time * 14)) * 0.08 * calm : 0);
    if (this.candy) {
      const column = Math.round(parseFloat(this.candyEl.style.left) / 100 * this.columns - 0.5);
      const x = column + 0.5 - this.columns / 2;
      const rolling = this.candyEl.classList.contains("is-rolling");
      if (rolling && !this.rollStart) this.rollStart = time;
      if (!rolling) this.rollStart = 0;
      const p = rolling ? Math.min((time - this.rollStart) / 0.65, 1) : 0;
      this.candy.position.set(x, 0.38 + (rolling ? 0 : Math.abs(Math.sin(time * 4)) * 0.1),
        -this.rows / 2 - 0.9 + p * (this.rows + 1.8));
      this.candy.rotation.x = rolling ? p * 12 : Math.sin(time * 3) * 0.2;
    }
    this.tiles.children.forEach(node => {
      if (node.isMesh || node.userData.still) return;
      node.position.y = this.center(node.userData.cell).y + Math.sin(time * 2 + (node.userData.phase ?? 0)) * 0.03 * calm;
    });
    this.controls.update();
  }

  attachInput(canvas) {
    this.canvas = canvas;
    if (this.listening) return;
    this.listening = true;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    let down = null;
    this.onPointerDown = event => { down = [event.clientX, event.clientY]; };
    this.onPointerUp = event => {
      if (down && Math.hypot(event.clientX - down[0], event.clientY - down[1]) < 8) this.tap(event);
      down = null;
    };
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointerup", this.onPointerUp);
  }

  dispose() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas?.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas?.removeEventListener("pointerup", this.onPointerUp);
    this.listening = false;
    this.controls?.dispose();
    this.controls = null;
    this.hero = null;
    this.id = null;
  }
}

let view = null;

/** Draw a legacy `.field` board in 3D. Returns false without WebGL. */
export function mountField(field, id, options) {
  view ??= new FieldView();
  field.classList.add("three-field");
  if (!mount(field, view, field.firstChild)) {
    field.classList.remove("three-field");
    return false;
  }
  view.attachInput(field.querySelector(".three-canvas"));
  view.attach(field, id, options);
  return true;
}
