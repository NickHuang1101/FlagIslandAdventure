// Shared movement input: keyboard mapping and the on-screen joystick (phone / iPad).
export const KEYS = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
};

export const touchOnly = () => window.matchMedia?.("(hover: none)").matches ?? false;

/**
 * A thumb joystick that sets input.up / down / left / right while it is held.
 * Pushing diagonally sets two directions, so walking works in 8 directions.
 * Keyboard users still get four small buttons inside it (visually hidden
 * until focused) so nothing depends on dragging.
 */
export function createPad(input, label) {
  const pad = document.createElement("div");
  pad.className = "joystick";
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", label);
  const knob = document.createElement("span");
  knob.className = "joystick-knob";
  knob.setAttribute("aria-hidden", "true");
  pad.append(knob);

  const set = (x, y) => {
    // x, y in -1..1; a dead zone in the middle, 8-way beyond it
    const length = Math.hypot(x, y);
    const on = length > 0.3;
    const angle = Math.atan2(y, x);
    const near = target => on && Math.abs(Math.atan2(Math.sin(angle - target), Math.cos(angle - target))) < Math.PI * 0.38;
    input.right = near(0);
    input.down = near(Math.PI / 2);
    input.left = near(Math.PI);
    input.up = near(-Math.PI / 2);
  };
  let active = null;
  const move = event => {
    const rect = pad.getBoundingClientRect();
    const radius = rect.width / 2;
    let x = (event.clientX - rect.left - radius) / radius;
    let y = (event.clientY - rect.top - radius) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    knob.style.transform = `translate(${x * radius * 0.55}px, ${y * radius * 0.55}px)`;
    set(x, y);
  };
  const release = event => {
    if (active !== event.pointerId) return;
    active = null;
    pad.classList.remove("is-held");
    knob.style.transform = "";
    set(0, 0);
  };
  pad.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    event.preventDefault();
    active = event.pointerId;
    pad.setPointerCapture?.(event.pointerId);
    pad.classList.add("is-held");
    move(event);
  });
  pad.addEventListener("pointermove", event => { if (active === event.pointerId) move(event); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(type, release);
  pad.addEventListener("contextmenu", event => event.preventDefault());

  // Keyboard / switch access: hold-able buttons, shown only when focused.
  for (const [direction, name, text] of [["up", "往前", "▲"], ["left", "往左", "◀"], ["right", "往右", "▶"], ["down", "往後", "▼"]]) {
    const key = document.createElement("button");
    key.type = "button";
    key.className = "joystick-key sail-" + direction;
    key.textContent = text;
    key.setAttribute("aria-label", name);
    const press = value => event => {
      event.preventDefault();
      input[direction] = value;
    };
    key.addEventListener("pointerdown", press(true));
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) key.addEventListener(type, press(false));
    key.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") press(true)(event); });
    key.addEventListener("keyup", event => { if (event.key === "Enter" || event.key === " ") press(false)(event); });
    pad.append(key);
  }
  return pad;
}
