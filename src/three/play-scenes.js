// 3D scenes for the special islands that are not grids: 蝴蝶島 (catch
// butterflies on a meadow) and 小老闆市集島 (a market stall).
//
// As everywhere else, the legacy game keeps every rule.  These views draw the
// place in 3D and press the game's own (visually hidden) buttons.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { addLights, disposeTree, emojiSprite, mount, reducedMotion } from "./engine.js";
import { instance, loadLibrary, ownMaterials } from "./models.js";
import { createPad, KEYS, touchOnly } from "./controls.js";
import { makeVillager, villagerColors } from "./room.js";

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Shared base: a hero who walks with the pad / keys / tap, and an orbit
 * camera that follows.  Subclasses fill `build()` and `tick()`.
 */
class FreeScene {
  constructor({ walk = true, sky = "#cdefff", bounds = 8 } = {}) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(sky, 18, 45);
    this.camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 120);
    this.sun = addLights(this.scene, { sun: 2.3, sky: 1.6, shadowSize: 10 });
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.walk = walk;
    this.bounds = bounds;
    this.input = { up: false, down: false, left: false, right: false };
    this.keys = { up: false, down: false, left: false, right: false };
    this.tappables = [];
    this.calm = reducedMotion();
    this.ready = Promise.all(["characters", "furniture", "games", "world"].map(loadLibrary))
      .then(([characters, furniture, games, world]) => { this.libs = { characters, furniture, games, world }; });
    this.onKeyDown = event => this.key(event, true);
    this.onKeyUp = event => this.key(event, false);
  }

  model(library, name, scale = 1) {
    const object = instance(this.libs[library], name);
    object.scale.setScalar(scale);
    return object;
  }

  attach(container, data, helpParent = container) {
    this.container = container;
    this.data = data;
    if (this.walk) {
      const help = document.createElement("p");
      help.className = "sail-help";
      help.setAttribute("aria-hidden", "true");
      help.textContent = touchOnly() ? "按方向鍵走路・點東西走過去・一指拖曳轉視角" : "WASD / 方向鍵走路・點東西走過去・拖曳轉視角";
      helpParent.append(createPad(this.input, "走路方向"), help);
    }
    this.ready.then(() => {
      if (this.container !== container) return;
      for (const child of [...this.root.children]) {
        disposeTree(child);
        this.root.remove(child);
      }
      this.tappables = [];
      this.goal = null;
      this.hero = this.model("characters", data.chef ? "chef-hero" : "hero", 0.9);
      this.root.add(this.hero);
      this.build();
      this.placeCamera();
    });
  }

  ground(color, radius = 14) {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData.floor = true;
    this.root.add(ground);
    this.floor = ground;
    return ground;
  }

  placeCamera() {
    if (!this.controls) {
      this.controls = new OrbitControls(this.camera, this.canvas);
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.minDistance = 3;
      this.controls.maxDistance = 16;
      this.controls.maxPolarAngle = 1.35;
    }
    const at = this.hero.position.clone().add(new THREE.Vector3(0, 0.6, 0));
    this.camera.position.copy(at).add(this.cameraOffset ?? new THREE.Vector3(0, 4.5, 7.5));
    this.controls.target.copy(at);
    this.controls.update();
  }

  key(event, down) {
    if (event.target.closest?.("input, textarea, select")) return;
    const direction = KEYS[event.code];
    if (!direction) return;
    event.preventDefault();
    this.keys[direction] = down;
  }

  tap(event) {
    if (!this.hero) return;
    const rect = this.canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, this.camera);
    const hits = raycaster.intersectObjects([...this.tappables, this.floor].filter(Boolean), true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && !node.userData.onTap && !node.userData.floor) node = node.parent;
      if (!node) continue;
      if (node.userData.onTap) {
        if (!this.walk) return node.userData.onTap();
        this.goal = { object: node, reach: node.userData.reach ?? 0.9 };
        return;
      }
      if (this.walk) this.goal = { point: hit.point.clone().setY(0), reach: 0.1 };
      return;
    }
  }

  /** Move the hero from pad / keys / tap goal; returns true while walking. */
  moveHero(dt, time) {
    const move = new THREE.Vector3();
    const want = direction => this.input[direction] || this.keys[direction];
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, UP);
    if (want("up")) move.add(forward);
    if (want("down")) move.sub(forward);
    if (want("right")) move.add(right);
    if (want("left")) move.sub(right);
    if (move.lengthSq()) this.goal = null;
    else if (this.goal) {
      const target = this.goal.point ?? this.goal.object.getWorldPosition(new THREE.Vector3()).setY(0);
      const to = target.clone().sub(this.hero.position).setY(0);
      if (to.length() <= this.goal.reach) {
        const done = this.goal;
        this.goal = null;
        done.object?.userData.onTap();
      } else move.copy(to);
    }
    const moving = move.lengthSq() > 0;
    if (moving) {
      move.normalize();
      const before = this.hero.position.clone();
      this.hero.position.addScaledVector(move, dt * 3.4);
      const limit = this.bounds;
      if (this.hero.position.length() > limit) this.hero.position.setLength(limit);
      this.blocked?.(this.hero.position, before);
      const heading = Math.atan2(move.x, move.z);
      const diff = Math.atan2(Math.sin(heading - this.hero.rotation.y), Math.cos(heading - this.hero.rotation.y));
      this.hero.rotation.y += diff * Math.min(1, dt * 12);
      const delta = this.hero.position.clone().sub(before);
      this.camera.position.add(delta);
      this.controls.target.add(delta);
    }
    this.hero.position.y = this.lift ?? (moving ? Math.abs(Math.sin(time * 13)) * 0.07 * (this.calm ? 0.3 : 1) : 0);
    return moving;
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.cameraOffset = width < 560 ? new THREE.Vector3(0, 5.5, 9.5) : this.cameraOffset;
  }

  update(dt, time) {
    if (!this.hero || !this.controls) return;
    if (this.walk) this.moveHero(dt, time);
    this.tick(dt, time);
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
    this.container = null;
    for (const direction of Object.keys(this.keys)) this.keys[direction] = this.input[direction] = false;
  }
}

