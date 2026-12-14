"use strict";

import { playStarIsland } from "./star-island.js";
import { sailTo, mountWorldMap } from "../three/world-map.js";
import { mountBattleStage } from "../three/battle-stage.js";
import { mountRoom } from "../three/room.js";
import { mountField } from "../three/field.js";
import { mountRace, mountStarIsland } from "../three/arcade.js";
import { mountButterflies, mountCamp, mountMarket, mountOcean } from "../three/play-scenes.js";
import { mountStage } from "../three/stage-games.js";

const islands = {
  cloud: { name: "雲元素島", icon: "☁️", target: "☁️", decoy: "💨", area: 0 },
  wind: { name: "風元素島", icon: "🍃", target: "🍃", decoy: "🍂", area: 0 },
  fire: { name: "火元素島", icon: "🔥", target: "🔥", decoy: "🍁", area: 0 },
  water: { name: "水元素島", icon: "💧", target: "💧", decoy: "🫧", area: 0 },
  flower: { name: "花元素島", icon: "🌸", target: "🌸", decoy: "🌼", area: 0 },
  night: { name: "夜元素島", icon: "🌙", target: "🍀", decoy: "☘️", area: 1 },
  music: { name: "音元素島", icon: "🎵", notes: [0, 2, 1, 0, 2], area: 1 },
  sweet: { name: "甜元素島", icon: "🍬", target: "🍬", decoy: "🍭", area: 1 },
  fruit: { name: "果元素島", icon: "🍎", target: "🍎", decoy: "🍒", area: 1 },
  jump: { name: "星光跳跳島", icon: "⭐", area: 1, bonus: true },
  butterfly: { name: "蝴蝶島", icon: "🦋", area: 0, bonus: true },
  honey: { name: "蜜蜂島", icon: "🐝", area: 0, bonus: true },
  camp: { name: "露營島", icon: "🏕️", area: 0, bonus: true,
    hint: "先搭帳篷，再點營火、烤肉。吃飽後就可以鑽進睡袋。" },
  ocean: { name: "海洋任務島", icon: "🤿", area: 1, bonus: true,
    hint: "游到珊瑚後面找垃圾，撿滿五件就過關。" },
  race: { name: "賽車島", icon: "🏎️", area: 0, bonus: true,
    hint: "看前方的路，往左、直走或往右開，繞過三角錐跑到終點。" },
  bakery: { name: "餅乾島", icon: "🍪", area: 1, bonus: true },
  market: { name: "小老闆市集島", icon: "🏪", area: 1, bonus: true,
    hint: "四位客人會輪流點單。前三位買不同口味的點心，最後一位想買玩具。" },
  treasure: { name: "尋寶島", icon: "🧰", area: 1, bonus: true,
    hint: "找到四個叉叉。地表挖出洞後，要按跳躍才能到地下。集滿三把鑰匙再開寶箱。" },
};
const flagIslands = Object.keys(islands).filter(id => !islands[id].bonus);

const islandGifts = {
  cloud: ["☁️", "雲朵徽章", "找沒有雲的那一邊，再讓勇者往那邊飛。"],
  wind: ["🪁", "風箏緞帶", "先看風圈出現在哪一邊，再讓風箏往那邊飛。"],
  fire: ["🔥", "火焰寶石", "看到火苗就跳，看到草地就往前走。"],
  water: ["💧", "水滴珍珠", "小船一次只能往上下左右划一格。沿著空水格繞到旗子碼頭。"],
  flower: ["🌸", "花瓣書籤", "先把四塊土都種好，再到水井裝水，回去澆每一株。"],
  night: ["🌙", "月亮小燈", "找有四片葉子的幸運草。這一關沒有倒數，可以慢慢找。"],
  music: ["🎵", "音符鈴鐺", "先跟著亮起來的鍵練習，試著記住五個顏色的順序。"],
  sweet: ["🍬", "糖果吊飾", "看到警告格，就趕快移到另一欄。每顆糖果只會沿著警告格所在的那一欄滾。"],
  fruit: ["🍎", "蘋果提籃", "先點果樹讓水果掉下來，再點地上的蘋果撿起來。"],
  jump: ["🌟", "星光獎章", "按住左右移動，點跳躍跨過水窪。收集三顆星後，就能到終點插旗。"],
  butterfly: ["🦋", "蝴蝶別針", "看哪一隻飛近了就點牠。用網子抓滿三隻，就過關了。"],
  honey: ["🍯", "金色蜂蜜罐", "點一個蜂巢，小人會走過去收蜂蜜。三個蜂巢各收一份，就能過關。"],
  bakery: ["👨‍🍳", "小廚師帽和廚師服", "先找材料、烤三片餅乾，每片都加上裝飾。接著找麵包材料、揉麵團、烤兩個麵包。"],
  octopus: ["🐚", "章魚海螺"],
  whale: ["💎", "鯨魚藍寶石"],
  training: ["🏅", "勇者訓練徽章"],
  boss: ["🌟", "守護之星"],
};
const giftIslandPeople = {
  cloud: [["👦", "小雲"], ["👑", "地球守護女王"]],
  wind: [["👧", "風箏手阿風"], ["🧑", "追風人小葉"]],
  fire: [["👩‍🌾", "火苗園丁"], ["👨", "暖暖叔叔"]],
  water: [["👧", "小水滴"], ["🧑", "划船人阿浪"]],
  flower: [["👩‍🌾", "花園阿芽"], ["👧", "小花"]],
  night: [["👵", "月光奶奶"], ["👦", "小星星"]],
  music: [["👩", "音樂老師"], ["👧", "小鈴"]],
  sweet: [["🧑", "糖果師阿甜"], ["👦", "小糖"]],
  fruit: [["👨‍🌾", "果園阿果"], ["👧", "小蘋果"]],
  jump: [["👧", "追星人小彤"], ["👦", "守旗員阿辰"]],
  butterfly: [["👧", "蝴蝶園丁小蝶"], ["🧑", "花園阿飛"]],
  honey: [["🧑‍🌾", "養蜂人阿蜜"], ["👧", "小蜂蜜"]],
  bakery: [["👩‍🍳", "烘焙師阿麥"], ["🧑‍🍳", "小麵包師"]],
  octopus: [["👧", "撿貝殼的小珊"], ["🧑", "船員阿角"]],
  whale: [["👨", "看鯨魚的阿海"], ["👧", "小浪花"]],
  training: [["🧑", "訓練員阿旗"], ["👦", "小勇者"]],
  boss: [["🧑", "守山人阿星"], ["👩", "守護員小亮"]],
};
const giftCoins = 5;
const candyDelay = 4000;
const foes = [
  ["章魚妖怪", "octopus", 2, "reef", "紫色觸手從浪花裡伸了出來！"],
  ["章魚召喚者", "reef-mage", 2, "reef", "礁石旁亮起了紫色魔法。"],
  ["鯨魚妖怪", "whale", 2, "whale-sea", "鯨魚浮出水面，噴起一朵大水花！"],
  ["鯨魚召喚者", "wave-mage", 2, "whale-sea", "召喚者踏著浪花現身了。"],
  ["樹枝妖怪", "tree", 2, "training", "樹枝妖怪搖一搖，葉子飛了起來。"],
  ["巴士妖怪", "bus", 2, "training", "巴士妖怪蹦蹦跳跳地開進訓練場。"],
  ["機器妖怪", "robot", 2, "training", "機器妖怪亮起眼睛，準備好了！"],
  ["飛魚妖怪", "fish", 2, "training", "飛魚妖怪拍著魚鰭，在空中轉了個彎。"],
  ["超級大妖怪", "boss-monster", 4, "finale", "山頂閃過一道光。打傷女王的超級大妖怪現身了！"],
];
const battleLocations = {
  octopus: { name: "章魚海域", icon: "🐙", start: 0, end: 2, locked: "帶著魔法棒來，才能在船上挑戰章魚和召喚者。" },
  whale: { name: "鯨魚海域", icon: "🐋", start: 2, end: 4, locked: "先在第一片海域打倒章魚和牠的召喚者。" },
  training: { name: "訓練妖怪", icon: "🤖", start: 4, end: 8, locked: "先在船上打倒章魚、鯨魚和兩個召喚者。" },
  boss: { name: "大妖怪", icon: "👹", start: 8, end: 9, locked: "先打完第二張地圖上方的四個訓練妖怪。" },
};
const buildings = [
  { name: "房子", icon: "🏠", interior: "🛏️ 🪟 🧸", description: "你的小房間有一張床，窗外看得到海。" },
  { name: "商店", icon: "🏪", interior: "🧺 🍎 🥖", description: "貨架上放著蘋果和麵包。" },
  { name: "花園", icon: "🌷", interior: "🌻 🦋 🌼", description: "蝴蝶在你種的花旁飛舞。" },
];
const townMaterials = {
  wall: "牆",
  roof: "屋頂",
  door: "門",
  window: "窗",
  floor: "木地板",
  path: "石板路",
  grass: "清成草地",
  visit: "進屋",
};
const townColumns = 8;
const townRows = 6;
const fresh = {
  departed: false, area: 0, coins: 50, cleared: [], keys: [false, false],
  replays: [], fruit: 0, meals: 0, chest: false, defeated: 0, town: Array(9).fill(null), townBlocks: {}, gifts: [], shopSouvenirs: [], chefOutfit: false, marketName: "",
  digGrounds: [], digGroundIndex: 0, digDay: null, digSavedTreasures: [],
};
const saveKey = "flag-island-adventure-v1";
function readProgress() {
  try {
    return { ...JSON.parse(JSON.stringify(fresh)), ...JSON.parse(localStorage.getItem(saveKey) || "{}") };
  } catch {
    return JSON.parse(JSON.stringify(fresh));
  }
}
const state = readProgress();
const game = document.querySelector("#game");
const pack = document.querySelector("#pack");
const message = document.querySelector("#message");
const actions = document.querySelector("#actions");
let view;
let notice = "";
let position = null;
let townMaterial = "wall";
let townOrigin = [0, 0];
let challenge = null;
let fight = null;
let giftIsland = null;
let fruitClock;
let candyClock;
let stopStarIsland;
let digMidnight;
const flagProgress = () => flagIslands.filter(id => state.cleared.includes(id)).length;
const wand = () => flagProgress() > 0;
const flagKey = () => flagProgress() === flagIslands.length;
const won = () => state.defeated === foes.length;

function save() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(state));
  } catch {
    // The current session remains playable when local storage is unavailable.
  }
}
function go(next, text = "") {
  clearTimeout(digMidnight);
  if (view === "star-island") {
    stopStarIsland?.();
    stopStarIsland = null;
  }
  if (next !== "challenge") {
    clearInterval(fruitClock);
    clearTimeout(candyClock);
  }
  view = next;
  notice = text;
  save();
  render();
}
function map(text = "") { go("map", text); }

function button(label, run, options = {}) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = label;
  if (options.className) node.className = options.className;
  if (options.label) node.setAttribute("aria-label", options.label);
  if (options.disabled) node.disabled = true;
  node.addEventListener("click", run);
  return node;
}
function add(label, run, secondary = false) {
  actions.append(button(label, run, { className: secondary ? "secondary" : "" }));
}
function back() { add("回到地圖", () => map(), true); }
function scene(title, art, description = "", extra = "") {
  game.innerHTML = '<div class="scene ' + extra + '"><div class="big" aria-hidden="true">' + art
    + "</div><h2>" + title + "</h2>" + (description ? "<p>" + description + "</p>" : "") + "</div>";
  return game.firstElementChild;
}
function say(defaultText) { message.textContent = notice || defaultText; }
function wearingChefOutfit() {
  return state.gifts.includes("bakery") && state.chefOutfit;
}

function playerAvatar() {
  return wearingChefOutfit() ? "🧑‍🍳" : "🧒";
}

function chefOutfitButton(marker) {
  const outfit = button("", () => {
    if (!state.gifts.includes("bakery")) return;
    state.chefOutfit = !wearingChefOutfit();
    marker.textContent = playerAvatar();
    refresh();
    save();
    message.textContent = wearingChefOutfit() ? "穿上小廚師帽和廚師服了！" : "換回原本的衣服了。";
  }, { className: "secondary" });

  function refresh() {
    const wearing = wearingChefOutfit();
    outfit.textContent = wearing ? "換回原本的衣服" : "🧑‍🍳 穿上廚師服";
    outfit.setAttribute("aria-pressed", String(wearing));
  }

  refresh();
  return outfit;
}

function renderPack() {
  pack.textContent = "🪙 " + state.coins + " 塊　🏁 " + flagProgress() + "/" + flagIslands.length
    + "　🔑 " + (state.keys.filter(Boolean).length + Number(flagKey())) + "/3" + (wand() ? "　🪄" : "") + (state.fruit ? "　🍎 " + state.fruit : "");
}
function sailToHotel() {
  state.departed = true;
  state.area = 0;
  position = [16, 89];
  go("hotel");
}

