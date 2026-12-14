// Free-walking 3D rooms (home, hotel, yards, mine, shop, honey / bakery / gift islands).
//
// The original game logic still owns the room: its grid of <button
// class="house-plot"> (kept for keyboards and screen readers), its path
// finding and every furniture interaction.  This view draws the room in 3D,
// lets the player walk freely (WASD / arrows / touch pad), orbit the camera
// and tap the floor to walk there.  When the hero steps into a new cell the
// game's own player position is updated, and interacting simply asks the
// game to walk to that piece of furniture.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { addLights, disposeTree, emojiSprite, groundTexture, mount, reducedMotion } from "./engine.js";
import { instance, loadCharacters, loadLibrary, ownMaterials } from "./models.js";
import { createPad, KEYS, touchOnly } from "./controls.js";

// emoji -> furniture model (furniture.glb), "world:<name>" or "villager:<shirt>:<hair>"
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

// Floor colours (checker), walls, and sky for each room style.
const ROOMS = {
  "home-room": { tiles: ["#f1cca1", "#e9ba8e"], wall: "#f4f0d8", trim: "#aed2a4", sky: "#e6ead2", indoor: true },
  "hotel-room": { tiles: ["#f6e7cf", "#e8c2a6"], wall: "#f8e8c3", trim: "#9b777f", sky: "#f8e8c3", indoor: true },
  "shop-room": { tiles: ["#f3e1c0", "#e2c79a"], wall: "#fff2d6", trim: "#e8352b", sky: "#fff2d6", indoor: true },
  "town-home": { tiles: ["#f1cca1", "#e9ba8e"], wall: "#f4f0d8", trim: "#c2532f", sky: "#f4f0d8", indoor: true },
  "bakery-island": { tiles: ["#ffe3b3", "#f6d39a"], wall: "#fff6e0", trim: "#c2532f", sky: "#fff6e0", indoor: true },
  "mine-room": { tiles: ["#8a7468", "#7b665b"], wall: "#5a4a42", trim: "#3c302b", sky: "#3c302b", indoor: true, dark: true },
  "home-yard": { tiles: ["#8fd36e", "#82c962"], sky: "#c7efc2", outdoor: true },
  "hotel-yard": { tiles: ["#8aca70", "#7fc066"], sky: "#c7efc2", outdoor: true },
  "honey-island": { tiles: ["#a8dc7a", "#9bd16c"], sky: "#e6f7c4", outdoor: true },
  "gift-lawn": { tiles: ["#a6dd82", "#97d274"], sky: "#bdf3ff", outdoor: true },
};

/** A recoloured villager from furniture.glb. */
export function makeVillager(furniture, shirt, hair) {
  const person = ownMaterials(instance(furniture, "villager"));
  person.traverse(node => {
    if (!node.isMesh) return;
    if (node.material.name.includes("5fd17a")) node.material.color.set(shirt);
    if (node.material.name.includes("3a2a1a")) node.material.color.set(hair);
  });
  person.userData.villager = true;
  return person;
}

/** The villager colours for a person emoji, or null. */
export function villagerColors(emoji) {
  const name = MODELS[emoji];
  return name?.startsWith("villager:") ? name.split(":").slice(1) : null;
}

/** A white rounded speech bubble with wrapped text, as a camera-facing sprite. */
function speechBubble(text) {
  const font = "bold 34px 'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = font;
  const maxWidth = 420;
  const lines = [];
  let line = "";
  for (const char of text) {
    if (ctx.measureText(line + char).width > maxWidth && line) {
      lines.push(line);
      line = "";
    }
    line += char;
  }
  if (line) lines.push(line);
  const width = Math.ceil(Math.max(...lines.map(l => ctx.measureText(l).width))) + 48;
  const height = lines.length * 44 + 52;
  canvas.width = width;
  canvas.height = height;
  ctx.font = font;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#164b62";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(4, 4, width - 8, height - 30, 22);
  ctx.moveTo(width / 2 - 14, height - 27);
  ctx.lineTo(width / 2, height - 4);
  ctx.lineTo(width / 2 + 14, height - 27);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(width / 2 - 12, height - 32, 24, 8);
  ctx.fillStyle = "#123449";
  ctx.textBaseline = "top";
  lines.forEach((l, i) => ctx.fillText(l, 24, 18 + i * 44));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.renderOrder = 10;
  sprite.center.set(0.5, 0);
  sprite.userData.width = width / 190;
  sprite.userData.height = height / 190;
  return sprite;
}

