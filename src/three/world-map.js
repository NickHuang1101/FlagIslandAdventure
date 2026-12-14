// 3D sea chart: islands from Blender sit exactly under the original HTML pins.
//
// The game keeps its accessible <button> pins positioned in % of the map.
// Every 3D object is placed by casting a ray through that same screen point
// onto the sea plane, so models and buttons stay aligned at any size.
import * as THREE from "three";
import { addLights, disposeTree, emojiSprite, mount, reducedMotion } from "./engine.js";
import { instance, loadCharacters, loadWorld, ownMaterials } from "./models.js";

// id -> [base island, prop, size relative to a normal island]
const PLACES = {
  hotel: ["island_big", "prop_hotel", 1.9],
  home: ["island", "prop_home", 0.95],
  dig: ["island_big", "prop_dig", 1.75],
  key: [null, "canoe", 0.9],
  chest: [null, "ship", 1.35],
  octopus: [null, "char:octopus", 0.75],
  whale: [null, "char:whale", 0.75],
  training: ["island", "char:robot", 0.95],
  boss: ["island", "char:boss-monster", 1.0],
};
const SEA_COLORS = ["#3fc4dd", "#3a86d4", "#4bb3d8"];
const FLAG_RED = new THREE.Color("#e8463c");
const FLAG_DONE = new THREE.Color("#3cc867");

const PIN_DROP = 14;
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