function render() {
  renderPack();
  actions.replaceChildren();
  if (view === "home") {
    renderMap();
    say("你有 50 塊。從家的小島搭船，到有時鐘的飯店大島！");
    add("⛵ 搭船去飯店", sailToHotel);
    add("🏡 進家裡", () => go("home-interior"), true);
  } else if (view === "home-interior") {
    const { leave, marker } = renderWalkableRoom("我的家", homeFurniture, "home-room", () => go("home-yard"));
    say("點家具看看能做什麼。要出門就點門。");
    if (state.gifts.includes("bakery")) actions.append(chefOutfitButton(marker));
    add("🚪 出門", leave);
  } else if (view === "home-yard") {
    const { leave, walkTo } = renderWalkableRoom("家門外的大草地", homeYardFurniture, "home-yard",
      () => go("home-interior"), "點草地走動，點鄰居就能和他們打招呼。",
      { rows: 8, door: 60, doorLabel: "回到家裡", doorIcon: "🏡" });
    say("草地上的鄰居正在聊天。想到時鐘飯店，可以去港口搭船。");
    add("🏡 回家裡", leave, true);
    add("⛵ 搭船去飯店", () => walkTo(homeDock));
    add("回到地圖", () => go(state.departed ? "map" : "home"), true);
  } else if (view === "map") {
    renderMap();
    if (state.area !== 2 && game.querySelector(".three-map")) add("🧭 選島出航", openIslandMenu);
    say(state.area === 2 ? "" : won() ? "愛心修好了！精靈們都在笑。"
      : state.area === 1 ? "點旗子玩小遊戲，或找找小船上的鑰匙。" : "去飯店旁挖金子，或點一座旗子島！");
    mapTitles.forEach((title, area) => {
      if (area === state.area) return;
      add("⛵ " + (area === 0 ? "回" : "去") + title, () => {
        state.area = area;
        position = null;
        map();
      }, true);
    });
    if (state.area === 1 && state.cleared.includes("market")) {
      add(state.marketName ? "改市集招牌" : "🎁 領小禮物", () => go("market-sign"));
    }
    if (won()) add("🏝️ 我的小城鎮", () => go("town"));
    add("重開冒險", () => go("restart"), true);
  } else if (view === "restart") {
    scene("從家重新出發？", "🏡", "這台 iPad 上的進度和城鎮會清除，你會重新拿到 50 塊。");
    say("準備好再按「重新開始」。");
    add("重新開始", () => {
      Object.keys(state).forEach(key => delete state[key]);
      Object.assign(state, JSON.parse(JSON.stringify(fresh)));
      position = null;
      townMaterial = "wall";
      townOrigin = [0, 0];
      go("home");
    });
    back();
  } else if (view === "hotel") {
    const { leave } = renderWalkableRoom("時鐘飯店", hotelFurniture, "hotel-room", () => go("hotel-yard"));
    say("可以去櫃台問路，或從飯店去金礦和商店。");
    add("⛏️ 去金礦", () => go("hotel-yard", "礦場就在草地右邊。"));
    add("🏪 逛商店", () => go("hotel-yard", "商店就在草地左邊。"), true);
    if (state.fruit) add("🍎 吃一顆水果", () => {
      state.fruit--;
      state.meals++;
      go("hotel", "吃了一顆水果，這是你的第 " + state.meals + " 頓水果餐！");
    });
    add("🚪 出飯店到草地", leave, true);
    add("出飯店回地圖", () => map("走出了時鐘飯店。"), true);
  } else if (view === "hotel-yard") {
    const { leave, walkTo } = renderWalkableRoom("飯店外的草地", hotelYardFurniture, "hotel-yard", () => go("hotel"),
      "左邊是商店，右邊是礦場。點入口，小人會走過去。");
    say("點草地走動，或選想去的地方。");
    add("🏪 逛商店", () => walkTo(shopEntrance));
    add("⛏️ 走去礦場", () => walkTo(mineEntrance));
    add("🏨 回時鐘飯店", leave, true);
    back();
  } else if (view === "mine") {
    const { leave, walkTo } = renderWalkableRoom("飯店旁的金礦", mineFurniture, "mine-room", () => go("hotel-yard"),
      "點礦石，小人走過去揮鎬子。挖完一次可以拿五塊錢。");
    say("找一塊亮亮的礦石來挖。");
    add("⛏️ 挖金子", () => walkTo(firstOre));
    add("🚪 回到草地", leave, true);
    back();
  } else if (view === "shop") {
    renderShop();
  } else if (view === "challenge") {
    renderChallenge();
  } else if (view === "star-island") {
    renderStarIsland();
  } else if (view === "race-island") {
    renderRaceIsland();
  } else if (view === "camp-island") {
    renderCampIsland();
  } else if (view === "ocean-island") {
    renderOceanIsland();
  } else if (view === "treasure-island") {
    renderTreasureIsland();
  } else if (view === "dig-island" || view === "dig-shore") {
    renderDigIsland();
  } else if (view === "market-island") {
    renderMarketIsland();
  } else if (view === "market-sign") {
    renderMarketSign();
  } else if (view === "fight") {
    renderFight();
  } else if (view === "cabin") {
    renderCabin();
  } else if (view === "victory") {
    scene("愛心修好了！", "🪽 💖 🪽", "兩片海域的精靈都笑了！牠們送你一座美麗的小島。");
    say("你可以在自己的島上蓋一座小城鎮。");
    add("🏝️ 去我的小島", () => go("town"));
    add("🎁 去大妖怪旁的小島", () => visitGiftIsland("boss"), true);
    back();
  } else if (view === "gift") {
    renderGiftIsland();
  } else if (view === "town-house") {
    renderTownHouse();
  } else if (view === "town") {
    renderTown();
  }
}

const mapTitles = ["飯店海域", "遠洋海域", "第三張地圖"];
const maps = [
  [
    ["hotel", "時鐘飯店", "🏨", 16, 89], ["home", "家", "🏡", 86, 89],
    ["butterfly", "蝴蝶島", "🦋", 45, 90], ["honey", "蜜蜂島", "🐝", 45, 70],
    ["dig", "挖寶大島", "⛏️", 34, 79],
    ["cloud", "雲島", "☁️", 17, 32], ["camp", "露營島", "🏕️", 36, 19],
    ["water", "水島", "💧", 59, 32],
    ["flower", "花島", "🌸", 59, 46], ["fire", "火島", "🔥", 17, 60],
    ["wind", "風島", "🍃", 17, 46], ["key", "小船", "🛶", 13, 16],
    ["octopus", "章魚海域", "🐙", 81, 60], ["boss", "大妖怪", "👹", 83, 16],
    ["race", "賽車島", "🏎️", 83, 38],
  ],
  [
    ["training", "訓練妖怪", "🤖", 48, 16], ["market", "市集島", "🏪", 86, 22], ["night", "夜島", "🌙", 17, 35],
    ["music", "音島", "🎵", 59, 35], ["ocean", "海洋任務島", "🤿", 37, 46],
    ["sweet", "甜島", "🍬", 17, 55],
    ["fruit", "果島", "🍎", 59, 57], ["dig", "挖寶大島", "⛏️", 50, 72],
    ["key", "小船", "🛶", 84, 87],
    ["bakery", "餅乾島", "🍪", 16, 68], ["chest", "寶箱大船", "🚢", 16, 82], ["whale", "鯨魚海域", "🐋", 84, 73],
    ["jump", "星光島", "⭐", 43, 86], ["treasure", "尋寶島", "🧰", 16, 16],
  ],
  [],
];
const seaLife = [
  [
    ["🐠", 45, 25], ["🐟", 45, 39], ["🐠", 36, 56],
    ["🐟", 70, 52], ["🐠", 62, 79], ["🐟", 32, 67],
    ["🚤", 61, 17], ["🛥️", 36, 49], ["🚤", 18, 76], ["🛥️", 92, 74],
  ],
  [
    ["🐠", 31, 24], ["🐟", 72, 28], ["🐠", 71, 46],
    ["🐟", 74, 63], ["🐠", 31, 74], ["🐟", 66, 81],
    ["🚤", 68, 15], ["🛥️", 37, 59], ["🚤", 68, 72], ["🛥️", 91, 54],
  ],
  [
    ["🐠", 27, 27], ["🐟", 68, 27], ["🐠", 54, 43],
    ["🐟", 18, 59], ["🐠", 77, 65], ["🐟", 43, 78],
  ],
];

function addSeaLife(chart, area) {
  seaLife[area].forEach(([icon, x, y], index) => {
    const sprite = document.createElement("span");
    const isFish = icon === "🐠" || icon === "🐟";
    sprite.className = "sea-sprite " + (isFish ? "sea-fish" : "sea-boat");
    sprite.textContent = icon;
    sprite.setAttribute("aria-hidden", "true");
    sprite.style.left = x + "%";
    sprite.style.top = y + "%";
    sprite.style.animationDelay = -(index * 1.3) + "s";
    chart.append(sprite);
  });
}

function pinStatus(id) {
  if (islands[id]) return state.cleared.includes(id) && !state.replays.includes(id) ? "done" : "";
  if (id === "key") return state.keys[state.area] ? "done" : "";
  const battle = battleLocations[id];
  if (battle) {
    if (state.defeated >= battle.end) return "done";
    return state.defeated < battle.start || (id === "octopus" && !state.chest) ? "locked" : "";
  }
  return "";
}
/** A big, simple list of the islands in this sea; picking one sails there by itself. */
function openIslandMenu() {
  const chart = game.querySelector(".three-map");
  if (!chart) return;
  chart.querySelector(".island-menu")?.remove();
  const menu = document.createElement("div");
  menu.className = "island-menu";
  menu.setAttribute("role", "dialog");
  menu.setAttribute("aria-label", "選擇要去的島");
  const title = document.createElement("h3");
  title.textContent = "要開船去哪裡？";
  const list = document.createElement("div");
  list.className = "island-menu-list";
  for (const [id, label, icon] of maps[state.area]) {
    const status = pinStatus(id);
    const pick = button("", () => {
      menu.remove();
      if (sailTo(id)) message.textContent = "⛵ 開往" + label + "……";
    }, { className: "island-choice " + status, label: label + (status === "done" ? "，已完成" : status === "locked" ? "，尚未解鎖" : "") });
    pick.innerHTML = '<span aria-hidden="true">' + icon + "</span>" + label
      + (status === "done" ? ' <b aria-hidden="true">✓</b>' : status === "locked" ? ' <b aria-hidden="true">🔒</b>' : "");
    list.append(pick);
  }
  const close = button("✕ 關閉", () => menu.remove(), { className: "secondary island-menu-close" });
  menu.append(title, list, close);
  chart.append(menu);
  list.querySelector("button")?.focus();
}

function renderMap() {
  const area = view === "home" ? 0 : state.area;
  const visiblePins = view === "home" ? maps[0].filter(([id]) => id === "home" || id === "hotel") : maps[area];
  game.innerHTML = '<div class="map ' + (area ? "ocean" : "") + (view === "map" ? " with-gifts" : "") + '"><h2 class="map-title">'
    + mapTitles[area] + '</h2><canvas class="chart" aria-hidden="true"></canvas></div>';
  const chart = game.firstElementChild;
  const canvas = chart.querySelector("canvas");
  const pins3d = [];
  let sea3d = false;
  visiblePins.forEach(([id, label, icon, x, y]) => {
    if (view === "home" && id !== "home") {
      // The hotel is the destination: show its 3D island, but no button yet.
      pins3d.push({ id, x, y, status: "", label, mission: false, face: "" });
      return;
    }
    const status = pinStatus(id);
    const node = button("", () => {
      // In 3D the boat sails there by itself, then goes ashore.
      if (sea3d && sailTo(id)) return void (message.textContent = "⛵ 開往" + label + "……");
      visit(id, x, y);
    }, {
      className: "pin " + status + (islands[id] ? " mission-pin" : ""),
      label: label + (status === "done" ? "，已完成" : status === "locked" ? "，尚未解鎖" : ""),
    });
    node.innerHTML = '<span aria-hidden="true">' + icon + "</span>" + label + (status === "done" ? " ✓" : "");
    node.style.left = x + "%";
    node.style.top = y + "%";
    chart.append(node);
    const gift = islandGifts[id] ? giftPin(id, x, y) : null;
    if (gift) chart.append(gift);
    pins3d.push({ id, x, y, status, node, giftNode: gift, label, mission: Boolean(islands[id]), face: islands[id] ? (won() ? "😊" : "😟") : "" });
  });
  const boatAt = area === 2 ? null : position || (area ? [52, 91] : [78, 89]);
  const shown3d = mountWorldMap(chart, {
    area,
    pins: pins3d,
    boat: boatAt,
    seaLife: view === "map" ? seaLife[area].map(([icon, x, y]) => [icon === "🐠" || icon === "🐟" ? "fish" : "boat", x, y]) : [],
    route: area === 2 ? [] : chartRoutes[area],
    whirls: area === 2 ? [] : chartWhirls[area],
    onPick: id => {
      const pin = visiblePins.find(([pinId]) => pinId === id);
      if (pin && !(view === "home" && id !== "home")) visit(id, pin[3], pin[4]);
    },
    onMove: (x, y) => { position = [x, y]; },
  });
  if (shown3d) {
    sea3d = true;
    chart.classList.add("three-map");
    canvas.remove();
    if (!area) {
      const wings = document.createElement("span");
      wings.className = "map-wings";
      wings.setAttribute("aria-hidden", "true");
      wings.textContent = won() ? "🪽💖🪽" : "🪽💔🪽";
      chart.append(wings);
    }
    return;
  }
  // 2D fallback when WebGL is unavailable: the original hand-drawn chart.
  // Draw in a fixed coordinate system so landmarks stay attached to their touch targets.
  canvas.width = 1000;
  canvas.height = 520;
  drawChart(canvas.getContext("2d"), area, visiblePins);
  if (view === "map") addSeaLife(chart, area);
  if (area === 2) return;
  const boat = document.createElement("span");
  boat.className = "current-boat";
  boat.textContent = "⛵";
  boat.setAttribute("aria-hidden", "true");
  const [x, y] = boatAt;
  boat.style.left = x + "%";
  boat.style.top = y + "%";
  chart.append(boat);
}
function giftUnlocked(id) {
  const battle = battleLocations[id];
  return battle ? state.defeated >= battle.end : state.cleared.includes(id);
}

function giftPin(id, x, y) {
  const claimed = state.gifts.includes(id);
  const available = giftUnlocked(id);
  const queen = id === "cloud";
  const label = queen ? "地球守護女王的小島" : (islands[id] || battleLocations[id]).name + "的禮物小島";
  const status = claimed ? "已領取" : available ? "有禮物可以領" : "過關後可以領禮物";
  const pin = button(queen ? "👑" : claimed ? "✓" : available ? "🎁" : "🔒", () => {
    visitGiftIsland(id);
  }, {
    className: "gift-pin" + (queen ? " queen-pin" : "") + (battleLocations[id] ? " battle-gift-pin" : "")
      + (battleLocations[id] && id !== "training" ? " gift-pin-left" : "") + (available && !claimed ? " gift-ready" : ""),
    label: label + "，" + status,
  });
  pin.style.left = x + "%";
  pin.style.top = y + "%";
  return pin;
}

function visitGiftIsland(id, text) {
  giftIsland = id;
  go("gift", text);
}

