// 3D walkable rooms (home, hotel, yards, mine, shop, honey / bakery / gift islands).
//
// The legacy grid of <button class="house-plot"> stays in place for clicks and
// screen readers; it becomes see-through and an orthographic camera tilted only
// around X draws the floor so every 3D cell lies exactly under its button.
// Plot icons can change while playing (honey collected, cookie decorated...),
// so the scene re-reads the buttons and swaps models when their emoji changes.
import * as THREE from "three";
import { addLights, disposeTree, emojiSprite, mount, reducedMotion } from "./engine.js";
import { instance, loadCharacters, loadLibrary, ownMaterials } from "./models.js";

const ELEVATION = THREE.MathUtils.degToRad(55);
const CELL_ASPECT = 1.12; // matches .house-plot aspect-ratio in game.css
const DEPTH = 1 / CELL_ASPECT / Math.sin(ELEVATION);

// emoji -> furniture model (furniture.glb) or "villager:<shirt>:<hair>"
const MODELS = {
  "🛏️": "bed", "🧸": "teddy", "🪴": "plant", "📚": "bookshelf", "🛋️": "sofa", "🪑": "chair",
  "🧺": "basket", "🪟": "window", "🍵": "table", "🎒": "backpack", "🌳": "tree", "🌲": "small-tree",
  "🌼": "flower", "🌷": "tulip", "🌸": "tulip", "🌻": "flower", "🌿": "bush", "🍃": "bush", "🎈": "balloon",
  "🕰️": "clock", "🛎️": "counter", "🗺️": "mapboard", "🧳": "luggage", "🚪": "door", "🏪": "shopfront",
  "🪵": "wallwood", "⛏️": "minedoor", "🪨": "rock", "🏮": "lamp", "🛤️": "rails", "🐝": "hive",
  "♨️": "oven", "🫓": "worktable", "⛵": "world:sailboat",
  "👧": "villager:#ff8fc0:#5a3218", "👦": "villager:#4fa8ff:#3a2a1a", "🧒": "villager:#ffd23f:#5a3218",
  "🧑": "villager:#5fd17a:#2d2a2a", "👩": "villager:#c792ff:#7a4a22", "👨": "villager:#3a7bd5:#2d2a2a",
  "👵": "villager:#b08cd8:#e8e8e8", "👴": "villager:#8a6a4a:#e8e8e8",
  "🧑‍🌾": "villager:#7cc957:#5a3218", "👩‍🌾": "villager:#7cc957:#7a4a22", "👨‍🌾": "villager:#7cc957:#2d2a2a",
  "👩‍🍳": "villager:#ffffff:#7a4a22", "🧑‍🍳": "villager:#ffffff:#3a2a1a", "👑": "villager:#ead8ff:#ffd23f",
};
const ORE_ROOMS = ["mine-room"];

// Floor colours (two tiles in a checker) and whether the room has walls.
const ROOMS = {
  "home-room": { tiles: ["#f1cca1", "#e9ba8e"], wall: "#f4f0d8", trim: "#aed2a4", indoor: true },
  "hotel-room": { tiles: ["#f6e7cf", "#e8c2a6"], wall: "#f8e8c3", trim: "#9b777f", indoor: true },
  "shop-room": { tiles: ["#f3e1c0", "#e2c79a"], wall: "#fff2d6", trim: "#e8352b", indoor: true },
  "town-home": { tiles: ["#f1cca1", "#e9ba8e"], wall: "#f4f0d8", trim: "#c2532f", indoor: true },
  "bakery-island": { tiles: ["#ffe3b3", "#f6d39a"], wall: "#fff6e0", trim: "#c2532f", indoor: true },
  "mine-room": { tiles: ["#8a7468", "#7b665b"], wall: "#5a4a42", trim: "#3c302b", indoor: true, dark: true },
  "home-yard": { tiles: ["#8fd36e", "#82c962"], outdoor: true },
  "hotel-yard": { tiles: ["#8aca70", "#7fc066"], outdoor: true },
  "honey-island": { tiles: ["#a8dc7a", "#9bd16c"], outdoor: true },
  "gift-lawn": { tiles: ["#a6dd82", "#97d274"], outdoor: true },
};

const tileGeometry = new THREE.BoxGeometry(1, 0.12, DEPTH);

