// Free-roaming 3D sea: sail the boat between Blender-made islands.
//
// The islands keep the layout of the original chart (pin x/y percentages are
// mapped onto a fixed world).  The player steers with WASD / arrow keys or the
// on-screen pad, orbits the camera by dragging and zooms with the wheel or a
// pinch.  The original accessible pin buttons stay in the DOM and follow their
// islands on screen as labels; sailing close to an island offers "登島".
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { addLights, disposeTree, emojiSprite, mount, reducedMotion } from "./engine.js";
import { instance, loadCharacters, loadWorld, ownMaterials } from "./models.js";
import { createPad, KEYS, touchOnly } from "./controls.js";

// id -> [base island, prop, size relative to a normal island]
const PLACES = {
  hotel: ["island_big", "prop_hotel", 1.9],
  home: ["island", "prop_home", 1.0],
  dig: ["island_big", "prop_dig", 1.75],
  key: [null, "canoe", 0.9],
  chest: [null, "ship", 1.4],
  octopus: [null, "char:octopus", 0.8],
  whale: [null, "char:whale", 0.8],
  training: ["island", "char:robot", 1.0],
  boss: ["island", "char:boss-monster", 1.05],
};
const SEA_COLORS = ["#3fc4dd", "#3a86d4", "#4bb3d8"];
const FLAG_RED = new THREE.Color("#e8463c");
const FLAG_DONE = new THREE.Color("#3cc867");
const WORLD_X = 0.85; // world units per map percent (horizontal)
const WORLD_Z = 0.85 * 0.52; // the old chart was 1000 x 520
const ISLAND = 1.6; // radius of a normal island in world units
const BOAT_SPEED = 9;

const toWorld = (x, y) => new THREE.Vector3((x - 50) * WORLD_X, 0, (y - 50) * WORLD_Z);
const projected = new THREE.Vector3();