function renderGiftIsland() {
  const id = giftIsland;
  const [icon, giftName] = islandGifts[id];
  const island = islands[id] || battleLocations[id];
  const unlockHint = battleLocations[id] ? "打贏" + island.name + "的戰鬥後，就能來領禮物。"
    : "完成" + island.name + "的任務後，就能來領禮物。";
  const [giver, host] = giftIslandPeople[id];
  const queen = id === "cloud";
  const giverTile = 18;
  const hostTile = 21;
  const canClaim = () => giftUnlocked(id) && !state.gifts.includes(id);
  const badge = document.createElement("p");
  badge.className = "badge";
  const hints = queen ? queenHintPanel() : null;
  const giveGift = {
    tileClass: "gift-person",
    finish({ plot, floor, marker, afterInteraction }) {
      if (!canClaim()) {
        message.textContent = state.gifts.includes(id) ? giver[1] + "說「希望你喜歡我送的" + giftName + "！」"
          : giver[1] + "說「" + unlockHint + "」";
        return;
      }
      const parcel = document.createElement("span");
      parcel.className = "gift-handoff";
      parcel.textContent = icon;
      parcel.setAttribute("aria-hidden", "true");
      parcel.style.setProperty("--gift-from-x", (giverTile % houseColumns + .5) * 100 / houseColumns + "%");
      parcel.style.setProperty("--gift-from-y", (Math.floor(giverTile / houseColumns) + .5) * 100 / houseRows + "%");
      parcel.style.setProperty("--gift-to-x", marker.style.left);
      parcel.style.setProperty("--gift-to-y", marker.style.top);
      floor.append(parcel);
      plot.classList.add("giving-gift");
      message.textContent = giver[1] + "把" + giftName + "遞給你。";
      afterInteraction(860, () => {
        parcel.remove();
        plot.classList.remove("giving-gift", "gift-person-ready");
        state.gifts.push(id);
        state.coins += giftCoins;
        save();
        renderPack();
        updateBadge();
        marker.setAttribute("data-reaction", icon);
        message.textContent = "收到" + giftName + "和 " + giftCoins + " 塊了！";
      });
    },
  };
  const furniture = {
    1: ["🌳", "小樹", "樹下吹著舒服的海風。", "🍃"],
    6: [island.icon, "島上的裝飾", "這是島民放在草地上的裝飾。", "✨"],
    [giverTile]: [giver[0], giver[1], "", "", giveGift],
    [hostTile]: [host[0], host[1], host[1] + "說「歡迎來我們島上的草地玩！」", "👋", queen ? {
      tileClass: "gift-person",
      finish() {
        hints.hidden = false;
        message.textContent = "女王說「我正在休息。你想問哪一關呢？」";
      },
    } : undefined],
    32: ["🌷", "野花", "草地邊開著小花。", "🌷"],
  };
  const { board, walkTo, plots, marker } = renderWalkableRoom(queen ? "地球守護女王的小島" : island.name + "的禮物小島",
    furniture, "gift-lawn", () => map(),
    queen ? "女王為了守護地球，和大妖怪打過一場。她還很虛弱，正在休息。" : "點草地走動，點島民和他們說話。",
    { doorLabel: "回到地圖的小船", doorIcon: "⛵" });
  const claim = button("🎁 去找" + giver[1] + "領禮物", () => walkTo(giverTile));
  const outfit = id === "bakery" ? chefOutfitButton(marker) : null;
  if (outfit) {
    const reward = document.createElement("div");
    reward.className = "chef-reward";
    reward.append(badge, claim, outfit);
    board.insertBefore(reward, marker.parentElement);
  } else {
    board.append(badge, claim);
  }
  if (hints) board.append(hints);

  function updateBadge() {
    badge.textContent = state.gifts.includes(id) ? "已收到 " + icon + " " + giftName
      : canClaim() ? giver[1] + "帶著禮物在草地上等你。" : unlockHint;
    claim.hidden = !canClaim();
    if (outfit) outfit.hidden = !state.gifts.includes("bakery");
  }

  if (canClaim()) plots[giverTile].classList.add("gift-person-ready");
  updateBadge();
  say("點一位島民，小人就會走過去。");
  back();
}

function queenHintPanel() {
  const panel = document.createElement("section");
  panel.hidden = true;
  const hints = document.createElement("div");
  hints.className = "queen-hints";
  hints.setAttribute("role", "group");
  hints.setAttribute("aria-label", "向女王詢問任務玩法");
  const answer = document.createElement("p");
  answer.className = "queen-answer";
  answer.setAttribute("role", "status");
  for (const [islandId, island] of Object.entries(islands)) {
    hints.append(button(island.icon + " " + island.name, () => {
      answer.textContent = "女王說「" + (island.hint || islandGifts[islandId][2]) + "」";
    }, { className: "secondary" }));
  }
  panel.append(hints, answer);
  return panel;
}

const chartRoutes = [
  [[88, 87], [70, 91], [58, 86], [26, 80], [29, 56], [35, 44], [43, 42]],
  [[52, 91], [56, 64], [39, 63], [44, 45], [47, 30]],
];
const chartWhirls = [[[57, 67], [92, 62]], [[49, 50], [68, 63], [19, 85]]];

function drawChart(ctx, area, pins) {
  const dot = (x, y, rx, ry, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  for (let i = 0; i < 36; i++) {
    const x = (i * 137) % 1020;
    const y = ((i * 73) % 480) + 22;
    ctx.strokeStyle = "#ffffff66";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 14, y + 9, x + 30, y);
    ctx.stroke();
  }
  if (area === 2) return;
  const route = chartRoutes[area];
  ctx.strokeStyle = "#fff3ad";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.setLineDash([5, 13]);
  ctx.beginPath();
  route.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x * 10, y * 5.2));
  ctx.stroke();
  ctx.setLineDash([]);
  for (const [x, y] of chartWhirls[area]) {
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i === 0 ? "#477ab6" : "#c0eff8";
      ctx.lineWidth = i === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.ellipse(x * 10, y * 5.2, 28 - i * 8, 16 - i * 4, -.2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const digIsland = pins.find(([id]) => id === "dig");
  if (digIsland) {
    const [, , , x, y] = digIsland;
    dot(x * 10, y * 5.2 + 18, 133, 37, "#3d9c89");
    dot(x * 10, y * 5.2 + 11, 124, 33, "#f6d88f");
    dot(x * 10, y * 5.2 + 6, 116, 26, "#a6d879");
    ctx.font = "24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🌴", x * 10 - 79, y * 5.2 + 14);
    ctx.fillText("🐚", x * 10 + 82, y * 5.2 + 20);
  }
  for (const [id, , icon, x, y] of pins) {
    if (!(islands[id] || id === "hotel" || id === "home")) continue;
    const width = id === "hotel" ? 130 : id === "home" ? 48 : 55;
    const height = id === "hotel" ? 43 : 23;
    dot(x * 10, y * 5.2 + 25, width + 9, height + 6, "#549d7d");
    dot(x * 10, y * 5.2 + 17, width, height, "#f7d88a");
    dot(x * 10, y * 5.2 + 12, width - 5, height - 4, "#85cb56");
    ctx.font = id === "hotel" ? "38px sans-serif" : "25px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(islands[id] ? (won() ? "😊" : "😟") : icon, x * 10 - width * .66, y * 5.2 + 27);
  }
  if (!area) {
    ctx.textAlign = "center";
    ctx.font = "42px sans-serif";
    ctx.fillText(won() ? "🪽💖🪽" : "🪽💔🪽", 530, 62);
  }
}

function visit(id, x, y) {
  position = [x + (x > 75 ? -7 : 7), Math.min(y + 9, 94)];
  if (id === "camp") return go("camp-island");
  if (id === "ocean") return go("ocean-island");
  if (id === "race") return go("race-island");
  if (id === "dig") return go("dig-island");
  if (id === "treasure") return go("treasure-island");
  if (id === "market") return go("market-island");
  if (islands[id]) {
    if (!state.cleared.includes(id) || state.replays.includes(id)) return startChallenge(id);
    state.replays = [...state.replays, id];
    return startChallenge(id);
  }
  if (id === "hotel") return go("hotel");
  if (id === "home") return go("home-interior");
  if (id === "chest" || id === "key") {
    if (!flagKey()) return map("先玩完九座旗子島，再來尋寶！");
    challenge = { id, player: id === "chest" ? 30 : 12 };
    return go("cabin");
  }
  const { start, end, locked } = battleLocations[id];
  if (state.defeated >= end) {
    return showBattleMapHint("你已經打贏這裡的妖怪了！", () => startFight(end, start, true));
  }
  if (!flagKey()) {
    return showBattleMapHint("先玩完九座旗子島（目前 " + flagProgress() + " / " + flagIslands.length + "）。");
  }
  if (!state.chest) {
    const missingKeys = state.keys.filter(key => !key).length;
    return showBattleMapHint(missingKeys
      ? "還差 " + missingKeys + " 把小鑰匙。到兩片海域的小船找鑰匙，再去遠洋海域開寶箱。"
      : "鑰匙已經集齊！去遠洋海域的寶箱大船開寶箱。");
  }
  if (state.defeated < start) return showBattleMapHint(locked);
  startFight(end);
}

function showBattleMapHint(text, replay) {
  map(text);
  const hint = document.createElement("div");
  hint.className = "battle-map-hint";
  const copy = document.createElement("p");
  copy.textContent = text;
  // The status below the map already announces this message.
  copy.setAttribute("aria-hidden", "true");
  hint.append(copy);
  if (replay) hint.append(button("⚔️ 再挑戰一次", replay));
  game.prepend(hint);
  hint.scrollIntoView({ block: "nearest" });
}

function startChallenge(id) {
  const island = islands[id];
  challenge = { id, progress: 0, showing: true, found: new Set() };
  if (id === "jump") return go("star-island");
  if (id === "butterfly" || id === "honey") return go("challenge");
  if (id === "bakery") {
    challenge.stage = 0;
    return go("challenge");
  }
  clearInterval(fruitClock);
  clearTimeout(candyClock);
  if (id === "night" || id === "sweet" || id === "fruit") {
    challenge.player = 12;
    challenge.clovers = [1, 4, 10, 18, 23];
    if (id === "sweet") {
      challenge.candy = 2;
      challenge.deadline = Date.now() + candyDelay;
      candyClock = setTimeout(tickCandy, 0);
    }
    if (id === "fruit") {
      challenge.fruit = [];
      challenge.deadline = Date.now() + 120000;
      fruitClock = setInterval(updateFruitClock, 250);
    }
  } else if (id === "water" || id === "flower") {
    challenge.player = id === "water" ? 22 : 12;
    challenge.planted = new Set();
    challenge.bloomed = new Set();
  } else if (!island.notes && !["wind", "cloud", "fire"].includes(id)) {
    const size = id === "night" ? 5 : 3;
    const icons = Array.from({ length: 9 }, (_, index) => index < size ? island.target : island.decoy);
    for (let i = icons.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [icons[i], icons[j]] = [icons[j], icons[i]];
    }
    challenge.icons = icons;
    challenge.size = size;
  }
  go("challenge");
}
function finishChallenge() {
  const id = challenge.id;
  state.replays = state.replays.filter(item => item !== id);
  if (state.cleared.includes(id)) return visitGiftIsland(id, "又過關了一次！");
  state.cleared.push(id);
  state.coins += 5;
  let reward = "過關了！拿到 5 塊，旁邊的小島也準備好禮物了。";
  if (!islands[id].bonus && flagProgress() === 1) reward += " 你也拿到了魔法棒，尋寶之後就能用它打怪！";
  if (!islands[id].bonus && flagKey()) reward += " 旗子島全過關，拿到寶箱鑰匙！";
  visitGiftIsland(id, reward);
}
function renderStarIsland() {
  const board = scene("星光跳跳島", "", "收集三顆星，跳過水窪，跑到終點插旗。", "star-island");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-label", "星光跳跳島的跑跳關卡");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const controls = {
    left: button("◀ 左", () => {}),
    right: button("右 ▶", () => {}),
    jump: button("跳躍", () => {}),
  };
  const pad = document.createElement("div");
  pad.className = "star-pad";
  pad.append(controls.left, controls.right, controls.jump);
  board.append(canvas, status, pad);
  stopStarIsland = playStarIsland(canvas, controls, status, finishChallenge, wearingChefOutfit(),
    data => mountStarIsland(canvas, { ...data, chef: wearingChefOutfit() }));
  say("走到岸邊的黃線，點「跳躍」就能往前跳過水窪。");
  back();
}

const raceCourse = [[1], [0], [2], [], [0, 2], [1], [2], [0, 1], [1], []];
const raceLaneNames = ["左道", "中道", "右道"];

function renderRaceIsland() {
  const board = scene("賽車島", "", "選一個方向開一格，閃過三角錐，到達終點。", "race-island");
  const track = document.createElement("div");
  track.className = "race-track";
  track.setAttribute("aria-hidden", "true");
  board.append(track);

  let lane = 1;
  let distance = 0;
  let hits = 0;
  const steering = [-1, 0, 1].map((direction, index) =>
    button(["往左開", "直走", "往右開"][index], () => drive(direction), { className: "race-steering" }));
  const replay = button("再跑一次", () => {
    lane = 1;
    distance = 0;
    hits = 0;
    updateTrack("賽車準備出發！");
    steering[1].focus();
  }, { className: "secondary" });
  actions.append(...steering, replay);
  back();
  updateTrack("紅色賽車準備出發！");
  mountRace(track, { chef: wearingChefOutfit(), course: raceCourse, steering, state: () => ({ lane, distance }) });

  function drive(direction) {
    const nextLane = lane + direction;
    if (distance === raceCourse.length || nextLane < 0 || nextLane > 2) return;
    lane = nextLane;
    const crashed = raceCourse[distance].includes(lane);
    if (crashed) hits++;
    distance++;
    if (distance < raceCourse.length) {
      updateTrack(crashed ? "碰到三角錐了，繼續加油！" : "");
      return;
    }

    const firstFinish = !state.cleared.includes("race");
    if (firstFinish) {
      state.cleared.push("race");
      state.coins += 5;
      save();
      renderPack();
    }
    const result = hits ? "碰到 " + hits + " 次三角錐。" : "一次都沒撞到三角錐！";
    updateTrack("🏁 抵達終點！" + result + (firstFinish ? "第一次完賽，拿到 5 塊！" : ""));
    replay.focus();
  }

  function updateTrack(text) {
    const finished = distance === raceCourse.length;
    track.replaceChildren();
    for (let row = distance + 4; row >= distance; row--) {
      for (let column = 0; column < 3; column++) {
        const tile = document.createElement("span");
        tile.className = "race-tile";
        if (row === distance && column === lane) {
          tile.textContent = "🏎️";
        } else if (row === raceCourse.length) {
          tile.classList.add("race-finish");
          if (column === 1) tile.textContent = "🏁";
        } else if (row > distance && raceCourse[row - 1]?.includes(column)) {
          tile.classList.add("race-cone");
        }
        track.append(tile);
      }
    }

    steering[0].disabled = finished || lane === 0;
    steering[1].disabled = finished;
    steering[2].disabled = finished || lane === 2;
    replay.hidden = !finished;
    const blocked = raceCourse[distance]?.map(column => raceLaneNames[column]).join("、");
    const next = blocked ? "前方的" + blocked + "有三角錐。" : "前方車道都可以走。";
    message.textContent = finished ? text : [text, distance + " / " + raceCourse.length + " 格", "你在" + raceLaneNames[lane] + "。" + next].filter(Boolean).join("　");
  }
}

const campSteps = [
  ["⛺ 搭帳篷", "先在草地上搭起帳篷。"],
  ["🔥 點營火", "帳篷搭好了！來點亮營火。"],
  ["🍢 烤肉", "營火暖呼呼的，可以開始烤肉了。"],
  ["😋 吃烤肉", "烤肉香噴噴的，開動吧！"],
  ["💤 鑽進睡袋", "吃飽了。鑽進睡袋看星星吧。"],
  ["再露營一次", "營火熄了。你在星星底下的帳篷裡睡著了。"],
];

