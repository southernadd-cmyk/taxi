/* ======================= storage ======================= */
// Keep test harnesses and non-profile hosts compatible; resolve once at boot.
const taxiStorage = window.TaxiProfileStorage ? window.TaxiProfileStorage.adapter(localStorage,window.TaxiProfileStorage.browserPrefix(window)) : localStorage;
function removeSave(k){try{taxiStorage.removeItem(k)}catch(e){}}
function storeChecked(k,v){try{taxiStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
function load(k, d) {
  try {
    const v = taxiStorage.getItem(k);
    return v == null ? d : JSON.parse(v);
  } catch (e) {
    return d;
  }
}
function store(k, v) {
  try {
    taxiStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
}
const game = Object.assign(
  { speed: 1, wait: 0, cops: 1, sfx: true, cam: 0, flash: false, motion: false, gfx: 1, ui: 0, music: true, engine: true },
  load("switchcity-settings", {}),
);
// Keep existing speed indices; repair invalid stored preferences.
if (!Number.isInteger(game.speed) || game.speed < 0 || game.speed > 3) game.speed = 1;
function saveGameSettings() {
  store("switchcity-settings", game);
}
let cash = +load("switchcity-cash", 0) || 0;

/* ======================= access settings (shared manager if present) ======================= */
const localAcc = Object.assign(
  {
    autoScan: true,
    scanInterval: 2000,
    inputSensitivity: 50,
    parking: "off",
    parkLoops: 2,
    spaceBrake: true,
    waitForSpeech: true,
  },
  load("switchcity-access", {}),
);
const SCAN_SENSITIVITIES = [50, 100, 200, 300];
function cycleSensitivity() {
  const manager = window.NarbeScanManager;
  if (manager?.cycleInputSensitivity) manager.cycleInputSensitivity();
  else {
    localAcc.inputSensitivity = SCAN_SENSITIVITIES[(SCAN_SENSITIVITIES.indexOf(localAcc.inputSensitivity) + 1) % SCAN_SENSITIVITIES.length];
    store("switchcity-access", localAcc);
  }
}
function setLocalScanOption(key, value) {
  if (window.NarbeScanManager) return;
  localAcc[key] = value;
  store("switchcity-access", localAcc);
  Scan.retime();
}
function normParking(p) {
  p = String(p || "off").toLowerCase();
  return p.includes("auto") ? "auto" : p.includes("chos") || p.includes("when") ? "chosen" : "off";
}
function acc() {
  const M = window.NarbeScanManager;
  if (M && typeof M.getSettings === "function") {
    const s = M.getSettings() || {};
    return {
      auto: !!(s.autoScan ?? s.autoScanEnabled ?? s.auto),
      interval: typeof M.getScanInterval === "function" ? M.getScanInterval() : s.scanInterval || 2000,
      sens: typeof M.getInputSensitivity === "function" ? M.getInputSensitivity() : s.inputSensitivity || 50,
      parking: normParking(s.parking ?? s.parkingMode),
      loops: +(s.parkLoops ?? s.loopsBeforeParking ?? 2) || 2,
      brake: (s.spaceBrake ?? true) !== false,
      wait: !!(s.waitForSpeech ?? false),
    };
  }
  return {
    auto: localAcc.autoScan,
    interval: localAcc.scanInterval,
    sens: SCAN_SENSITIVITIES.includes(localAcc.inputSensitivity) ? localAcc.inputSensitivity : 50,
    parking: normParking(localAcc.parking),
    loops: localAcc.parkLoops,
    brake: localAcc.spaceBrake,
    wait: localAcc.waitForSpeech,
  };
}
function toggleAuto() {
  const M = window.NarbeScanManager;
  if (M && M.toggleAutoScan) M.toggleAutoScan();
  else {
    localAcc.autoScan = !localAcc.autoScan;
    store("switchcity-access", localAcc);
  }
}
function cycleSpeed() {
  const M = window.NarbeScanManager;
  if (M && M.cycleScanSpeed) M.cycleScanSpeed();
  else {
    localAcc.scanInterval = localAcc.scanInterval >= 5000 ? 1000 : localAcc.scanInterval + 1000;
    store("switchcity-access", localAcc);
  }
}
if (window.NarbeScanManager && NarbeScanManager.subscribe)
  NarbeScanManager.subscribe(() => {
    hints();
    Scan.retime();
  });

/* ======================= voice (shared manager if present) ======================= */
const localVoice = Object.assign({ tts: true, voice: "" }, load("switchcity-voice", {}));
// The partial recorded pack cannot speak arbitrary text. Migrate its old
// selection to a device voice instead of alternating engines between phrases.
if (!window.NarbeVoiceManager && localVoice.voice === "__kokoro_emma__") {
  localVoice.voice = "";
  store("switchcity-voice", localVoice);
}
function localVoices() {
  if (!("speechSynthesis" in window)) return [];
  const v = speechSynthesis.getVoices();
  const en = v.filter(x => /^en/i.test(x.lang));
  return en.length ? en : v;
}
let sessionVoice = null;
function bestDeviceVoice() {
  if (sessionVoice) return sessionVoice;
  const voices = localVoices();
  const selected = voices.find(v => v.name === localVoice.voice);
  const british = voices.filter(v => /^en[-_]GB$/i.test(v.lang));
  const natural = v => /natural|neural|enhanced|premium/i.test(v.name);
  sessionVoice = selected
    || british.find(v => v.localService && natural(v))
    || british.find(natural)
    || british.find(v => /google uk english/i.test(v.name))
    || british.find(v => v.localService)
    || british[0]
    || voices.find(v => /^en/i.test(v.lang) && natural(v))
    || voices.find(v => /^en/i.test(v.lang) && v.localService)
    || voices.find(v => /^en/i.test(v.lang))
    || voices[0] || null;
  return sessionVoice;
}
// An explicitly downloaded game never chooses a cloud voice, even if the
// browser reports an active connection. This also covers a lost connection.
const taxiOfflineMode = () => window.navigator?.onLine === false || /(?:^|[?&])hubOffline=1(?:&|$)/.test(window.location?.search || '');
let offlineVoiceFailed = false;
function offlineDeviceVoice() {
  let list = [];
  try { list = Array.from(window.speechSynthesis?.getVoices() || []).filter(v => v.localService === true); } catch (_) {}
  return list.find(v => v.name === localVoice.voice) || list.find(v => /^en(?:[-_]|$)/i.test(v.lang)) || list[0] || null;
}
function offlineAnnounce(text) {
  const el = window.document?.getElementById('offlineSpeechLive');
  if (el && text) { el.textContent = ''; el.textContent = String(text); }
}
let finishLocalSpeech = null;
const Voice = {
  latest: null,
  latestTicket: null,
  enabled() {
    const M = window.NarbeVoiceManager;
    if (M && M.getSettings) return !!M.getSettings().ttsEnabled;
    return localVoice.tts;
  },
  toggle() {
    const M = window.NarbeVoiceManager;
    if (M && M.toggleTTS) M.toggleTTS();
    else {
      localVoice.tts = !localVoice.tts;
      if (!localVoice.tts) {
        finishLocalSpeech?.("disabled");
        if ("speechSynthesis" in window) speechSynthesis.cancel();
      }
      store("switchcity-voice", localVoice);
    }
  },
  cycle() {
    if (taxiOfflineMode()) return; // keep the player's saved voice unchanged
    const M = window.NarbeVoiceManager;
    if (M && M.cycleVoice) return M.cycleVoice();
    const voices = localVoices();
    if (!voices.length) return;
    const i = voices.findIndex(v => v.name === bestDeviceVoice()?.name);
    sessionVoice = voices[(i + 1) % voices.length];
    localVoice.voice = sessionVoice.name;
    store("switchcity-voice", localVoice);
  },
  offlineNotice() {
    if (!taxiOfflineMode()) return '';
    const shared = window.NarbeVoiceManager;
    if (shared?.offlineNotice) return shared.offlineNotice();
    return offlineVoiceFailed || !offlineDeviceVoice() ? 'Offline speech unavailable' : 'Offline device voice (may vary)';
  },
  name() {
    if (taxiOfflineMode()) return Voice.offlineNotice();
    const M = window.NarbeVoiceManager;
    if (M && M.getCurrentVoice) {
      const c = M.getCurrentVoice();
      return M.getVoiceDisplayName ? M.getVoiceDisplayName(c) : (c && c.name) || "Default";
    }
    return bestDeviceVoice()?.name || "Device default";
  },
  // Every standalone phrase uses the same selected speech synthesis voice.
  // Inside Benny's Hub, the shared voice manager remains the sole authority.
  speak(text, { force = false } = {}) {
    finishLocalSpeech?.("cancelled");
    Voice.latestTicket = null;
    const offline = taxiOfflineMode();
    const M = window.NarbeVoiceManager;
    if (offline && !M?.speak) offlineAnnounce(text);
    const p = new Promise((resolve) => {
      if (!text || (!force && !Voice.enabled())) { resolve("disabled"); return; }
      let settled = false, cap, startup;
      const finish = (reason) => {
        if (settled) return;
        settled = true;
        clearTimeout(cap);
        clearTimeout(startup);
        if (offline) {
          if (reason === 'ended') offlineVoiceFailed = false;
          else if (['error','timeout','unavailable'].includes(reason)) offlineVoiceFailed = true;
          window.refreshTaxiOfflineNotice?.();
        }
        if (finishLocalSpeech === finish) finishLocalSpeech = null;
        resolve(reason);
      };
      if (M && M.speak) {
        try {
          const ticket = M.speak(text, { force });
          Voice.latestTicket = ticket;
          if (ticket?.finished) Promise.resolve(ticket.finished).then(
            result => finish(result?.reason === "end" ? "ended" : result?.reason || "ended"), () => finish("error")
          );
          else finish("error");
        } catch (_) { finish("error"); }
        return;
      }
      const chosen = offline ? offlineDeviceVoice() : bestDeviceVoice();
      if (offline && !chosen) { finish("unavailable"); return; }
      cap = setTimeout(() => finish("timeout"), Math.min(offline ? 10000 : 90000, Math.max(6000, 3000 + text.length * 100)));
      if (!("speechSynthesis" in window)) { finish("disabled"); return; }
      finishLocalSpeech = finish;
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.rate = 1.05;
        const v = chosen;
        if (v) { u.voice = v; u.lang = v.lang; }
        else u.lang = "en-GB";
        u.onstart = () => clearTimeout(startup);
        u.onend = () => finish("ended");
        u.onerror = () => finish("error");
        startup = setTimeout(() => finish("error"), 1000);
        speechSynthesis.speak(u);
      } catch (_) { finish("error"); }
    });
    Voice.latest = p;
    return p;
  },
};

// Deliberate communication, separate from gameplay guidance and scan TTS.
let offlineHelpRevision = 0;
function requestPauseHelp() {
  const message = "I need help";
  const fallback = () => {
    if (window.NarbeVoiceManager?.speak) return window.NarbeVoiceManager.speak(message, { force: true });
    return { finished: Voice.speak(message, { force: true }) };
  };
  let ticket;
  // A downloaded game must not start an unprepared communication-speaker
  // worker or borrow its network-dependent voice. Forced Help still works
  // with a known local device voice and is always shown as text.
  if (taxiOfflineMode()) {
    const revision = ++offlineHelpRevision;
    ticket = fallback();
    const el = window.document?.getElementById('offlineHelpNotice');
    if (el) {
      el.hidden = false;
      el.textContent = 'I need help. ' + Voice.offlineNotice() + '. Text remains available.';
      const current = ticket;
      Promise.resolve(current?.finished).then(result => {
        if (el.hidden || revision !== offlineHelpRevision) return;
        const reason = result?.reason || result;
        if (reason !== 'end' && reason !== 'ended') el.textContent = 'I need help. Help was not spoken. Text remains available.';
      });
    }
    Scan.holdForSpeech?.(ticket);
    return ticket;
  }
  try {
    const communication = window.NarbeCommunicationSpeech;
    ticket = communication?.help ? communication.help(fallback, message) : fallback();
  } catch (_) { ticket = fallback(); }
  Scan.holdForSpeech?.(ticket);
  return ticket;
}

/* ======================= visual selection feedback ======================= */
// Report an accepted input, not an outcome or a highlighted-but-unselected item.
let selectionFeedbackTimer = null;
function clearSelectionFeedback() {
  clearTimeout(selectionFeedbackTimer);
  selectionFeedbackTimer = null;
  $("#selectionFeedback")?.classList.add("hide");
}
function showSelectionFeedback(item) {
  const badge = $("#selectionFeedback");
  if (!badge || document.hidden || !item) return;
  const label = item.label || item.focus || item.say;
  if (!label) return;
  clearTimeout(selectionFeedbackTimer);
  badge.textContent = "✓ Selected: " + label;
  badge.classList.remove("hide");
  selectionFeedbackTimer = setTimeout(clearSelectionFeedback, 1400);
}
addEventListener("blur", clearSelectionFeedback);
document.addEventListener("visibilitychange", () => { if (document.hidden) clearSelectionFeedback(); });

// The blank step is intentional, but without a visual cue manual switch
// users cannot distinguish it from an inactive game. No new scan stop.
function renderScanStatus({ parked = false, blank = false } = {}) {
  const status = $("#status");
  if (!status) return;
  const message = parked ? "Parked. Press your switch to carry on."
    : blank && !acc().auto ? "No choice highlighted. Press your Next switch to move." : "";
  if (message && status.textContent !== message) status.textContent = message;
  const changed = status.classList.contains?.("hide") === !!message;
  status.classList[message ? "remove" : "add"]("hide");
  if (message && changed) status.scrollIntoView?.({block:"nearest",inline:"nearest",behavior:"instant"});
}

/* ======================= choice scanner (§4 contract) ======================= */
let Scan = (() => {
  // root lists: blank -1 step, parking. groups (rows): wrap through items plus one Back stop, no -1.
  let items = [],
    i = -1,
    host = null,
    parked = false,
    braked = false,
    brakeResume = false,
    loops = 0,
    ticket = 0,
    timer = null,
    pending = null,
    group = null,
    labelTok = 0;
  let enterHeld = false, helpHold = null;
  function clearHelpHold() {
    if (helpHold) clearTimeout(helpHold.timer);
    helpHold = null;
  }
  let holdT = null,
    backT = null,
    backing = false;
  const isActive = () => items.length > 0;
  const atBack = () => group && i === items.length;
  let renderedItems = null, renderedHost = null, buttons = [];
  const available = list => list.filter(it => !it.hidden && !it.disabled);
  function render() {
    if (!host) return;
    if (renderedItems !== items || renderedHost !== host) {
      host.innerHTML = "";
      renderedItems = items;
      renderedHost = host;
      const list = items;
      buttons = items.map((it, k) => {
        const b = document.createElement("button");
        b.type = "button";
        b.tabIndex = -1;
        if (it.html) b.innerHTML = it.html;
        else b.textContent = it.label;
        b.setAttribute("aria-label", it.say || it.label);
        b.addEventListener("click", () => {
          if (items === list && host === renderedHost) direct(k);
        });
        host.appendChild(b);
        return b;
      });
    }
    buttons.forEach((b,k) => {
      b.className = "opt" + (k === i ? " on" : "") + (k === i && braked ? " braked" : "");
    });
    host.classList.toggle("backstop", !!atBack());
    renderScanStatus({ parked, blank: i < 0 && items.length > 0 });
    const on = host.querySelector(".on");
    if (on) on.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    const backButton = $("#editorBack");
    if (backButton) { backButton.classList.toggle("hide", !group); backButton.onclick = group ? () => { resetKeys(); showSelectionFeedback({ label: "Back" }); group.back(); } : null; }
    if (window.onScanRender)
      onScanRender(atBack() ? { focus: "⬅  BACK", say: "Back" } : i >= 0 ? items[i] : null, braked);
  }
  function clearTimers() {
    ticket++;
    clearTimeout(timer);
    timer = null;
  }
  function schedule() {
    clearTimers();
    const a = acc();
    if (!a.auto || parked || braked || enterHeld || helpHold || !items.length) return;
    const t = ticket;
    const go = () => {
      if (t !== ticket) return;
      timer = setTimeout(() => {
        if (t === ticket) {
          move(1, true);
          schedule();
        }
      }, a.interval);
    };
    if (a.wait && pending) pending.then(go);
    else go();
  }
  function announce() {
    labelTok++;
    if (atBack()) {
      pending = Voice.speak("Back");
      return;
    }
    const it = items[i];
    pending = it ? Voice.speak(it.say || it.label) : null;
  }
  function move(dir, auto) {
    const n = items.length;
    if (!n) return;
    if (group) {
      i = i === -1 ? (dir > 0 ? 0 : n) : (i + dir + n + 1) % (n + 1);
      render();
      if (atBack()) sfx("hover", 0.6);
      else scanFocus(items[i]);
      announce();
      return;
    }
    if (i === -1) i = dir > 0 ? 0 : n - 1;
    else {
      i += dir;
      if (i >= n || i < 0) i = -1;
    }
    render();
    if (i === -1) {
      pending = null;
      if (auto) {
        loops++;
        const a = acc();
        if (a.parking !== "off") {
          pending = Voice.speak("park");
          if (a.parking === "auto" && loops >= a.loops) {
            park();
            return;
          }
        }
      }
    } else {
      scanFocus(items[i]);
      announce();
    }
  }
  function park() {
    parked = true;
    i = -1;
    clearTimers();
    render();
    pending = Voice.speak("parked");
  }
  function unpark() {
    parked = false;
    loops = 0;
    $("#status").classList.add("hide");
    i = 0;
    render();
    scanFocus(items[0]);
    announce();
    schedule();
  }
  function select() {
    const before = Voice.latest, beforeHost = host, beforeItems = items;
    if (atBack()) {
      sfx("select");
      showSelectionFeedback({ label: "Back" });
      group.back();
      return;
    }
    const it = items[i];
    if (!it) return;
    sfx("select");
    showSelectionFeedback(it);
    it.act();
    if (host === beforeHost && items.length && Voice.latest !== before && (items === beforeItems || i >= 0)) pending = Voice.latest;
  }
  function direct(k) {
    resetKeys();
    if (typeof autoT !== 'undefined') clearTimeout(autoT);
    clearTimers();
    parked = false;
    braked = false;
    $("#status").classList.add("hide");
    i = k;
    render();
    select();
    schedule();
  }
  function reset(list, el) {
    clearHelpHold();
    resetKeys();
    clearTimers();
    labelTok++;
    items = available(list);
    host = el;
    parked = false;
    braked = false;
    brakeResume = false;
    loops = 0;
    $("#status").classList.add("hide");
  }
  return {
    get index() {
      return atBack() ? -1 : i;
    },
    get items() {
      return items;
    },
    get braked() {
      return braked;
    },
    isActive,
    // a fresh root menu or junction: starts on the silent blank step with a full interval
    // titleFirst: the title is read before the focused choice's label, not replaced by it
    open(list, el, titleSpeech, keepId, titleFirst = false) {
      reset(list, el);
      group = null;
      i = keepId == null ? -1 : items.findIndex(x => x.id === keepId);
      render();
      if (i >= 0 && titleSpeech && titleFirst) {
        scanFocus(items[i]);
        pending = Voice.speak(titleSpeech + " " + (items[i].say || items[i].label));
      } else {
        pending = titleSpeech ? Voice.speak(titleSpeech) : null;
        if (i >= 0) { scanFocus(items[i]); announce(); }
      }
      if (keepId == null && el === $("#menuList") && acc().auto && acc().parking !== "off") park();
      else schedule();
    },
    // a row inside a task: loops through its items and one Back stop; startId re-lands on an item
    enterGroup(list, el, onBack, startId, speech) {
      reset(list, el);
      group = { back: onBack };
      const k = startId ? items.findIndex((x) => x.id === startId) : -1;
      i = k >= 0 ? k : items.length ? 0 : -1;
      render();
      if (speech) {
        pending = Voice.speak(speech).then(() => {});
      } else {
        if (items[i]) scanFocus(items[i]);
        announce();
      }
      schedule();
    },
    // in-place redraw keeping the same item by id
    setItems(list, keepId) {
      const id = keepId ?? items[i]?.id;
      const wasBack = atBack();
      const prior = items[i];
      items = available(list);
      i = wasBack && keepId == null ? items.length : items.findIndex(x => x.id === id);
      if (i < 0 || prior?.id !== items[i]?.id) {
        resetKeys();
        labelTok++;
        braked = false;
        pending = null;
      }
      render();
      schedule();
    },
    close() {
      clearHelpHold();
      resetKeys();
      clearTimers();
      labelTok++;
      items = [];
      renderedItems = null;
      renderedHost = null;
      buttons = [];
      i = -1;
      group = null;
      braked = false;
      parked = false;
      if (host) {
        host.innerHTML = "";
        host.classList.remove("backstop");
      }
      $("#status").classList.add("hide");
      const backButton = $("#editorBack"); if (backButton) backButton.classList.add("hide");
    },
    holdForSpeech(speech) {
      clearHelpHold();
      clearTimers();
      const hold = helpHold = {};
      const release = () => {
        if (helpHold !== hold) return;
        clearHelpHold();
        pending = null;
        schedule();
      };
      hold.timer = setTimeout(release, 12000);
      if (speech?.finished) Promise.resolve(speech.finished).then(release, release);
    },
    retime() {
      const a = acc();
      if (!a.auto || !a.brake) { braked = false; brakeResume = false; }
      if (parked && (!a.auto || a.parking === "off")) {
        parked = false; loops = 0;
        $("#status").classList.add("hide");
      }
      render();
      if (items.length) schedule();
    },
    spaceDown() {
      if (!items.length || enterHeld) return;
      const a = acc();
      if (a.auto && a.brake) {
        if (parked || i === -1 || atBack()) return;
        if (!braked) {
          braked = true;
          clearTimers();
          render();
          const tok = labelTok;
          (pending || Promise.resolve()).then((reason) => {
            if (reason === "ended" && braked && tok === labelTok) Voice.speak("Paused");
          });
        } else brakeResume = true;
        return;
      }
      if (a.auto) return; // brake off: acts on release
      holdT = setTimeout(() => {
        backing = true;
        move(-1, false);
        backT = setInterval(() => move(-1, false), acc().interval);
      }, HOLD_MS);
    },
    spaceUp() {
      if (!items.length || enterHeld) return;
      const a = acc();
      if (a.auto && a.brake) {
        if (brakeResume) {
          brakeResume = false;
          braked = false;
          render();
          schedule();
        }
        return;
      }
      if (a.auto) {
        if (parked) return;
        move(1, false);
        schedule();
        return;
      }
      const wasBacking = backing;
      cancelHold();
      if (!wasBacking) move(1, false);
    },
    enterDown() {
      if (!items.length) return;
      cancelHold();
      enterHeld = true;
      clearTimers();
    },
    enterUp() {
      if (!enterHeld || !items.length) return;
      enterHeld = false;
      const a = acc();
      if (parked) {
        unpark();
        return;
      }
      if (i === -1 && !group) {
        if (a.auto && a.parking === "chosen") park();
        else schedule();
        return;
      }
      select();
      schedule();
    },
    cancelInput() {
      cancelHold();
      const wasHeld = enterHeld;
      enterHeld = false;
      brakeResume = false;
      if (wasHeld) schedule();
    },
  };
  function cancelHold() {
    clearTimeout(holdT);
    clearInterval(backT);
    holdT = backT = null;
    backing = false;
  }
})();

/* ======================= keys: act on release, sensitivity cooldown ======================= */
const keyState = {};
let lastAcceptedRelease = -Infinity;
const lastKeyRelease = {};
// The gameplay hold works even when the junction scanner is closed during a drive.
let pauseHoldTimer = null, pauseCueTimer = null, pauseHoldBadge = null;
function canHoldPause() {
  return typeof mode !== "undefined" && mode === "play" && !menuOpen() &&
    (car.moving || !$("#bar").classList.contains("hide"));
}
function clearPauseHold() {
  clearTimeout(pauseHoldTimer);
  clearTimeout(pauseCueTimer);
  pauseHoldTimer = pauseCueTimer = null;
  pauseHoldBadge?.remove();
  pauseHoldBadge = null;
}
function beginPauseHold(state) {
  const duration = HOLD_MS;
  pauseCueTimer = setTimeout(() => {
    if (keyState.enter !== state || !canHoldPause()) return;
    const badge = document.createElement("div");
    badge.setAttribute("role", "status");
    badge.textContent = acc().auto ? "Hold your switch to pause…" : "Hold the Select switch to pause…";
    const progress = document.createElement("progress");
    progress.max = duration;
    progress.value = Math.min(200, duration / 2);
    progress.style.cssText = "display:block;width:100%;height:12px;margin-top:8px;accent-color:#fff";
    badge.appendChild(progress);
    const started = state.t;
    function fill(now) {
      if (pauseHoldBadge !== badge) return;
      progress.value = Math.min(duration, now - started);
      if (progress.value < duration) requestAnimationFrame(fill);
    }
    requestAnimationFrame(fill);
    badge.style.cssText = "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:10000;background:#151026;color:#fff;border:3px solid #fff;border-radius:12px;padding:12px 18px;font:bold 20px sans-serif;pointer-events:none";
    pauseHoldBadge = badge;
    document.body.appendChild(badge);
    sfx("pause", 0.45);
  }, Math.min(200, duration / 2));
  pauseHoldTimer = setTimeout(() => {
    if (keyState.enter !== state || !canHoldPause()) return;
    resetKeys();
    showSelectionFeedback({ label: "Pause" });
    pauseMenu();
  }, duration);
}
function nativeInput(e, k) {
  return !!e.target?.closest?.('textarea, input, select, [contenteditable]') ||
    (!Scan.isActive() && !(k === "enter" && canHoldPause()));
}
function keyOf(e) {
  if (e.code === "Space" || e.key === " ") return "space";
  if (e.key === "Enter" || e.code === "Enter" || e.code === "NumpadEnter") return "enter";
  return null;
}
addEventListener("keydown", (e) => {
  const k = keyOf(e);
  if (globalThis.taxiKeyboardNavigation) {
    if (k && e.repeat && e.target?.closest?.("button")) e.preventDefault();
    return;
  }
  if (!k || nativeInput(e, k)) return;
  e.preventDefault();
  if (e.repeat || keyState[k]) return;
  const now = performance.now();
  if (!window.NarbeScanManager && (now - lastAcceptedRelease < acc().sens || now - (lastKeyRelease[k] ?? -Infinity) < acc().sens)) {
    keyState[k] = { rejected: true };
    return;
  }
  if (typeof autoT !== 'undefined') clearTimeout(autoT);
  keyState[k] = { t: now };
  if (k === "space") Scan.spaceDown();
  else {
    Scan.enterDown();
    if (canHoldPause()) beginPauseHold(keyState[k]);
  }
});
addEventListener("keyup", (e) => {
  if (globalThis.taxiKeyboardNavigation) return;
  const k = keyOf(e);
  if (!k) return;
  const s = keyState[k];
  delete keyState[k];
  if (k === "enter") clearPauseHold();
  if (nativeInput(e, k)) {
    if (s) Scan.cancelInput();
    return;
  }
  e.preventDefault();
  if (s && !window.NarbeScanManager) lastKeyRelease[k] = performance.now();
  if (!s || s.rejected) return;
  if (!window.NarbeScanManager) lastAcceptedRelease = performance.now();
  if (k === "space") Scan.spaceUp();
  else Scan.enterUp();
});
function resetKeys() {
  clearPauseHold();
  for (const k in keyState) delete keyState[k];
  Scan.cancelInput();
}
addEventListener("blur", resetKeys);
addEventListener("focusin", (e) => { if (e.target?.closest?.('textarea, input, select, [contenteditable]')) resetKeys(); });
addEventListener("narbe-input-cancelled", resetKeys);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) resetKeys();
});
function hints() {
  // Move the same status live region to the currently active panel.
  // The adjacent hint gives up its place while the scanner is parked.
  const hint = menuOpen() ? $("#menuHint") : $("#barHint");
  const status = $("#status");
  if (status.parentNode !== hint.parentNode) hint.before(status);
  if (globalThis.taxiKeyboardNavigation) {
    const h = "Tab / Shift+Tab to move. Enter or Space to choose.";
    $("#barHint").textContent = h;
    $("#menuHint").textContent = h;
    return;
  }
  const h = acc().auto
    ? "One switch: wait for the highlight and press your switch to choose."
    : "Next switch moves. Select switch chooses.";
  $("#barHint").textContent = h + (acc().auto ? " Hold your switch to pause." : " Hold the Select switch to pause.");
  $("#menuHint").textContent = h;
}