// ------------------------------------------------------------------ 蝴蝶島

const WING_COLORS = ["#5fb8ff", "#ffa040", "#b57bff"];

class ButterflyView extends FreeScene {
  constructor() {
    super({ sky: "#d8f5ff", bounds: 7.5 });
  }

  build() {
    this.ground("#9edb73", 16);
    const flowers = ["flower", "tulip", "bush"];
    for (let i = 0; i < 40; i++) {
      const a = i * 2.39996;
      const r = 1.6 + Math.sqrt(i / 40) * 7;
      const flower = this.model("furniture", flowers[i % 3], 0.7 + (i % 4) * 0.08);
      flower.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      flower.rotation.y = a;
      this.root.add(flower);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      const tree = this.model("furniture", i % 2 ? "tree" : "small-tree", 1.5);
      tree.position.set(Math.cos(a) * 10, 0, Math.sin(a) * 10);
      this.root.add(tree);
    }
    this.hero.position.set(0, 0, 3);
    this.hero.rotation.y = Math.PI;
    this.butterflies = this.data.buttons.map((button, index) => {
      const butterfly = ownMaterials(this.model("games", "butterfly", 1.6));
      butterfly.traverse(node => {
        if (node.isMesh && node.material.name.includes("5fb8ff")) node.material.color.set(WING_COLORS[index % 3]);
      });
      butterfly.userData.wings = [butterfly.getObjectByName("wing_l"), butterfly.getObjectByName("wing_r")];
      butterfly.userData.onTap = () => this.catch(index);
      butterfly.userData.reach = 1;
      butterfly.userData.center = new THREE.Vector3(Math.cos(index * 2.1) * 3.2, 0, Math.sin(index * 2.1) * 3.2 - 0.5);
      butterfly.userData.button = button;
      this.root.add(butterfly);
      this.tappables.push(butterfly);
      return butterfly;
    });
    this.swing = 0;
  }

