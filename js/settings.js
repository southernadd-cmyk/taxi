const SETTINGS_CATEGORIES = [
  { id: "speech", label: "Speech", detail: "Text to speech, voice and spoken driving directions.", ids: ["tts", "voice", "guide"] },
  { id: "display", label: "Display and motion", detail: "Text size, driving display, camera, reduced motion and graphics.", ids: ["ui", "hud", "map", "motion", "flash", "cam", "gfx", "outline"] },
  { id: "driving", label: "Driving and difficulty", detail: "Car speed, junctions, navigation, passengers and police.", ids: ["speed", "wait", "nav", "diff", "cops"] },
  { id: "switches", label: "Switch controls", detail: "One or two switches, scan speed and input sensitivity. Advanced scan settings are managed in Hub Settings when playing in the Hub.", ids: ["auto", "sensitivity", "scan", "parking", "loops", "brake", "speechwait"] },
  { id: "sound", label: "Sound", detail: "Music, engine and sound effects.", ids: ["music", "engine", "sfx"] },
  { id: "progress", label: "Saved progress", detail: "Reset your saved progress if you choose.", ids: ["reset"] },
];
function settingsItems(back, category) {
  const J = ["wait for me", "follow GPS after 5 s", "follow GPS after 10 s"],
    JV = [0, 5000, 10000],
    CAM = ["Chase", "High", "Top down"];
  const a = acc();
  const it = (id, label, f) => ({
    id,
    label,
    say: label.replace("—", ""),
    act: () => {
      f();
      settingsRefresh(back, category, id);
    },
  });
  const all = [
    it("tts", "Text to Speech: " + (Voice.enabled() ? "On" : "Off"), () => {
      Voice.toggle();
      Voice.speak("Text to speech on");
    }),
    it("voice", "Voice: " + Voice.name(), () => {
      Voice.cycle();
      // Play during the actual switch/click gesture, not a later timer.
      Voice.speak("Voice: " + Voice.name());
    }),
    it("ui", "Text size: " + (game.ui ? "Huge" : "Large"), () => {
      game.ui = game.ui ? 0 : 1;
      saveGameSettings();
      applyUI();
      Voice.speak("Text size " + (game.ui ? "huge" : "large"));
    }),
    it("hud", "Driving display: " + (game.simpleHud ? "Simple" : "Full"), () => {
      game.simpleHud = !game.simpleHud;
      saveGameSettings();
      updateHud();
      Voice.speak(game.simpleHud ? "Simple driving display. Fuel, passengers and warnings stay visible. Map and extra details are hidden. Hear all details in Pause, Game information." : "Full driving display.");
    }),
    it("map", "Minimap: " + (RM ? "North up (reduced motion)" : game.northUpMap ? "North up" : "Heading up"), () => {
      if (RM) { Voice.speak("Reduced motion keeps the minimap north up."); return; }
      game.northUpMap = !game.northUpMap;
      saveGameSettings();
      Voice.speak(game.northUpMap ? "Minimap north up. North stays at the top." : "Minimap heading up. The road ahead stays at the top.");
    }),
    it("diff", "Passengers: " + ["Relaxed", "Normal", "Tough"][game.diff], () => {
      game.diff = (game.diff + 1) % 3;
      if (game.diff === 0) removeRelaxedPatrols();
      saveGameSettings();
      Voice.speak(
        [
          "Relaxed. Passengers never run out of patience. No police patrols and no rival cab.",
          "Normal. Passengers start with five spare moves, one fewer every two levels, down to two. Patrols appear from level 3, and a rival cab from level 2.",
          "Tough. Passengers start with two spare moves, down to one. Patrols appear from level 2, there are more roadworks, and a faster rival cab races you from the start.",
        ][game.diff],
      );
    }),
    it("nav", "GPS: " + ({0:"Full",2:"Hint only",1:"Off"}[game.nav]), () => {
      game.nav = ({0:2,2:1,1:0}[game.nav]);
      saveGameSettings();
      Voice.speak({
        0: "GPS full. The recommended road is scanned first among roads. Route line and eligible shortcuts are available.",
        2: "GPS hint only. The recommended road is named, but roads stay in their usual order. No route line, shortcut or automatic GPS driving.",
        1: "GPS off. No recommended road or route line. Destination compass bearings remain available. Fares pay half as much again.",
      }[game.nav]);
    }),
    it("guide", "Spoken directions: " + (game.guide ? "Full" : "Short"), () => {
      game.guide = game.guide ? 0 : 1;
      saveGameSettings();
      Voice.speak(game.guide ? "Full directions at every junction" : "Short directions");
    }),
    it("music", "Music: " + (game.music ? "On" : "Off"), () => {
      game.music = !game.music;
      saveGameSettings();
      Voice.speak("Music " + (game.music ? "on" : "off"));
    }),
    it("engine", "Engine sound: " + (game.engine ? "On" : "Off"), () => {
      game.engine = !game.engine;
      saveGameSettings();
      Voice.speak("Engine sound " + (game.engine ? "on" : "off"));
    }),
    it("speed", "Driving animation: " + ["Slow", "Normal", "Fast", "Very fast"][game.speed], () => {
      game.speed = (game.speed + 1) % 4;
      saveGameSettings();
      Voice.speak("Driving animation " + ["slow", "normal", "fast", "very fast"][game.speed] + ". Junction choices and scan speed are unchanged.");
    }),
    it("wait", "At junctions: " + (globalThis.taxiKeyboardNavigation ? "wait for me (keyboard mode)" : a.auto ? "wait for me (one switch)" : game.nav !== 0 ? "wait for me (GPS not full)" : J[JV.indexOf(game.wait)]), () => {
      if (globalThis.taxiKeyboardNavigation) { Voice.speak('Keyboard mode always waits at junctions.'); return; }
      if (acc().auto) { Voice.speak('One switch always waits at junctions.'); return; }
      if (game.nav !== 0) { Voice.speak('Hint only and GPS off always wait for your choice.'); return; }
      game.wait = JV[(JV.indexOf(game.wait) + 1) % 3];
      saveGameSettings();
      Voice.speak(
        game.wait
          ? "The car follows the GPS if you wait " + game.wait / 1000 + " seconds"
          : "The car waits for you at every junction",
      );
    }),
    it("cops", "Police chase: " + ["Off", "Slow", "Normal"][game.cops], () => {
      game.cops = (game.cops + 1) % 3;
      saveGameSettings();
      updateHud();
      Voice.speak(
        ["Police chase off. You cannot get caught.", "Police chase slow.", "Police chase normal."][game.cops],
      );
    }),
    it("cam", "Camera: " + (RM ? "Top down (reduced motion)" : CAM[game.cam]), () => {
      if (RM) { Voice.speak("Reduced motion uses a fixed direction top down camera."); return; }
      game.cam = (game.cam + 1) % 3;
      saveGameSettings();
      Voice.speak("Camera " + CAM[game.cam]);
    }),
    it("motion", "Motion: " + (game.motion ? "Reduced" : RM ? "System (reduced)" : "System"), () => {
      game.motion = !game.motion;
      saveGameSettings();
      applyMotion();
      Voice.speak(RM ? "Reduced motion. Fixed direction camera and steady effects." : "Motion follows system settings.");
    }),
    it("flash", "Police lights: " + (RM ? "Steady (reduced motion)" : game.flash ? "Flashing" : "Steady"), () => {
      if (RM) { Voice.speak("Police lights stay steady in reduced motion."); return; }
      game.flash = !game.flash;
      saveGameSettings();
      Voice.speak("Police lights " + (game.flash ? "flashing" : "steady, no flashing"));
    }),
    it("gfx", graphicsLabel(), cycleGraphics),
    it("outline", "Outlines: " + (game.outline !== 0 ? "On" : "Off"), () => {
      game.outline = game.outline !== 0 ? 0 : 1;
      saveGameSettings();
      Voice.speak(
        game.outline
          ? "Outlines on. Police cars glow red and your next passenger glows gold, even behind buildings. Available in High or Standard graphics."
          : "Outlines off",
      );
    }),
    { id: "auto", label: "Auto Scan: " + (a.auto ? "On — One Switch" : "Off — Two Switches"),
      say: a.auto ? "Auto scan on. One switch." : "Auto scan off. Two switches.",
      act: () => {
        const change = () => {
          toggleAuto(); hints(); Scan.retime(); settingsCategoryMenu(back, category, "auto");
        };
        if (acc().auto) confirmChoice("Use two switches?", "You will need one switch to move (Next) and another to choose (Select). Cancel if you only use one switch.", "Use two switches", change, () => settingsCategoryMenu(back, category, "auto"));
        else change();
      },
    },
    it("scan", "Scan Speed: " + a.interval / 1000 + " s", () => {
      cycleSpeed();
      Scan.retime();
      Voice.speak("Scan speed " + acc().interval / 1000 + " seconds");
    }),
    ...(!window.NarbeScanManager ? [
      it("sensitivity", "Input Sensitivity: " + a.sens + " ms", () => {
        cycleSensitivity();
        Voice.speak("Input sensitivity " + acc().sens + " milliseconds");
      }),
      ...(a.auto ? [
        it("parking", "Parking: " + ({off:"Off",chosen:"When chosen",auto:"Auto park"}[a.parking]), () => {
          const choices = ["off", "chosen", "auto"];
          const next = choices[(choices.indexOf(a.parking) + 1) % choices.length];
          setLocalScanOption("parking", next);
          Voice.speak(next === "off" ? "Parking off" : next === "chosen" ? "Park when chosen. Select the blank scan step to park." : "Auto park after the selected number of loops.");
        }),
        ...(a.parking === "auto" ? [
          it("loops", "Loops Before Parking: " + a.loops, () => {
            const next = a.loops % 3 + 1;
            setLocalScanOption("parkLoops", next);
            Voice.speak("Loops before parking " + next);
          }),
        ] : []),
        it("brake", "Optional scan brake: " + (a.brake ? "On" : "Off"), () => {
          setLocalScanOption("spaceBrake", !a.brake);
          Voice.speak("Optional scan brake " + (!a.brake ? "on" : "off"));
        }),
        it("speechwait", "Wait for Speech: " + (a.wait ? "On" : "Off"), () => {
          setLocalScanOption("waitForSpeech", !a.wait);
          Voice.speak("Wait for speech " + (!a.wait ? "on" : "off"));
        }),
      ] : []),
    ] : []),
    it("sfx", "Sound Effects: " + (game.sfx ? "On" : "Off"), () => {
      game.sfx = !game.sfx;
      saveGameSettings();
      syncSoundEffects();
      Voice.speak("Sound effects " + (game.sfx ? "on" : "off"));
    }),
    {
      id: "reset",
      label: "Reset progress",
      say: "Reset progress",
      act: () => confirmChoice("Erase progress?", "This removes money, paint, records and your saved ride. Custom cities stay.", "Erase progress",
        () => {
          cash = 0;
          earned = 0;
          garage.owned = [0];
          garage.livery = 0;
          Object.keys(records).forEach(k => delete records[k]);
          Object.keys(TIPS).forEach(k => delete TIPS[k]);
          saveProgress();
          store("switchcity-records", records);
          store("switchcity-tips", TIPS);
          try { ["switchcity-game", "switchcity-game2", "switchcity-game3", "switchcity-junction-focus"].forEach(removeSave); } catch (_) {}
          shift = null;
          titleMenu();
        }, () => settingsCategoryMenu(back, category, "reset")),
    },
    {
      id: "back",
      label: "⬅️  Back",
      say: "Back to settings categories",
      act: () => settingsMenu(back, category),
    },
  ];
  const group = SETTINGS_CATEGORIES.find(c => c.id === category);
  const byId = new Map(all.map(item => [item.id, item]));
  return [...(group?.ids || []).filter(id => id !== "voice" || !Voice.offlineNotice?.()).map(id => byId.get(id)).filter(Boolean), byId.get("back")];
}
function settingsRefresh(back, category, id) {
  resetArmed = false;
  Scan.setItems(settingsItems(back, category), id);
}
function settingsCategoryMenu(back, category, keepId) {
  resetArmed = false;
  const group = SETTINGS_CATEGORIES.find(c => c.id === category);
  if (!group) return settingsMenu(back);
  showMenu(group.label, group.detail, settingsItems(back, category), "Settings. " + group.label + ". " + group.detail, keepId);
}
function settingsMenu(back, keepId) {
  resetArmed = false;
  const items = SETTINGS_CATEGORIES.map(group => ({
    id: group.id, label: group.label, say: group.label + ". " + group.detail,
    act: () => settingsCategoryMenu(back, group.id),
  }));
  items.push({ id: "back", label: "⬅️  Back", say: "Back to previous menu", act: back });
  showMenu("Settings", "Choose a category. Your settings are saved when changed.", items, "Settings. Choose a category.", keepId);
}