class SeaView {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#bdf3ff");
    this.scene.fog = new THREE.Fog("#bdf3ff", 45, 110);
    this.camera = new THREE.PerspectiveCamera(50, 2, 0.1, 300);
    this.sun = addLights(this.scene, { shadowSize: 48 });
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.position.set(-20, 40, 25);
    this.sea = this.makeSea();
    this.scene.add(this.sea);
    this.content = new THREE.Group();
    this.scene.add(this.content);
    this.items = [];
    this.islands = [];
    this.input = { up: false, down: false, left: false, right: false };
    this.velocity = new THREE.Vector3();
    this.boatPosition = null;
    this.boatHeading = Math.PI / 2;
    this.area = null;
    this.calm = reducedMotion();
    this.ready = Promise.all([loadWorld(), loadCharacters()]).then(([world, characters]) => {
      this.world = world;
      this.characters = characters;
    });
    this.onKeyDown = event => this.key(event, true);
    this.onKeyUp = event => this.key(event, false);
    this.onBlur = () => Object.keys(this.input).forEach(key => { this.input[key] = false; });
  }

  makeSea() {
    const geometry = new THREE.PlaneGeometry(420, 420, 140, 140);
    geometry.rotateX(-Math.PI / 2);
    this.seaBase = Float32Array.from(geometry.attributes.position.array);
    const material = new THREE.MeshStandardMaterial({ color: SEA_COLORS[0], roughness: 0.35, metalness: 0.05, flatShading: true });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.position.y = -0.05;
    return mesh;
  }

  key(event, down) {
    const direction = KEYS[event.code];
    if (direction) {
      if (event.target.closest?.("input, textarea")) return;
      event.preventDefault();
      this.input[direction] = down;
    } else if (down && event.code === "KeyE" && this.nearby) {
      event.preventDefault();
      this.dock();
    }
  }

  setData(container, data) {
    this.container = container;
    this.data = data;
    this.sea.material.color.set(SEA_COLORS[data.area] ?? SEA_COLORS[0]);
    if (this.area !== data.area || !this.boatPosition || data.resetBoat) {
      this.boatPosition = data.boat ? toWorld(...data.boat) : new THREE.Vector3();
      this.velocity.set(0, 0, 0);
      this.cameraOffset = null;
    }
    this.area = data.area;
    this.nearby = null;
    this.buildOverlay();
    this.ready.then(() => {
      if (this.data === data) this.build();
    });
  }

  /** The dock prompt and the touch steering pad, drawn over the canvas. */
  buildOverlay() {
    const container = this.container;
    this.prompt = document.createElement("button");
    this.prompt.type = "button";
    this.prompt.className = "dock-prompt";
    this.prompt.hidden = true;
    this.prompt.addEventListener("click", () => this.dock());
    const overlay = [this.prompt];
    if (this.data.boat) {
      const pad = createPad(this.input, "開船方向");
      const help = document.createElement("p");
      help.className = "sail-help";
      help.setAttribute("aria-hidden", "true");
      help.textContent = touchOnly() ? "按方向鍵開船・一指拖曳轉視角・兩指縮放" : "方向鍵／WASD 開船・拖曳轉視角・滾輪縮放・靠岸按 E 登島";
      overlay.push(pad, help);
    }
    container.append(...overlay);
  }

  clear() {
    for (const child of [...this.content.children]) {
      disposeTree(child);
      this.content.remove(child);
    }
    this.items = [];
    this.islands = [];
    this.life = [];
    this.splashes = [];
  }

  model(name) {
    if (name.startsWith("char:")) return instance(this.characters, name.slice(5));
    return instance(this.world, name);
  }

  place(object, x, y, scale, extra = {}) {
    object.position.copy(toWorld(x, y));
    object.scale.setScalar(scale);
    Object.assign(object.userData, { home: object.position.clone() }, extra);
    this.content.add(object);
    this.items.push(object);
    return object;
  }

  build() {
    this.clear();
    const { pins, seaLife, route, whirls } = this.data;
    pins.forEach(({ id, x, y, status, face, mission, node, giftNode, label }, index) => {
      const [baseName, propName, size] = PLACES[id] ?? ["island", "prop_" + id, 1];
      const group = new THREE.Group();
      if (baseName) group.add(this.model(baseName));
      const battle = propName.startsWith("char:");
      if (battle && status === "done") {
        group.add(this.flag(true, 0.3));
        if (!baseName) group.add(this.model("buoy"));
      } else {
        const prop = this.model(propName);
        if (battle) {
          prop.scale.setScalar(baseName ? 0.75 : 1);
          prop.position.y = baseName ? 0.28 : 0;
          prop.rotation.y = -0.4;
          prop.userData.monster = status === "locked" ? "sleep" : "awake";
          if (status === "locked") prop.position.y -= baseName ? 0.15 : 0.35;
          prop.userData.baseY = prop.position.y;
        }
        group.add(prop);
      }
      if (mission) group.add(this.flag(status === "done", 0.55));
      if (face) {
        const sprite = emojiSprite(face, 0.42);
        sprite.position.set(-0.78, 0.55, 0.3);
        group.add(sprite);
      }
      const radius = ISLAND * size;
      this.place(group, x, y, radius, {
        pinId: id, phase: index * 0.7, floats: !baseName, radius, node, label,
        solid: Boolean(baseName), labelHeight: baseName ? 1.25 : 1.0,
      });
      if (node) this.islands.push(group);
      if (giftNode) {
        const islet = this.model("island");
        const position = toWorld(x, y).add(new THREE.Vector3(radius + 1.6, 0, 0));
        islet.position.copy(position);
        islet.scale.setScalar(0.75);
        Object.assign(islet.userData, { home: position.clone(), node: giftNode, radius: 0.75, solid: true, labelHeight: 0.9 });
        this.content.add(islet);
        this.items.push(islet);
      }
    });
    for (const [kind, x, y] of seaLife) {
      const object = this.model(kind === "fish" ? "fish" : "speedboat");
      this.place(object, x, y, kind === "fish" ? 2 : 1.8, { life: kind, phase: Math.random() * 6 });
    }
    for (const [x, y] of whirls) this.place(this.model("whirl"), x, y, 2.6, { whirl: true });
    if (route.length) {
      const points = route.map(([x, y]) => toWorld(x, y).setY(0.08));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({
        color: "#fff3ad", dashSize: 0.6, gapSize: 0.8,
      }));
      line.computeLineDistances();
      line.userData.ownGeometry = line.userData.ownMaterial = true;
      this.content.add(line);
    }
    this.addLife();
    this.boat = this.data.boat ? this.model("sailboat") : null;
    if (this.boat) {
      this.boat.scale.setScalar(2.2);
      this.pushOut(this.boatPosition);
      this.boat.position.copy(this.boatPosition);
      this.boat.rotation.y = this.boatHeading;
      this.content.add(this.boat);
    }
    this.placeCamera();
  }

  /** Open water spot (away from islands), from a seeded random so each sea looks the same every visit. */
  openSpot(random, margin = 3) {
    for (let tries = 0; tries < 40; tries++) {
      const spot = new THREE.Vector3((random() - 0.5) * 84, 0, (random() - 0.5) * 46);
      if (this.islands.every(island => island.userData.home.distanceTo(spot) > island.userData.radius + margin)) return spot;
    }
    return new THREE.Vector3((random() - 0.5) * 84, 0, 24);
  }

  /** Dolphins, seagulls, ducks, other boats, a whale and a lighthouse: a busy, happy sea. */
  addLife() {
    let seed = 1234 + (this.data.area ?? 0) * 77;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.life = [];
    const add = (object, data) => {
      Object.assign(object.userData, data);
      this.content.add(object);
      this.life.push(object);
      return object;
    };
    for (let i = 0; i < 8; i++) {
      const dolphin = this.model("dolphin");
      dolphin.scale.setScalar(1.3);
      add(dolphin, { kind: "dolphin", home: this.openSpot(random), heading: random() * Math.PI * 2, phase: random() * 10 });
    }
    for (let i = 0; i < 9; i++) {
      const gull = this.model("gull");
      gull.scale.setScalar(1.6);
      add(gull, { kind: "gull", home: this.openSpot(random, 0), radius: 3 + random() * 5, height: 4 + random() * 3, phase: random() * 10,
        wings: [gull.getObjectByName("gull_wing_l"), gull.getObjectByName("gull_wing_r")] });
    }
    for (let i = 0; i < 3; i++) {
      const boat = ownMaterials(this.model(i % 2 ? "sailboat" : "speedboat"));
      boat.scale.setScalar(1.6);
      add(boat, { kind: "cruise", home: new THREE.Vector3(0, 0, 0), rx: 30 + i * 6, rz: 14 + i * 3, speed: 0.04 + i * 0.015, phase: i * 2.1 });
    }
    for (const island of this.islands.slice(0, 6)) {
      const duck = this.model("duck");
      duck.scale.setScalar(1.5);
      const a = random() * Math.PI * 2;
      const spot = island.userData.home.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(island.userData.radius + 1.6));
      add(duck, { kind: "duck", home: spot, phase: random() * 10 });
    }
    // friends that keep the player's boat company wherever it sails
    if (this.data.boat) {
      for (const side of [-1, 1]) {
        const dolphin = this.model("dolphin");
        dolphin.scale.setScalar(1.1);
        add(dolphin, { kind: "escort", side, phase: side > 0 ? 0 : 1.7 });
      }
      for (let i = 0; i < 2; i++) {
        const gull = this.model("gull");
        gull.scale.setScalar(1.5);
        add(gull, { kind: "gull", follow: true, home: new THREE.Vector3(), radius: 3 + i * 1.5, height: 3.2 + i, phase: i * 3,
          wings: [gull.getObjectByName("gull_wing_l"), gull.getObjectByName("gull_wing_r")] });
      }
    }
    const whale = this.model("char:whale");
    whale.scale.setScalar(1.8);
    add(whale, { kind: "whale", home: this.openSpot(random, 5), phase: random() * 10 });
    const spout = new THREE.Group();
    const drop = new THREE.MeshStandardMaterial({ color: "#e6fbff", transparent: true, opacity: 0.85 });
    for (let i = 0; i < 10; i++) spout.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), drop));
    add(spout, { kind: "spout", whale, drops: spout.children });
    const lighthouse = this.model("lighthouse");
    lighthouse.scale.setScalar(2);
    lighthouse.position.set(-44, 0, -24);
    this.content.add(lighthouse);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.4, 9, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: "#fff7b0", transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    beam.geometry.translate(0, -4.5, 0);
    beam.rotation.z = Math.PI / 2;
    const pivot = new THREE.Group();
    pivot.position.set(-44, 3.7, -24);
    pivot.add(beam);
    add(pivot, { kind: "beam" });
    // little splash rings that dolphins leave behind
    this.splashes = [];
    const ring = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const splash = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 24), ring.clone());
      splash.rotation.x = -Math.PI / 2;
      splash.visible = false;
      splash.userData.ownMaterial = true;
      this.content.add(splash);
      this.splashes.push(splash);
    }
    // sparkles on the water
    const sparkle = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, depthWrite: false });
    for (let i = 0; i < 40; i++) {
      const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), sparkle);
      glint.rotation.x = -Math.PI / 2;
      glint.position.copy(this.openSpot(random, 1)).setY(0.18);
      add(glint, { kind: "glint", phase: random() * 10 });
    }
  }

  splash(at, time) {
    const splash = this.splashes.find(item => !item.visible);
    if (!splash) return;
    splash.visible = true;
    splash.position.set(at.x, 0.15, at.z);
    splash.userData.born = time;
  }

  animateLife(time, calm) {
    for (const object of this.life ?? []) {
      const data = object.userData;
      const phase = data.phase ?? 0;
      if (data.kind === "dolphin") {
        // swim a lazy circle and leap out of the water every few seconds
        const t = (time * 0.5 + phase) % 4;
        const a = data.heading + time * 0.12;
        const forward = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        const leap = t < 1.2 ? Math.sin((t / 1.2) * Math.PI) : 0;
        object.position.copy(data.home).addScaledVector(forward, (t - 2) * 1.6);
        object.position.y = leap * 2.2 * calm - (leap ? 0 : 0.6);
        object.rotation.set(0, a + Math.PI, 0);
        object.rotateX(leap ? Math.cos((t / 1.2) * Math.PI) * 0.9 : 0);
        object.visible = leap > 0 || t > 3.6 || t < 0.05;
        if (t > 1.15 && !data.splashed) { data.splashed = true; this.splash(object.position, time); }
        if (t < 1) data.splashed = false;
      } else if (data.kind === "escort") {
        // swims beside the boat and hops out of the water now and then
        if (!this.boat) continue;
        const heading = this.boatHeading;
        const side = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(2.2 * data.side);
        const ahead = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)).multiplyScalar(1.2 + Math.sin(time * 0.7 + phase));
        const t = (time * 0.6 + phase) % 3;
        const leap = t < 0.9 ? Math.sin((t / 0.9) * Math.PI) : 0;
        object.position.copy(this.boatPosition).add(side).add(ahead);
        object.position.y = leap * 1.4 * calm - 0.12;
        object.rotation.set(0, heading - Math.PI / 2, 0);
        object.rotateX(leap ? Math.cos((t / 0.9) * Math.PI) * 0.7 : 0);
        if (t > 0.88 && !data.splashed) { data.splashed = true; this.splash(object.position, time); }
        if (t < 0.5) data.splashed = false;
      } else if (data.kind === "gull") {
        if (data.follow && this.boat) data.home.copy(this.boatPosition);
        const a = time * 0.5 + phase;
        object.position.set(data.home.x + Math.cos(a) * data.radius, data.height + Math.sin(time + phase) * 0.4, data.home.z + Math.sin(a) * data.radius);
        object.rotation.set(0, -a, 0.35);
        const flap = Math.sin(time * 9 + phase) * 0.6 * calm;
        if (data.wings[0]) data.wings[0].rotation.y = flap;
        if (data.wings[1]) data.wings[1].rotation.y = -flap;
      } else if (data.kind === "cruise") {
        const a = time * data.speed + data.phase;
        object.position.set(Math.cos(a) * data.rx, Math.sin(time * 2 + phase) * 0.06, Math.sin(a) * data.rz);
        object.rotation.y = Math.atan2(-Math.cos(a) * data.rz, -Math.sin(a) * data.rx) + Math.PI / 2;
      } else if (data.kind === "duck") {
        object.position.set(data.home.x + Math.sin(time * 0.4 + phase) * 0.8, Math.sin(time * 2.5 + phase) * 0.05, data.home.z);
        object.rotation.y = Math.cos(time * 0.4 + phase) > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (data.kind === "whale") {
        object.position.set(data.home.x + Math.sin(time * 0.08) * 4, -0.4 + Math.sin(time * 0.6) * 0.15, data.home.z);
        object.rotation.y = Math.cos(time * 0.08) > 0 ? Math.PI : 0;
      } else if (data.kind === "spout") {
        const head = data.whale.position;
        const cycle = (time * 0.35) % 3;
        data.drops.forEach((drop, i) => {
          const t = cycle * 1.4 - i * 0.05;
          drop.visible = cycle < 1.2 && t > 0;
          const spread = (i / data.drops.length - 0.5) * 2;
          drop.position.set(head.x + spread * t * 0.8, 2.2 + t * 3 - t * t * 1.6, head.z + Math.sin(i * 2) * t * 0.5);
        });
      } else if (data.kind === "beam") {
        object.rotation.y = time * 0.8;
      } else if (data.kind === "glint") {
        object.visible = Math.sin(time * 3 + phase * 7) > 0.6;
      }
    }
    for (const splash of this.splashes ?? []) {
      if (!splash.visible) continue;
      const age = time - splash.userData.born;
      splash.scale.setScalar(1 + age * 2.2);
      splash.material.opacity = Math.max(0, 0.7 - age * 0.6);
      if (age > 1.2) splash.visible = false;
    }
  }

  flag(done, height) {
    const flag = ownMaterials(this.model("flag"));
    flag.position.set(0.48, 0.18, -0.2);
    flag.traverse(node => {
      if (node.isMesh && node.material.name.includes("e8463c")) node.material.color.copy(done ? FLAG_DONE : FLAG_RED);
    });
    flag.scale.setScalar(height / 0.55);
    flag.userData.flag = true;
    return flag;
  }

  placeCamera() {
    const target = this.boat ? this.boatPosition.clone() : new THREE.Vector3(0, 0, 4);
    if (!this.cameraOffset) this.cameraOffset = this.boat ? new THREE.Vector3(0, 11, 14) : new THREE.Vector3(0, 34, 30);
    this.camera.position.copy(target).add(this.cameraOffset);
    if (!this.controls) {
      this.controls = new OrbitControls(this.camera, this.canvas);
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.minDistance = 6;
      this.controls.maxDistance = 60;
      this.controls.minPolarAngle = 0.2;
      this.controls.maxPolarAngle = 1.38;
    }
    this.controls.target.copy(target);
    this.controls.update();
  }

  /** Keep the boat out of islands and inside the world. */
  pushOut(position) {
    for (const item of this.items) {
      if (!item.userData.solid) continue;
      const home = item.userData.home;
      const min = item.userData.radius * 0.95 + 0.9;
      const dx = position.x - home.x;
      const dz = position.z - home.z;
      const distance = Math.hypot(dx, dz);
      if (distance < min) {
        if (!distance) {
          position.x = home.x + min;
        } else {
          position.x = home.x + (dx / distance) * min;
          position.z = home.z + (dz / distance) * min;
        }
      }
    }
    position.x = THREE.MathUtils.clamp(position.x, -46, 46);
    position.z = THREE.MathUtils.clamp(position.z, -26, 26);
  }

  dock() {
    if (!this.nearby) return;
    this.autopilot = null;
    this.data.onPick(this.nearby.userData.pinId);
  }

  /** Sail the boat by itself to island `id`, then go ashore. */
  sailTo(id) {
    const island = this.islands.find(item => item.userData.pinId === id);
    if (!island) return false;
    if (!this.boat) {
      this.data.onPick(id);
      return true;
    }
    this.autopilot = { island, time: 0, stuck: 0, side: 1 };
    return true;
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time) {
    const calm = this.calm ? 0.25 : 1;
    const position = this.sea.geometry.attributes.position;
    const base = this.seaBase;
    for (let i = 0; i < position.count; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      position.array[i * 3 + 1] = calm * (Math.sin(x * 0.45 + time * 1.3) * 0.12 + Math.cos(z * 0.6 + time) * 0.1);
    }
    position.needsUpdate = true;
    this.sea.geometry.computeVertexNormals();
    if (!this.controls) return;

    // Sail: input is relative to where the camera looks.
    if (this.boat) {
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x);
      const wish = new THREE.Vector3()
        .addScaledVector(forward, Number(this.input.up) - Number(this.input.down))
        .addScaledVector(right, Number(this.input.right) - Number(this.input.left));
      if (wish.lengthSq()) this.autopilot = null;
      const pilot = this.autopilot;
      if (pilot) {
        // Head for the island; slide sideways around anything in the way.
        pilot.time += dt;
        const home = pilot.island.userData.home;
        const to = home.clone().sub(this.boatPosition).setY(0);
        const gap = to.length() - pilot.island.userData.radius;
        if (gap < 2.2 || pilot.time > 14) {
          this.autopilot = null;
          this.velocity.set(0, 0, 0);
          this.data.onPick(pilot.island.userData.pinId);
          return;
        }
        wish.copy(to.normalize());
        if (pilot.stuck > 0.4) wish.add(new THREE.Vector3(-wish.z, 0, wish.x).multiplyScalar(1.6 * pilot.side)).normalize();
        if (pilot.stuck > 2.5) { pilot.stuck = 0; pilot.side *= -1; }
      }
      if (wish.lengthSq()) wish.normalize().multiplyScalar(BOAT_SPEED * (pilot ? 1.25 : 1));
      this.velocity.lerp(wish, Math.min(1, dt * 2.5));
      const before = this.boatPosition.clone();
      this.boatPosition.addScaledVector(this.velocity, dt);
      this.pushOut(this.boatPosition);
      const moved = this.boatPosition.clone().sub(before);
      if (this.autopilot) this.autopilot.stuck = moved.length() < BOAT_SPEED * dt * 0.35 && this.autopilot.time > 0.6 ? this.autopilot.stuck + dt : Math.max(0, this.autopilot.stuck - dt);
      if (this.velocity.lengthSq() > 0.5) {
        const heading = Math.atan2(-this.velocity.z, this.velocity.x);
        const diff = Math.atan2(Math.sin(heading - this.boatHeading), Math.cos(heading - this.boatHeading));
        this.boatHeading += diff * Math.min(1, dt * 5);
      }
      this.boat.position.copy(this.boatPosition);
      this.boat.rotation.y = this.boatHeading;
      this.boat.position.y = Math.sin(time * 2.2) * 0.08 * calm;
      this.boat.rotation.z = Math.sin(time * 1.8) * 0.06 * calm;
      // Camera follows the boat; the orbit angle stays as the player set it.
      this.camera.position.add(moved);
      this.controls.target.copy(this.boatPosition);
      if (moved.lengthSq()) this.data.onMove?.(this.boatPosition.x / WORLD_X + 50, this.boatPosition.z / WORLD_Z + 50);
    }
    this.controls.update();
    this.cameraOffset = this.camera.position.clone().sub(this.controls.target);

    // Nearest island within reach -> dock prompt.
    let nearby = null;
    let best = Infinity;
    if (this.boat) {
      for (const island of this.islands) {
        const distance = island.userData.home.distanceTo(this.boatPosition) - island.userData.radius;
        if (distance < 2.6 && distance < best) {
          best = distance;
          nearby = island;
        }
      }
    }
    if (nearby !== this.nearby) {
      this.nearby = nearby;
      this.prompt.hidden = !nearby;
      if (nearby) this.prompt.textContent = "⚓ 登上" + nearby.userData.label + (touchOnly() ? "" : "（E）");
    }

    this.animateLife(time, calm);
    for (const item of this.items) {
      const data = item.userData;
      const phase = data.phase ?? 0;
      if (data.life === "fish") {
        const t = (time * 0.6 + phase) % 3;
        item.visible = t < 1;
        item.position.set(data.home.x + (t - 0.5) * 1.6, Math.sin(Math.min(t, 1) * Math.PI) * 1.2 * calm - 0.15, data.home.z);
        item.rotation.z = (0.5 - t) * 1.6;
      } else if (data.life) {
        const a = time * 0.3 + phase;
        item.position.set(data.home.x + Math.cos(a) * 2.2, Math.sin(time * 3 + phase) * 0.04, data.home.z + Math.sin(a) * 1.2);
        item.rotation.y = -a - Math.PI / 2;
      } else if (data.whirl) {
        item.rotation.y = -time * 1.5;
      } else if (data.pinId) {
        item.position.y = data.floats ? Math.sin(time * 1.6 + phase) * 0.1 * calm : 0;
        item.traverse(node => {
          for (const spinner of node.userData.spinners ?? []) spinner.rotation.y = time * 3;
          if (node.userData.monster === "awake") {
            node.position.y = node.userData.baseY + Math.abs(Math.sin(time * 2 + phase)) * 0.15 * calm;
          }
          if (node.userData.flag) node.rotation.y = Math.sin(time * 2 + phase) * 0.15;
        });
      }
      this.placeLabel(data, item);
    }
  }

  /** Move an HTML pin so it floats above its island on screen. */
  placeLabel(data, item) {
    const node = data.node;
    if (!node) return;
    projected.copy(data.home).setY(data.labelHeight * item.scale.x);
    projected.project(this.camera);
    const visible = projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
    node.style.visibility = visible ? "" : "hidden";
    if (!visible) return;
    node.style.left = ((projected.x + 1) / 2) * 100 + "%";
    node.style.top = ((1 - projected.y) / 2) * 100 + "%";
    const distance = this.camera.position.distanceTo(data.home);
    node.style.setProperty("--label-scale", THREE.MathUtils.clamp(24 / distance, 0.5, 1.05).toFixed(2));
    node.style.zIndex = String(1000 - Math.round(distance * 5));
  }

  attachInput(canvas) {
    this.canvas = canvas;
    if (this.listening) return;
    this.listening = true;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  dispose() {
    this.clear();
    this.onBlur();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.listening = false;
    // OrbitControls would keep grabbing touches on the shared canvas in other views.
    this.controls?.dispose();
    this.controls = null;
  }
}

let view = null;

/**
 * Render the explorable 3D sea inside the legacy `.map` element.
 * data: { area, pins: [{id, x, y, status, face, mission, node, giftNode, label}], boat, seaLife, route, whirls, onPick, onMove }
 */
export function sailTo(id) {
  return view?.container?.isConnected ? view.sailTo(id) : false;
}

export function mountWorldMap(container, data) {
  view ??= new SeaView();
  view.autopilot = null;
  if (!mount(container, view, container.firstChild)) return false;
  view.attachInput(container.querySelector(".three-canvas"));
  view.setData(container, data);
  return true;
}