  catch(index) {
    const butterfly = this.butterflies[index];
    if (!butterfly || butterfly.userData.caught || !butterfly.userData.button.isConnected) return;
    butterfly.userData.caught = true;
    this.swing = 1;
    butterfly.userData.button.click();
  }

  tick(dt, time) {
    this.swing = Math.max(0, this.swing - dt * 2.5);
    this.hero.rotation.z = Math.sin(this.swing * Math.PI) * 0.25;
    for (const [index, butterfly] of this.butterflies.entries()) {
      const data = butterfly.userData;
      if (data.caught || !data.button.isConnected) {
        data.caught = true;
        data.gone = Math.min(1, (data.gone ?? 0) + dt * 2);
        butterfly.position.lerp(this.hero.position.clone().setY(1.2), Math.min(1, dt * 8));
        butterfly.scale.setScalar(1.6 * (1 - data.gone));
        butterfly.visible = data.gone < 1;
        continue;
      }
      const t = time * (this.calm ? 0.25 : 0.5) + index * 2;
      const x = data.center.x + Math.sin(t * 1.3) * 1.6;
      const z = data.center.z + Math.sin(t * 0.9 + 1) * 1.3;
      const next = new THREE.Vector3(x, 0.9 + Math.sin(t * 3) * 0.25, z);
      const heading = Math.atan2(next.x - butterfly.position.x, next.z - butterfly.position.z);
      butterfly.position.copy(next);
      butterfly.rotation.y = heading;
      const flap = Math.sin(time * (this.calm ? 6 : 16) + index) * 0.9;
      data.wings[0] && (data.wings[0].rotation.y = flap);
      data.wings[1] && (data.wings[1].rotation.y = -flap);
      // walking right up to a butterfly catches it too
      if (this.hero.position.distanceTo(butterfly.position.clone().setY(0)) < 0.75) this.catch(index);
    }
  }
}

// ------------------------------------------------------------------ 市集島

class MarketView extends FreeScene {
  constructor() {
    super({ walk: false, sky: "#fff1da" });
    this.cameraOffset = new THREE.Vector3(2.6, 2.6, 5.2);
  }