class WorldMapView {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog("#bdf3ff", 28, 60);
    this.camera = new THREE.PerspectiveCamera(32, 2, 0.1, 120);
    this.camera.position.set(0, 21, 10);
    this.camera.lookAt(0, 0, 0.8);
    this.sun = addLights(this.scene, { shadowSize: 16 });
    this.sun.position.set(-8, 16, 10);
    this.sea = this.makeSea();
    this.scene.add(this.sea);
    this.content = new THREE.Group();
    this.scene.add(this.content);
    this.items = [];
    this.width = 1;
    this.height = 1;
    this.boat = null;
    this.boatTarget = null;
    this.lastBoat = null;
    this.lastArea = null;
    this.calm = reducedMotion();
    this.ready = Promise.all([loadWorld(), loadCharacters()]).then(([world, characters]) => {
      this.world = world;
      this.characters = characters;
    });
  }

  makeSea() {
    const geometry = new THREE.PlaneGeometry(90, 70, 72, 56);
    geometry.rotateX(-Math.PI / 2);
    this.seaBase = Float32Array.from(geometry.attributes.position.array);
    const material = new THREE.MeshStandardMaterial({ color: SEA_COLORS[0], roughness: 0.35, metalness: 0.05, flatShading: true });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.position.y = -0.05;
    return mesh;
  }

  /** Screen percentage (0–100) -> point on the sea. */
  toWorld(x, y, offsetPx = 0, offsetYPx = 0) {
    ndc.set(((x / 100) * this.width + offsetPx) / this.width * 2 - 1,
      -(((y / 100) * this.height + offsetYPx) / this.height * 2 - 1));
    raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, hit) ? hit : new THREE.Vector3();
  }

  /** World units covered by one percent of the map width at the centre line. */
  unit() {
    return this.toWorld(51, 55).distanceTo(this.toWorld(50, 55));
  }

  setData(data) {
    this.data = data;
    this.sea.material.color.set(SEA_COLORS[data.area] ?? SEA_COLORS[0]);
    if (this.lastArea !== data.area) this.lastBoat = null;
    this.lastArea = data.area;
    this.ready.then(() => {
      if (this.data === data) this.build();
    });
  }

  clear() {
    for (const child of [...this.content.children]) {
      disposeTree(child);
      this.content.remove(child);
    }
    this.items = [];
  }

  add(object, x, y, scale, extra = {}) {
    object.userData.anchor = { x, y, scale, ...extra };
    this.content.add(object);
    this.items.push(object);
    return object;
  }

  model(name) {
    if (name.startsWith("char:")) return instance(this.characters, name.slice(5));
    return instance(this.world, name);
  }

  build() {
    this.clear();
    const { pins, boat, seaLife, route, whirls } = this.data;
    pins.forEach(({ id, x, y, status, face, mission, gift }, index) => {
      const [baseName, propName, size] = PLACES[id] ?? ["island", "prop_" + id, 1];
      const group = new THREE.Group();
      group.userData.pinId = id;
      group.userData.phase = index * 0.7;
      if (baseName) group.add(this.model(baseName));
      const battle = propName.startsWith("char:");
      if (battle && status === "done") {
        group.add(this.flag(true, 0.25));
        if (!baseName) group.add(this.model("buoy"));
      } else {
        const prop = this.model(propName);
        if (battle) {
          prop.scale.setScalar(baseName ? 0.75 : 1);
          prop.position.y = baseName ? 0.28 : 0;
          prop.rotation.y = -0.4;
          prop.userData.monster = status === "locked" ? "sleep" : "awake";
          if (status === "locked") prop.position.y -= baseName ? 0.15 : 0.35;
        }
        group.add(prop);
      }
      if (mission) group.add(this.flag(status === "done", 0.55));
      if (face) {
        const sprite = emojiSprite(face, 0.42);
        sprite.position.set(-0.78, 0.55, 0.3);
        group.add(sprite);
      }
      group.userData.floats = !baseName;
      this.add(group, x, y, size);
      if (gift) {
        const islet = this.model("island");
        this.add(islet, x, y, 0.42, { offsetPx: gift });
      }
    });

    for (const [kind, x, y] of seaLife) {
      const object = this.model(kind === "fish" ? "fish" : "speedboat");
      object.userData.life = kind;
      object.userData.phase = Math.random() * 6;
      this.add(object, x, y, kind === "fish" ? 1.3 : 1.1);
    }
    for (const [x, y] of whirls) {
      const whirl = this.model("whirl");
      whirl.userData.whirl = true;
      this.add(whirl, x, y, 1.6);
    }
    if (route.length) {
      const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({
        color: "#fff3ad", dashSize: 0.35, gapSize: 0.5, transparent: true, opacity: 0.95,
      }));
      line.userData.route = route;
      line.userData.ownGeometry = line.userData.ownMaterial = true;
      this.content.add(line);
      this.items.push(line);
    }
    if (boat) {
      this.boat = this.model("sailboat");
      this.boat.userData.isBoat = true;
      this.add(this.boat, boat[0], boat[1], 1.25);
    } else {
      this.boat = null;
    }
    this.layout();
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

  layout() {
    if (!this.items.length) return;
    const unit = this.unit();
    const islandRadius = unit * (this.width < 600 ? 7 : 5.2);
    for (const item of this.items) {
      if (item.userData.route) {
        const points = item.userData.route.map(([x, y]) => this.toWorld(x, y).setY(0.06));
        item.geometry.dispose();
        item.geometry = new THREE.BufferGeometry().setFromPoints(points);
        item.computeLineDistances();
        continue;
      }
      const { x, y, scale, offsetPx = 0 } = item.userData.anchor;
      // Models sit a little below the pin point so the label above does not hide them.
      const position = this.toWorld(x, y, offsetPx, item.userData.isBoat || item.userData.life ? 0 : PIN_DROP);
      item.userData.home = position.clone();
      if (item.userData.isBoat && this.lastBoat) {
        item.position.copy(this.lastBoat);
      } else {
        item.position.copy(position);
      }
      item.scale.setScalar(islandRadius * scale);
    }
    if (this.boat) this.boatTarget = this.boat.userData.home;
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    // Keep the whole chart in view on tall phone screens.
    this.camera.fov = width / height < 1.3 ? 44 : 32;
    this.camera.updateProjectionMatrix();
    this.layout();
  }

  update(dt, time) {
    const calm = this.calm ? 0.25 : 1;
    const position = this.sea.geometry.attributes.position;
    const base = this.seaBase;
    for (let i = 0; i < position.count; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      position.array[i * 3 + 1] = calm * (Math.sin(x * 0.55 + time * 1.3) * 0.08 + Math.cos(z * 0.7 + time) * 0.07);
    }
    position.needsUpdate = true;
    this.sea.geometry.computeVertexNormals();

    for (const item of this.items) {
      const data = item.userData;
      if (!data.home) continue;
      const phase = data.phase ?? 0;
      if (data.isBoat) {
        if (this.boatTarget) {
          const delta = this.boatTarget.clone().sub(item.position);
          if (delta.length() > 0.02) {
            item.rotation.y = Math.atan2(-delta.z, delta.x);
            item.position.addScaledVector(delta, Math.min(1, dt * 2.2));
          }
          this.lastBoat = item.position.clone();
        }
        item.position.y = Math.sin(time * 2.2) * 0.06 * calm;
        item.rotation.z = Math.sin(time * 1.8) * 0.08 * calm;
      } else if (data.life === "fish") {
        const t = (time * 0.6 + phase) % 3;
        const jump = t < 1 ? Math.sin(t * Math.PI) : 0;
        item.visible = t < 1;
        item.position.set(data.home.x + (t - 0.5) * 0.9, jump * 0.7 * calm - 0.1, data.home.z);
        item.rotation.z = (0.5 - t) * 1.6;
      } else if (data.life) {
        const a = time * 0.35 + phase;
        item.position.set(data.home.x + Math.cos(a) * 0.8, Math.sin(time * 3 + phase) * 0.03, data.home.z + Math.sin(a) * 0.4);
        item.rotation.y = -a - Math.PI / 2;
      } else if (data.whirl) {
        item.rotation.y = -time * 1.5;
      } else if (data.pinId) {
        item.position.y = data.floats ? Math.sin(time * 1.6 + phase) * 0.06 * calm : 0;
        item.traverse(node => {
          for (const spinner of node.userData.spinners ?? []) spinner.rotation.y = time * 3;
          if (node.userData.monster === "awake") {
            node.position.y = Math.abs(Math.sin(time * 2 + phase)) * 0.15 * calm + (node.userData.baseY ??= node.position.y);
          }
          if (node.userData.flag) node.rotation.y = Math.sin(time * 2 + phase) * 0.15;
        });
      }
    }
  }

  pick(event, canvas) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, this.camera);
    const hits = raycaster.intersectObjects(this.items.filter(item => item.userData.pinId), true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && !node.userData.pinId) node = node.parent;
      if (node) return node.userData.pinId;
    }
    return null;
  }

  dispose() {
    this.clear();
  }
}

let view = null;

/**
 * Render the 3D chart inside the legacy `.map` element.
 * data: { area, pins: [{id, x, y, status, face, mission, gift}], boat, seaLife, route, whirls, onPick }
 */
export function mountWorldMap(container, data) {
  view ??= new WorldMapView();
  if (!mount(container, view)) return false;
  view.setData(data);
  const canvas = container.querySelector(".three-canvas");
  canvas.onclick = event => {
    const id = view.pick(event, canvas);
    if (id) data.onPick(id);
  };
  canvas.onpointermove = event => {
    canvas.style.cursor = view.pick(event, canvas) ? "pointer" : "";
  };
  return true;
}
