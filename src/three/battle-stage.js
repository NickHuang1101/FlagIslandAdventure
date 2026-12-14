// 3D battle: Blender-made hero and monsters replace the missing battle-characters.svg.
import * as THREE from "three";
import { addLights, mount, reducedMotion } from "./engine.js";
import { instance, loadCharacters } from "./models.js";

// How each monster stands: scale, facing and idle style (matches the old CSS animations).
const FOES = {
  octopus: { scale: 1.15, turn: -0.5, idle: "sway" },
  "reef-mage": { scale: 1.1, turn: -0.5, idle: "sway" },
  whale: { scale: 1.15, turn: 0.15, idle: "bob" },
  "wave-mage": { scale: 1.1, turn: -0.5, idle: "bob" },
  tree: { scale: 1.05, turn: -0.45, idle: "hop" },
  bus: { scale: 1.1, turn: 0.2, idle: "hop" },
  robot: { scale: 1.15, turn: -0.5, idle: "hop" },
  fish: { scale: 1.15, turn: 0.15, idle: "hop" },
  "boss-monster": { scale: 1.25, turn: -0.35, idle: "bob" },
};
const HERO_X = -1.75;
const FOE_X = 1.55;

const ease = p => 1 - (1 - p) ** 3;
const pulse = p => Math.sin(Math.PI * Math.min(Math.max(p, 0), 1));

class BattleView {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 2, 0.1, 50);
    // Feet land at ~78% of the stage height, on the CSS deck / arena floor.
    this.camera.position.set(0, 1.5, 7.4);
    this.camera.lookAt(0, 1.15, 0);
    addLights(this.scene, { shadowSize: 5 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 10), new THREE.ShadowMaterial({ opacity: 0.25 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10),
      new THREE.MeshStandardMaterial({ color: "#fff3a0", emissive: "#ffd23f", emissiveIntensity: 2.5 }));
    this.orb.visible = false;
    this.scene.add(this.orb);
    this.hero = null;
    this.foe = null;
    this.state = {};
    this.anim = { type: "", start: 0 };
    this.time = 0;
    this.calm = reducedMotion();
    this.ready = loadCharacters().then(library => { this.library = library; });
  }

  setState(next) {
    const previous = this.state;
    this.state = next;
    let type = next.motion;
    if (!type && previous.foe === next.foe && next.enemy < previous.enemy) type = "attack";
    if (next.lost) type = "lost";
    this.anim = { type, start: this.time };
    this.ready.then(() => {
      if (this.state !== next) return;
      if (!this.hero || this.heroName !== next.hero) {
        if (this.hero) this.scene.remove(this.hero);
        this.hero = instance(this.library, next.hero);
        this.heroName = next.hero;
        this.hero.rotation.y = 0.55;
        this.scene.add(this.hero);
      }
      if (!this.foe || this.foeName !== next.foe) {
        if (this.foe) this.scene.remove(this.foe);
        this.foe = instance(this.library, next.foe);
        this.foeName = next.foe;
        this.scene.add(this.foe);
      }
      const config = FOES[next.foe] ?? FOES.octopus;
      this.foe.scale.setScalar(config.scale);
      this.foe.rotation.set(0, config.turn, 0);
    });
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    // Narrow screens: step back so both fighters stay in frame.
    this.camera.position.z = width / height < 1.6 ? 9.6 : 7.4;
    this.camera.updateProjectionMatrix();
  }

  update(dt, time) {
    this.time = time;
    if (!this.hero || !this.foe) return;
    const { type, start } = this.anim;
    const t = time - start;
    const calm = this.calm ? 0.3 : 1;
    const config = FOES[this.foeName] ?? FOES.octopus;

    // Hero
    const hero = this.hero;
    hero.position.set(HERO_X, Math.sin(time * 2.4) * 0.025 * calm, 0);
    hero.rotation.z = 0;
    if (type === "dodged") {
      const p = t / 0.45;
      hero.position.x -= pulse(p) * 0.5;
      hero.position.y += pulse(p) * 0.75;
      hero.rotation.z = pulse(p) * 0.3;
    } else if (type === "hit") {
      const p = t / 0.35;
      hero.position.x -= pulse(p) * 0.45;
      hero.rotation.z = pulse(p) * 0.35;
    } else if (type === "attack") {
      hero.position.x += pulse(t / 0.4) * 0.4;
    } else if (type === "lost") {
      hero.rotation.z = Math.min(t / 0.5, 1) * 1.3;
      hero.position.y = 0.05;
    }

    // Monster
    const foe = this.foe;
    let x = FOE_X;
    let y = 0;
    let roll = 0;
    if (config.idle === "sway") {
      y = Math.sin(time * 2.4) * 0.05 * calm;
      roll = Math.sin(time * 2.4) * 0.09 * calm;
    } else if (config.idle === "hop") {
      y = Math.abs(Math.sin(time * 2.4)) * 0.2 * calm;
      roll = Math.sin(time * 4.8) * 0.06 * calm;
    } else {
      y = (Math.sin(time * 2.4) + 1) * 0.06 * calm;
    }
    if (type === "entrance") {
      const p = Math.min(t / (this.foeName === "boss-monster" ? 0.8 : 0.55), 1);
      if (this.foeName === "boss-monster") {
        y += (1 - ease(p)) * 3.5;
      } else {
        x += (1 - ease(p)) * 1.6;
        y -= (1 - ease(p)) * 0.8;
      }
    } else if (type === "counterattack") {
      const p = t / 0.55;
      x -= pulse(p) * 1.3;
      roll += pulse(p) * 0.25;
    } else if (type === "attack" && t > 0.35) {
      const p = (t - 0.35) / 0.35;
      x += pulse(p) * 0.25;
      roll -= Math.sin(p * Math.PI * 4) * pulse(p) * 0.12;
    }
    foe.position.set(x, y, 0);
    foe.rotation.z = roll;

    // Magic orb from the wand to the monster
    if (type === "attack" && t < 0.45) {
      const p = t / 0.45;
      this.orb.visible = true;
      this.orb.position.set(THREE.MathUtils.lerp(HERO_X + 0.5, FOE_X, p), 1.0 + pulse(p) * 0.5, 0.2);
      this.orb.scale.setScalar(1 + pulse(p) * 0.6);
    } else {
      this.orb.visible = false;
    }
  }

  dispose() {}
}

let view = null;

/**
 * Draw the hero and monster inside the legacy `.cartoon-stage` element.
 * state: { hero, foe, motion, enemy, lost }
 */
export function mountBattleStage(container, state) {
  view ??= new BattleView();
  if (!mount(container, view, container.querySelector(".cartoon-spark"))) return false;
  view.setState(state);
  return true;
}