  build() {
    this.ground("#e9d3a8", 14);
    const stones = new THREE.MeshStandardMaterial({ color: "#d8bd8c", roughness: 1 });
    for (let i = 0; i < 18; i++) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.03, 12), stones);
      stone.position.set(-6 + (i % 6) * 2.4 + (i % 2) * 0.6, 0.01, 2.6 + Math.floor(i / 6) * 1.2);
      this.root.add(stone);
    }
    // the stall: counter, posts and a striped awning
    const wood = new THREE.MeshStandardMaterial({ color: "#c58a52", roughness: 0.9 });
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.62, 0.9), wood);
    counter.position.set(0, 0.31, 0);
    counter.castShadow = counter.receiveShadow = true;
    this.root.add(counter);
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.08, 1.05), new THREE.MeshStandardMaterial({ color: "#f3e2c0", roughness: 0.8 }));
    top.position.set(0, 0.66, 0);
    this.root.add(top);
    for (const x of [-2.3, 2.3]) {
      for (const z of [-0.4, -1.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 10), wood);
        post.position.set(x, 1.3, z);
        this.root.add(post);
      }
    }
    for (let i = 0; i < 8; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.8),
        new THREE.MeshStandardMaterial({ color: i % 2 ? "#ffffff" : "#ff6b6b", roughness: 0.8 }));
      stripe.position.set(-2.17 + i * 0.62, 2.7, -0.75);
      stripe.rotation.x = 0.3;
      this.root.add(stripe);
    }
    this.root.add(this.makeSign(this.data.name || "小老闆市集"));
    // shelves of goods on the counter: tap one to sell it
    this.goods = this.data.goods.map(({ icon, button }, index) => {
      const holder = new THREE.Group();
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 16), new THREE.MeshStandardMaterial({ color: "#ffffff" }));
      holder.add(plate);
      const sprite = emojiSprite(icon, 0.46);
      sprite.position.y = 0.27;
      holder.add(sprite);
      holder.position.set(-2 + index * 0.5, 0.7, 0.15);
      holder.userData.onTap = () => { if (!button.disabled) button.click(); };
      holder.userData.button = button;
      holder.userData.sprite = sprite;
      this.root.add(holder);
      this.tappables.push(holder);
      return holder;
    });
    this.hero.position.set(0, 0, -0.85);
    this.hero.scale.setScalar(1.05);
    this.hero.rotation.y = 0;
    this.guestKey = null;
    this.guest = null;
    this.leaving = [];
  }

  makeSign(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff6d5";
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = "#c2532f";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = "#7a3a1a";
    ctx.font = "bold 62px 'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text.slice(0, 10), 256, 68);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 }));
    sign.position.set(0, 3.05, 0.2);
    return sign;
  }

  placeCamera() {
    super.placeCamera();
    this.controls.target.set(0, 0.9, 0.3);
    this.camera.position.set(2.2, 2.7, 6);
    this.controls.update();
  }

  /** Swap the customer when the game shows a different one. */
  syncGuest() {
    const icon = this.data.guestEl.querySelector(".market-guest")?.textContent.trim() ?? "";
    if (icon === this.guestKey) return;
    this.guestKey = icon;
    if (this.guest) this.leaving.push(this.guest);
    this.guest = null;
    const colors = villagerColors(icon);
    if (!colors) return;
    this.guest = makeVillager(this.libs.furniture, ...colors);
    this.guest.scale.setScalar(0.95);
    this.guest.position.set(5, 0, 1.3);
    this.guest.rotation.y = Math.PI;
    this.root.add(this.guest);
  }

  tick(dt, time) {
    this.syncGuest();
    if (this.guest) {
      const to = 0.2 - this.guest.position.x;
      const walking = Math.abs(to) > 0.02;
      this.guest.position.x += to * Math.min(1, dt * 3);
      this.guest.rotation.y = walking ? -Math.PI / 2 : this.guest.rotation.y + (Math.PI - this.guest.rotation.y) * Math.min(1, dt * 6);
      this.guest.position.y = walking ? Math.abs(Math.sin(time * 12)) * 0.06 : Math.abs(Math.sin(time * 2)) * 0.02;
    }
    this.leaving = this.leaving.filter(person => {
      person.position.x -= dt * 3;
      person.rotation.y = -Math.PI / 2;
      if (person.position.x > -7) return true;
      disposeTree(person);
      this.root.remove(person);
      return false;
    });
    for (const [index, good] of this.goods.entries()) {
      const off = good.userData.button.disabled;
      good.userData.sprite.material.opacity = off ? 0.75 : 1;
      good.userData.sprite.position.y = 0.27 + (off || this.calm ? 0 : Math.abs(Math.sin(time * 2.4 + index * 0.7)) * 0.05);
    }
    this.hero.position.y = Math.abs(Math.sin(time * 2)) * 0.02;
  }
}

// ------------------------------------------------------------------ 露營島

class CampView extends FreeScene {
  constructor() {
    super({ sky: "#cdefff", bounds: 6.5 });
  }

