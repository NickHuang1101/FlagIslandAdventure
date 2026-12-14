// Loads the GLB files exported by blender/build_models.py and hands out clones.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const libraries = new Map();
const loader = new GLTFLoader();

/** Resolve to a Map of top-level model name -> Object3D. */
export function loadLibrary(file) {
  if (!libraries.has(file)) {
    const url = import.meta.env.BASE_URL + "models/" + file + ".glb";
    libraries.set(file, loader.loadAsync(url).then(gltf => {
      const map = new Map();
      for (const child of gltf.scene.children) map.set(child.name, child);
      return map;
    }).catch(error => {
      console.warn("模型載入失敗：" + url, error);
      return new Map();
    }));
  }
  return libraries.get(file);
}

export const loadWorld = () => loadLibrary("world");
export const loadCharacters = () => loadLibrary("characters");

/** Clone a model; children named *_spin are collected for animation. */
export function instance(library, name) {
  const source = library.get(name);
  const object = source ? source.clone(true) : new THREE.Group();
  object.userData.spinners = [];
  object.traverse(node => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
    if (node.name.includes("_spin")) object.userData.spinners.push(node);
  });
  return object;
}

/** Give one clone its own material copies so it can be recoloured. */
export function ownMaterials(object) {
  object.traverse(node => {
    if (!node.isMesh) return;
    node.material = node.material.clone();
    node.userData.ownMaterial = true;
  });
  return object;
}
