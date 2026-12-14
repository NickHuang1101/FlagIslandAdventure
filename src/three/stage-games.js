// 3D stages for 風島 (kite), 雲島 (flying), 火島 (jumping) and 音島 (music bars).
// The original buttons under the stage still decide right and wrong; the
// stage shows what lies ahead and plays the move the player picked.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { addLights, disposeTree, mount, reducedMotion } from "./engine.js";
import { instance, loadCharacters, loadLibrary } from "./models.js";

const SKIES = {
  wind: { sky: "#9ee7ff", ground: "#8fd36e" },
  cloud: { sky: "#bfe9ff", ground: "#ffffff" },
  fire: { sky: "#ffb38a", ground: "#7a4a3a" },
  music: { sky: "#e6dcff", ground: "#a6dd82" },
};
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const ease = p => 1 - (1 - p) ** 3;

class StageView {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1.8, 0.1, 120);
    this.sun = addLights(this.scene, { shadowSize: 8 });
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.calm = reducedMotion();
    this.ready = Promise.all([loadLibrary("games"), loadLibrary("world"), loadCharacters()])
      .then(([games, world, characters]) => { this.libs = { games, world, characters }; });
  }

  model(library, name, scale = 1) {
    const object = instance(this.libs[library], name);
    object.scale.setScalar(scale);
    return object;
  }

  attach(stage, board, data) {
    this.stage = stage;
    this.board = board;
    const fresh = this.data?.id !== data.id;
    this.data = data;
    this.ready.then(() => {
      if (this.data === data) this.build(fresh);
    });
  }

  build(fresh) {
    for (const child of [...this.root.children]) {
      disposeTree(child);
      this.root.remove(child);
    }
    const { id } = this.data;
    const look = SKIES[id] ?? SKIES.wind;
    this.scene.background = new THREE.Color(look.sky);
    this.scene.fog = new THREE.Fog(look.sky, 14, 45);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.MeshStandardMaterial({ color: look.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.root.add(ground);
    this.bars = [];
    this.anim = null;
    this.actor = null;
    if (id === "fire") this.buildFire();
    else if (id === "wind") this.buildWind();
    else if (id === "cloud") this.buildCloud();
    else if (id === "music") this.buildMusic();
    if (fresh || !this.controls) this.placeCamera();
  }

  hero() {
    return this.model("characters", this.data.chef ? "chef-hero" : "hero", 0.9);
  }

  buildFire() {
    const path = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 30), new THREE.MeshStandardMaterial({ color: "#c98b5a", roughness: 1 }));
    path.position.set(0, 0.03, -12);
    path.receiveShadow = true;
    this.root.add(path);
    for (const [x, z, s] of [[-5, -14, 3], [6, -18, 4], [-9, -22, 3.5]]) {
      const volcano = this.model("world", "prop_fire", s);
      volcano.position.set(x, -0.3, z);
      this.root.add(volcano);
    }
    // What lies ahead for the current step, plus a peek at the following ones.
    this.data.route.forEach((kind, index) => {
      if (index < this.data.progress) return;
      const item = this.model("games", kind === "火苗" ? "flame" : "grass", kind === "火苗" ? 1.1 : 1.3);
      item.position.set(0, 0.05, -2 - (index - this.data.progress) * 2.5);
      item.userData.flicker = kind === "火苗";
      this.root.add(item);
    });
    this.actor = this.hero();
    this.actor.rotation.y = Math.PI;
    this.root.add(this.actor);
  }

  buildWind() {
    for (const [x, z, s] of [[-6, -8, 4], [5, -10, 5]]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: "#7cc957", flatShading: true }));
      hill.position.set(x, -0.1, z);
      this.root.add(hill);
    }
    const flyer = this.hero();
    flyer.position.set(0, 0, 2.2);
    flyer.rotation.y = Math.PI;
    this.root.add(flyer);
    this.actor = this.model("games", "kite", 1.4);
    this.actor.position.set(0, 3, -2);
    this.root.add(this.actor);
    this.string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: "#ffffff" }));
    this.string.userData.ownGeometry = this.string.userData.ownMaterial = true;
    this.root.add(this.string);
    this.flyer = flyer;
    const ring = this.model("games", "ring", 1.6);
    ring.position.set(this.data.target === "左" ? -2.6 : 2.6, 3.3, -3);
    ring.userData.spin = true;
    this.root.add(ring);
    for (const [x, y, z] of [[-6, 6, -12], [4, 7, -14], [9, 5, -10]]) {
      const cloud = this.model("games", "cloud", 1.5);
      cloud.position.set(x, y, z);
      this.root.add(cloud);
    }
  }

  buildCloud() {
    this.actor = new THREE.Group();
    const hero = this.hero();
    const wings = this.model("games", "wings", 1.2);
    wings.position.set(0, 0.55, 0.15);
    wings.userData.flap = true;
    this.actor.add(hero, wings);
    this.actor.rotation.y = Math.PI;
    this.actor.position.set(0, 2.2, 0);
    this.root.add(this.actor);
    // A cloud blocks one side; fly to the clear side.
    const blocked = this.data.target === "左" ? 1 : -1;
    const wall = this.model("games", "cloud", 2.4);
    wall.position.set(blocked * 2.2, 2.4, -3.5);
    this.root.add(wall);
    for (let i = 0; i < 12; i++) {
      const puff = this.model("games", "cloud", 1.2 + (i % 3) * 0.4);
      puff.position.set((i % 2 ? 1 : -1) * (3 + (i % 4) * 2.5), -0.2 + (i % 3) * 0.4, -4 - i * 2.2);
      this.root.add(puff);
    }
  }

  buildMusic() {
    const island = this.model("world", "island", 3);
    island.position.y = -0.8;
    this.root.add(island);
    this.data.buttons.forEach((button, index) => {
      const bar = this.model("games", "bar" + index, 1.6);
      bar.position.set((index - 1) * 1.6, 0.05, 0);
      bar.userData.index = index;
      this.root.add(bar);
      this.bars.push(bar);
    });
  }

  placeCamera() {
    if (!this.controls) {
      this.controls = new OrbitControls(this.camera, this.canvas);
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.minDistance = 3;
      this.controls.maxDistance = 16;
      this.controls.maxPolarAngle = 1.45;
    }
    const id = this.data.id;
    if (id === "music") {
      this.camera.position.set(0, 3.2, 4.8);
      this.controls.target.set(0, 0.4, 0);
    } else if (id === "fire") {
      this.camera.position.set(0, 2.6, 4.2);
      this.controls.target.set(0, 0.8, -2);
    } else {
      this.camera.position.set(0, 3.2, 6.5);
      this.controls.target.set(0, 2.4, -1.5);
    }
    this.controls.update();
  }

  tap(event) {
    if (!this.bars.length) return;
    const rect = this.canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, this.camera);
    for (const hit of raycaster.intersectObjects(this.bars, true)) {
      let node = hit.object;
      while (node && node.userData.index === undefined) node = node.parent;
      if (node) return this.data.buttons[node.userData.index]?.click();
    }
  }

  /** Bounce a music bar (called when its button is pressed). */
  strike(index, time) {
    this.struck = { index, time };
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time) {
    if (!this.controls || !this.data) return;
    this.time = time;
    const calm = this.calm ? 0.3 : 1;
    const classes = this.board.classList;
    if (classes.contains("moving") && !this.anim) {
      this.anim = { start: time, kind: classes.contains("jump") ? "jump" : classes.contains("left") ? "left" : classes.contains("right") ? "right" : "walk" };
    }
    const p = this.anim ? Math.min((time - this.anim.start) / 0.26, 1) : 0;
    const e = ease(p);
    const { id } = this.data;
    if (id === "fire" && this.actor) {
      this.actor.position.set(0, 0, 0);
      if (this.anim) {
        this.actor.position.z = -e * 2.5;
        if (this.anim.kind === "jump") this.actor.position.y = Math.sin(p * Math.PI) * 1.3;
      } else {
        this.actor.position.y = Math.abs(Math.sin(time * 3)) * 0.04 * calm;
      }
    }
    if (id === "wind" && this.actor) {
      const side = this.anim ? (this.anim.kind === "left" ? -2.6 : 2.6) * e : Math.sin(time * 1.3) * 0.3 * calm;
      this.actor.position.set(side, 3.2 + Math.sin(time * 2) * 0.15 * calm, -3);
      this.actor.rotation.z = -side * 0.15 + Math.sin(time * 2.5) * 0.08 * calm;
      const hand = this.flyer.position.clone().add(new THREE.Vector3(0.2, 0.8, 0));
      this.string.geometry.setFromPoints([hand, this.actor.position.clone().add(new THREE.Vector3(0, -0.3, 0))]);
    }
    if (id === "cloud" && this.actor) {
      const side = this.anim ? (this.anim.kind === "left" ? -2.2 : 2.2) * e : 0;
      this.actor.position.set(side, 2.2 + Math.sin(time * 2.2) * 0.15 * calm, this.anim ? -e * 2 : 0);
      this.actor.rotation.z = this.anim ? -Math.sign(side) * 0.3 * Math.sin(p * Math.PI) : Math.sin(time * 1.5) * 0.05;
    }
    for (const bar of this.bars) {
      const index = bar.userData.index;
      const lit = this.data.buttons[index]?.classList.contains("music-highlight");
      const hit = this.struck?.index === index ? Math.max(0, 1 - (time - this.struck.time) / 0.4) : 0;
      bar.position.y = 0.05 + (lit ? Math.abs(Math.sin(time * 4)) * 0.2 : 0) - hit * 0.12;
      bar.scale.setScalar(1.6 * (1 + (lit ? 0.08 : 0) + hit * 0.1));
    }
    this.root.traverse(node => {
      if (node.userData.flicker) node.scale.y = 1.1 * (1 + Math.sin(time * 12 + node.position.z) * 0.08);
      if (node.userData.spin) node.rotation.z = time * 1.5;
      if (node.userData.flap) node.rotation.x = Math.sin(time * 10) * 0.3;
    });
    this.controls.update();
  }

  attachInput(canvas) {
    this.canvas = canvas;
    if (this.listening) return;
    this.listening = true;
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
    this.canvas?.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas?.removeEventListener("pointerup", this.onPointerUp);
    this.listening = false;
    this.controls?.dispose();
    this.controls = null;
    this.data = null;
  }
}

let view = null;

/**
 * Add a 3D stage to a course or music challenge.
 * data: { id, chef, route?, progress?, target?, buttons? (music note buttons) }
 */
export function mountStage(board, data) {
  view ??= new StageView();
  const stage = document.createElement("div");
  stage.className = "game-stage";
  board.querySelector("h2")?.after(stage);
  if (!mount(stage, view)) {
    stage.remove();
    return false;
  }
  board.classList.add("three-stage");
  view.attachInput(stage.querySelector(".three-canvas"));
  view.attach(stage, board, data);
  for (const [index, button] of (data.buttons ?? []).entries()) {
    button.addEventListener("click", () => view.strike(index, view.time ?? 0));
  }
  return true;
}