function renderCampIsland() {
  const board = scene("露營島", "", "", "camp-island");
  const clearing = document.createElement("div");
  clearing.className = "camp-clearing";
  clearing.setAttribute("aria-hidden", "true");
  board.append(clearing);
  let step = 0;
  const activity = button("", () => {
    step = (step + 1) % campSteps.length;
    updateCamp();
  });
  actions.append(activity);
  back();
  updateCamp();
  mountCamp(clearing, { chef: wearingChefOutfit(), activity, board });

  function updateCamp() {
    const sleeping = step === campSteps.length - 1;
    const isNight = step >= 2;
    board.classList.toggle("camp-night", isNight);
    const sky = isNight ? "✦　🌙　✧" : "☁️　☀️　☁️";
    const tent = step >= 1 ? "⛺" : "🎒";
    const fire = step >= 2 && !sleeping ? "🔥" : "🪵";
    const camper = ["🧒", "🧒", "🧒", "🍢", "😋", "💤"][step];
    clearing.innerHTML = '<span class="camp-sky">' + sky + '</span>'
      + '<span class="camp-trees">🌲　🌲　🌲</span>'
      + '<div class="camp-ground"><span>' + tent + '</span><span>' + fire
      + '</span><span' + (step >= 4 ? ' class="camp-sleeping-bag"' : '') + '>' + camper + '</span></div>';
    const [label, instruction] = campSteps[step];
    activity.textContent = label;
    message.textContent = instruction;
  }
}

const oceanCorals = [
  { name: "左邊珊瑚", color: "peach", animal: "🐠", litter: [["🧴", "塑膠瓶"], ["🥫", "空罐"]] },
  { name: "中間珊瑚", color: "violet", animal: "🐢", litter: [["🛍️", "塑膠袋"], ["🥤", "飲料杯"]] },
  { name: "右邊珊瑚", color: "rose", animal: "🐟", litter: [["🩴", "破拖鞋"]] },
];
const oceanLitterTotal = oceanCorals.reduce((total, coral) => total + coral.litter.length, 0);

function renderOceanIsland() {
  const board = scene("海洋任務島", "🤿", "游到珊瑚後面，找出五件垃圾。", "ocean-island");
  const reef = document.createElement("div");
  reef.className = "ocean-reef";
  reef.hidden = true;
  reef.setAttribute("role", "group");
  reef.setAttribute("aria-label", "珊瑚礁");
  board.append(reef);
  const collected = new Set();
  const dive = button("🤿 下水探索", startDive);
  actions.append(dive);
  if (mountOcean(reef, { chef: wearingChefOutfit(), corals: oceanCorals, dive })) board.classList.add("three-stage");
  back();
  say("準備好就點「下水探索」。");

  function startDive() {
    collected.clear();
    board.querySelector(".big").hidden = true;
    board.classList.add("ocean-diving");
    reef.hidden = false;
    dive.hidden = true;
    showReef();
  }

  function showReef(returnedFrom) {
    reef.classList.remove("ocean-behind-coral");
    const entrances = oceanCorals.map(coral => {
      const clean = coral.litter.every(([, label]) => collected.has(label));
      const entrance = button("", () => swimBehind(coral), {
        className: "ocean-coral ocean-coral-" + coral.color,
        label: "游到" + coral.name + "後面" + (clean ? "，已清乾淨" : ""),
      });
      entrance.innerHTML = '<span class="ocean-coral-art" aria-hidden="true">🪸</span>'
        + '<span>' + coral.name + (clean ? ' ✓' : '') + '</span>';
      return entrance;
    });
    reef.replaceChildren(...entrances);
    message.textContent = "點一叢珊瑚，游到它後面找找看。　已找到 " + collected.size + " / " + oceanLitterTotal + " 件。";
    entrances[returnedFrom ? oceanCorals.indexOf(returnedFrom) : 0].focus();
  }

  function swimBehind(coral) {
    reef.classList.add("ocean-behind-coral");
    const sceneLabel = document.createElement("p");
    sceneLabel.className = "ocean-reef-label";
    sceneLabel.textContent = coral.animal + "　🤿 在" + coral.name + "後面";
    const returnToReef = button("游回珊瑚前面", () => showReef(coral), { className: "ocean-reef-return secondary" });
    const loot = coral.litter.map(([icon, label]) => button(
      collected.has(label) ? "✓ " + label : icon + " 撿起" + label,
      event => pickUp(label, event.currentTarget),
      { disabled: collected.has(label) },
    ));
    reef.replaceChildren(sceneLabel, ...loot, returnToReef);
    const nextItem = () => loot.find(choice => !choice.disabled);
    message.textContent = nextItem() ? "有東西藏在這裡！點垃圾把它撿起來。" : "這叢珊瑚後面已經清乾淨了。";
    (nextItem() || returnToReef).focus();

    function pickUp(label, target) {
      if (collected.has(label)) return;
      collected.add(label);
      target.disabled = true;
      target.textContent = "✓ " + label;
      if (collected.size === oceanLitterTotal) return finishDive();
      message.textContent = "撿起了" + label + "！已找到 " + collected.size + " / " + oceanLitterTotal + " 件。"
        + (nextItem() ? "" : "游回珊瑚前面，再去另一叢找。");
      (nextItem() || returnToReef).focus();
    }
  }

  function finishDive() {
    const firstFinish = !state.cleared.includes("ocean");
    if (firstFinish) {
      state.cleared.push("ocean");
      state.coins += 5;
      save();
      renderPack();
    }
    showReef();
    message.textContent = "找到 5 / 5 件！海底乾淨了，過關！" + (firstFinish ? "第一次完成，拿到 5 塊！" : "");
    dive.hidden = false;
    dive.textContent = "再潛水一次";
    dive.focus();
  }
}

const digTiles = 48;
const digDayLength = 24 * 60 * 60 * 1000;
const taipeiOffset = 8 * 60 * 60 * 1000;
const digTreasures = [
  ["💎", "藍寶石"], ["🐚", "彩色貝殼"], ["🔮", "紫水晶"],
  ["🪙", "古老金幣"], ["⭐", "星星石"], ["📿", "珍珠項鍊"],
];

function makeDigGround() {
  const slots = Array.from({ length: digTiles }, (_, index) => index);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return { buried: slots.slice(0, 18), dug: [] };
}

function taipeiDigDay(now) {
  return Math.floor((now + taipeiOffset) / digDayLength);
}

function digTreasureCounts() {
  const counts = digTreasures.map((_, index) => state.digSavedTreasures[index] || 0);
  for (const ground of state.digGrounds) {
    const excavated = new Set(ground.dug);
    ground.buried.forEach((slot, index) => {
      if (excavated.has(slot)) counts[index % digTreasures.length]++;
    });
  }
  return counts;
}

function beginDigDay(day) {
  if (state.digDay === null) {
    state.digDay = day;
    save();
  } else if (day > state.digDay) {
    state.digSavedTreasures = digTreasureCounts();
    state.digGrounds = [];
    state.digGroundIndex = 0;
    state.digDay = day;
    save();
  }
}

function renderDigIsland() {
  say("");
  if (view === "dig-shore") {
    scene("挖寶大島的海邊", "🌴 🐚 🌊", "坐在沙灘上，看看海浪和遠方的小船。", "dig-shore");
    add("⛏️ 回去挖寶", () => go("dig-island"));
    back();
    return;
  }
  const now = Date.now();
  const day = taipeiDigDay(now);
  beginDigDay(day);
  digMidnight = setTimeout(() => go("dig-island"), (day + 1) * digDayLength - taipeiOffset - now);
  const groundIndex = state.digGroundIndex;
  if (!state.digGrounds[groundIndex]) {
    state.digGrounds.push(makeDigGround());
    save();
  }
  const ground = state.digGrounds[groundIndex];
  const tiles = document.createElement("div");
  tiles.className = "dig-tiles";
  tiles.setAttribute("role", "group");
  tiles.setAttribute("aria-label", "挖寶地");
  const collection = document.createElement("p");
  collection.className = "dig-collection";
  const board = scene("挖寶大島", "", "", "dig-island");
  const groundLabel = document.createElement("p");
  groundLabel.className = "dig-ground-label";
  groundLabel.textContent = "第 " + (groundIndex + 1) + " 片挖寶地";
  board.append(groundLabel, tiles, collection);
  const buried = new Map(ground.buried.map((slot, index) => [slot, digTreasures[index % digTreasures.length]]));
  const dug = new Set(ground.dug);
  function moveToGround(index) {
    if (taipeiDigDay(Date.now()) === day) state.digGroundIndex = index;
    go("dig-island");
  }
  if (groundIndex > 0) add("上一片挖寶地", () => moveToGround(groundIndex - 1), true);
  add("下一片挖寶地", () => moveToGround(groundIndex + 1), true);
  add("🌊 坐下看海", () => go("dig-shore"), true);
  back();

  for (let slot = 0; slot < digTiles; slot++) {
    const tile = button("⛏️", () => {
      if (taipeiDigDay(Date.now()) !== day) return go("dig-island");
      if (dug.has(slot)) return;
      dug.add(slot);
      ground.dug.push(slot);
      reveal(tile, slot);
      updateCollection();
      save();
      message.textContent = buried.has(slot) ? "挖到了" + buried.get(slot)[1] + "！" : "這一格只有沙子。";
    }, { label: "挖第 " + (slot + 1) + " 格" });
    if (dug.has(slot)) reveal(tile, slot);
    tiles.append(tile);
  }
  updateCollection();
  if (mountField(tiles, "dig", { marker: null, columns: 8, rows: digTiles / 8, avatar: playerAvatar(), useLabel: "⛏️ 挖這裡" })) board.classList.add("three-stage");

  function reveal(tile, slot) {
    const [icon, label] = buried.get(slot) || ["·", "沙子"];
    tile.textContent = icon;
    tile.classList.add(buried.has(slot) ? "dig-found" : "dig-sand");
    tile.setAttribute("aria-label", "第 " + (slot + 1) + " 格，" + label);
    tile.setAttribute("aria-disabled", "true");
  }

  function updateCollection() {
    const counts = digTreasureCounts();
    const summary = digTreasures.flatMap((item, index) => {
      const count = counts[index];
      return count ? [item.join(" ") + " × " + count] : [];
    });
    collection.hidden = !summary.length;
    collection.textContent = summary.length ? "挖到的寶物　" + summary.join("　") : "";
  }
}

function renderTreasureIsland() {
  const board = scene("尋寶島", "", "走到叉叉挖三下。挖出洞後站在洞口，按「跳躍」到地下。", "treasure-island");
  const field = document.createElement("div");
  field.className = "treasure-field";
  field.setAttribute("role", "group");
  field.setAttribute("aria-label", "尋寶島的地表和地下");
  const columns = 8;
  const shaft = 5;
  const chest = 6;
  const marks = new Map([["0,2", "key"], ["0,5", "shaft"], ["1,1", "key"], ["1,7", "key"]]);
  const digCounts = new Map();
  const cells = [];
  let level = 0;
  let column = 0;
  let keys = 0;
  let chestOpen = false;
  let actionTimer;

  const avatar = document.createElement("span");
  avatar.className = "treasure-avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = playerAvatar();
  const status = document.createElement("p");
  status.className = "badge";
  const note = text => { message.textContent = text; };
  const record = () => digCounts.get("0," + shaft) === 3;

  function animate(kind) {
    clearTimeout(actionTimer);
    avatar.setAttribute("data-action", kind);
    actionTimer = setTimeout(() => avatar.removeAttribute("data-action"), 320);
  }

  function update() {
    avatar.style.left = (column + .5) * 100 / columns + "%";
    avatar.style.top = level ? "75%" : "25%";
    for (const { tile, row, col } of cells) {
      const key = row + "," + col;
      const spot = marks.get(key);
      const digs = digCounts.get(key) || 0;
      const atChest = row === 1 && col === chest;
      const atShaft = col === shaft && record();
      const label = atChest ? chestOpen ? "已開的寶箱" : "上鎖的寶箱"
        : atShaft ? "可以跳過的洞口" : spot ? digs === 3 ? "已挖過" : "叉叉，已挖 " + digs + " 下" : "空地";
      tile.textContent = atChest ? chestOpen ? "🏅" : "🧰" : atShaft ? "🕳️" : spot ? digs === 3 ? "✓" : "×" : "";
      tile.className = "treasure-tile" + (row ? " underground" : "")
        + (spot && digs < 3 ? " dig-mark" : "") + (atShaft ? " treasure-shaft" : "");
      tile.setAttribute("aria-label", (row ? "地下" : "地表") + "第 " + (col + 1) + " 格，" + label);
      if (row === level && col === column) tile.setAttribute("aria-current", "location");
      else tile.removeAttribute("aria-current");
    }
    status.textContent = "鑰匙 " + (chestOpen ? "3 把已用" : keys + " / 3")
      + "　" + (level ? "地下" : "地表");
  }

  function walkTo(row, col) {
    if (row !== level) return note("要在洞口按「跳躍」，才能去另一層。");
    column = col;
    update();
    if (level === 1 && column === chest) note("到了寶箱旁。集滿三把鑰匙，就按「開寶箱」。");
    else if (column === shaft && record()) note("站在洞口了，按「跳躍」換一層。");
    else if (marks.has(row + "," + col)) note("找到叉叉了，按「挖」。");
    else note("往前走，找找看哪裡有叉叉。");
  }

  function dig() {
    const key = level + "," + column;
    const spot = marks.get(key);
    if (!spot) return note("要站在叉叉上才能挖。");
    const count = (digCounts.get(key) || 0) + 1;
    if (count > 3) return note("這裡已經挖過了。");
    digCounts.set(key, count);
    animate("dig");
    if (count === 3 && spot === "key") keys++;
    update();
    if (count < 3) note("挖了 " + count + " 下，再挖 " + (3 - count) + " 下看看。");
    else if (spot === "shaft") note("挖出一個洞！按「跳躍」，小人就會跳到地下。");
    else note("挖到一把鑰匙了！");
  }

  function jump() {
    if (column !== shaft || !record()) return note("先找到洞口，站在洞口再跳。");
    level = 1 - level;
    animate("jump");
    update();
    note(level ? "跳到地下了！還有兩個叉叉可以挖。" : "跳回地表了。");
  }

  function openChest() {
    if (level !== 1 || column !== chest) return note("先到地下，走到寶箱那一格。");
    if (chestOpen) return note("寶箱已經打開了。");
    if (keys < 3) return note("還差 " + (3 - keys) + " 把鑰匙。");
    chestOpen = true;
    const earned = state.cleared.includes("treasure");
    if (!earned) {
      state.cleared.push("treasure");
      state.coins += 5;
      save();
      renderPack();
    }
    update();
    award.hidden = false;
    award.textContent = "🏅 尋寶家金章" + (earned ? "（已收藏）" : "　＋5 塊");
    note("三把鑰匙打開寶箱了！");
  }

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < columns; col++) {
      const tile = button("", () => walkTo(row, col));
      cells.push({ tile, row, col });
      field.append(tile);
    }
  }
  field.append(avatar);
  const award = document.createElement("p");
  award.className = "treasure-award";
  award.hidden = true;
  board.append(status, field, award);
  update();
  mountField(field, "treasure", { marker: ".treasure-avatar", columns, rows: 2, rowY: [0, -1.6] });
  say("點同一層的空地走動，再點下面的「挖」或「跳躍」。");
  add("⛏️ 挖", dig);
  add("跳躍", jump);
  add("🧰 開寶箱", openChest);
  back();
}