  build() {
    this.ground("#8fcf6a", 16);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = 8 + (i % 3) * 1.3;
      const tree = this.model("furniture", i % 4 ? "small-tree" : "tree", 1.4 + (i % 3) * 0.25);
      tree.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      this.root.add(tree);
    }
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const flower = this.model("furniture", i % 2 ? "flower" : "bush", 0.7);
      flower.position.set(Math.cos(a) * (3 + (i % 4)), 0, Math.sin(a) * (3 + (i % 4)));
      this.root.add(flower);
    }
    const act = () => this.data.activity.click();
    this.backpack = this.model("furniture", "backpack", 1);
    this.backpack.position.set(-1.6, 0, -1);
    this.tent = this.model("games", "tent", 1.5);
    this.tent.position.set(-1.6, 0, -1.2);
    this.campfire = this.model("games", "campfire", 1.3);
    this.campfire.position.set(0.8, 0, 0);
    this.flame = this.model("games", "flame", 1.1);
    this.flame.position.set(0.8, 0.05, 0);
    this.fireLight = new THREE.PointLight("#ffb050", 0, 7);
    this.fireLight.position.set(0.8, 1, 0);
    this.bag = this.model("games", "sleepingbag", 1.3);
    this.bag.position.set(0.3, 0.01, 1.5);
    this.bag.rotation.y = Math.PI / 2;
    for (const object of [this.backpack, this.tent, this.campfire, this.bag]) {
      object.userData.onTap = act;
      object.userData.reach = 1.4;
      this.tappables.push(object);
    }
    this.root.add(this.backpack, this.tent, this.campfire, this.flame, this.fireLight, this.bag);
    // night sky: moon and stars
    this.night = new THREE.Group();
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 18, 12), new THREE.MeshBasicMaterial({ color: "#fff3a8" }));
    moon.position.set(-6, 9, -14);
    this.night.add(moon);
    const starMaterial = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    for (let i = 0; i < 70; i++) {
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.06 + (i % 3) * 0.03, 6, 4), starMaterial);
      const a = i * 2.39996;
      star.position.set(Math.cos(a) * 22, 7 + (i % 9) * 1.4, Math.sin(a) * 22 - 4);
      this.night.add(star);
    }
    this.root.add(this.night);
    this.bubble = emojiSprite("🍢", 0.6);
    this.root.add(this.bubble);
    this.hero.position.set(1.5, 0, 2.5);
    this.dayColor = new THREE.Color("#cdefff");
    this.nightColor = new THREE.Color("#1d2b52");
  }

  tick(dt, time) {
    const html = this.data.clearing.innerHTML;
    const tent = html.includes("⛺");
    const fire = html.includes("🔥");
    const night = this.data.board.classList.contains("camp-night");
    const camper = ["🍢", "😋", "💤"].find(icon => html.includes(icon)) ?? "";
    const sleeping = html.includes("camp-sleeping-bag");
    this.tent.visible = tent;
    this.backpack.visible = !tent;
    this.flame.visible = fire;
    this.flame.scale.setScalar(1.1 + Math.sin(time * 12) * 0.08);
    this.fireLight.intensity = fire ? 9 + Math.sin(time * 15) * 1.5 : 0;
    this.bag.visible = sleeping;
    this.night.visible = night;
    const target = night ? this.nightColor : this.dayColor;
    this.scene.background.lerp(target, Math.min(1, dt * 3));
    this.scene.fog.color.copy(this.scene.background);
    this.sun.intensity += ((night ? 0.35 : 2.3) - this.sun.intensity) * Math.min(1, dt * 3);
    this.hemi ??= this.scene.children.find(node => node.isHemisphereLight);
    if (this.hemi) this.hemi.intensity += ((night ? 0.45 : 1.6) - this.hemi.intensity) * Math.min(1, dt * 3);
    if (sleeping) {
      this.hero.position.set(this.bag.position.x, 0.18, this.bag.position.z);
      this.hero.rotation.set(-Math.PI / 2, 0, 0);
      this.hero.rotation.order = "YXZ";
      this.hero.rotation.y = Math.PI / 2;
      this.lift = 0.18;
    } else if (this.lift !== undefined) {
      this.lift = undefined;
      this.hero.rotation.set(0, Math.PI, 0);
      this.hero.position.set(this.bag.position.x + 1, 0, this.bag.position.z);
    }
    this.bubble.visible = Boolean(camper);
    if (camper) {
      const icon = camper;
      if (this.bubbleIcon !== icon) {
        this.root.remove(this.bubble);
        this.bubble = emojiSprite(icon, 0.6);
        this.root.add(this.bubble);
        this.bubbleIcon = icon;
      }
      this.bubble.position.copy(this.hero.position).add(new THREE.Vector3(0, sleeping ? 0.9 : 1.55 + Math.sin(time * 3) * 0.05, 0));
    }
  }
}