class RoomView {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 100);
    this.sun = addLights(this.scene, { sun: 2.2, sky: 1.6, shadowSize: 8 });
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.cells = [];
    this.hero = null;
    this.calm = reducedMotion();
    this.ready = Promise.all([loadLibrary("furniture"), loadCharacters(), loadLibrary("world")])
      .then(([furniture, characters, world]) => { this.libs = { furniture, characters, world }; });
  }

  attach(floor, roomClass) {
    this.floor = floor;
    this.roomClass = roomClass;
    this.plots = [...floor.querySelectorAll(".house-plot")];
    this.marker = floor.querySelector(".house-walker");
    this.columns = Number(getComputedStyle(floor).getPropertyValue("--house-columns")) || 8;
    this.rows = Math.ceil(this.plots.length / this.columns);
    this.style = ROOMS[roomClass] ?? ROOMS["home-room"];
    this.ready.then(() => {
      if (this.floor === floor) this.build();
    });
  }

  cellPosition(index) {
    const col = index % this.columns;
    const row = Math.floor(index / this.columns);
    return new THREE.Vector3(col + 0.5 - this.columns / 2, 0, (row + 0.5) * DEPTH - (this.rows * DEPTH) / 2);
  }

  build() {
    for (const child of [...this.root.children]) {
      disposeTree(child);
      this.root.remove(child);
    }
    const { tiles, wall, trim, indoor, outdoor, dark } = this.style;
    this.scene.background = null;
    this.sun.intensity = dark ? 1.0 : 2.2;
    const floorGroup = new THREE.Group();
    const materials = tiles.map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    for (let i = 0; i < this.columns * this.rows; i++) {
      const tile = new THREE.Mesh(tileGeometry, materials[(i % this.columns + Math.floor(i / this.columns)) % 2]);
      tile.position.copy(this.cellPosition(i)).setY(-0.06);
      tile.receiveShadow = true;
      floorGroup.add(tile);
    }
    floorGroup.userData.ownMaterial = false;
    this.root.add(floorGroup);
    const width = this.columns;
    const depth = this.rows * DEPTH;
    if (indoor) {
      const wallMaterial = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.9 });
      const trimMaterial = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.8 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 1.6, 0.15), wallMaterial);
      back.position.set(0, 0.8, -depth / 2 - 0.08);
      const skirting = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.22, 0.18), trimMaterial);
      skirting.position.set(0, 0.11, -depth / 2 - 0.05);
      for (const side of [-1, 1]) {
        const wallSide = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, depth + 0.15), wallMaterial);
        wallSide.position.set(side * (width / 2 + 0.08), 0.25, 0);
        wallSide.receiveShadow = true;
        this.root.add(wallSide);
      }
      back.receiveShadow = true;
      this.root.add(back, skirting);
    }
    if (outdoor) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.3, depth + 0.2),
        new THREE.MeshStandardMaterial({ color: "#6aa850", roughness: 1 }));
      edge.position.y = -0.27;
      this.root.add(edge);
    }
    this.cells = this.plots.map(() => ({ key: null, object: null }));
    this.syncCells();
    this.hero = instance(this.libs.characters, this.marker?.textContent === "🧑‍🍳" ? "chef-hero" : "hero");
    this.hero.scale.setScalar(0.72);
    this.heroName = this.marker?.textContent;
    this.root.add(this.hero);
    this.heroTarget = null;
    this.layoutHero(true);
  }

  modelFor(emoji, plot) {
    if (plot.classList.contains("house-door") && emoji === "🚪") return this.furniture("door");
    if (ORE_ROOMS.includes(this.roomClass) && plot.classList.contains("mine-ore")) return this.furniture("ore");
    let name = MODELS[emoji];
    if (!name && plot.classList.contains("honey-hive")) name = "hive";
    if (name?.startsWith("villager:")) return this.villager(...name.split(":").slice(1));
    if (name?.startsWith("world:")) {
      const boat = instance(this.libs.world, name.slice(6));
      boat.scale.setScalar(0.9);
      return boat;
    }
    if (name) return this.furniture(name);
    // Anything without its own model (shop goods, toppings, ✓ ...) stands on a little pedestal.
    const group = new THREE.Group();
    if (emoji) {
      group.add(this.furniture("pedestal"));
      const sprite = emojiSprite(emoji, 0.62);
      sprite.position.y = 0.6;
      sprite.userData.float = true;
      group.add(sprite);
    }
    return group;
  }

  furniture(name) {
    return instance(this.libs.furniture, name);
  }

  villager(shirt, hair) {
    const person = ownMaterials(this.furniture("villager"));
    person.traverse(node => {
      if (!node.isMesh) return;
      if (node.material.name.includes("5fd17a")) node.material.color.set(shirt);
      if (node.material.name.includes("3a2a1a")) node.material.color.set(hair);
    });
    person.userData.villager = true;
    return person;
  }

  syncCells() {
    this.plots.forEach((plot, index) => {
      const emoji = plot.textContent.trim();
      const key = emoji + "|" + plot.className;
      const cell = this.cells[index];
      if (cell.key === key) return;
      cell.key = key;
      if (cell.object) {
        disposeTree(cell.object);
        this.root.remove(cell.object);
      }
      cell.object = this.modelFor(emoji, plot);
      cell.object.position.copy(this.cellPosition(index));
      cell.object.userData.phase = index * 0.9;
      this.root.add(cell.object);
    });
  }

  markerPosition() {
    const left = parseFloat(this.marker.style.left) / 100;
    const top = parseFloat(this.marker.style.top) / 100;
    return new THREE.Vector3(left * this.columns - this.columns / 2, 0, top * this.rows * DEPTH - (this.rows * DEPTH) / 2);
  }

  layoutHero(snap) {
    if (!this.hero || !this.marker) return;
    const target = this.markerPosition();
    if (snap) this.hero.position.copy(target);
    this.heroTarget = target;
  }

  resize(width, height) {
    if (!this.floor) return;
    // Canvas covers the floor plus its top padding (room for walls and tall furniture).
    const firstPlot = this.plots[0];
    const pad = firstPlot ? firstPlot.offsetTop : 0;
    const gridHeight = height - pad;
    const unitsPerPx = this.columns / width;
    const floorHalf = (gridHeight * unitsPerPx) / 2;
    const camera = this.camera;
    camera.left = -this.columns / 2;
    camera.right = this.columns / 2;
    camera.bottom = -floorHalf;
    camera.top = floorHalf + pad * unitsPerPx;
    const distance = 30;
    camera.position.set(0, Math.sin(ELEVATION) * distance, Math.cos(ELEVATION) * distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }

  update(dt, time) {
    if (!this.hero || !this.floor?.isConnected) return;
    if ((this.syncTimer = (this.syncTimer ?? 0) + dt) > 0.2) {
      this.syncTimer = 0;
      this.syncCells();
      if (this.marker.textContent !== this.heroName) this.build();
    }
    const calm = this.calm ? 0.3 : 1;
    this.layoutHero(false);
    const delta = this.heroTarget.clone().sub(this.hero.position);
    const moving = delta.length() > 0.03;
    if (moving) {
      this.hero.position.addScaledVector(delta, Math.min(1, dt * 12));
      this.hero.rotation.y = Math.atan2(delta.x, delta.z);
    } else if (!this.marker.dataset.digging) {
      this.hero.rotation.y = THREE.MathUtils.lerp(this.hero.rotation.y, 0, Math.min(1, dt * 4));
    }
    const digging = this.marker.dataset.digging;
    this.hero.position.y = moving ? Math.abs(Math.sin(time * 14)) * 0.08 * calm : 0;
    this.hero.rotation.z = 0;
    if (digging) {
      const offset = Number(digging);
      const dir = offset === 1 ? Math.PI / 2 : offset === -1 ? -Math.PI / 2 : offset > 0 ? 0 : Math.PI;
      this.hero.rotation.y = dir;
      this.hero.rotation.x = Math.sin(time * 18) * 0.25;
    } else {
      this.hero.rotation.x = 0;
    }
    for (const cell of this.cells) {
      const object = cell.object;
      if (!object) continue;
      const phase = object.userData.phase ?? 0;
      object.traverse(node => {
        if (node.userData.float) node.position.y = 0.6 + Math.sin(time * 2 + phase) * 0.05 * calm;
      });
      if (object.userData.villager) object.position.y = Math.abs(Math.sin(time * 1.5 + phase)) * 0.03 * calm;
      const working = cell.key?.includes("bakery-working") || cell.key?.includes("ore-struck");
      object.rotation.z = working ? Math.sin(time * 30) * 0.05 : 0;
    }
  }

  dispose() {}
}

let view = null;

/** Draw the legacy `.house-floor` grid as a 3D room. Returns false without WebGL. */
export function mountRoom(floor, roomClass) {
  view ??= new RoomView();
  floor.classList.add("three-room");
  view.attach(floor, roomClass);
  if (!mount(floor, view)) {
    floor.classList.remove("three-room");
    return false;
  }
  return true;
}