function renderButterflyIsland() {
  const current = challenge;
  const butterflies = ["藍翅蝴蝶", "橘翅蝴蝶", "紫翅蝴蝶"];
  const board = scene("蝴蝶島", "", "點飛來飛去的蝴蝶，小人就會揮網。抓滿三隻就過關。", "butterfly-island");
  const meadow = document.createElement("div");
  meadow.className = "butterfly-meadow";
  meadow.setAttribute("role", "group");
  meadow.setAttribute("aria-label", "蝴蝶飛舞的草地");
  const score = document.createElement("p");
  score.className = "badge";
  score.setAttribute("role", "status");
  const player = document.createElement("span");
  player.className = "butterfly-player";
  player.textContent = playerAvatar();
  player.setAttribute("aria-hidden", "true");
  let netTimer;

  function updateScore() {
    score.textContent = "抓到 " + current.found.size + " / " + butterflies.length + " 隻";
  }

  for (const [index, name] of butterflies.entries()) {
    const target = button("🦋", () => {
      if (current.found.has(index)) return;
      const bounds = meadow.getBoundingClientRect();
      const butterfly = target.getBoundingClientRect();
      player.style.left = (butterfly.left + butterfly.width / 2 - bounds.left) / bounds.width * 100 + "%";
      player.style.top = (butterfly.top + butterfly.height / 2 - bounds.top) / bounds.height * 100 + "%";
      player.classList.add("net-raised");
      current.found.add(index);
      target.remove();
      updateScore();
      clearTimeout(netTimer);
      netTimer = setTimeout(() => {
        if (challenge !== current || view !== "challenge") return;
        player.classList.remove("net-raised");
        if (current.found.size === butterflies.length) finishChallenge();
      }, 300);
    }, { label: "抓" + name, className: "flying-butterfly butterfly-" + index });
    meadow.append(target);
  }
  meadow.append(player);
  board.append(score, meadow);
  updateScore();
  if (mountButterflies(meadow, { chef: wearingChefOutfit() })) board.classList.add("three-stage");
  say("看到蝴蝶就點一下牠。");
  back();
}

function renderHoneyIsland() {
  const bees = [9, 20, 30];
  const current = challenge;
  const score = document.createElement("p");
  score.className = "badge";
  score.setAttribute("role", "status");
  const furniture = {
    3: ["🌳", "大樹", "蜜蜂在樹旁飛來飛去。", "🐝"],
    14: ["🌻", "向日葵", "小蜜蜂來向日葵採花蜜。", "🐝"],
    25: ["🌼", "黃花", "花香飄滿整座蜜蜂島。", "🌼"],
    41: ["🌷", "鬱金香", "這裡也有會吸引蜜蜂的花。", "🌷"],
  };
  const updateScore = () => { score.textContent = "蜂蜜 " + current.found.size + " / " + bees.length + " 份"; };

  for (const [index, cell] of bees.entries()) {
    furniture[cell] = ["🐝", "第 " + (index + 1) + " 個蜂巢", "", "", {
      tileClass: "honey-hive",
      finish({ plot, marker, afterInteraction }) {
        if (current.found.has(cell)) {
          message.textContent = "這個蜂巢已經收過了，去看看別的。";
          return;
        }
        plot.classList.add("hive-harvest");
        message.textContent = "正在把蜂蜜裝進罐子。";
        afterInteraction(460, () => {
          current.found.add(cell);
          plot.classList.remove("hive-harvest");
          plot.classList.add("hive-collected");
          plot.textContent = "🍯";
          plot.setAttribute("aria-label", "第 " + (index + 1) + " 個蜂巢，已收集");
          marker.setAttribute("data-reaction", "🍯");
          updateScore();
          if (current.found.size === bees.length) {
            message.textContent = "三份蜂蜜收集好了！";
            afterInteraction(430, finishChallenge);
          } else {
            message.textContent = "收集到一份蜂蜜！";
          }
        });
      },
    }];
  }

  const { board } = renderWalkableRoom("蜜蜂島", furniture, "honey-island", () => map(),
    "點蜂巢，小人會走過去收蜂蜜。收滿三份就過關。",
    { doorLabel: "回到地圖的小船", doorIcon: "⛵" });
  board.append(score);
  updateScore();
  say("草地上有三個蜂巢，先選一個吧。");
  back();
}

const bakeryStages = [
  { title: "找餅乾材料", instruction: "點貨架拿麵粉、奶油和雞蛋。", ingredients: [["🌾", "麵粉"], ["🧈", "奶油"], ["🥚", "雞蛋"]] },
  { title: "烤三片餅乾", instruction: "點烤箱，一次烤一片餅乾。", icon: "🍪", station: "烤箱", count: 3, action: "烤餅乾" },
  { title: "裝飾三片餅乾", instruction: "選一種裝飾，再點還沒有裝飾的餅乾。", count: 3 },
  { title: "找麵包材料", instruction: "餅乾做好了！接著點貨架拿麵粉、水和酵母。", ingredients: [["🌾", "麵粉"], ["💧", "水"], ["🫙", "酵母"]] },
  { title: "揉麵團", instruction: "點工作桌揉三次，把麵團揉好。", icon: "🫓", station: "麵團工作桌", count: 3, action: "揉麵團" },
  { title: "烤兩個麵包", instruction: "點烤箱，一次烤一個麵包。", icon: "🍞", station: "烤箱", count: 2, action: "烤麵包" },
];
const cookieToppings = [["🍓", "草莓"], ["🍫", "巧克力"], ["✨", "糖粒"]];

function renderBakeryIsland() {
  const current = challenge;
  const stage = bakeryStages[current.stage];
  const count = stage.ingredients?.length || stage.count;
  const decorating = current.stage === 2;
  const score = document.createElement("p");
  score.className = "badge";
  score.setAttribute("role", "status");
  const furniture = {};
  let topping = cookieToppings[0];

  function updateScore() {
    score.textContent = stage.title + "　" + current.progress + " / " + count;
  }

  function completeStep(animate, result) {
    current.progress++;
    updateScore();
    message.textContent = result;
    if (current.progress !== count) return;
    animate(550, () => {
      current.stage++;
      if (current.stage === bakeryStages.length) return finishChallenge();
      current.progress = 0;
      current.found.clear();
      go("challenge", "下一步是「" + bakeryStages[current.stage].title + "」。");
    });
  }

  if (stage.ingredients || decorating) {
    const supplies = stage.ingredients || [["🍪", "第一片餅乾"], ["🍪", "第二片餅乾"], ["🍪", "第三片餅乾"]];
    for (const [index, [icon, name]] of supplies.entries()) {
      furniture[[10, 20, 30][index]] = [icon, name, "", "", {
        tileClass: "bakery-supply",
        finish({ plot, marker, afterInteraction }) {
          if (current.found.has(index)) {
            message.textContent = decorating ? "這片餅乾已經裝飾好了。" : "你已經拿了" + name + "。";
            return;
          }
          current.found.add(index);
          plot.textContent = decorating ? topping[0] : "✓";
          if (decorating) plot.setAttribute("aria-label", name + "，" + topping[1] + "裝飾完成");
          else plot.setAttribute("aria-label", name + "，已拿取");
          marker.setAttribute("data-reaction", decorating ? topping[0] : icon);
          completeStep(afterInteraction, decorating ? "加上" + topping[1] + "，裝飾好了！" : "拿到" + name + "了！");
        },
      }];
    }
  } else {
    furniture[19] = [stage.station === "烤箱" ? "♨️" : "🫓", stage.station, "", "", {
      tileClass: "bakery-station",
      finish({ plot, marker, afterInteraction }) {
        plot.classList.add("bakery-working");
        message.textContent = "正在" + stage.action + "。";
        afterInteraction(650, () => {
          plot.classList.remove("bakery-working");
          marker.setAttribute("data-reaction", stage.icon);
          completeStep(afterInteraction, stage.station === "烤箱" ? "烤好一份了！" : "揉了一次麵團。");
        });
      },
    }];
  }

  const { board } = renderWalkableRoom("餅乾島的烘焙屋", furniture, "bakery-island", () => map(), stage.instruction);
  board.prepend(score);
  if (decorating) {
    const choices = document.createElement("div");
    choices.className = "bakery-toppings";
    choices.setAttribute("role", "group");
    choices.setAttribute("aria-label", "選餅乾裝飾");
    for (const option of cookieToppings) {
      const choice = button(option.join(" "), () => {
        topping = option;
        for (const other of choices.children) other.setAttribute("aria-pressed", String(other === choice));
        message.textContent = "選好了" + option[1] + "，再點一片餅乾。";
      }, { className: "secondary" });
      choice.setAttribute("aria-pressed", String(topping === option));
      choices.append(choice);
    }
    board.append(choices);
  }
  updateScore();
  say(stage.instruction);
  back();
}

const marketGoods = [
  ["🍋", "檸檬", "酸", 3], ["🍓", "草莓", "酸", 4],
  ["🍘", "海苔餅乾", "鹹", 5], ["🧀", "起司餅乾", "鹹", 6],
  ["🍪", "蜂蜜餅乾", "甜", 5], ["🍬", "甜島糖果", "甜", 4],
  ["🌈", "紙風車", "玩具", 5], ["🪀", "彩色陀螺", "玩具", 6], ["📅", "日曆", "加購", 7],
];
const marketCustomers = [
  ["👧", "小果", "酸", "我想買酸酸的東西！"],
  ["🧑", "阿海", "鹹", "我想買鹹鹹的點心！"],
  ["👵", "麥奶奶", "甜", "我想買甜甜的東西！"],
  ["👦", "小樂", "玩具", "我想買一個好玩的玩具！"],
];

function isMarketAddon(kind) {
  return kind === "加購" || kind === "玩具";
}

function renderMarketIsland() {
  const board = scene("小老闆市集島", "", "", "market-island");
  if (state.marketName) {
    const sign = document.createElement("p");
    sign.className = "market-sign";
    sign.textContent = state.marketName;
    board.append(sign);
  }
  const prices = marketGoods.map(good => good[3]);
  const customer = document.createElement("div");
  customer.className = "market-customer";
  const shelves = document.createElement("div");
  shelves.className = "market-shelves";
  shelves.setAttribute("role", "group");
  shelves.setAttribute("aria-label", "市集商品");
  const priceMenu = document.createElement("details");
  priceMenu.className = "market-prices";
  const priceTitle = document.createElement("summary");
  priceTitle.textContent = "自己調整售價";
  priceMenu.append(priceTitle);
  const priceGrid = document.createElement("div");
  priceGrid.className = "market-price-grid";
  priceMenu.append(priceGrid);
  const tally = document.createElement("p");
  tally.className = "badge";
  let nextCustomer = 0;
  let earned = 0;
  let open = false;
  let served = false;
  let addonSold = false;

  function showCustomer(text, icon = "") {
    customer.replaceChildren();
    const art = document.createElement("span");
    art.className = "market-guest";
    art.textContent = icon;
    art.setAttribute("aria-hidden", "true");
    const dialogue = document.createElement("p");
    dialogue.textContent = text;
    customer.append(art, dialogue);
  }

  function updateTally() {
    const count = nextCustomer + Number(served);
    tally.textContent = "招呼客人 " + count + " / " + marketCustomers.length + " 位　今天賺了 " + earned + " 塊";
  }

  function sell(index) {
    if (!open) return;
    const [, name, kind] = marketGoods[index];
    const [icon, guest, taste] = marketCustomers[nextCustomer];
    if (served) {
      if (taste === "玩具") return (message.textContent = "小樂已經買到玩具了，可以收攤囉！");
      if (!isMarketAddon(kind)) return (message.textContent = "這位客人的食物已經交到了。可以加購一樣小物，或換下一位。");
      if (addonSold) return (message.textContent = "這位客人已經加購過一樣小物了。換下一位吧！");
      addonSold = true;
    } else {
      if (kind !== taste) return (message.textContent = taste === "玩具"
        ? guest + "想買玩具，看看紙風車或彩色陀螺吧。"
        : guest + "想找" + taste + "的，看看其他商品吧。");
      served = true;
      if (nextCustomer === marketCustomers.length - 1 && !state.cleared.includes("market")) {
        state.cleared.push("market");
      }
    }
    const price = prices[index];
    earned += price;
    state.coins += price;
    save();
    renderPack();
    updateTally();
    showCustomer(guest + (addonSold ? "說「謝謝你推薦" + name + "！」" : "說「" + name + "正合我意！」"), icon);
    message.textContent = "賣出" + name + "，收到 " + price + " 塊。";
    advance.hidden = false;
    advance.textContent = nextCustomer === marketCustomers.length - 1 ? "今天收攤" : "請下一位客人";
  }

  const goods = marketGoods.map(([icon, name, kind], index) => {
    const product = button("", () => sell(index), { className: isMarketAddon(kind) ? "market-addon" : "" });
    const tag = document.createElement("span");
    tag.textContent = icon + " " + name;
    const priceTag = document.createElement("small");
    priceTag.textContent = prices[index] + " 塊";
    product.append(tag, priceTag);
    const priceLabel = document.createElement("label");
    priceLabel.textContent = name;
    const select = document.createElement("select");
    for (let price = 1; price <= 9; price++) {
      const option = document.createElement("option");
      option.value = String(price);
      option.textContent = price + " 塊";
      select.append(option);
    }
    select.value = String(prices[index]);
    select.addEventListener("change", () => {
      prices[index] = Number(select.value);
      priceTag.textContent = prices[index] + " 塊";
    });
    priceLabel.append(select);
    priceGrid.append(priceLabel);
    shelves.append(product);
    return product;
  });

  const start = button("開張囉", () => {
    open = true;
    start.hidden = true;
    priceMenu.hidden = true;
    for (const good of goods) good.disabled = false;
    inviteCustomer();
  });
  const advance = button("請下一位客人", () => {
    if (!served) return;
    nextCustomer++;
    served = addonSold = false;
    advance.hidden = true;
    if (nextCustomer < marketCustomers.length) return inviteCustomer();
    open = false;
    map("市集收攤了，這一輪賺了 " + earned + " 塊！");
  });
  advance.hidden = true;

  function inviteCustomer() {
    const [icon, name, , request] = marketCustomers[nextCustomer];
    showCustomer(name + "說「" + request + "」", icon);
    message.textContent = "看看客人的點單，再挑一樣商品。";
  }

  for (const good of goods) good.disabled = true;
  showCustomer("把貨架準備好，就可以開張了。", "🏪");
  updateTally();
  say("想調價就先調，準備好再開張。");
  board.append(tally, customer, shelves, priceMenu);
  mountMarket(customer, {
    chef: wearingChefOutfit(), name: state.marketName, guestEl: customer,
    goods: goods.map((button, index) => ({ icon: marketGoods[index][0], button })),
  });
  actions.append(start, advance);
  back();
}