// ------------------------------------------------------------------ 海洋任務島

const CORAL_COLORS = { peach: "#ffab7a", violet: "#b58cff", rose: "#ff7fae" };

class OceanView extends FreeScene {
  constructor() {
    super({ sky: "#2f8fd0", bounds: 7 });
    this.scene.fog = new THREE.Fog("#2f8fd0", 6, 26);
  }

  build() {
    this.ground("#f1dca6", 18);
    const seaweed = [];
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996;
      const r = 2.5 + (i % 7) * 1.1;
      const weed = this.model("games", "seaweed", 1.2 + (i % 3) * 0.4);
      weed.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      weed.userData.phase = i;
      seaweed.push(weed);
      this.root.add(weed);
    }
    this.seaweed = seaweed;
    // three coral clumps with the litter hidden behind each one
    this.litter = [];
    this.data.corals.forEach((coral, index) => {
      const x = (index - 1) * 3.6;
      const clump = new THREE.Group();
      for (const [dx, dz, s] of [[0, 0, 2.2], [-0.6, 0.3, 1.5], [0.7, 0.2, 1.7]]) {
        const piece = ownMaterials(this.model("games", "coral", s));
        piece.traverse(node => { if (node.isMesh) node.material.color.set(CORAL_COLORS[coral.color] ?? "#ff8a80"); });
        piece.position.set(dx, 0, dz);
        piece.rotation.y = dx * 2;
        clump.add(piece);
      }
      clump.position.set(x, 0, -1);
      this.root.add(clump);
      const friend = coral.animal === "🐢" ? this.model("games", "turtle", 1.2) : this.model("characters", "fish", 0.45);
      friend.position.set(x, 1.6, -0.2);
      friend.userData.phase = index * 2;
      this.root.add(friend);
      (this.friends ??= []).push(friend);
      coral.litter.forEach(([icon, label], item) => {
        const holder = new THREE.Group();
        const sprite = emojiSprite(icon, 0.7);
        sprite.position.y = 0.35;
        holder.add(sprite);
        holder.position.set(x + (item - (coral.litter.length - 1) / 2) * 1.1, 0.1, -2.6);
        holder.userData = { onTap: () => this.pick(index, label), reach: 1, label, coral: index };
        this.root.add(holder);
        this.tappables.push(holder);
        this.litter.push(holder);
      });
    });
    this.bubbles = [];
    const bubbleMaterial = new THREE.MeshStandardMaterial({ color: "#e6fbff", transparent: true, opacity: 0.6, roughness: 0.1 });
    for (let i = 0; i < 30; i++) {
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.05 + (i % 3) * 0.03, 8, 6), bubbleMaterial);
      bubble.position.set(Math.sin(i * 7) * 8, (i * 0.37) % 6, Math.cos(i * 5) * 6);
      this.bubbles.push(bubble);
      this.root.add(bubble);
    }
    const light = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: "#9fe3ff", transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    light.rotation.x = Math.PI / 2;
    light.position.y = 7;
    this.root.add(light);
    this.hero.position.set(0, 0, 3.5);
    this.hero.rotation.y = Math.PI;
    this.mask = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 16), new THREE.MeshStandardMaterial({ color: "#ffd23f" }));
    this.picked = new Set();
    this.diving = false;
  }

  /** Swim behind coral `index` in the game, then pick up `label`. */
  pick(index, label) {
    if (this.picked.has(label) || this.data.reef.hidden) return;
    const reef = this.data.reef;
    const find = () => [...reef.querySelectorAll("button")].find(button => button.textContent.includes(label));
    if (!find()) {
      const color = this.data.corals[index].color;
      reef.querySelector(":scope > .ocean-reef-return")?.click();
      reef.querySelector(".ocean-coral-" + color)?.click();
    }
    const loot = find();
    if (loot && !loot.disabled) loot.click();
    this.picked.add(label);
  }

  tick(dt, time) {
    const diving = !this.data.reef.hidden && this.data.dive.hidden;
    if (diving && !this.diving) this.picked.clear();
    this.diving = diving;
    for (const button of this.data.reef.querySelectorAll("button")) {
      if (button.textContent.startsWith("✓ ")) this.picked.add(button.textContent.slice(2).trim());
    }
    const swim = Math.sin(time * 2) * 0.12;
    this.lift = (diving ? 1.0 : 4.5) + swim;
    this.hero.rotation.x = diving ? 0.35 : 0;
    for (const holder of this.litter) {
      const gone = this.picked.has(holder.userData.label);
      holder.visible = !gone;
      holder.position.y = 0.1 + Math.sin(time * 1.5 + holder.userData.coral) * 0.08;
    }
    for (const weed of this.seaweed) weed.rotation.z = Math.sin(time * 1.3 + weed.userData.phase) * 0.12;
    for (const friend of this.friends) {
      const t = time * 0.6 + friend.userData.phase;
      friend.position.x = (friend.userData.homeX ??= friend.position.x) + Math.sin(t) * 1.2;
      friend.position.y = 1.6 + Math.sin(t * 2) * 0.2;
      friend.rotation.y = Math.cos(t) > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    for (const bubble of this.bubbles) {
      bubble.position.y += dt * 0.6;
      if (bubble.position.y > 7) bubble.position.y = 0;
    }
    // swimming into a piece of litter picks it up
    if (diving) {
      for (const holder of this.litter) {
        if (holder.visible && this.hero.position.clone().setY(0).distanceTo(holder.position.clone().setY(0)) < 0.7) {
          this.pick(holder.userData.coral, holder.userData.label);
        }
      }
    }
  }
}