const WALK_SPEED = 3.2;
const HERO_RADIUS = 0.28;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

class RoomView {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 120);
    this.sun = addLights(this.scene, { sun: 2.2, sky: 1.6, shadowSize: 9 });
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.cells = [];
    this.hero = null;
    this.input = { up: false, down: false, left: false, right: false };
    this.calm = reducedMotion();
    this.ready = Promise.all([loadLibrary("furniture"), loadCharacters(), loadLibrary("world")])
      .then(([furniture, characters, world]) => { this.libs = { furniture, characters, world }; });
    this.onKeyDown = event => this.key(event, true);
    this.onKeyUp = event => this.key(event, false);
    this.onBlur = () => Object.keys(this.input).forEach(key => { this.input[key] = false; });
  }

  attach(floor, roomClass, api) {
    this.floor = floor;
    this.api = api;
    this.roomClass = roomClass;
    this.plots = [...floor.querySelectorAll(".house-plot")];
    this.marker = floor.querySelector(".house-walker");
    this.columns = Number(getComputedStyle(floor).getPropertyValue("--house-columns")) || 8;
    this.rows = Math.ceil(this.plots.length / this.columns);
    this.style = ROOMS[roomClass] ?? ROOMS["home-room"];
    this.lastCell = null;
    this.autoWalk = false;
    this.nearby = null;
    this.hero = null;
    this.buildOverlay();
    this.ready.then(() => {
      if (this.floor === floor) this.build();
    });
  }

  buildOverlay() {
    this.prompt = document.createElement("button");
    this.prompt.type = "button";
    this.prompt.className = "dock-prompt room-prompt";
    this.prompt.hidden = true;
    this.prompt.addEventListener("click", () => this.interact());
    const help = document.createElement("p");
    help.className = "sail-help";
    help.setAttribute("aria-hidden", "true");
    help.textContent = touchOnly()
      ? "方向鍵走路・點地板走過去・一指拖曳轉視角・兩指縮放"
      : "方向鍵／WASD 走路・點地板走過去・拖曳轉視角・滾輪縮放・按 E 使用";
    this.floor.append(this.prompt, createPad(this.input, "走路方向"), help);
  }

  cellCenter(index) {
    const col = index % this.columns;
    const row = Math.floor(index / this.columns);
    return new THREE.Vector3(col + 0.5 - this.columns / 2, 0, row + 0.5 - this.rows / 2);
  }

  cellAt(position) {
    const col = Math.floor(position.x + this.columns / 2);
    const row = Math.floor(position.z + this.rows / 2);
    if (col < 0 || row < 0 || col >= this.columns || row >= this.rows) return -1;
    return row * this.columns + col;
  }

  build() {
    for (const child of [...this.root.children]) {
      disposeTree(child);
      this.root.remove(child);
    }
    const { tiles, wall, trim, indoor, outdoor, dark, sky } = this.style;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(sky, 18, 40);
    this.sun.intensity = dark ? 1.0 : 2.2;
    // One continuous floor (no checkerboard): wood or stone indoors, grass outdoors.
    const floorGroup = new THREE.Group();
    const kind = outdoor ? "grass" : dark ? "stone" : "wood";
    const span = outdoor ? 80 : 0;
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this.columns + span, this.rows + span),
      new THREE.MeshStandardMaterial({ map: groundTexture(tiles[0], kind, outdoor ? 20 : Math.max(this.columns, this.rows) / 2.5), roughness: 0.9 }),
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    floorMesh.userData.floor = true;
    floorMesh.userData.ownGeometry = floorMesh.userData.ownMaterial = true;
    floorGroup.add(floorMesh);
    this.floorGroup = floorGroup;
    this.root.add(floorGroup);
    const width = this.columns;
    const depth = this.rows;
    if (indoor) {
      const wallMaterial = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.9 });
      const trimMaterial = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.8 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 2, 0.15), wallMaterial);
      back.position.set(0, 1, -depth / 2 - 0.08);
      const skirting = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.22, 0.18), trimMaterial);
      skirting.position.set(0, 0.11, -depth / 2 - 0.05);
      back.receiveShadow = true;
      this.root.add(back, skirting);
      for (const side of [-1, 1]) {
        const wallSide = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, depth + 0.15), wallMaterial);
        wallSide.position.set(side * (width / 2 + 0.08), 0.3, 0);
        wallSide.receiveShadow = true;
        this.root.add(wallSide);
      }
      const front = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.3, 0.15), trimMaterial);
      front.position.set(0, 0.15, depth / 2 + 0.08);
      this.root.add(front);
    }
    if (outdoor) {
      // little grass tufts and flowers scattered everywhere, ignoring the grid
      for (let i = 0; i < 46; i++) {
        const angle = i * 2.39996;
        const radius = 1 + Math.sqrt(i / 46) * (Math.max(width, depth) * 0.75 + 3);
        const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
        if (Math.abs(x) < width / 2 && Math.abs(z) < depth / 2 && i % 3) continue;
        const tuft = this.furniture(i % 4 ? "bush" : i % 8 ? "flower" : "tulip");
        tuft.scale.setScalar(0.45 + (i % 3) * 0.12);
        tuft.position.set(x, 0, z);
        tuft.rotation.y = angle;
        this.root.add(tuft);
      }
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2;
        const tree = this.furniture(i % 3 ? "tree" : "small-tree");
        tree.position.set(Math.cos(angle) * (width * 0.8 + 4), 0, Math.sin(angle) * (depth * 0.8 + 4));
        tree.scale.setScalar(1.4);
        this.root.add(tree);
      }
    }
    this.cells = this.plots.map(() => ({ key: null, object: null }));
    this.syncCells();
    this.heroName = this.marker?.textContent;
    this.hero = instance(this.libs.characters, this.heroName === "🧑‍🍳" ? "chef-hero" : "hero");
    this.hero.scale.setScalar(0.75);
    this.hero.position.copy(this.markerPosition());
    this.lastCell = this.cellAt(this.hero.position);
    this.root.add(this.hero);
    this.bubble = null;
    this.bubbleText = "";
    this.placeCamera();
  }

  modelFor(emoji, plot) {
    if (plot.classList.contains("house-door") && emoji === "🚪") return this.furniture("door");
    if (plot.classList.contains("mine-ore")) return this.furniture("ore");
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
    return makeVillager(this.libs.furniture, shirt, hair);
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
      cell.object.position.copy(this.cellCenter(index));
      cell.object.userData.phase = index * 0.9;
      this.root.add(cell.object);
    });
  }

  markerPosition() {
    const left = parseFloat(this.marker.style.left) / 100;
    const top = parseFloat(this.marker.style.top) / 100;
    return new THREE.Vector3(left * this.columns - this.columns / 2, 0, top * this.rows - this.rows / 2);
  }

  placeCamera() {
    const target = this.hero.position.clone().setY(0.5);
    if (!this.controls) {
      this.controls = new OrbitControls(this.camera, this.canvas);
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.minDistance = 3;
      this.controls.maxDistance = 16;
      this.controls.minPolarAngle = 0.2;
      this.controls.maxPolarAngle = 1.3;
    }
    const size = Math.max(this.columns, this.rows);
    const keep = this.cameraRoom === this.roomClass && this.cameraOffset;
    this.camera.position.copy(target).add(keep ? this.cameraOffset : new THREE.Vector3(0, size * 0.7, size * 0.75));
    this.cameraRoom = this.roomClass;
    this.controls.target.copy(target);
    this.controls.update();
  }

  blocked(cell) {
    return cell < 0 || this.api.blocked(cell);
  }

  /** Move with simple per-axis collision against furniture cells and room edges. */
  walk(delta) {
    const position = this.hero.position;
    const here = this.cellAt(position);
    for (const axis of ["x", "z"]) {
      if (!delta[axis]) continue;
      const next = position.clone();
      next[axis] += delta[axis];
      const edge = next.clone();
      edge[axis] += Math.sign(delta[axis]) * HERO_RADIUS;
      const cell = this.cellAt(edge);
      if (cell === -1 || (cell !== here && this.blocked(cell))) continue;
      position[axis] = next[axis];
    }
  }

  interact() {
    if (this.nearby !== null) this.api.walkTo(this.nearby);
  }

  key(event, down) {
    if (event.target.closest?.("input, textarea")) return;
    const direction = KEYS[event.code];
    if (direction) {
      event.preventDefault();
      this.input[direction] = down;
    } else if (down && event.code === "KeyE" && this.nearby !== null) {
      event.preventDefault();
      this.interact();
    }
  }

  tap(event) {
    const rect = this.canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, this.camera);
    const objects = [this.floorGroup, ...this.cells.map(cell => cell.object).filter(Boolean)];
    for (const hit of raycaster.intersectObjects(objects, true)) {
      let node = hit.object;
      if (node.userData.floor) {
        // tapping past the edge walks to the nearest spot inside
        const col = THREE.MathUtils.clamp(Math.floor(hit.point.x + this.columns / 2), 0, this.columns - 1);
        const row = THREE.MathUtils.clamp(Math.floor(hit.point.z + this.rows / 2), 0, this.rows - 1);
        return this.api.walkTo(row * this.columns + col);
      }
      while (node && !this.cells.some(cell => cell.object === node)) node = node.parent;
      if (node) return this.api.walkTo(this.cells.findIndex(cell => cell.object === node));
    }
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time) {
    if (!this.hero || !this.floor?.isConnected || !this.controls) return;
    if ((this.syncTimer = (this.syncTimer ?? 0) + dt) > 0.2) {
      this.syncTimer = 0;
      this.syncCells();
      if (this.marker.textContent !== this.heroName) {
        this.heroName = this.marker.textContent;
        const position = this.hero.position.clone();
        this.root.remove(this.hero);
        this.hero = instance(this.libs.characters, this.heroName === "🧑‍🍳" ? "chef-hero" : "hero");
        this.hero.scale.setScalar(0.75);
        this.hero.position.copy(position);
        this.root.add(this.hero);
      }
    }
    const calm = this.calm ? 0.3 : 1;
    const hero = this.hero;
    const before = hero.position.clone();

    // Player input (camera-relative) wins over an automatic walk.
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const wish = new THREE.Vector3()
      .addScaledVector(forward, Number(this.input.up) - Number(this.input.down))
      .addScaledVector(right, Number(this.input.right) - Number(this.input.left));
    const markerCell = this.cellAt(this.markerPosition());
    if (wish.lengthSq()) {
      this.autoWalk = false;
      this.walk(wish.normalize().multiplyScalar(WALK_SPEED * dt));
      const cell = this.cellAt(hero.position);
      if (cell !== this.lastCell && cell >= 0 && !this.blocked(cell)) {
        this.lastCell = cell;
        this.api.teleport(cell);
      }
    } else if (markerCell !== this.lastCell || this.autoWalk) {
      // The game is walking the hero (floor tap, furniture, interaction).
      this.autoWalk = true;
      const delta = this.markerPosition().sub(hero.position).setY(0);
      if (delta.length() < 0.03) {
        this.autoWalk = false;
        this.lastCell = markerCell;
      } else {
        hero.position.addScaledVector(delta, Math.min(1, dt * 10));
      }
    }
    const moved = hero.position.clone().sub(before).setY(0);
    const walking = moved.lengthSq() > 1e-6;
    if (walking) {
      const heading = Math.atan2(moved.x, moved.z);
      const diff = Math.atan2(Math.sin(heading - hero.rotation.y), Math.cos(heading - hero.rotation.y));
      hero.rotation.y += diff * Math.min(1, dt * 12);
    }
    hero.position.y = walking ? Math.abs(Math.sin(time * 14)) * 0.07 * calm : 0;
    const digging = this.marker.dataset.digging;
    if (digging) {
      const offset = Number(digging);
      hero.rotation.y = offset === 1 ? Math.PI / 2 : offset === -1 ? -Math.PI / 2 : offset > 0 ? 0 : Math.PI;
      hero.rotation.x = Math.sin(time * 18) * 0.25;
    } else {
      hero.rotation.x = 0;
    }

    // Camera follows the hero.
    const target = hero.position.clone().setY(0.5);
    this.camera.position.add(target.clone().sub(this.controls.target));
    this.controls.target.copy(target);
    this.controls.update();
    this.cameraOffset = this.camera.position.clone().sub(target);

    this.updateBubble(time);
    this.updatePrompt();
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
    this.updateSpeech(time);
  }

  /** A person's chat line pops up as a speech bubble over their head. */
  updateSpeech(time) {
    this.plots.forEach((plot, index) => {
      const cell = this.cells[index];
      const at = plot.dataset.speechAt;
      if (!at || at === cell.speechAt || !cell.object) return;
      cell.speechAt = at;
      if (cell.speech) this.root.remove(cell.speech);
      cell.speech = speechBubble(plot.dataset.speech);
      cell.speech.userData.born = time;
      this.root.add(cell.speech);
    });
    for (const cell of this.cells) {
      const bubble = cell.speech;
      if (!bubble || !cell.object) continue;
      const age = time - bubble.userData.born;
      const pop = Math.min(1, age * 6);
      bubble.position.copy(cell.object.position).setY(1.75 + pop * 0.1);
      bubble.scale.set(bubble.userData.width * pop, bubble.userData.height * pop, 1);
      bubble.material.opacity = Math.max(0, Math.min(1, 6 - age));
      // the speaker turns to the hero and hops while talking
      if (cell.object.userData.villager && age < 1.2) {
        const to = this.hero.position.clone().sub(cell.object.position);
        cell.object.rotation.y = Math.atan2(to.x, to.z);
        cell.object.position.y = Math.abs(Math.sin(age * 9)) * 0.12;
      }
      if (age > 6) {
        this.root.remove(bubble);
        bubble.material.map.dispose();
        bubble.material.dispose();
        cell.speech = null;
      }
    }
  }

  /** The game's reaction emoji ("😴", "🪙"...) pops up above the hero. */
  updateBubble(time) {
    const reaction = this.marker.dataset.reaction || "";
    if (reaction !== this.bubbleText) {
      this.bubbleText = reaction;
      if (this.bubble) this.root.remove(this.bubble);
      this.bubble = reaction ? emojiSprite(reaction, 0.55) : null;
      if (this.bubble) {
        this.bubble.userData.born = time;
        this.root.add(this.bubble);
      }
    }
    if (this.bubble) {
      const age = time - this.bubble.userData.born;
      this.bubble.position.copy(this.hero.position).setY(1.35 + Math.min(age, 0.3) * 0.5);
      this.bubble.material.opacity = Math.max(0, 1 - Math.max(0, age - 2.2));
    }
  }

  /** Offer to use the nearest furniture, person or door next to the hero. */
  updatePrompt() {
    let nearby = null;
    let best = 1.2;
    const position = this.hero.position;
    this.plots.forEach((plot, index) => {
      if (!this.api.blocked(index) && index !== this.api.door) return;
      const center = this.cellCenter(index);
      const distance = Math.max(Math.abs(center.x - position.x), Math.abs(center.z - position.z));
      if (distance < best) {
        best = distance;
        nearby = index;
      }
    });
    if (nearby !== this.nearby) {
      this.nearby = nearby;
      this.prompt.hidden = nearby === null;
      if (nearby !== null) {
        const name = this.plots[nearby].title || "這裡";
        this.prompt.textContent = (nearby === this.api.door ? "🚪 " : "👆 ") + name + (touchOnly() ? "" : "（E）");
      }
    }
  }

  attachInput(canvas) {
    if (this.canvas && this.canvas !== canvas) this.detachPointer();
    this.canvas = canvas;
    if (this.listening) return;
    this.listening = true;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    let down = null;
    this.onPointerDown = event => { down = [event.clientX, event.clientY]; };
    this.onPointerUp = event => {
      if (down && Math.hypot(event.clientX - down[0], event.clientY - down[1]) < 8) this.tap(event);
      down = null;
    };
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointerup", this.onPointerUp);
  }

  detachPointer() {
    this.canvas?.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas?.removeEventListener("pointerup", this.onPointerUp);
  }

  dispose() {
    this.onBlur();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.detachPointer();
    this.listening = false;
    this.controls?.dispose();
    this.controls = null;
    this.hero = null;
  }
}

let view = null;

/**
 * Turn the legacy `.house-floor` into a free-walking 3D room.
 * api: { walkTo(cell), teleport(cell), blocked(cell), door }
 * Returns false without WebGL so the original grid stays as it was.
 */
export function mountRoom(floor, roomClass, api) {
  view ??= new RoomView();
  floor.classList.add("three-room");
  if (!mount(floor, view, floor.firstChild)) {
    floor.classList.remove("three-room");
    return false;
  }
  view.attachInput(floor.querySelector(".three-canvas"));
  view.attach(floor, roomClass, api);
  return true;
}