function renderMarketSign() {
  const board = scene("小老闆招牌", "", "替你的市集攤位取個名字。", "market-island");
  const signForm = document.createElement("form");
  signForm.className = "market-sign-form";
  const label = document.createElement("label");
  label.textContent = "店名";
  const name = document.createElement("input");
  name.value = state.marketName;
  name.maxLength = 24;
  name.required = true;
  label.append(name);
  const hang = document.createElement("button");
  hang.type = "submit";
  hang.textContent = "掛上招牌";
  signForm.addEventListener("submit", event => {
    event.preventDefault();
    const text = name.value.trim().slice(0, 24);
    if (!text) {
      message.textContent = "先輸入店名，再掛上招牌。";
      return;
    }
    state.marketName = text;
    map("「" + text + "」的招牌已經掛在市集攤位了。");
  });
  signForm.append(label, hang);
  board.append(signForm);
  say("回到市集島，就能看到你取的店名。");
  back();
}

function renderChallenge() {
  if (challenge.id === "butterfly") return renderButterflyIsland();
  if (challenge.id === "honey") return renderHoneyIsland();
  if (challenge.id === "bakery") return renderBakeryIsland();
  const island = islands[challenge.id];
  const title = island.name;
  if (["night", "sweet", "fruit", "water", "flower"].includes(challenge.id)) return renderField();
  if (["wind", "cloud", "fire"].includes(challenge.id)) return renderCourse();
  const noteIcons = ["🟡", "🔵", "🟣"];
  if (island.notes) {
    const board = scene(title, island.icon, challenge.showing
      ? "跟著亮起來的音符按，練習一次。" : "現在照剛才的順序，自己敲一次！");
    const score = document.createElement("p");
    score.textContent = challenge.showing ? island.notes.map(i => noteIcons[i]).join("　") : "答對 " + challenge.progress + " / " + island.notes.length;
    board.append(score);
    say(challenge.showing ? "請按亮起來的音符。" : "想想下一個音符是什麼顏色。");
    noteIcons.forEach((icon, index) => {
      const key = button(icon + " 音符 " + (index + 1), () => {
        if (island.notes[challenge.progress] !== index) {
          if (challenge.showing) return go("challenge", "試試有紫色外框的音符。");
          challenge.progress = 0;
          challenge.showing = true;
          return go("challenge", "差一點！我們再練一次。");
        }
        challenge.progress++;
        if (challenge.progress === island.notes.length) {
          if (!challenge.showing) return finishChallenge();
          challenge.showing = false;
          challenge.progress = 0;
          return go("challenge", "練習完成，換你自己試一次！");
        }
        go("challenge", "答對了，繼續！");
      }, { className: challenge.showing && island.notes[challenge.progress] === index ? "music-highlight" : "" });
      actions.append(key);
    });
    mountStage(board, { id: "music", buttons: [...actions.querySelectorAll("button")] });
  } else {
    const board = scene(title, island.icon, "找出三個 " + island.target + "。");
    const tiles = document.createElement("div");
    tiles.className = "tiles";
    challenge.icons.forEach((icon, index) => {
      const found = challenge.found.has(index);
      const label = icon;
      tiles.append(button(found ? "✓" : icon, () => {
        if (icon !== island.target) return go("challenge", "看一看圖案，再試試！");
        challenge.found.add(index);
        if (challenge.found.size === challenge.size) return finishChallenge();
        go("challenge");
      }, { label: label + (found ? "，找到了" : ""), disabled: found }));
    });
    board.append(tiles);
    say("找到 " + challenge.found.size + " / " + challenge.size);
  }
  back();
}

function startFight(end, foeIndex = state.defeated, replay = false) {
  const foe = foes[foeIndex];
  const boss = foeIndex === foes.length - 1;
  fight = {
    end, foeIndex, replay, enemy: foe[2], health: boss ? 2 : 3,
    warning: false, lost: false, boss, motion: "entrance",
  };
  go("fight");
}
function visitBattleGift(end, text) {
  const place = Object.keys(battleLocations).find(id => battleLocations[id].end === end);
  visitGiftIsland(place, text);
}

function battleAction(dodge) {
  if (fight.lost) return;
  fight.motion = "";
  if (fight.warning) {
    fight.motion = dodge ? "dodged" : "hit";
    if (!dodge) fight.health--;
    fight.warning = false;
    if (!fight.health) {
      fight.lost = true;
      return go("fight", "勇者累了，回飯店休息一下就能再挑戰！");
    }
    return go("fight", dodge ? "躲開了！現在揮魔法棒。" : "被打中了一下！趁現在揮魔法棒。");
  }
  if (dodge) return go("fight", "妖怪還沒出招，現在可以揮魔法棒！");
  fight.enemy--;
  if (!fight.enemy) {
    if (fight.replay) {
      const next = fight.foeIndex + 1;
      if (next === fight.end) return visitBattleGift(fight.end, "再次挑戰成功！");
      return startFight(fight.end, next, true);
    }
    state.defeated++;
    state.coins += fight.boss ? 45 : 10;
    if (won()) return go("victory");
    if (state.defeated === fight.end) return visitBattleGift(fight.end, "打贏了！小島上的居民正在等你。");
    return startFight(fight.end);
  }
  fight.warning = true;
  go("fight", "妖怪要反擊了！快點「閃開」。");
}
const foeEmoji = {
  octopus: "🐙", "reef-mage": "🧙", whale: "🐋", "wave-mage": "🧙‍♂️", tree: "🌳",
  bus: "🚌", robot: "🤖", fish: "🐟", "boss-monster": "👹",
};
function renderFight() {
  const [name, character, , setting, introduction] = foes[fight.foeIndex];
  const ship = fight.foeIndex < 4;
  const hero = wearingChefOutfit() ? "chef-hero" : "hero";
  const art = `<div class="cartoon-stage" aria-hidden="true">
    <div class="cartoon-landscape"></div>
    <div class="cartoon-floor"></div>
    <span class="cartoon-spark">✦</span>
  </div>`;
  const description = fight.motion === "entrance" ? introduction : fight.boss
    ? "大妖怪打中你兩下，你就要回飯店休息。"
    : ship ? "你站在船上，握緊魔法棒。" : "打倒四個訓練妖怪，就能去挑戰大妖怪。";
  const board = scene(name, art, description, [
    "battle", setting, ship ? "boat" : "", fight.motion, fight.warning ? "counterattack" : "",
  ].join(" "));
  // The 3D models from blender/build_models.py replace the lost battle-characters.svg.
  const stage = board.querySelector(".cartoon-stage");
  if (!mountBattleStage(stage, { hero, foe: character, motion: fight.motion, enemy: fight.enemy, lost: fight.lost })) {
    stage.insertAdjacentHTML("beforeend", '<span class="cartoon-hero cartoon-emoji">' + playerAvatar()
      + '</span><span class="cartoon-foe cartoon-emoji">' + (foeEmoji[character] || "👾") + "</span>");
  }
  const meters = document.createElement("div");
  meters.className = "badge" + (fight.warning ? " warning" : "");
  meters.textContent = "勇者 " + "❤️".repeat(fight.health) + "　妖怪 " + "⭐".repeat(fight.enemy);
  board.append(meters);
  say(fight.warning ? "妖怪要反擊了！" : "輪到你出招！");
  if (fight.lost) {
    add("🏨 回飯店休息", () => { state.area = 0; position = null; go("hotel"); });
    return;
  }
  add("🪄 揮魔法棒", () => battleAction(false));
  add("💨 閃開", () => battleAction(true), true);
  back();
}

function renderTown() {
  game.innerHTML = '<div class="scene town town-builder"><h2>我的小城鎮</h2>'
    + '<div class="town-tools" role="group" aria-label="建造方塊"></div>'
    + '<div class="town-lawn" role="group" aria-label="草地建造區"></div>'
    + '<div class="town-navigation" role="group" aria-label="移動草地視野"></div></div>';
  const [left, top] = townOrigin;
  const tools = game.querySelector(".town-tools");
  const lawn = game.querySelector(".town-lawn");
  const navigation = game.querySelector(".town-navigation");
  lawn.style.setProperty("--town-columns", townColumns);

  for (const [kind, name] of Object.entries(townMaterials)) {
    const tool = button(name, () => {
      townMaterial = kind;
      for (const other of tools.children) other.setAttribute("aria-pressed", String(other === tool));
      message.textContent = kind === "visit" ? "點你蓋的門，就能進屋。"
        : kind === "grass" ? "點方塊，就能清成草地。" : "點草地或方塊，放上" + name + "。";
    });
    tool.setAttribute("aria-pressed", String(kind === townMaterial));
    const sample = document.createElement("span");
    sample.className = "town-swatch town-tile-" + kind;
    sample.setAttribute("aria-hidden", "true");
    if (kind === "visit") sample.textContent = "🚪";
    tool.prepend(sample);
    tools.append(tool);
  }

  for (let y = top; y < top + townRows; y++) {
    for (let x = left; x < left + townColumns; x++) {
      lawn.append(townPlot(x, y));
    }
  }

  for (const [label, dx, dy] of [
    ["往左", -townColumns, 0], ["往上", 0, -townRows],
    ["往下", 0, townRows], ["往右", townColumns, 0],
  ]) {
    navigation.append(button(label, () => {
      townOrigin = [left + dx, top + dy];
      go("town", "來到另一片草地。");
    }, { className: "secondary" }));
  }
  if (left || top) navigation.append(button("回到起點", () => {
    townOrigin = [0, 0];
    go("town");
  }, { className: "secondary" }));

  say(townMaterial === "visit" ? "點你蓋的門，就能進屋。"
    : "先選方塊，再點草地蓋房子。放好門後，就能選「進屋」。");
  back();
}

function townPlot(x, y) {
  const key = x + "," + y;
  const oldIndex = x >= 2 && x < 5 && y >= 2 && y < 5 ? (y - 2) * 3 + x - 2 : -1;
  const cell = button("", () => {
    const oldBuilding = buildings[state.town[oldIndex]];
    if (oldBuilding) {
      if (townMaterial !== "grass") return enterBuilding(oldBuilding);
      message.textContent = "這是以前蓋好的" + oldBuilding.name + "。選一種建材，再點它就能進去。";
      return;
    }
    if (state.townBlocks[key] === "door" && (townMaterial === "visit" || townMaterial === "door")) {
      return go("town-house");
    }
    if (townMaterial === "visit") {
      message.textContent = "要從門進去。先用「門」方塊蓋一扇門，或點一下已經蓋好的門。";
      return;
    }
    if (townMaterial === "grass") {
      delete state.townBlocks[key];
    } else {
      state.townBlocks[key] = townMaterial;
    }
    updatePlot();
    save();
  });

  function updatePlot() {
    const oldBuilding = buildings[state.town[oldIndex]];
    const kind = state.townBlocks[key] || "grass";
    cell.className = "town-plot town-tile-" + kind + ((x + y) % 2 ? " town-shade" : "");
    cell.textContent = oldBuilding ? oldBuilding.icon : "";
    const label = oldBuilding ? oldBuilding.name : kind === "grass" ? "草地" : townMaterials[kind];
    cell.setAttribute("aria-label", label + "，座標 " + x + "、" + y);
  }

  updatePlot();
  return cell;
}
const houseColumns = 8;
const houseRows = 6;
const houseDoor = 44;
const houseFurniture = {
  1: ["🛏️", "床", "躺在自己的床上休息了一下。", "😴"],
  2: ["🧸", "玩具熊", "抱了一下玩具熊。", "🧸"],
  6: ["🪴", "盆栽", "幫盆栽澆了水。", "💧"],
  14: ["📚", "書櫃", "拿了一本故事書來看。", "📖"],
  16: ["🛋️", "沙發", "坐在沙發上休息。", "🧘"],
  19: ["🪑", "椅子", "坐下來看看自己的家。", "🧘"],
  20: ["🪑", "椅子", "坐下來看看自己的家。", "🧘"],
  26: ["🪴", "盆栽", "幫盆栽澆了水。", "💧"],
  31: ["🧺", "籃子", "打開籃子，裡面放著乾淨的毛巾。", "🧺"],
};
const homeFurniture = {
  1: ["🛏️", "床", "躺了一下，準備好出發冒險了。", "😴"],
  3: ["🧸", "玩具熊", "向玩具熊說一聲等一下見。", "👋"],
  6: ["🪟", "窗戶", "從窗戶看出去，船正在港口等你。", "👀"],
  13: ["📚", "書櫃", "找到一本講九座島的故事書。", "📖"],
  16: ["🛋️", "沙發", "在沙發上坐了一會兒。", "🧘"],
  21: ["🍵", "小桌子", "在桌邊喝了一口溫茶。", "🍵"],
  29: ["🪴", "盆栽", "出門前先幫植物澆水。", "💧"],
  39: ["🎒", "背包", "檢查了冒險要帶的東西。", "🎒"],
};
const homeDock = 7;
const homeYardFurniture = {
  0: ["🌳", "大樹", "這棵樹的影子剛好可以乘涼。", "🍃"],
  [homeDock]: ["⛵", "港口的船", "", "", { tileClass: "home-dock", finish: sailToHotel }],
  10: ["👧", "小花", "小花說「我在找黃色的小花，你有看到嗎？」", "👋"],
  14: ["🌼", "黃色小花", "草地上的黃色小花開了。", "🌼"],
  18: ["👦", "阿風", "阿風說「有風的時候，最適合放風箏了！」", "🪁"],
  23: ["🧑‍🌾", "園丁阿芽", "阿芽說「我們一起把家門外的草地照顧得漂漂亮亮。」", "🌱"],
  28: ["🧺", "野餐籃", "鄰居準備了水果和麵包，等一下要在草地野餐。", "🍎"],
  33: ["👵", "蘭奶奶", "蘭奶奶說「要去旅行嗎？記得回家跟我們說說看。」", "💬"],
  38: ["🧒", "小宇", "小宇說「你想跟我們一起在草地上玩嗎？」", "👋"],
  43: ["🎈", "飄動的氣球", "有人把氣球綁在草地旁，風吹時會輕輕搖。", "🎈"],
  49: ["👨‍🌾", "阿禾", "阿禾說「往那邊走就到港口了。船會帶你去時鐘飯店。」", "⛵"],
  54: ["🌳", "小樹", "小樹旁邊是一大片柔軟的草地。", "🍃"],
};
const hotelFurniture = {
  3: ["🕰️", "大時鐘", "大時鐘噹噹響，提醒旅客船要開了。", "🎵"],
  6: ["🛎️", "飯店櫃台", "店員說「歡迎來到時鐘飯店！想挖金子，就去飯店旁的金礦喔。」", "👋"],
  9: ["🛋️", "大廳沙發", "在大廳的沙發坐了一會兒。", "🧘"],
  16: ["🪴", "門廳盆栽", "綠色葉子上還有小小的水珠。", "👀"],
  21: ["🗺️", "海域地圖", "地圖上標著九座旗子島和遠洋海域。", "🗺️"],
  27: ["🪑", "茶桌座位", "坐下來，聽一聽窗外的海浪聲。", "🧘"],
  38: ["🧳", "行李架", "行李排得很整齊。你的背包還背在身上。", "🎒"],
};

