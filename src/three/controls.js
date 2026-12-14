// Shared movement input: keyboard mapping and the on-screen direction pad (iPad).
export const KEYS = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
};

export const touchOnly = () => window.matchMedia?.("(hover: none)").matches ?? false;

/** Four hold-to-move buttons that set input.up / down / left / right. */
export function createPad(input, label) {
  const pad = document.createElement("div");
  pad.className = "sail-pad";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", label);
  for (const [direction, name, text] of [["up", "往前", "▲"], ["left", "往左", "◀"], ["right", "往右", "▶"], ["down", "往後", "▼"]]) {
    const key = document.createElement("button");
    key.type = "button";
    key.className = "sail-" + direction;
    key.textContent = text;
    key.setAttribute("aria-label", name);
    const press = value => event => {
      event.preventDefault();
      input[direction] = value;
    };
    key.addEventListener("pointerdown", press(true));
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) key.addEventListener(type, press(false));
    key.addEventListener("contextmenu", event => event.preventDefault());
    pad.append(key);
  }
  return pad;
}
