/* ======================= screens ======================= */
const menuOpen = () => !$("#menu").classList.contains("hide");
// A pointer-accessible pause control during animation; the junction still has
// its original scannable Pause item, and Return hold works in either state.
let movingPauseButton;
function updateMovingPause() {
  const visible = mode === "play" && car.moving && !menuOpen();
  if (!movingPauseButton && visible) {
    movingPauseButton = document.createElement("button");
    movingPauseButton.type = "button";
    movingPauseButton.tabIndex = globalThis.taxiKeyboardNavigation ? 0 : -1;
    movingPauseButton.textContent = "⏸ Pause";
    movingPauseButton.setAttribute("aria-label", "Pause driving");
    movingPauseButton.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:1000;min-height:64px;min-width:132px;padding:12px;background:#18122d;color:white;border:3px solid white;border-radius:12px;font:bold 22px sans-serif;cursor:pointer";
    movingPauseButton.onclick = () => { if (mode === "play" && car.moving && !menuOpen()) { resetKeys(); showSelectionFeedback({ label: "Pause" }); pauseMenu(); } };
    movingPauseButton.hidden = true;
    document.body.appendChild(movingPauseButton);
  }
  if (movingPauseButton) {
    const becameVisible = movingPauseButton.hidden && visible;
    movingPauseButton.hidden = !visible;
    if (globalThis.taxiKeyboardNavigation && becameVisible && document.hasFocus()) movingPauseButton.focus();
  }
}
let offlineMenuBase = null;
window.refreshTaxiOfflineNotice = function () {
  if (offlineMenuBase === null) return;
  const el = $("#menuSub"), note = Voice.offlineNotice?.();
  const text = offlineMenuBase + (note ? (/[.!?]\s*$/.test(offlineMenuBase) ? " " : ". ") + note + ". Text remains available." + ($("#menuTitle").textContent === "Speech" ? " Your saved voice is unchanged." : "") : "");
  if (el.textContent !== text) el.textContent = text;
};
window.speechSynthesis?.addEventListener?.("voiceschanged", window.refreshTaxiOfflineNotice);
addEventListener("online", window.refreshTaxiOfflineNotice);
addEventListener("offline", window.refreshTaxiOfflineNotice);
function showMenu(title, sub, items, speech, keepId) {
  clearTimeout(autoT);
  $("#menu").classList.remove("hide");
  $("#menu").toggleAttribute("data-driving-modal", mode === "play");
  $("#menu").scrollTop = 0;
  if (globalThis.taxiKeyboardNavigation) updateMovingPause();
  $("#bar").classList.add("hide");
  $("#focus").classList.add("hide");
  // Do not leave transient driving messages visible under a modal menu.
  $("#banner").classList.remove("show");
  $("#menuTitle").textContent = title;
  $("#menuSub").textContent = sub;
  const help = $("#offlineHelpNotice"); if (help) { help.hidden = true; help.textContent = ""; }
  offlineMenuBase = title === "Switch Cab" || title === "Speech" ? sub : null;
  window.refreshTaxiOfflineNotice();
  hints();
  Scan.open(items, $("#menuList"), speech, keepId);
}
function confirmChoice(title, detail, actionLabel, onConfirm, onCancel) {
  showMenu(title, detail, [
    { id: "cancel", label: "⬅️ Cancel", say: "Cancel. Keep things as they are.", act: onCancel },
    { id: "confirm", label: actionLabel, say: actionLabel, act: onConfirm },
  ], title + ". " + detail);
}
function startNewShift(k, levelId, back, difficulty = null) {
  const begin = () => {
    if (difficulty !== null) {
      game.diff = difficulty;
      saveGameSettings();
    }
    start(k, levelId);
  };
  if (!savedGame()) return begin();
  confirmChoice("Replace saved ride?", "Starting a new ride replaces the saved ride. Your money and records are kept.",
    difficulty === 0 ? "Start Relaxed ride" : "Start new ride", begin, back);
}
function hideMenu() {
  $("#menu").classList.add("hide");
}
function showBar(items, speech, detail = "", keepId = null, isJunction = false, titleFirst = false) {
  junctionScanActive = isJunction;
  const prompt = $("#choicePrompt");
  if (prompt) {
    prompt.textContent = detail;
    prompt.classList.toggle("hide", !detail);
  }
  $("#bar").classList.remove("hide");
  hints();
  Scan.open(items, $("#opts"), speech, keepId, titleFirst);
  resize();
}
function exitGame() {
  clearTimeout(autoT);
  // Save only a settled junction: the existing save format does not serialize
  // an in-flight turn, so exiting mid-drive must retain the last valid checkpoint.
  const midDrive = mode === "play" && modeKey !== "practice" && !testing && car.moving;
  if (mode === "play" && modeKey !== "practice" && !testing && !car.moving) saveGame(true);
  Voice.speak("Exit game");
  if (window.parent !== window && window.NarbeScanManager) {
    Scan.close();
    window.NarbeScanManager?.resetInputState?.();
    suspendGameAudio();
    try {
      // NARBE's documented return-to-Hub message. No progress, credentials
      // or personal data are sent; the receiver may use a different origin.
      window.parent.postMessage({ action: "focusBackButton" }, "*");
      return;
    } catch (_) {
      // Keep a switch-accessible recovery route if the parent cannot be reached.
    }
  }
  suspendGameAudio();
  const detail = midDrive
    ? "You can close this tab now. Your last completed junction is saved."
    : "You can close this tab now. Saved progress is kept.";
  showMenu(
    "Exit Game",
    detail,
    [{ id: "back", label: "⬅️  Back to Main Menu", say: "Back to main menu", act: () => {
      resumeGameAudio();
      unlockAudio();
      titleMenu();
    } }],
    detail,
  );
}
function toMenuScene() {
  if (modeKey === 'practice') { if (shift?.practice?.kind === "police") { clearCops(); heat=0; } shift = null; modeKey = 'shift'; }
  resetMenuStyle();
  clearRoadworks();
  mode = "menu";
  testing = false;
  $("#hud").classList.add("hide");
  setPlayerVisible(false);
  hideEditorMarks();
  clearWaiting();
}
function titleMenu(keepId) {
  toMenuScene();
  resetArmed = false;
  const items = [];
  const sg = savedGame();
  if (sg && MODES[sg.modeKey])
    items.push({
      id: "continue",
      label: "▶️  Continue " + (sg.modeKey === "cruise" ? "cruising" : "your shift"),
      say: "Continue where you left off",
      act: () => resume(sg),
    });
  items.push(
    { id: "practice", label: "🚕  Learn to drive", say: "Learn to drive. Practise a fare with no pressure.", act: startPractice },
    { id: "relaxed", label: "🌿 Relaxed shift", say: "Relaxed shift. Unlimited fuel and passenger patience. No police patrols or rival cab. Choose a city.", act: () => cityMenu("shift", null, 0) },
    { id: "advancedPractice", label: "🎯 Practice challenges", say: "Practice challenges. Carpool, stunts and police evasion.", act: advancedPracticeMenu },
    {
      id: "shift",
      label: "🚕  Start a shift",
      say: "Start a taxi shift. Current difficulty: " + ["Relaxed", "Normal", "Tough"][game.diff] + ".",
      act: shiftMenu,
    },
    {
      id: "cruise",
      label: "🌴  Cruise",
      say: "Cruise. Drive anywhere, no fares, collect coins.",
      act: () => cityMenu("cruise"),
    },
    {
      id: "garage",
      label: "🎨  Paint shop",
      say: "Paint shop. Buy new colours for your cab.",
      act: openGarage,
    },
    { id: "achievements", label: "🏆 Achievements", say: "Achievements. Hear your progress and unlock requirements.", act: () => achievementsMenu() },
    { id: "editor", label: "🏗️  City editor", say: "City editor. Build your own city.", act: editorMenu },
    { id: "how", label: "❓  How to Play", say: "How to play", act: () => howTo(titleMenu) },
    { id: "settings", label: "⚙️  Settings", say: "Settings", act: () => settingsMenu(() => titleMenu("settings")) },
    { id: "credits", label: "📜  Credits", say: "Credits", act: creditsMenu },
    { id: "exit", label: "🚪  Exit Game", say: "Exit game", act: exitGame },
  );
  showMenu("Switch Cab", `${rankOf(earned)}   $${cash}`, items, "Switch Cab. Main menu.", keepId);
}
function shiftMenu(keepId) {
  showMenu(
    "Taxi shift",
    "Difficulty: " + ["Relaxed", "Normal", "Tough"][game.diff] + (game.diff === 0 ? ". No strike or fuel limit." : ". Three strikes end your shift."),
    [
      {
        id: "shift",
        label: "🚕  Shift: choose a city",
        say: "Taxi shift. Choose a city.",
        act: () => cityMenu("shift"),
      },
      { id: "difficulty", label: "Difficulty: " + ["Relaxed", "Normal", "Tough"][game.diff], say: "Choose difficulty for a new shift.", act: () => shiftDifficultyMenu() },
      {
        id: "daily",
        label: "📅  Daily challenge",
        say:
          "Daily challenge. The same city and fares for everyone today." +
          (records["daily:" + todayStr() + ":" + game.diff]
            ? " Your best today is " + records["daily:" + todayStr() + ":" + game.diff] + " dollars."
            : ""),
        act: () => startNewShift("daily", null, () => shiftMenu("daily")),
      },
      { id: "back", label: "⬅️  Back", say: "Back", act: () => titleMenu("shift") },
    ],
    "Taxi shift", keepId,
  );
}
function shiftDifficultyMenu(keepId) {
  showMenu("Choose difficulty", "Choose the challenge for a new taxi shift.", [
    { id: "relaxed", label: "Relaxed", say: "Relaxed. Unlimited fuel and patience. No patrols or rival cab.", act: () => cityMenu("shift", null, 0, "difficulty") },
    { id: "normal", label: "Normal", say: "Normal. Fuel and passenger patience matter. Patrols and a rival cab appear as you progress.", act: () => cityMenu("shift", null, 1, "difficulty") },
    { id: "tough", label: "Tough", say: "Tough. Less spare time, more roadworks and stronger competition.", act: () => cityMenu("shift", null, 2, "difficulty") },
    { id: "back", label: "⬅️ Back", say: "Back to taxi shift", act: () => shiftMenu("difficulty") },
  ], "Choose difficulty for a new shift.", keepId);
}
function cityMenu(k, keepId, difficulty = null, source = "main") {
  const selected = difficulty ?? game.diff;
  const items = allLevels().map((l) => {
    const rec = k === "shift" ? records[l.id + ":" + selected] : 0;
    return {
      id: "lv" + l.id,
      label:
        (l.builtin ? "🌆  " : "⭐  ") +
        l.name +
        "  (" +
        PALETTES[l.theme].name +
        ")" +
        (rec ? "   🏆 $" + rec : ""),
      say: l.name + ", " + PALETTES[l.theme].name + (rec ? ". Your record is " + rec + " dollars" : ""),
      act: () => startNewShift(k, l.id, () => cityMenu(k, 'lv' + l.id, difficulty, source), difficulty),
    };
  });
  const back = source === "difficulty" ? () => shiftDifficultyMenu(["relaxed","normal","tough"][selected])
    : difficulty === 0 ? () => titleMenu("relaxed")
    : k === "shift" ? () => shiftMenu("shift") : () => titleMenu("cruise");
  items.push({ id: "back", label: "⬅️  Back", say: "Back", act: back });
  const detail = k === "shift" ? ["Relaxed", "Normal", "Tough"][selected] + " shift" : "Cruise";
  showMenu("Choose a city", detail, items, detail + ". Choose a city.", keepId);
}
// A short page of rules is part of the scan surface, not an unscannable
// scrolling document. Keep navigation explicit and repeat only the current page.
const HOW = [
  { title: "Driving", text: "Your taxi has three seats. Choose a road at each junction. The cab and police cars move one block, and passengers lose one move of patience. With 'At junctions: wait for me', nothing is timed." },
  { title: "Pick up and drop off", text: "Waiting passengers are labelled long, medium or short. Pick up to three, then plan the best order to drop them off. Passengers who run out of patience leave, costing a strike." },
  { title: "Difficulty and fuel", text: "Normal and Tough shifts end after three strikes or when fuel runs out. Each move uses one fuel; quick drop-offs refill more. Relaxed has unlimited fuel and patience, and no strike limit." },
  { title: "Police", text: "Patrols appear from level 3 on Normal and level 2 on Tough. Relaxed has no patrols. Getaway fares or smashing can still trigger a chase unless Police chase is off. Chases may cost cash or fares." },
  { title: "Lose a chase", text: "Get close to a patrol and it gives chase. Police show their next move with red arrows. A road marked Police danger, with an alarm sound, will get you caught. Stay five moves away from every chasing car for two turns to escape. Police sometimes stop to wait." },
  { title: "Earn more", text: "Coins, ramps and crates earn tips, bigger with passengers. Some passengers offer a dare for double pay. Each other passenger still in the cab adds a quarter to a drop-off fare; successful fares can build a streak." },
  { title: "Rival cab", text: "The rival races you for waiting fares from level 2 on Normal, and from the start on Tough. Its purple arrows show its next move. There is no rival on Relaxed. Every three fares the city gets busier." },
  { title: "Navigation and Nitro", text: "GPS Full shows and prioritises the recommended road. Hint names it without prioritising it. Off leaves compass bearings to destinations. Nitro moves two blocks in one turn." },
];
function howTo(back, at = 0, keepId) {
  const page = HOW[at];
  const heading = page.title + " · " + (at + 1) + " of " + HOW.length;
  const spoken = heading + ". " + page.text;
  const items = [];
  if (at < HOW.length - 1) items.push({ id:"next", label:"➡ Next page", say:"Next page", act:()=>howTo(back,at+1) });
  if (at > 0) items.push({ id:"previous", label:"⬅ Previous page", say:"Previous page", act:()=>howTo(back,at-1) });
  items.push({ id:"again", label:"🔊 Hear this page", say:"Hear this page", act:()=>Voice.speak(spoken) });
  // Practice and sound demonstrations are available without reading every page.
  if (at === 0 || at === HOW.length - 1) items.push(
    { id:"practice", label:"🚕 Practise a fare", say:"Practise a fare", act:startPractice },
    { id:"sounds", label:"🎵 Direction sounds", say:"Hear the direction sounds", act:demoSounds }
  );
  items.push({ id:"back", label:"⬅ Back", say:"Back to main menu", act:()=>back("how") });
  showMenu("How to Play", heading + "\n" + page.text, items, spoken, keepId);
}
function demoSounds() {
  const seq = [
    ["straight", "Straight on"],
    ["left", "Turn left"],
    ["right", "Turn right"],
    ["around", "Turn around"],
    ["gps", "GPS way"],
  ];
  let p = Promise.resolve();
  seq.forEach(([s, t]) => {
    p = p
      .then(() => {
        sfx(s);
        return new Promise((r) => setTimeout(r, 500));
      })
      .then(() => Voice.speak(t))
      .then(() => new Promise((r) => setTimeout(r, 300)));
  });
}
const CREDITS =
  "Taxi model by maregajavier, licensed CC BY 4.0.\nCity buildings, trees and lamps: Modular City Environment by Spicy_EJ, licensed CC BY 4.0.\nBoth from Sketchfab. Changes: resized, split into parts and recoloured.";