const shopEntrance = 10;
const mineEntrance = 14;
const firstOre = 10;
const hotelYardFurniture = {
  2: ["🌳", "小樹", "風把小樹的葉子吹得沙沙響。", "🍃"],
  8: ["🌼", "野花", "草地上開了幾朵小花。", "🌼"],
  9: ["🪟", "商店窗戶", "從窗戶可以看到裡面的紀念品。"],
  [shopEntrance]: ["🏪", "商店入口", "", "", { tileClass: "shop-entrance", finish: () => go("shop") }],
  11: ["🪟", "商店窗戶", "櫥窗裡掛著幾顆氣球。"],
  13: ["🪵", "礦場外牆", "這是礦場的木頭外牆。入口就在旁邊。"],
  [mineEntrance]: ["⛏️", "礦場入口", "", "", { tileClass: "mine-entrance", finish: () => go("mine") }],
  15: ["🪵", "礦場外牆", "這是礦場的木頭外牆。入口就在旁邊。"],
  25: ["🌿", "草叢", "小草在風裡晃了晃。", "🍃"],
  39: ["🌳", "小樹", "小樹的影子落在草地上。", "🍃"],
};
const digOre = {
  tileClass: "mine-ore",
  duration: 930,
  finish() {
    state.coins += 5;
    save();
    renderPack();
    message.textContent = "叮！挖到金子了，拿到 5 塊。";
  },
};
const mineFurniture = {
  1: ["🪨", "岩壁", "這裡是岩壁，找找有金色亮光的礦石。"],
  [firstOre]: ["🪨", "金礦石", "", "", digOre],
  13: ["🪨", "金礦石", "", "", digOre],
  17: ["🏮", "礦燈", "礦燈照亮了鐵軌。", "✨"],
  22: ["🪨", "金礦石", "", "", digOre],
  25: ["🪵", "木支架", "木支架撐住了礦場。"],
  33: ["🛤️", "運礦鐵軌", "鐵軌用來把挖到的礦石運出去。"],
};

const shopProducts = [
  { tile: 1, id: "shell", icon: "🐚", name: "紀念貝殼", price: 10 },
  { tile: 2, id: "apple", icon: "🍎", name: "蘋果", price: 3 },
  { tile: 3, id: "postcard", icon: "💌", name: "明信片", price: 4 },
  { tile: 4, id: "plant", icon: "🪴", name: "小盆栽", price: 7 },
  { tile: 5, id: "balloon", icon: "🎈", name: "氣球", price: 5 },
  { tile: 17, id: "charm", icon: "🔑", name: "紀念吊飾", price: 8 },
  { tile: 18, id: "necklace", icon: "📿", name: "項鍊", price: 12 },
  { tile: 19, id: "bracelet", icon: "💎", name: "手環", price: 9 },
  { tile: 20, id: "coin", icon: "🪙", name: "紀念幣", price: 6 },
];

function renderShop() {
  let selected;
  const own = product => product.id === "shell" ? state.shell : state.shopSouvenirs.includes(product.id);
  const purchase = button("購買", () => {
    if (!selected || own(selected) || state.coins < selected.price) return;
    state.coins -= selected.price;
    if (selected.id === "apple") state.fruit++;
    else if (selected.id === "shell") state.shell = true;
    else state.shopSouvenirs.push(selected.id);
    save();
    renderPack();
    purchase.disabled = own(selected) || state.coins < selected.price;
    message.textContent = "買到了" + selected.name + "！" + (selected.id === "apple" ? "可以帶回飯店吃。" : "已經放進背包。");
  });
  purchase.hidden = true;

  const furniture = {
    7: ["🛎️", "商店櫃台", "店主說「歡迎來逛逛，點貨架就能看價錢。」", "👋"],
  };
  for (const product of shopProducts) {
    furniture[product.tile] = [product.icon, product.name, "", "", {
      tileClass: "shop-product",
      finish() {
        selected = product;
        purchase.textContent = "買" + product.name + "・" + product.price + " 塊";
        purchase.hidden = false;
        purchase.disabled = own(product) || state.coins < product.price;
        message.textContent = product.name + "要 " + product.price + " 塊。"
          + (own(product) ? "你已經買過了。" : state.coins < product.price ? "你的錢還差一點。" : "想要的話，按下方的購買按鈕。");
      },
    }];
  }
  const clearSelection = () => {
    selected = null;
    purchase.hidden = true;
  };
  const { leave } = renderWalkableRoom("飯店商店", furniture, "shop-room", () => go("hotel-yard"),
    "點貨架，小人會走去看商品和價錢。", { onMove: clearSelection });
  say("店主向你揮揮手。想買什麼，可以先去貨架看看。");
  actions.append(purchase);
  add("🚪 出店回草地", leave, true);
  back();
}

