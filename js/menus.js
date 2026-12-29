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
function showMenu(title, sub, items, speech, keepId) {
  clearTimeout(autoT);
  $("#menu").classList.remove("hide");
  if (globalThis.taxiKeyboardNavigation) updateMovingPause();
  $("#bar").classList.add("hide");
  $("#focus").classList.add("hide");
  // Do not leave transient driving messages visible under a modal menu.
  $("#banner").classList.remove("show");
  $("#menuTitle").textContent = title;
  $("#menuSub").textContent = sub;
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
const HOW =
  "You drive a taxi with three seats. The game moves in turns: every time you choose a way at a junction, your cab moves one block, every police car moves one block, and every passenger loses one move of patience. Nothing is timed. People waiting for a cab are labelled long, medium or short. Pick up to three, then plan the best order to drop them off. If a passenger runs out of patience, they walk out, and that is a strike. In Normal and Tough, three strikes end your shift. Relaxed has no strike limit; optional police chases can cost money and fares but cannot end the shift. Your cab also uses one fuel every move, and each drop-off refuels it, more for quick deliveries. On Relaxed there is no fuel limit. In Normal, patrol cars appear from level 3, and in Tough from level 2. Relaxed has no patrols at any level, though getaway passengers or smashing can still trigger a chase unless police chase is off. Get within a few moves of one and it spots you and gives chase. Police show their next move with red arrows, and a road marked police danger, with an alarm sound, will get you caught. Stay five moves away from every chasing car for two turns to lose them. Chasing cars sometimes stop to wait, which is your chance. Coins, ramps and crates earn tips, bigger with more passengers on board. Passengers may offer a dare for double pay. When you drop someone off, every other passenger still in the cab adds a quarter to the fare, and fares in a row without a strike build a streak. In Normal from level 2, and Tough from the start, a rival cab races you for waiting fares, with purple arrows showing its next move. Relaxed has no rival cab. GPS Full shows the route and prioritises the recommended road. Hint only names that road without prioritising it. Off leaves destination compass bearings only. Nitro moves you two blocks in one turn. Every three fares the city gets busier. Your cab also uses one fuel every move. Each drop-off refuels it, more for quick deliveries, so you cannot just hide from the police forever. In Normal and Tough, running out ends the shift.";
function howTo(back) {
  showMenu(
    "How to Play",
    HOW,
    [
      { id: "practice", label: "🚕  Practise a fare", say: "Practise a fare", act: startPractice },
      { id: "again", label: "🔊  Hear it again", say: "Hear it again", act: () => Voice.speak(HOW) },
      {
        id: "sounds",
        label: "🎵  Hear the direction sounds",
        say: "Hear the direction sounds",
        act: demoSounds,
      },
      { id: "back", label: "⬅️  Back", say: "Back", act: back },
    ],
    HOW,
  );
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