// ------------------------------------------------------------------ mounting

const views = {};

function stage(before, className = "game-stage") {
  const holder = document.createElement("div");
  holder.className = className;
  before.before(holder);
  return holder;
}

/** 蝴蝶島: draw the meadow in 3D. Returns false without WebGL. */
export function mountButterflies(meadow, data) {
  views.butterfly ??= new ButterflyView();
  meadow.classList.add("three-field");
  if (!mount(meadow, views.butterfly, meadow.firstChild)) {
    meadow.classList.remove("three-field");
    return false;
  }
  views.butterfly.attachInput(meadow.querySelector(".three-canvas"));
  views.butterfly.attach(meadow, { ...data, buttons: [...meadow.querySelectorAll(":scope > button")] });
  return true;
}

/** 露營島: a 3D forest clearing replacing the emoji clearing. */
export function mountCamp(clearing, data) {
  views.camp ??= new CampView();
  const holder = stage(clearing, "game-stage camp-stage");
  if (!mount(holder, views.camp)) {
    holder.remove();
    return false;
  }
  clearing.classList.add("three-hidden");
  views.camp.attachInput(holder.querySelector(".three-canvas"));
  views.camp.attach(holder, { ...data, clearing });
  return true;
}

/** 海洋任務島: a 3D reef; the game's reef buttons stay for keyboards. */
export function mountOcean(reef, data) {
  views.ocean ??= new OceanView();
  const holder = stage(reef, "game-stage ocean-stage");
  if (!mount(holder, views.ocean)) {
    holder.remove();
    return false;
  }
  reef.classList.add("three-reef");
  views.ocean.attachInput(holder.querySelector(".three-canvas"));
  views.ocean.attach(holder, { ...data, reef });
  return true;
}

/** 市集島: a 3D stall above the game's own shelf buttons. */
export function mountMarket(before, data) {
  views.market ??= new MarketView();
  const holder = stage(before);
  if (!mount(holder, views.market)) {
    holder.remove();
    return false;
  }
  views.market.attachInput(holder.querySelector(".three-canvas"));
  views.market.attach(holder, data);
  return true;
}