function roomPath(start, target, furniture, rows = houseRows) {
  const beside = cell => Math.abs(cell % houseColumns - target % houseColumns)
    + Math.abs(Math.floor(cell / houseColumns) - Math.floor(target / houseColumns)) === 1;
  const previous = new Map([[start, null]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (furniture[target] ? beside(cell) : cell === target) {
      const path = [];
      for (let step = cell; step !== start; step = previous.get(step)) path.push(step);
      return path.reverse();
    }
    const column = cell % houseColumns;
    const neighbors = [cell - houseColumns, cell + houseColumns];
    if (column > 0) neighbors.push(cell - 1);
    if (column < houseColumns - 1) neighbors.push(cell + 1);
    for (const next of neighbors) {
      if (next < 0 || next >= houseColumns * rows || furniture[next] || previous.has(next)) continue;
      previous.set(next, cell);
      queue.push(next);
    }
  }
  return null;
}

function renderTownHouse() {
  const { leave } = renderWalkableRoom("我蓋的家", houseFurniture, "town-home", () => {
    go("town", "回到你蓋的房子前面了。");
  });
  say("歡迎回家！點地板走動，點家具試試看。");
  add("🚪 出門", leave);
}

// ------------------------------------------------------------------ NPC chat
// Every time you talk to someone they say the next line, so a chat feels alive.
// A line can be a function of the game state (flags, coins, time of day).
const flagsLeft = () => flagIslands.length - flagProgress();
const timeOfDay = () => {
  const hour = new Date().getHours();
  return hour < 11 ? "早安" : hour < 17 ? "午安" : "晚安";
};
const npcLines = {
  "小花": [
    "我在找黃色的小花，你有看到嗎？",
    "噓～蝴蝶停在我的肩膀上了，不要吵醒牠喔！",
    () => "你已經拿到 " + flagProgress() + " 面旗子了？哇，好厲害！",
    "我把小花編成花圈，等你回來送給你！",
    "如果你看到彩虹，記得幫我許一個願喔。",
  ],
  "阿風": [
    "有風的時候，最適合放風箏了！",
    "咻～我的風箏剛剛飛得比樹還高！",
    "聽說風島的風會唱歌，你聽過嗎？",
    () => "還有 " + flagsLeft() + " 座旗子島等你去，衝呀！",
    "下次我們來比賽誰的風箏飛得遠！",
  ],
  "園丁阿芽": [
    "我們一起把家門外的草地照顧得漂漂亮亮。",
    "小種子要喝水、曬太陽，還要聽好聽的歌才長得大喔。",
    "你看！今天又冒出三朵新的小花。",
    "蚯蚓是我的好幫手，牠們會把土翻得鬆鬆軟軟。",
  ],
  "蘭奶奶": [
    () => timeOfDay() + "呀，小勇者！要去旅行嗎？記得回家跟我們說說看。",
    "奶奶年輕的時候，也坐船去過時鐘飯店喔！",
    "出門前有沒有吃飽？肚子餓就沒力氣冒險囉。",
    () => state.coins >= 100 ? "你存了好多錢呀，真會理財！" : "錢要慢慢存，像小螞蟻搬東西一樣。",
    "累了就回家休息，奶奶幫你留了一塊蛋糕。",
  ],
  "小宇": [
    "你想跟我們一起在草地上玩嗎？",
    "我們來玩一二三木頭人！一、二、三……你動了！",
    "我剛剛在樹下發現一隻好大的獨角仙！",
    "等你打敗大妖怪，我要第一個幫你拍手！",
    "猜猜看我口袋裡有什麼？是一顆亮晶晶的彈珠！",
  ],
  "阿禾": [
    "往那邊走就到港口了。船會帶你去時鐘飯店。",
    "開船的時候要抓好喔，海浪會讓船搖來搖去。",
    "我今天抓到一條會打噴嚏的魚，哈啾！",
    () => state.departed ? "海上好玩嗎？下次帶我去看看鯨魚！" : "第一次出海會緊張嗎？別怕，我會在港口等你回來。",
  ],
  "店主": [
    "歡迎來逛逛，點貨架就能看價錢。",
    "這頂帽子是今天剛到的新貨喔！",
    "存夠錢再來，我幫你把喜歡的東西留著。",
    "小聲告訴你：櫃台旁邊的東西最受歡迎！",
  ],
  "店員": [
    "歡迎來到時鐘飯店！想挖金子，就去飯店旁的金礦喔。",
    "大時鐘每到整點就會噹噹響，好像在唱歌。",
    "我們的房間可以看到海，晚上還看得到星星！",
    () => "你現在有 " + state.coins + " 塊，可以去商店逛逛喔。",
  ],
};
// People on the gift islands share these, mixed with their own island's lines.
const islandChat = [
  "歡迎來我們島上的草地玩！",
  "你是從哪座島坐船來的呀？",
  "今天的海風好舒服，對不對？",
  () => "加油！你已經完成 " + flagProgress() + " / " + flagIslands.length + " 座旗子島了！",
  "要不要坐下來休息一下？草地軟綿綿的。",
  "我們島上的人都好喜歡你喔！",
];
const chatTurns = new Map();

/** The next thing `name` says. Falls back to `first` when there are no extra lines. */
function npcSay(name, first) {
  const pool = npcLines[name] ?? (first ? [first, ...islandChat.slice(1)] : islandChat);
  const turn = chatTurns.get(name) ?? 0;
  chatTurns.set(name, turn + 1);
  const line = pool[turn % pool.length];
  return typeof line === "function" ? line() : line;
}

/** "名字說「…」" lines from a room's furniture table become lively chats. */
function chatFor(item) {
  const match = item?.[2]?.match(/^(.+?)說「(.*)」$/);
  if (!match) return null;
  const [, speaker, first] = match;
  return { speaker, line: npcSay(npcLines[item[1]] ? item[1] : speaker, first) };
}

function renderWalkableRoom(title, furniture, roomClass, onExit, description = "點地板走動，點家具就會走過去使用。",
  { rows = houseRows, door = houseDoor, doorLabel = "出門的門", doorIcon = "🚪", onMove } = {}) {
  const board = scene(title, "", description, "town town-room " + roomClass);
  const floor = document.createElement("div");
  floor.className = "house-floor";
  floor.setAttribute("role", "group");
  floor.setAttribute("aria-label", title + "的走動區域");
  floor.style.setProperty("--house-columns", houseColumns);
  const marker = document.createElement("span");
  marker.className = "house-walker";
  marker.textContent = playerAvatar();
  marker.setAttribute("aria-hidden", "true");

  let player = door;
  let walkTimer;
  let interacting = false;
  const plots = [];
  const leave = () => {
    clearTimeout(walkTimer);
    onExit();
  };

  function showPlayer() {
    marker.style.left = (player % houseColumns + .5) * 100 / houseColumns + "%";
    marker.style.top = (Math.floor(player / houseColumns) + .5) * 100 / rows + "%";
    plots[player].setAttribute("aria-current", "location");
  }

  function afterInteraction(duration, finish) {
    interacting = true;
    walkTimer = setTimeout(() => {
      if (!board.isConnected) return;
      interacting = false;
      finish();
    }, duration);
  }

  function walkTo(target) {
    if (interacting) return;
    const item = furniture[target];
    const path = roomPath(player, target, furniture, rows);
    if (path === null) {
      message.textContent = "那裡走不到，試試旁邊的地板。";
      return;
    }
    clearTimeout(walkTimer);
    onMove?.();
    marker.removeAttribute("data-reaction");
    let step = 0;
    message.textContent = target === door ? "走向門口。" : item ? "走向" + item[1] + "。" : "走過去看看。";

    function advance() {
      if (!board.isConnected) return;
      if (step === path.length) {
        if (target === door) return leave();
        if (item?.[4] === digOre) {
          marker.setAttribute("data-digging", String(target - player));
          plots[target].classList.add("ore-struck");
          message.textContent = "小人正在揮鎬子挖金子！";
          afterInteraction(digOre.duration, () => {
            marker.removeAttribute("data-digging");
            plots[target].classList.remove("ore-struck");
            marker.setAttribute("data-reaction", "🪙");
            digOre.finish();
          });
          return;
        }
        if (item?.[4]) return item[4].finish({ plot: plots[target], floor, marker, afterInteraction });
        if (item?.[3]) marker.setAttribute("data-reaction", item[3]);
        const chat = chatFor(item);
        if (chat) {
          // The 3D room shows this as a speech bubble over the person.
          plots[target].dataset.speech = chat.line;
          plots[target].dataset.speechAt = String(Date.now());
          message.textContent = chat.speaker + "說「" + chat.line + "」";
          return;
        }
        message.textContent = item ? item[2] : "到了！再點一個地方走走。";
        return;
      }
      plots[player].removeAttribute("aria-current");
      player = path[step++];
      showPlayer();
      walkTimer = setTimeout(advance, 115);
    }

    walkTimer = setTimeout(advance, 115);
  }

  for (let cell = 0; cell < houseColumns * rows; cell++) {
    const item = furniture[cell];
    const atDoor = cell === door;
    const label = atDoor ? doorLabel : item?.[1] || "地板";
    const plot = button(atDoor ? doorIcon : item?.[0] || "", () => walkTo(cell), {
      className: "house-plot" + (atDoor ? " house-door" : item ? " house-furniture" : "")
        + (item?.[4]?.tileClass ? " " + item[4].tileClass : ""),
      label: label + "，第 " + (Math.floor(cell / houseColumns) + 1) + " 排第 " + (cell % houseColumns + 1) + " 格",
    });
    if (atDoor || item) plot.title = label;
    plots.push(plot);
    floor.append(plot);
  }
  showPlayer();
  floor.append(marker);
  board.append(floor);
  // 3D: free walking. The 3D view moves the player with teleport() and uses walkTo() to interact.
  mountRoom(floor, roomClass, {
    walkTo,
    door,
    blocked: cell => Boolean(furniture[cell]),
    teleport(cell) {
      if (interacting || cell === player) return;
      clearTimeout(walkTimer);
      onMove?.();
      marker.removeAttribute("data-reaction");
      plots[player].removeAttribute("aria-current");
      player = cell;
      showPlayer();
    },
  });
  return { board, leave, walkTo, plots, marker };
}

function enterBuilding(building) {
  scene(building.name, building.interior, building.description, "town");
  message.textContent = "這是你自己建的" + building.name + "。";
  actions.replaceChildren();
  add("回到城鎮", () => go("town"));
}


function field(board, columns, rows, describe, onStep, playerIcon = playerAvatar()) {
  const field = document.createElement("div");
  field.className = "field";
  field.style.setProperty("--columns", columns);
  field.style.setProperty("--rows", rows);
  for (let i = 0; i < columns * rows; i++) {
    const [icon, label] = describe(i);
    const cell = button(icon, () => {
      if (challenge.moving || challenge.rolling) return;
      challenge.moving = true;
      const active = challenge;
      const player = field.querySelector(".walker");
      player.style.left = (i % columns + .5) * 100 / columns + "%";
      player.style.top = (Math.floor(i / columns) + .5) * 100 / rows + "%";
      setTimeout(() => {
        if (challenge !== active || !["cabin", "challenge"].includes(view)) return;
        if (active.rolling) return;
        active.moving = false;
        onStep(i);
      }, 230);
    }, { label: "第 " + (Math.floor(i / columns) + 1) + " 排第 " + (i % columns + 1) + " 格，" + label });
    field.append(cell);
  }
  const marker = document.createElement("span");
  marker.className = "walker";
  marker.textContent = playerIcon;
  marker.setAttribute("aria-hidden", "true");
  marker.style.left = (challenge.player % columns + .5) * 100 / columns + "%";
  marker.style.top = (Math.floor(challenge.player / columns) + .5) * 100 / rows + "%";
  field.append(marker);
  board.append(field);
}

function renderCabin() {
  const big = challenge.id === "chest";
  const openings = big ? [3, 12, 26] : [2, 5, 11];
  const prize = big ? 3 : state.area ? 11 : 5;
  const taken = big ? state.chest : state.keys[state.area];
  const board = scene(big ? "寶箱大船" : "小船船艙", big ? "🚢" : "🛶",
    big ? "走過甲板，找出有三個鎖孔的寶箱。" : "點木板讓小人走過去，看看箱子裡有什麼。", "cabin");
  field(board, big ? 7 : 5, big ? 5 : 3, i => openings.includes(i) ? ["🧰", "箱子"] : ["", "甲板"], i => {
    challenge.player = i;
    if (!openings.includes(i)) return go("cabin");
    if (i !== prize) return go("cabin", "裡面是船上的東西，再找找其他箱子。");
    if (taken) return go("cabin", "這個箱子你已經打開過了。");
    if (!big) {
      state.keys[state.area] = true;
      return go("cabin", "找到小鑰匙了！");
    }
    go("cabin", state.keys.every(Boolean) ? "找到了！可以用三把鑰匙打開。" : "找到了！還要去兩艘小船拿小鑰匙。");
  });
  if (mountField(board.querySelector(".field"), "cabin")) board.classList.add("three-stage");
  say(taken ? "寶物已經裝進背包。" : "試試看走到箱子旁邊。");
  if (big && challenge.player === prize && !taken && flagKey() && state.keys.every(Boolean)) {
    add("🔑 用鑰匙打開寶箱", () => {
      state.chest = true;
      state.coins += 60;
      go("cabin", "找到海洋寶石和 60 塊！現在可以去章魚海域。");
    });
  }
  back();
}

function renderField() {
  const { id } = challenge;
  const island = islands[id];
  const description = {
    night: "點草地讓小人走過去，摘五朵四葉幸運草。沒有時間限制。",
    sweet: "大糖果倒數四秒就會滾下來。點旁邊的安全格，閃過五次！",
    fruit: "點果樹搖一搖，再走去撿水果。撿三顆就能過關。",
    water: "一次划一格，繞過石頭，停靠旗子碼頭。",
    flower: "先在四塊土上播種，再去水井裝水，回來澆花。",
  }[id];
  const board = scene(island.name, island.icon, description, "playfield " + id);
  field(board, id === "flower" ? 7 : 5, 5, describeTile, stepField, id === "water" ? "🚣" : playerAvatar());
  if (id === "sweet") {
    const track = board.querySelector(".field");
    const candy = document.createElement("span");
    candy.className = "rolling-candy" + (challenge.rolling ? " is-rolling" : "");
    candy.textContent = "🍬";
    candy.setAttribute("aria-hidden", "true");
    candy.style.left = (challenge.candy + .5) * 20 + "%";
    track.append(candy);
    const timer = document.createElement("div");
    timer.id = "candy-timer";
    timer.className = "badge";
    board.append(timer);
    showCandyTime();
  }
  if (id === "fruit") {
    const timer = document.createElement("div");
    timer.id = "fruit-timer";
    timer.className = "badge";
    board.append(timer);
    updateFruitClock();
    if (view !== "challenge") return;
    if (challenge.progress >= 3) add("帶水果回去", finishChallenge);
  }
  if (mountField(board.querySelector(".field"), id)) board.classList.add("three-stage");
  const hints = {
    night: "已摘 " + challenge.found.size + " / 5",
    sweet: "已閃過 " + challenge.progress + " / 5 次",
    fruit: "已撿 " + challenge.progress + " 顆，可以帶回飯店吃。",
    water: "點小船上下左右相鄰的水面。",
    flower: (challenge.bloomed?.size ?? 0) + " / " + beds.length + " 朵已開花",
  };
  say(hints[id]);
  back();
}
const rocks = [2, 6, 11, 13, 16, 18, 23];
const beds = [8, 12, 24, 29];
function describeTile(i) {
  const { id } = challenge;
  if (id === "night") {
    if (challenge.found.has(i)) return ["", "摘過了"];
    if (challenge.clovers.includes(i)) return ["🍀", "四葉幸運草"];
    return [i % 3 ? "☘️" : "", i % 3 ? "三葉草" : "草地"];
  }
  if (id === "sweet") {
    if (i % 5 === challenge.candy) return ["⚠️", "糖果會滾過這裡"];
  }
  if (id === "fruit") {
    if (i === 2) return ["🌳", "果樹"];
    if (challenge.fruit.includes(i)) return ["🍎", "掉下來的水果"];
  }
  if (id === "water") {
    if (i === 4) return ["🏁", "碼頭"];
    if (rocks.includes(i)) return ["🪨", "石頭"];
    return ["", "水面"];
  }
  if (id === "flower") {
    if (i === 2) return ["🪣", "水井"];
    if (beds.includes(i)) {
      if (challenge.bloomed.has(i)) return ["🌸", "開花了"];
      if (challenge.planted.has(i)) return ["🌱", "幼苗"];
      return ["🟫", "可以播種的土"];
    }
    return ["", "田地"];
  }
  return ["", "空地"];
}
function stepField(i) {
  const { id } = challenge;
  const previous = challenge.player;
  if (id === "water") {
    const distance = Math.abs(i % 5 - previous % 5) + Math.abs(Math.floor(i / 5) - Math.floor(previous / 5));
    if (distance !== 1 || rocks.includes(i)) return go("challenge", "請划到旁邊沒有石頭的水格。");
  }
  challenge.player = i;
  if (id === "night" && challenge.clovers.includes(i)) {
    challenge.found.add(i);
    if (challenge.found.size === 5) return finishChallenge();
  }
  if (id === "sweet") return go("challenge");
  if (id === "fruit") {
    if (Date.now() >= challenge.deadline) return endFruit();
    if (i === 2) {
      if (!challenge.fruit.length) challenge.fruit = [6, 7, 8, 11, 13];
      return go("challenge", "搖一搖！走過去把掉下來的水果撿起來。");
    }
    if (challenge.fruit.includes(i)) {
      challenge.fruit = challenge.fruit.filter(item => item !== i);
      challenge.progress++;
      state.fruit++;
    }
  }
  if (id === "water" && i === 4) return finishChallenge();
  if (id === "flower") {
    if (i === 2 && challenge.planted.size === beds.length) {
      challenge.water = true;
      return go("challenge", "裝滿水了！回到幼苗旁澆水。");
    }
    if (beds.includes(i)) {
      if (challenge.water) challenge.bloomed.add(i);
      else challenge.planted.add(i);
      if (challenge.bloomed.size === beds.length) return finishChallenge();
    }
  }
  go("challenge");
}
function showCandyTime() {
  const timer = document.querySelector("#candy-timer");
  if (!timer) return;
  const seconds = Math.max(0, Math.ceil((challenge.deadline - Date.now()) / 1000));
  timer.textContent = challenge.rolling ? "🍬 糖果滾下來了！" : "⏳ " + seconds + " 秒後滾下來";
}
function tickCandy() {
  if (view !== "challenge" || challenge.id !== "sweet") return;
  if (Date.now() < challenge.deadline) {
    showCandyTime();
    candyClock = setTimeout(tickCandy, Math.min(150, challenge.deadline - Date.now()));
    return;
  }
  challenge.rolling = true;
  challenge.moving = false;
  const hit = challenge.player % 5 === challenge.candy;
  go("challenge");
  candyClock = setTimeout(() => {
    challenge.rolling = false;
    challenge.progress = hit ? 0 : challenge.progress + 1;
    if (challenge.progress === 5) return finishChallenge();
    challenge.candy = (challenge.candy + 2) % 5;
    challenge.deadline = Date.now() + candyDelay;
    go("challenge", hit ? "被糖果碰到了，再試一次！" : "閃過了！注意下一顆糖果。");
    candyClock = setTimeout(tickCandy, 150);
  }, 650);
}

function endFruit() {
  clearInterval(fruitClock);
  if (challenge.progress >= 3) return finishChallenge();
  map("時間到！已撿到的水果可以帶回飯店，下次再挑戰。");
}
function updateFruitClock() {
  const timer = document.querySelector("#fruit-timer");
  if (!timer || view !== "challenge" || challenge.id !== "fruit") return;
  const seconds = Math.max(0, Math.ceil((challenge.deadline - Date.now()) / 1000));
  timer.textContent = "⏳ " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  if (!seconds) endFruit();
}

function renderCourse() {
  const { id, progress } = challenge;
  const wind = id === "wind";
  const fire = id === "fire";
  const route = fire ? ["草地", "火苗", "火苗", "草地", "火苗"]
    : wind ? ["左", "右", "左", "右"] : ["左", "右", "左", "左", "右"];
  const target = route[progress];
  const board = scene(islands[id].name, fire ? playerAvatar() : wind ? "🪁" : "🪽 " + playerAvatar() + " 🪽",
    fire ? "有火苗就跳，看到草地就往前走。"
      : wind ? "把風箏往有風圈的一邊飛。" : "小人長出翅膀了！飛向沒有雲的那一邊。", "course " + id);
  {
    const scenery = document.createElement("div");
    scenery.className = "course-scenery";
    scenery.setAttribute("aria-hidden", "true");
    if (fire) {
      scenery.innerHTML = '<span class="ember-sun"></span><span class="volcano volcano-back"></span><span class="volcano volcano-front"></span><span class="lava"></span>';
    } else {
      scenery.innerHTML = '<span class="wind-sun"></span><span class="wind-cloud cloud-one"></span><span class="wind-cloud cloud-two"></span><span class="wind-cloud cloud-three"></span>';
      const foreground = wind
        ? '<span class="wind-hill hill-back"></span><span class="wind-hill hill-front"></span><span class="wind-ring ' + (target === "左" ? "ring-left" : "ring-right") + '"></span>'
        : '<span class="cloudbank"></span><span class="wind-cloud cloud-obstacle ' + (target === "左" ? "cloud-obstacle-right" : "cloud-obstacle-left") + '"></span>';
      scenery.insertAdjacentHTML("beforeend", foreground);
    }
    board.prepend(scenery);
    if (mountStage(board, { id, chef: wearingChefOutfit(), route, progress, target })) scenery.remove();
  }
  const lane = document.createElement("div");
  lane.className = "badge";
  lane.textContent = fire ? (target === "火苗" ? "🔥 前方有火苗" : "🌱 前方是草地")
    : wind ? (target === "左" ? "⭕ 左邊有風圈　　右邊是天空" : "左邊是天空　　⭕ 右邊有風圈")
      : (target === "左" ? "左邊是天空　　☁️ 右邊有雲" : "☁️ 左邊有雲　　右邊是天空");
  board.append(lane);
  say("已過 " + progress + " / " + route.length);
  const options = fire ? [["⬆️ 跳", "火苗"], ["👣 往前走", "草地"]] : [["⬅️ 往左", "左"], ["➡️ 往右", "右"]];
  for (const [label, direction] of options) {
    add(label, () => {
      if (direction !== target) return go("challenge", "看看前面，再試一次！");
      challenge.progress++;
      board.classList.add("moving");
      board.classList.add(direction === "左" ? "left" : direction === "右" ? "right" : "jump");
      actions.querySelectorAll("button").forEach(node => { node.disabled = true; });
      const current = challenge;
      setTimeout(() => {
        if (view !== "challenge" || current !== challenge) return;
        if (challenge.progress === route.length) finishChallenge();
        else go("challenge");
      }, 260);
    });
  }
  back();
}

go(state.departed ? "map" : "home");