function creditsMenu() {
  showMenu(
    "Credits",
    CREDITS,
    [{ id: "back", label: "⬅️  Back", say: "Back", act: titleMenu }],
    CREDITS.replace(/\n/g, " "),
  );
}
function garageItems() {
  const items = LIVERIES.map(([name, col, price], i) => {
    const own = garage.owned.includes(i),
      armed = false;
    if (own)
      return {
        id: "l" + i,
        label: (garage.livery === i ? "✅  " : "🎨  ") + name + (garage.livery === i ? " (on your cab)" : ""),
        say: name + (garage.livery === i ? ", on your cab now" : ", choose to paint your cab"),
        act: () => {
          garage.livery = i;
          saveProgress();
          showGarageCar();
          Voice.speak("Painted " + name);
          garageRefresh("l" + i);
        },
      };
    return {
      id: "l" + i,
      label: (armed ? "💰  Choose again to buy " : "🔒  ") + name + "  $" + price,
      say: armed
        ? "Choose again to buy " + name + " for " + price + " dollars"
        : name + ", costs " + price + " dollars",
      act: () => {
        if (cash < price) {
          Voice.speak("You need " + (price - cash) + " more dollars for " + name);
          sfx("bust", 0.5);
          return;
        }
        confirmChoice("Buy " + name + "?", "This costs " + price + " dollars.", "Buy " + name,
          () => {
            if (cash < price) return openGarage("l" + i);
            cash -= price;
            garage.owned.push(i);
            garage.livery = i;
            saveProgress();
            sfx("cash");
            sfx("win");
            openGarage("l" + i);
          }, () => openGarage("l" + i));

      },
    };
  });
  items.push({
    id: "back",
    label: "⬅️  Back",
    say: "Back",
    act: () => {
      buyArmed = null;
      titleMenu("garage");
    },
  });
  return items;
}
function garageRefresh(id) {
  if (buyArmed !== null && id !== "l" + buyArmed) buyArmed = null;
  $("#menuSub").textContent = `You have $${cash}`;
  Scan.setItems(garageItems(), id);
}
function showGarageCar() {
  if (playerMesh) scene.remove(playerMesh);
  playerMesh = makeTaxi(LIVERIES[garage.livery][1]);
  scene.add(playerMesh);
  Object.assign(car, { x: 4, y: 4, d: 1, p: 0, moving: false, ang: -Math.PI / 2 });
  playerMesh.visible = true;
}
function openGarage(keepId) {
  buyArmed = null;
  mode = "garage";
  showMenu("Paint shop", `You have $${cash}`, garageItems(), "Paint shop. You have " + cash + " dollars.", keepId);
  showGarageCar();
  $("#menu").style.background =
    "linear-gradient(90deg,rgba(10,6,24,.95) 0,rgba(10,6,24,.85) 45%,rgba(10,6,24,0) 75%)";
  $("#menu").style.alignItems = "flex-start";
}
