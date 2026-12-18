(() => {
  const REPO_SLUG = "astetris/ensemble";
  const FALLBACK_VERSION = "2.2.0";
  const SAVE_KEY = "ansanko_ensemble_save_v2";
  const STEPS_PER_TICKET = 300;
  const MAX_TICKETS = 10;

  // =========================================================
  // ネイティブブリッジ
  // =========================================================
  const Bridge = {
    hasNative: () => typeof window.AndroidBridge !== "undefined",
    vibrateOneShot(ms, amp) {
      State.lastVibAmp = amp;
      if (this.hasNative()) window.AndroidBridge.vibrateOneShot(ms, amp);
      else if (navigator.vibrate) navigator.vibrate(ms);
    },
    vibratePattern(timings, amps) {
      State.lastVibAmp = Math.max(...amps);
      if (this.hasNative()) window.AndroidBridge.vibratePattern(timings.join(","), amps.join(","));
      else if (navigator.vibrate) navigator.vibrate(timings);
    },
    consumeChargeSec(sec) { if (this.hasNative()) window.AndroidBridge.consumeChargeSec(sec); },
    addDebugSteps(delta) { if (this.hasNative()) window.AndroidBridge.addDebugSteps(delta); },
    requestPermissions() { if (this.hasNative()) window.AndroidBridge.requestPermissionsAgain(); },
    openBrowser(url) {
      if (this.hasNative()) window.AndroidBridge.openUrlInBrowser(url);
      else window.open(url, "_blank");
    },
    checkUpdate(silent = false) {
      if (this.hasNative()) window.AndroidBridge.checkUpdate(REPO_SLUG, !!silent);
      else if (!silent) handleUpdateEvent({ type: "check_error", silent: false, message: "ブラウザ環境ではAPK更新は利用できません" });
    },
    downloadApk(url) {
      if (this.hasNative()) window.AndroidBridge.downloadAndInstallApk(url);
    }
  };

  // 正確な数値バージョン比較
  function isNewerVersion(latestTag, currentVer) {
    const parse = v => String(v || "0").replace(/^v/i, "").split(".").map(n => parseInt(n, 10) || 0);
    const a = parse(latestTag);
    const b = parse(currentVer);
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i++) {
      const x = a[i] || 0, y = b[i] || 0;
      if (x > y) return true;
      if (x < y) return false;
    }
    return false;
  }

  // =========================================================
  // マスター定義
  // =========================================================
  const DIFFICULTIES = {
    easy:   { name: "初参", cost: 0, wallDim: 0.38, guide: true,  rippleDur: 1.0,  enemySpd: 0.72, senseMul: 0.78, noHud: false, noWall: false },
    normal: { name: "本参", cost: 1, wallDim: 0.20, guide: false, rippleDur: 1.0,  enemySpd: 1.0,  senseMul: 1.0,  noHud: false, noWall: false },
    hard:   { name: "禁忌", cost: 2, wallDim: 0.12, guide: false, rippleDur: 0.65, enemySpd: 1.24, senseMul: 1.28, noHud: false, noWall: false },
    mumyo:  { name: "無明", cost: 2, wallDim: 0.0,  guide: false, rippleDur: 0.45, enemySpd: 1.38, senseMul: 1.35, noHud: true,  noWall: true  }
  };

  const CHARMS = [
    { id: "migawari", name: "身代わりの鈴", desc: "1回だけ怪異に捕まっても弾き飛ばして生還する。", unlockHint: "初期所持" },
    { id: "senri",    name: "千里の耳飾り", desc: "怪異の立体音響が聞こえる距離が1.5倍になる。", unlockHint: "いずれかの参道をクリア" },
    { id: "magatama", name: "蓄光の勾玉",   desc: "充電75-85%ボーナス強化＆御光の消費量が軽減。", unlockHint: "累計300歩を達成" },
    { id: "shijima",  name: "静寂の足袋",   desc: "自分の足音ノイズが半減し、怪異に気づかれにくい。", unlockHint: "禁忌または無明をクリア" }
  ];

  const STAMPS = [
    { id: "first_clear",  kanji: "参", title: "初参拝",         cond: "いずれかの参道をクリア", special: false },
    { id: "hard_clear",   kanji: "禁", title: "禁忌踏破",       cond: "難易度「禁忌」をクリア", special: false },
    { id: "mumyo_clear",  kanji: "無", title: "無明の聴者",     cond: "難易度「無明」をクリア", special: true  },
    { id: "ushimitsu",    kanji: "丑", title: "丑三つ時参り",   cond: "深夜0〜4時(異変時)にクリア", special: true },
    { id: "no_light",     kanji: "闇", title: "御光断ち",       cond: "御光を使わずにクリア", special: false },
    { id: "steps_1000",   kanji: "歩", title: "健脚参拝",       cond: "累計1,000歩に到達", special: false },
    { id: "endless_3",    kanji: "環", title: "無限参道・三層", cond: "無限参道で3層に到達", special: false },
    { id: "all_enemies",  kanji: "奏", title: "合奏の証",       cond: "第三参道「合奏堂」をクリア", special: false }
  ];

  const FIXED_STAGES = [
    {
      name: "第一参道：霧の鳥居",
      map: [
        "111111111111",
        "190001000021",
        "101101011101",
        "100000000101",
        "111011110101",
        "120010000001",
        "101110111101",
        "100000030041",
        "111111111111"
      ],
      enemies: [
        { type: "suzunari", x: 6.5, y: 3.5 },
        { type: "haizuri",  x: 9.5, y: 5.5 }
      ]
    },
    {
      name: "第二参道：裏の回廊",
      map: [
        "1111111111111",
        "1900100030001",
        "1110101111101",
        "1000000000101",
        "1011110110101",
        "1200010010001",
        "1111011011101",
        "1300000000041",
        "1111111111111"
      ],
      enemies: [
        { type: "suzunari",  x: 5.5, y: 3.5 },
        { type: "ikitsugi",  x: 7.5, y: 7.5 },
        { type: "tsuzumi",   x: 10.5, y: 5.5 }
      ]
    },
    {
      name: "第三参道：合奏堂",
      map: [
        "11111111111111",
        "19000010000021",
        "10111010111101",
        "10130000000101",
        "10101111110101",
        "10000000000001",
        "10111011101101",
        "12001003001041",
        "11111111111111"
      ],
      enemies: [
        { type: "suzunari",  x: 6.5, y: 5.5 },
        { type: "haizuri",   x: 9.5, y: 3.5 },
        { type: "ikitsugi",  x: 4.5, y: 7.5 },
        { type: "tsuzumi",   x: 11.5, y: 5.5 },
        { type: "warabeuta", x: 7.5, y: 3.5 },
        { type: "kagami",    x: 10.5, y: 6.5 }
      ]
    }
  ];

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function loadSave() {
    const def = {
      tickets: 3, freePlayDate: "", stepMilestone: 0,
      unlockedCharms: ["migawari"], equippedCharms: ["migawari"],
      stamps: [], bestEndless: 0,
      settings: { lightSensor: true, micSensor: true, volumeHorror: true, autoCheckUpdate: true }
    };
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
      if (!raw) return def;
      return { ...def, ...raw, settings: { ...def.settings, ...(raw.settings || {}) } };
    } catch (_) { return def; }
  }
  let Save = loadSave();
  function persistSave() { localStorage.setItem(SAVE_KEY, JSON.stringify(Save)); }

  const State = {
    running: false,
    diffKey: "normal",
    mode: "stage0",
    endlessFloor: 1,
    map: [], mapW: 0, mapH: 0,
    player: { x: 1.5, y: 1.5, angle: 0, moveDistAcc: 0, noise: 0 },
    stepsRemaining: 120,
    lightEnergy: 100,
    usedLightInRun: false,
    migawariLeft: 0,
    flashAlpha: 0,
    seals: [],
    exit: { x: 10.5, y: 7.5, open: false },
    enemies: [],
    ripples: [],
    posture: "normal",
    leanX: 0,
    micClapCooldown: 0,
    volumeZeroTimer: 0,
    native: {
      ax: 0, ay: 9.8, az: 0, displayRotation: 0,
      lux: 45, micLevel: 0, micPeak: 0, hasMicPerm: false,
      mediaVol: 0.7, totalSteps: 0, todaySteps: 0, battery: 80, charging: false,
      chargeSec: 60, version: FALLBACK_VERSION
    },
    admin: {
      unlocked: false, radar: false, godMode: false, freeTickets: false,
      spoof: false, spoofPosture: "normal", spoofBattery: 80, spoofCharging: false,
      spoofLux: 20, spoofMic: 0, spoofVol: 0.7, forceUshimitsu: false
    },
    heartTimer: 0,
    lastVibAmp: 0,
    dangerLevel: 0,
    bannerTimer: 0,
    latestRelease: null,
    dismissedUpdateTag: ""
  };

  function isUshimitsuNow() {
    if (State.admin.forceUshimitsu) return true;
    const h = new Date().getHours();
    return h >= 0 && h < 4;
  }
  function hasCharm(id) { return Save.equippedCharms.includes(id); }
  function grantStamp(id) {
    if (!Save.stamps.includes(id)) {
      Save.stamps.push(id);
      persistSave();
      const info = STAMPS.find(s => s.id === id);
      if (info) showBanner(`御朱印「${info.title}」を授かった！`, 3.2);
    }
  }
  function unlockCharm(id) {
    if (!Save.unlockedCharms.includes(id)) { Save.unlockedCharms.push(id); persistSave(); }
  }

  function generateEndlessStage(floor) {
    const size = Math.min(15, 9 + Math.floor((floor - 1) / 2) * 2);
    const grid = Array.from({ length: size }, () => Array(size).fill("1"));
    function carve(cx, cy) {
      grid[cy][cx] = "0";
      const dirs = [[2,0],[-2,0],[0,2],[0,-2]].sort(() => Math.random() - 0.5);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (nx > 0 && nx < size - 1 && ny > 0 && ny < size - 1 && grid[ny][nx] === "1") {
          grid[cy + dy / 2][cx + dx / 2] = "0";
          carve(nx, ny);
        }
      }
    }
    carve(1, 1);
    for (let i = 0; i < Math.floor(size / 2); i++) {
      grid[2 + Math.floor(Math.random() * (size - 4))][2 + Math.floor(Math.random() * (size - 4))] = "0";
    }
    grid[1][1] = "9";
    grid[size - 2][size - 2] = "4";

    const empties = [];
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        if (grid[y][x] === "0" && (x + y > 4)) empties.push([x, y]);
      }
    }
    empties.sort(() => Math.random() - 0.5);

    const sealCount = Math.min(4, 2 + Math.floor(floor / 2));
    for (let i = 0; i < sealCount && empties.length; i++) {
      const [sx, sy] = empties.pop();
      grid[sy][sx] = (i === sealCount - 1) ? "3" : "2";
    }

    const pool = ["suzunari", "haizuri", "ikitsugi", "tsuzumi", "warabeuta", "kagami"];
    const enemies = [];
    for (let i = 0; i < Math.min(6, 2 + floor) && empties.length; i++) {
      const [ex, ey] = empties.pop();
      enemies.push({ type: pool[(floor + i) % pool.length], x: ex + 0.5, y: ey + 0.5 });
    }
    return { name: `無限参道・第${floor}層`, map: grid.map(r => r.join("")), enemies };
  }

  // =========================================================
  // ネイティブセンサー＆アップデート受信
  // =========================================================
  window.onNativeSensorUpdate = (data) => {
    State.native = data;
    if (data.totalSteps >= 300) unlockCharm("magatama");
    if (data.totalSteps >= 1000) grantStamp("steps_1000");

    const earnedTotal = Math.floor(data.totalSteps / STEPS_PER_TICKET);
    if (earnedTotal > Save.stepMilestone) {
      Save.tickets = Math.min(MAX_TICKETS, Save.tickets + (earnedTotal - Save.stepMilestone));
      Save.stepMilestone = earnedTotal;
      persistSave();
    }
    if (!State.admin.spoof) {
      const fromCharge = Math.min(100, Math.floor((data.chargeSec / 60) * 100));
      if (fromCharge > State.lightEnergy) State.lightEnergy = fromCharge;
    }
    refreshTitleTicketUI();
  };

  function syncUpdateProgressUI(percent, message, isError = false, isDone = false) {
    const col = isError ? "#ff8a93" : (isDone ? "#8dffcf" : "#dce6f2");
    const html = `<span style="color:${col}">${message}</span>`;
    document.getElementById("updStatus").innerHTML = html;
    document.getElementById("popUpdStatus").innerHTML = html;

    const showBar = !isError && percent >= 0;
    document.getElementById("updProgWrap").style.display = showBar ? "block" : "none";
    document.getElementById("popProgWrap").style.display = showBar ? "block" : "none";
    if (showBar) {
      document.getElementById("updProgFill").style.width = `${percent}%`;
      document.getElementById("popProgFill").style.width = `${percent}%`;
    }
  }

  function handleUpdateEvent(ev) {
    const dlBtn = document.getElementById("updDownloadBtn");
    const brBtn = document.getElementById("updBrowserBtn");
    const badge = document.getElementById("updateNewBadge");

    if (ev.type === "check_result") {
      State.latestRelease = ev;
      const cur = ev.currentVersion || FALLBACK_VERSION;
      const hasNew = isNewerVersion(ev.latestTag, cur) && !!ev.apkUrl;

      if (hasNew) {
        badge.style.display = "inline-block";
        dlBtn.style.display = "inline-block";
        dlBtn.dataset.url = ev.apkUrl;
        brBtn.style.display = "inline-block";
        brBtn.dataset.url = ev.releaseUrl;

        document.getElementById("updStatus").innerHTML =
          `<strong style="color:#8dffcf">最新版 ${ev.latestTag} が公開されています！</strong>（現在: v${cur}）`;

        // ポップアップ内容をセットして表示（起動時チェック時、または未非表示時）
        document.getElementById("popVerLine").textContent = `v${cur}  →  ${ev.latestTag}`;
        document.getElementById("popNotes").textContent = (ev.notes || "最新の改善と修正が含まれています。").trim();
        document.getElementById("popNowBtn").dataset.url = ev.apkUrl;
        document.getElementById("popBrowserBtn").dataset.url = ev.releaseUrl;
        document.getElementById("popUpdStatus").textContent = "ボタン1つでアプリ内からそのまま更新できます。";
        document.getElementById("popProgWrap").style.display = "none";

        if (ev.silent && !State.running && State.dismissedUpdateTag !== ev.latestTag) {
          document.getElementById("updatePopupModal").style.display = "flex";
        }
      } else {
        badge.style.display = "none";
        dlBtn.style.display = "none";
        brBtn.style.display = ev.releaseUrl ? "inline-block" : "none";
        if (ev.releaseUrl) brBtn.dataset.url = ev.releaseUrl;
        if (!ev.silent) {
          document.getElementById("updStatus").textContent = `最新バージョン (v${cur}) です。更新はありません。`;
        }
      }
    } else if (ev.type === "check_error") {
      if (!ev.silent) syncUpdateProgressUI(-1, ev.message, true, false);
    } else if (ev.type === "dl_error" || ev.type === "need_install_perm") {
      syncUpdateProgressUI(-1, ev.message, true, false);
    } else if (ev.type === "dl_progress") {
      syncUpdateProgressUI(ev.percent, ev.message, false, false);
    } else if (ev.type === "dl_complete") {
      syncUpdateProgressUI(100, ev.message, false, true);
    }
  }
  window.onNativeUpdateEvent = handleUpdateEvent;

  // =========================================================
  // ステージ読み込み
  // =========================================================
  function loadCurrentStage() {
    let def;
    if (State.mode === "endless") {
      def = generateEndlessStage(State.endlessFloor);
      if (State.endlessFloor > Save.bestEndless) { Save.bestEndless = State.endlessFloor; persistSave(); }
      if (State.endlessFloor >= 3) grantStamp("endless_3");
    } else {
      def = FIXED_STAGES[Number(State.mode.replace("stage", "")) || 0];
    }

    State.map = def.map;
    State.mapH = def.map.length;
    State.mapW = def.map[0].length;
    State.seals = [];
    State.ripples = [];
    State.exit.open = false;
    State.usedLightInRun = false;
    State.migawariLeft = hasCharm("migawari") ? 1 : 0;
    State.volumeZeroTimer = 0;

    const stepBonus = Math.min(40, Math.floor(State.native.todaySteps / 50));
    State.lightEnergy = Math.min(100, Math.max(State.lightEnergy, 40 + stepBonus));
    State.stepsRemaining = 120 + Math.min(200, Math.floor(State.native.todaySteps / 20));

    for (let y = 0; y < State.mapH; y++) {
      for (let x = 0; x < State.mapW; x++) {
        const c = State.map[y][x];
        if (c === "9") { State.player.x = x + 0.5; State.player.y = y + 0.5; State.player.angle = 0; }
        else if (c === "2" || c === "3") State.seals.push({ x: x + 0.5, y: y + 0.5, hidden: c === "3", sealed: false });
        else if (c === "4") { State.exit.x = x + 0.5; State.exit.y = y + 0.5; }
      }
    }

    const diff = DIFFICULTIES[State.diffKey];
    const baseEnemies = def.enemies.map(e => ({
      type: e.type, x: e.x, y: e.y, homeX: e.x, homeY: e.y,
      stunTimer: 0, soundTimer: 0.6 + Math.random() * 1.4,
      silentDashTimer: 0, targetX: e.x, targetY: e.y, alert: 0
    }));
    if ((State.diffKey === "hard" || State.diffKey === "mumyo" || isUshimitsuNow()) && State.mode !== "endless") {
      baseEnemies.push({
        type: isUshimitsuNow() ? "warabeuta" : "tsuzumi",
        x: State.exit.x - 1.0, y: State.exit.y - 1.0,
        homeX: State.exit.x - 1.0, homeY: State.exit.y - 1.0,
        stunTimer: 0, soundTimer: 1.5, silentDashTimer: 0,
        targetX: State.exit.x, targetY: State.exit.y, alert: 0
      });
    }
    State.enemies = baseEnemies;

    document.getElementById("statBox").style.opacity = diff.noHud ? "0.18" : "1";
    const ushiTxt = isUshimitsuNow() ? "【丑三つ時異変】" : "";
    showBanner(`${ushiTxt}${def.name}（${diff.name}）へ参拝…`, 3.0);
  }

  function isWall(x, y) {
    const gx = Math.floor(x), gy = Math.floor(y);
    if (gy < 0 || gy >= State.mapH || gx < 0 || gx >= State.mapW) return true;
    return State.map[gy][gx] === "1";
  }

  function showBanner(msg, sec = 2.6) {
    const el = document.getElementById("statusBanner");
    el.textContent = msg;
    el.style.opacity = "1";
    State.bannerTimer = sec;
  }

  function triggerClap(fromMic = false) {
    if (!State.running || State.posture === "facedown") return;
    AudioEngine.playClap();
    Bridge.vibrateOneShot(45, 130);
    const diff = DIFFICULTIES[State.diffKey];
    State.ripples.push({ x: State.player.x, y: State.player.y, r: 0.2, maxR: 6.5 * diff.rippleDur, alpha: 1.0 });
    State.player.noise = Math.max(State.player.noise, 5.8);
    showBanner(fromMic ? "【マイク反応】現実の音が闇に反響した…" : "柏手が闇に反響した…", 1.8);
  }

  function triggerLight() {
    if (!State.running || State.posture === "facedown") return;
    const cost = hasCharm("magatama") ? 25 : 35;
    if (State.lightEnergy < cost) {
      showBanner(`御光が足りない（必要:${cost}% / 充電で蓄積）`, 2.0);
      return;
    }
    State.lightEnergy = Math.max(0, State.lightEnergy - cost);
    State.usedLightInRun = true;
    Bridge.consumeChargeSec(18);
    State.flashAlpha = 1.0;
    AudioEngine.playFlash();
    Bridge.vibratePattern([0, 70, 40, 120], [0, 220, 0, 180]);
    let stunned = 0;
    State.enemies.forEach(en => {
      if (Math.hypot(en.x - State.player.x, en.y - State.player.y) < 6.2) {
        en.stunTimer = 6.5; en.alert = 0; stunned++;
      }
    });
    showBanner(stunned > 0 ? `御光が怪異(${stunned}体)を退散させた！` : "御光が闇を照らした", 2.2);
  }

  function triggerSeal() {
    if (!State.running) return;
    for (const s of State.seals) {
      if (s.sealed) continue;
      if (s.hidden && State.posture !== "upsidedown" && !State.admin.radar) continue;
      if (Math.hypot(s.x - State.player.x, s.y - State.player.y) < 1.4) {
        s.sealed = true;
        AudioEngine.playSealBell();
        Bridge.vibratePattern([0, 60, 80, 140, 100, 80], [0, 180, 0, 110, 0, 50]);
        const left = State.seals.filter(x => !x.sealed).length;
        if (left === 0) {
          State.exit.open = true;
          showBanner("全ての古鈴を鎮めた！出口の鳥居が開いた…", 3.4);
        } else {
          showBanner(`古鈴を鎮めた（残り ${left} つ）`, 2.2);
        }
        return;
      }
    }
  }

  // =========================================================
  // マルチタッチ完全対応（Pointer Events）
  // =========================================================
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  let stick = { active: false, pointerId: null, sx: 0, sy: 0, dx: 0, dy: 0 };
  let lookDrag = { active: false, pointerId: null, lastX: 0 };
  const turnLeftIds = new Set();
  const turnRightIds = new Set();

  function clearAllPointers() {
    stick.active = false; stick.pointerId = null; stick.dx = 0; stick.dy = 0;
    lookDrag.active = false; lookDrag.pointerId = null;
    turnLeftIds.clear();
    turnRightIds.clear();
    document.querySelectorAll(".pressed").forEach(el => el.classList.remove("pressed"));
  }

  function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 120));
  resize();

  canvas.addEventListener("pointerdown", (e) => {
    if (!State.running || State.posture === "facedown") return;
    e.preventDefault();
    const isLandscape = canvas.width > canvas.height;
    const isRightZone = e.clientX >= canvas.width * 0.5;

    if (!stick.active && (!isLandscape || !isRightZone)) {
      stick = { active: true, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    } else if (!lookDrag.active) {
      lookDrag = { active: true, pointerId: e.pointerId, lastX: e.clientX };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!State.running) return;
    if (stick.active && e.pointerId === stick.pointerId) {
      const rx = e.clientX - stick.sx, ry = e.clientY - stick.sy;
      const len = Math.hypot(rx, ry);
      stick.dx = len > 6 ? rx / Math.max(len, 60) : 0;
      stick.dy = len > 6 ? ry / Math.max(len, 60) : 0;
    } else if (lookDrag.active && e.pointerId === lookDrag.pointerId) {
      const dx = e.clientX - lookDrag.lastX;
      lookDrag.lastX = e.clientX;
      State.player.angle += dx * 0.0095;
    }
  });

  function releaseCanvasPointer(e) {
    if (stick.active && e.pointerId === stick.pointerId) {
      stick.active = false; stick.pointerId = null; stick.dx = 0; stick.dy = 0;
    }
    if (lookDrag.active && e.pointerId === lookDrag.pointerId) {
      lookDrag.active = false; lookDrag.pointerId = null;
    }
  }
  canvas.addEventListener("pointerup", releaseCanvasPointer);
  canvas.addEventListener("pointercancel", releaseCanvasPointer);
  canvas.addEventListener("lostpointercapture", releaseCanvasPointer);

  function bindMultiTouchHold(id, idSet) {
    const el = document.getElementById(id);
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation();
      idSet.add(e.pointerId);
      el.classList.add("pressed");
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    });
    const rel = (e) => {
      idSet.delete(e.pointerId);
      if (idSet.size === 0) el.classList.remove("pressed");
    };
    el.addEventListener("pointerup", rel);
    el.addEventListener("pointercancel", rel);
    el.addEventListener("lostpointercapture", rel);
  }
  bindMultiTouchHold("turnLeftBtn", turnLeftIds);
  bindMultiTouchHold("turnRightBtn", turnRightIds);

  function bindMultiTouchTap(id, handler) {
    const el = document.getElementById(id);
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation();
      el.classList.add("pressed");
      handler();
      setTimeout(() => el.classList.remove("pressed"), 110);
    });
  }
  bindMultiTouchTap("clapBtn", () => triggerClap(false));
  bindMultiTouchTap("lightBtn", triggerLight);
  bindMultiTouchTap("sealBtn", triggerSeal);

  const keys = {};
  window.addEventListener("keydown", e => keys[e.key.toLowerCase()] = true);
  window.addEventListener("keyup", e => keys[e.key.toLowerCase()] = false);

  // =========================================================
  // メイン更新ループ
  // =========================================================
  let lastTime = performance.now();
  function update(dt) {
    if (!State.running) return;
    const diff = DIFFICULTIES[State.diffKey];

    const isCharging = State.admin.spoof ? State.admin.spoofCharging : State.native.charging;
    const battery = State.admin.spoof ? State.admin.spoofBattery : State.native.battery;
    const lux = State.admin.spoof ? State.admin.spoofLux : State.native.lux;
    const micLevel = State.admin.spoof ? State.admin.spoofMic : State.native.micLevel;
    const micPeak = State.admin.spoof ? State.admin.spoofMic : State.native.micPeak;
    const mediaVol = State.admin.spoof ? State.admin.spoofVol : State.native.mediaVol;
    const rot = State.native.displayRotation || 0;

    if (State.admin.spoof) {
      State.posture = State.admin.spoofPosture;
      State.leanX = 0;
    } else {
      const { ax, ay, az } = State.native;
      if (az < -7.2) State.posture = "facedown";
      else if (ay < -6.2 || rot === 180) State.posture = "upsidedown";
      else State.posture = "normal";

      let rawLean = ax;
      if (rot === 90) rawLean = -ay;
      else if (rot === 270) rawLean = ay;
      else if (rot === 180) rawLean = -ax;
      State.leanX = Math.max(-1, Math.min(1, rawLean / 6.0));
    }

    let lightDetectBonus = 0;
    if (Save.settings.lightSensor) {
      if (lux < 15) State.lightEnergy = Math.min(100, State.lightEnergy + 1.4 * dt);
      else if (lux > 220) lightDetectBonus = 1.6;
    }

    if (isCharging) {
      const sweet = (battery >= 75 && battery <= 85);
      const rate = sweet ? (hasCharm("magatama") ? 6.5 : 4.8) : 3.0;
      State.lightEnergy = Math.min(100, State.lightEnergy + rate * dt);
    }

    State.micClapCooldown = Math.max(0, State.micClapCooldown - dt);
    let micNoiseAlert = false;
    if (Save.settings.micSensor) {
      if (State.posture === "facedown" && micLevel > 0.28) {
        micNoiseAlert = true;
        State.player.noise = Math.max(State.player.noise, 5.5);
      } else if (State.posture !== "facedown" && micPeak > 0.72 && State.micClapCooldown <= 0) {
        State.micClapCooldown = 2.0;
        triggerClap(true);
      }
    }

    const volOverlay = document.getElementById("volumeHorror");
    if (Save.settings.volumeHorror && mediaVol <= 0.05 && !State.admin.godMode) {
      State.volumeZeroTimer += dt;
      volOverlay.style.display = "flex";
    } else {
      State.volumeZeroTimer = 0;
      volOverlay.style.display = "none";
    }

    document.getElementById("hideOverlay").style.display = State.posture === "facedown" ? "flex" : "none";

    let turnInput = (turnRightIds.size > 0 ? 1 : 0) - (turnLeftIds.size > 0 ? 1 : 0);
    if (keys["q"] || keys["arrowleft"]) turnInput -= 1;
    if (keys["e"] || keys["arrowright"]) turnInput += 1;
    State.player.angle += turnInput * 2.15 * dt;

    let fwd = -stick.dy, strafe = stick.dx;
    if (keys["w"] || keys["arrowup"]) fwd += 1;
    if (keys["s"] || keys["arrowdown"]) fwd -= 1;
    if (keys["a"]) strafe -= 1;
    if (keys["d"]) strafe += 1;

    State.player.noise = Math.max(0, State.player.noise - 2.4 * dt);

    let playerMovedX = 0, playerMovedY = 0;
    if (State.posture !== "facedown" && (Math.abs(fwd) > 0.05 || Math.abs(strafe) > 0.05)) {
      const exhausted = State.stepsRemaining <= 0;
      const speed = exhausted ? 1.25 : 2.2;
      const cos = Math.cos(State.player.angle), sin = Math.sin(State.player.angle);
      const vx = (cos * fwd - sin * strafe) * speed * dt;
      const vy = (sin * fwd + cos * strafe) * speed * dt;
      const pad = 0.24;

      const ox = State.player.x, oy = State.player.y;
      if (!isWall(State.player.x + vx + Math.sign(vx) * pad, State.player.y)) State.player.x += vx;
      if (!isWall(State.player.x, State.player.y + vy + Math.sign(vy) * pad)) State.player.y += vy;
      playerMovedX = State.player.x - ox;
      playerMovedY = State.player.y - oy;

      State.player.moveDistAcc += Math.hypot(playerMovedX, playerMovedY);
      if (State.player.moveDistAcc >= 0.72) {
        State.player.moveDistAcc = 0;
        if (State.stepsRemaining > 0) State.stepsRemaining--;
        AudioEngine.playFootstep(exhausted);
        const stepNoise = (exhausted ? 4.8 : 2.0) * (hasCharm("shijima") ? 0.5 : 1.0);
        State.player.noise = Math.max(State.player.noise, stepNoise);
      }
    }

    AudioEngine.updateListener(State.player.x, State.player.y, State.player.angle - State.leanX * 0.35);

    State.flashAlpha = Math.max(0, State.flashAlpha - 1.6 * dt);
    State.ripples.forEach(r => { r.r += 4.3 * dt; r.alpha = Math.max(0, 1 - r.r / r.maxR); });
    State.ripples = State.ripples.filter(r => r.alpha > 0.01);

    let minEnemyDist = 99;
    let tsuzumiJamming = false;
    const emBonus = isCharging ? 2.6 : 0;
    const audioMaxD = hasCharm("senri") ? 22 : 14;

    for (const en of State.enemies) {
      const dx = State.player.x - en.x, dy = State.player.y - en.y;
      const dist = Math.hypot(dx, dy);
      if (dist < minEnemyDist) minEnemyDist = dist;

      if (en.stunTimer > 0) { en.stunTimer -= dt; continue; }

      const hidden = State.posture === "facedown" && !micNoiseAlert;
      const volPanic = State.volumeZeroTimer > 1.5;

      let lookingAtWarabe = false;
      if (en.type === "warabeuta" && dist < 4.5 && !hidden) {
        const angToEn = Math.atan2(en.y - State.player.y, en.x - State.player.x);
        const diffAng = Math.abs(Math.atan2(Math.sin(angToEn - State.player.angle), Math.cos(angToEn - State.player.angle)));
        if (diffAng < 0.55) lookingAtWarabe = true;
      }

      const baseSense = (en.type === "haizuri" ? 3.3 : 2.8) * diff.senseMul;
      const senseRadius = baseSense + State.player.noise * 0.65 + emBonus + lightDetectBonus + (volPanic ? 8.0 : 0);
      const canDetect = !State.admin.godMode && (
        volPanic || lookingAtWarabe ||
        (!hidden && dist < senseRadius) ||
        (micNoiseAlert && dist < 6.0)
      );

      if (canDetect) {
        en.alert = Math.min(1, en.alert + dt * 0.85);
        en.targetX = State.player.x; en.targetY = State.player.y;
      } else {
        en.alert = Math.max(0, en.alert - dt * 0.4);
      }

      if (en.type === "tsuzumi" && dist < 5.5) tsuzumiJamming = true;

      en.soundTimer -= dt;
      if (en.soundTimer <= 0) {
        if (en.type === "suzunari") { AudioEngine.playSuzunari(en.x, en.y, audioMaxD); en.soundTimer = en.alert > 0.3 ? 1.55 : 2.5; en.silentDashTimer = 0.8; }
        else if (en.type === "haizuri") { AudioEngine.playHaizuri(en.x, en.y, audioMaxD); en.soundTimer = 1.2; }
        else if (en.type === "ikitsugi") { AudioEngine.playIkitsugi(en.x, en.y, audioMaxD); en.soundTimer = 1.85; }
        else if (en.type === "tsuzumi") { AudioEngine.playTsuzumi(en.x, en.y, audioMaxD); en.soundTimer = 1.4; }
        else if (en.type === "warabeuta") { AudioEngine.playWarabeuta(en.x, en.y, audioMaxD); en.soundTimer = 2.4; }
        else if (en.type === "kagami") { AudioEngine.playKagami(en.x, en.y, audioMaxD); en.soundTimer = 2.1; }
      }

      if (en.type === "kagami" && !volPanic) {
        const kx = -playerMovedX * 1.15, ky = -playerMovedY * 1.15;
        if (!isWall(en.x + kx, en.y)) en.x += kx;
        if (!isWall(en.x, en.y + ky)) en.y += ky;
      } else {
        let spd = 0.65;
        if (en.type === "suzunari") { en.silentDashTimer = Math.max(0, en.silentDashTimer - dt); spd = (en.alert > 0.2 && en.silentDashTimer <= 0.15) ? 1.9 : 0.45; }
        else if (en.type === "haizuri") spd = en.alert > 0.2 ? 1.38 : 0.6;
        else if (en.type === "ikitsugi") spd = hidden ? 0.32 : (en.alert > 0.2 ? 1.48 : 0.7);
        else if (en.type === "tsuzumi") spd = en.alert > 0.2 ? 1.15 : 0.75;
        else if (en.type === "warabeuta") spd = lookingAtWarabe ? 2.15 : (en.alert > 0.2 ? 0.9 : 0.55);
        spd *= diff.enemySpd * (volPanic ? 1.55 : 1.0);

        const tx = en.alert > 0.15 ? en.targetX : en.homeX + Math.sin(performance.now() * 0.0007 + en.homeY) * 1.5;
        const ty = en.alert > 0.15 ? en.targetY : en.homeY + Math.cos(performance.now() * 0.0006 + en.homeX) * 1.5;
        const tdx = tx - en.x, tdy = ty - en.y, td = Math.hypot(tdx, tdy);
        if (td > 0.1) {
          const sx = (tdx / td) * spd * dt, sy = (tdy / td) * spd * dt;
          if (!isWall(en.x + sx, en.y)) en.x += sx;
          if (!isWall(en.x, en.y + sy)) en.y += sy;
        }
      }

      if (dist < 0.58 && !State.admin.godMode) {
        if (hidden && en.type === "ikitsugi") continue;
        if (State.migawariLeft > 0) {
          State.migawariLeft--;
          en.stunTimer = 5.5;
          en.x = en.homeX; en.y = en.homeY;
          AudioEngine.playSealBell();
          Bridge.vibratePattern([0, 120, 40, 120], [0, 255, 0, 180]);
          showBanner("身代わりの鈴が砕け、怪異を弾き飛ばした！", 3.0);
        } else {
          triggerGameOver(en.type);
          return;
        }
      }
    }

    let effDanger = Math.max(0, Math.min(1, 1 - (minEnemyDist - 0.8) / 5.5));
    if (tsuzumiJamming) effDanger = Math.max(effDanger, 0.72);
    State.dangerLevel = effDanger;

    if (effDanger > 0.08) {
      State.heartTimer -= dt;
      if (State.heartTimer <= 0) {
        const jitter = tsuzumiJamming ? (Math.random() * 0.25) : 0;
        State.heartTimer = Math.max(0.28, 1.22 - effDanger * 0.86 + jitter);
        const amp = Math.floor(45 + effDanger * 205);
        Bridge.vibratePattern([0, 45, 70, 35], [0, amp, 0, Math.floor(amp * 0.65)]);
      }
    }

    let nearSeal = false;
    for (const s of State.seals) {
      if (s.sealed) continue;
      if (s.hidden && State.posture !== "upsidedown" && !State.admin.radar) continue;
      if (Math.hypot(s.x - State.player.x, s.y - State.player.y) < 1.4) { nearSeal = true; break; }
    }
    document.getElementById("sealBtn").style.display = nearSeal ? "block" : "none";

    if (State.exit.open && Math.hypot(State.exit.x - State.player.x, State.exit.y - State.player.y) < 0.9) {
      if (State.mode === "endless") {
        State.endlessFloor++;
        AudioEngine.playSealBell();
        loadCurrentStage();
      } else {
        triggerClear();
      }
      return;
    }

    if (State.bannerTimer > 0) {
      State.bannerTimer -= dt;
      if (State.bannerTimer <= 0) document.getElementById("statusBanner").style.opacity = "0";
    }
    updateHud(isCharging, lux, mediaVol);
  }

  function updateHud(isCharging, lux, mediaVol) {
    const stepEl = document.getElementById("hudSteps");
    stepEl.textContent = State.stepsRemaining + (State.stepsRemaining <= 0 ? " (疲労)" : "");
    stepEl.className = State.stepsRemaining <= 0 ? "stat-warn" : "";

    document.getElementById("hudLight").textContent =
      Math.floor(State.lightEnergy) + "%" + (isCharging ? " ⚡" : "") + (Save.settings.lightSensor && lux < 15 ? " ☾" : "");

    const done = State.seals.filter(s => s.sealed).length;
    document.getElementById("hudSeals").textContent = State.exit.open ? "出口へ" : `${done}/${State.seals.length}`;

    const pText = State.posture === "upsidedown" ? "裏参道" : (State.posture === "facedown" ? "息潜め" : "通常");
    document.getElementById("hudPosture").textContent = `姿勢:${pText}` + (State.migawariLeft > 0 ? " [鈴]" : "");

    if (State.admin.unlocked && document.getElementById("adminPage").style.display === "flex") {
      document.getElementById("admLog").textContent =
        `Ver: ${State.native.version} | Rot: ${State.native.displayRotation}° | Ushimitsu: ${isUshimitsuNow()}\n` +
        `Accel: X=${State.native.ax.toFixed(1)} Y=${State.native.ay.toFixed(1)} Z=${State.native.az.toFixed(1)} | Lean:${State.leanX.toFixed(2)}\n` +
        `Lux: ${State.native.lux.toFixed(1)} | Mic: ${State.native.micLevel.toFixed(2)} (Perm:${State.native.hasMicPerm})\n` +
        `MediaVol: ${(mediaVol * 100).toFixed(0)}% | Bat: ${State.native.battery}% (Chg:${State.native.charging})\n` +
        `Steps Total:${State.native.totalSteps} Today:${State.native.todaySteps} | Tickets:${Save.tickets}\n` +
        `Pos: (${State.player.x.toFixed(2)}, ${State.player.y.toFixed(2)}) Danger:${(State.dangerLevel*100).toFixed(0)}% Vib:${State.lastVibAmp}`;
    }
  }

  function render() {
    const w = canvas.width, h = canvas.height;
    const isUra = State.posture === "upsidedown";
    const diff = DIFFICULTIES[State.diffKey];
    const rot = State.native.displayRotation || 0;

    ctx.fillStyle = isUra ? "#190409" : (isUshimitsuNow() ? "#090407" : "#050507");
    ctx.fillRect(0, 0, w, h);
    if (!State.running) return;

    const tile = Math.min(w, h) / (w > h ? 6.4 : 7.5);
    const cx = w / 2, cy = h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    if (isUra && rot === 0) ctx.rotate(Math.PI);
    ctx.rotate(-State.player.angle - Math.PI / 2);

    const showAll = State.admin.radar || State.flashAlpha > 0.05;
    for (let y = 0; y < State.mapH; y++) {
      for (let x = 0; x < State.mapW; x++) {
        if (State.map[y][x] !== "1") continue;
        if (diff.noWall && !State.admin.radar && State.flashAlpha <= 0.05) continue;

        const rx = (x - State.player.x) * tile, ry = (y - State.player.y) * tile;
        const dist = Math.hypot(x + 0.5 - State.player.x, y + 0.5 - State.player.y);

        let echoVis = 0;
        for (const rip of State.ripples) {
          const dRip = Math.abs(Math.hypot(x + 0.5 - rip.x, y + 0.5 - rip.y) - rip.r);
          if (dRip < 0.75) echoVis = Math.max(echoVis, (1 - dRip / 0.75) * rip.alpha);
        }
        const dimTorch = Math.max(0, 1 - dist / 2.0) * diff.wallDim;
        const vis = showAll ? Math.max(0.42, State.flashAlpha) : Math.max(echoVis, dimTorch);

        if (vis > 0.02) {
          ctx.fillStyle = isUra ? `rgba(205,45,65,${vis * 0.65})` : `rgba(215,205,190,${vis * 0.55})`;
          ctx.fillRect(rx, ry, tile - 1, tile - 1);
        }
      }
    }

    for (const s of State.seals) {
      if (s.sealed) continue;
      if (s.hidden && !isUra && !State.admin.radar) continue;
      const sx = (s.x - State.player.x) * tile, sy = (s.y - State.player.y) * tile;
      const d = Math.hypot(s.x - State.player.x, s.y - State.player.y);
      const vis = State.admin.radar ? 1 : (s.hidden && isUra ? Math.max(0.28, 1 - d / 6) : Math.max(0, 1 - d / 3.4));
      if (vis > 0.05) {
        ctx.beginPath(); ctx.arc(sx, sy, tile * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = s.hidden ? `rgba(255,70,95,${vis})` : `rgba(218,185,110,${vis})`;
        ctx.fill();
      }
    }

    if (State.exit.open || State.admin.radar) {
      const ex = (State.exit.x - State.player.x) * tile, ey = (State.exit.y - State.player.y) * tile;
      ctx.strokeStyle = State.exit.open ? "rgba(120,255,200,0.85)" : "rgba(120,120,120,0.35)";
      ctx.lineWidth = 3;
      ctx.strokeRect(ex - tile * 0.3, ey - tile * 0.3, tile * 0.6, tile * 0.6);
    }

    for (const rip of State.ripples) {
      ctx.beginPath();
      ctx.arc((rip.x - State.player.x) * tile, (rip.y - State.player.y) * tile, rip.r * tile, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(235,228,215,${rip.alpha * 0.65})`;
      ctx.lineWidth = 2; ctx.stroke();
    }

    if (State.admin.radar || State.flashAlpha > 0.2) {
      const cols = { suzunari: "#ff5252", haizuri: "#b388ff", ikitsugi: "#40c4ff", tsuzumi: "#ffb74d", warabeuta: "#ff80ab", kagami: "#e0f7fa" };
      for (const en of State.enemies) {
        const ex = (en.x - State.player.x) * tile, ey = (en.y - State.player.y) * tile;
        ctx.beginPath(); ctx.arc(ex, ey, tile * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = en.stunTimer > 0 ? "#777" : (cols[en.type] || "#fff");
        ctx.fill();
      }
    }

    if (diff.guide) {
      const target = State.seals.find(s => !s.sealed) || (State.exit.open ? State.exit : null);
      if (target) {
        const ang = Math.atan2(target.y - State.player.y, target.x - State.player.x);
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * tile * 1.1, Math.sin(ang) * tile * 1.1, 5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(218,185,110,0.75)";
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(-7, 8); ctx.closePath();
    ctx.fillStyle = isUra ? "rgba(255,130,140,0.75)" : "rgba(235,225,200,0.55)";
    ctx.fill(); ctx.restore();

    if (State.dangerLevel > 0.15) {
      const grad = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.15, cx, cy, Math.max(w, h) * 0.7);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(165,12,22,${State.dangerLevel * 0.58})`);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    }
    if (State.flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255,248,220,${State.flashAlpha * 0.75})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (stick.active) {
      ctx.beginPath(); ctx.arc(stick.sx, stick.sy, 40, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.20)"; ctx.stroke();
      ctx.beginPath(); ctx.arc(stick.sx + stick.dx * 40, stick.sy + stick.dy * 40, 15, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.32)"; ctx.fill();
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function triggerGameOver(enemyType) {
    State.running = false;
    clearAllPointers();
    AudioEngine.stopAmbient();
    AudioEngine.playJumpscare();
    Bridge.vibratePattern([0, 320, 80, 220], [0, 255, 0, 255]);
    const names = { suzunari: "鈴鳴", haizuri: "這い摺り", ikitsugi: "息継ぎ", tsuzumi: "鼓打ち", warabeuta: "童唄", kagami: "鏡写し" };
    document.getElementById("resultTitle").textContent = "闇 に 呑 ま れ た";
    document.getElementById("resultTitle").style.color = "#d62d39";
    let extra = State.mode === "endless" ? `\n到達階層：無限参道 第${State.endlessFloor}層（最高:${Save.bestEndless}層）` : "";
    document.getElementById("resultDesc").textContent = `怪異「${names[enemyType] || "不明"}」の合奏に取り込まれた…${extra}`;
    document.getElementById("resultOverlay").style.display = "flex";
  }

  function triggerClear() {
    State.running = false;
    clearAllPointers();
    AudioEngine.stopAmbient();
    AudioEngine.playSealBell();
    Bridge.vibratePattern([0, 80, 100, 120], [0, 160, 0, 90]);

    grantStamp("first_clear");
    unlockCharm("senri");
    if (State.diffKey === "hard") { grantStamp("hard_clear"); unlockCharm("shijima"); }
    if (State.diffKey === "mumyo") { grantStamp("mumyo_clear"); unlockCharm("shijima"); }
    if (isUshimitsuNow()) grantStamp("ushimitsu");
    if (!State.usedLightInRun) grantStamp("no_light");
    if (State.mode === "stage2") grantStamp("all_enemies");

    document.getElementById("resultTitle").textContent = "参 拝 完 了";
    document.getElementById("resultTitle").style.color = "#d1af6e";
    document.getElementById("resultDesc").textContent =
      `難易度「${DIFFICULTIES[State.diffKey].name}」を無事に抜け出した。\n御朱印帳とお守りを確認してみよう。`;
    document.getElementById("resultOverlay").style.display = "flex";
  }

  function refreshTitleTicketUI() {
    const freeAvail = Save.freePlayDate !== todayStr();
    const toNext = STEPS_PER_TICKET - (State.native.totalSteps % STEPS_PER_TICKET);
    document.getElementById("ticketInfo").innerHTML =
      `参拝札: <strong>${Save.tickets} / ${MAX_TICKETS} 枚</strong>` +
      (freeAvail ? ` <span style="color:#8dffcf">(本日無料参拝あり)</span>` : "") +
      `<br>本日の歩数: ${State.native.todaySteps}歩 ／ 累計: ${State.native.totalSteps}歩（次の札まで ${toNext}歩）`;

    const ushi = isUshimitsuNow();
    document.getElementById("titleScreen").classList.toggle("ushimitsu", ushi);
    document.getElementById("ushimitsuBadge").style.display = ushi ? "inline-block" : "none";
    document.getElementById("versionTag").textContent = `v${State.native.version}`;
  }

  function renderCharmsModal() {
    const wrap = document.getElementById("charmList");
    wrap.innerHTML = "";
    CHARMS.forEach(c => {
      const unlocked = Save.unlockedCharms.includes(c.id);
      const eq = Save.equippedCharms.includes(c.id);
      const div = document.createElement("div");
      div.className = "card-item" + (eq ? " equipped" : "") + (!unlocked ? " locked" : "");
      div.innerHTML = `<div><strong>${c.name}</strong><br><small style="color:#aaa">${unlocked ? c.desc : "解放条件: " + c.unlockHint}</small></div>`;
      const btn = document.createElement("button");
      btn.className = "mini-btn";
      btn.textContent = !unlocked ? "未解放" : (eq ? "外す" : "装備");
      btn.disabled = !unlocked;
      btn.addEventListener("click", () => {
        if (eq) Save.equippedCharms = Save.equippedCharms.filter(x => x !== c.id);
        else {
          if (Save.equippedCharms.length >= 2) Save.equippedCharms.shift();
          Save.equippedCharms.push(c.id);
        }
        persistSave();
        renderCharmsModal();
      });
      div.appendChild(btn);
      wrap.appendChild(div);
    });
  }

  function renderStampsModal() {
    const wrap = document.getElementById("stampGrid");
    wrap.innerHTML = "";
    STAMPS.forEach(s => {
      const got = Save.stamps.includes(s.id);
      const div = document.createElement("div");
      div.className = "stamp-card" + (got ? " got" : "") + (s.special ? " red-special" : "");
      div.innerHTML = `
        <div class="stamp-seal">${got ? s.kanji : "？"}</div>
        <div style="font-weight:bold;font-size:0.78rem">${s.title}</div>
        <div style="font-size:0.66rem;color:#888;margin-top:3px">${s.cond}</div>`;
      wrap.appendChild(div);
    });
  }

  function syncSettingsUI() {
    [["setLightBtn", "lightSensor"], ["setMicBtn", "micSensor"], ["setVolBtn", "volumeHorror"], ["setAutoUpdBtn", "autoCheckUpdate"]].forEach(([id, key]) => {
      const b = document.getElementById(id);
      b.textContent = Save.settings[key] ? "ON" : "OFF";
      b.classList.toggle("on", Save.settings[key]);
    });
  }

  document.querySelectorAll(".diff-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".diff-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      State.diffKey = btn.dataset.diff;
    });
  });
  document.querySelectorAll(".mode-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      State.mode = btn.dataset.mode;
    });
  });

  document.getElementById("startBtn").addEventListener("click", () => {
    const diff = DIFFICULTIES[State.diffKey];
    let cost = State.admin.freeTickets ? 0 : diff.cost;
    const freeAvail = Save.freePlayDate !== todayStr();

    if (cost > 0) {
      if (freeAvail) { Save.freePlayDate = todayStr(); persistSave(); }
      else if (Save.tickets >= cost) { Save.tickets -= cost; persistSave(); }
      else {
        alert(`参拝札が足りません（必要:${cost}枚 / 所持:${Save.tickets}枚）。\n現実で300歩歩くごとに1枚増えます（または「初参」は札消費なしで遊べます）。`);
        return;
      }
    }

    AudioEngine.init();
    AudioEngine.startAmbient(isUshimitsuNow());
    clearAllPointers();
    State.endlessFloor = 1;
    loadCurrentStage();
    State.running = true;
    document.getElementById("titleScreen").style.display = "none";
    document.getElementById("hud").style.display = "flex";
    refreshTitleTicketUI();
  });

  function returnToTitle() {
    State.running = false;
    clearAllPointers();
    AudioEngine.stopAmbient();
    document.getElementById("hud").style.display = "none";
    document.getElementById("resultOverlay").style.display = "none";
    document.getElementById("hideOverlay").style.display = "none";
    document.getElementById("volumeHorror").style.display = "none";
    document.getElementById("titleScreen").style.display = "flex";
    refreshTitleTicketUI();
  }
  document.getElementById("backTitleBtn").addEventListener("click", returnToTitle);
  document.getElementById("retryBtn").addEventListener("click", returnToTitle);

  document.getElementById("openCharmsBtn").addEventListener("click", () => { renderCharmsModal(); document.getElementById("charmsModal").style.display = "flex"; });
  document.getElementById("openStampsBtn").addEventListener("click", () => { renderStampsModal(); document.getElementById("stampsModal").style.display = "flex"; });
  document.getElementById("openSettingsBtn").addEventListener("click", () => { syncSettingsUI(); document.getElementById("settingsModal").style.display = "flex"; });
  document.querySelectorAll(".close-modal").forEach(btn => {
    btn.addEventListener("click", () => btn.closest(".modal-backdrop").style.display = "none");
  });

  [["setLightBtn", "lightSensor"], ["setMicBtn", "micSensor"], ["setVolBtn", "volumeHorror"], ["setAutoUpdBtn", "autoCheckUpdate"]].forEach(([id, key]) => {
    document.getElementById(id).addEventListener("click", () => {
      Save.settings[key] = !Save.settings[key];
      persistSave();
      syncSettingsUI();
      if (key === "micSensor" && Save.settings[key]) Bridge.requestPermissions();
    });
  });

  // アップデート操作（設定画面 & 自動ポップアップ共通）
  document.getElementById("updCheckBtn").addEventListener("click", () => {
    document.getElementById("updStatus").textContent = "GitHub Releasesを確認しています…";
    Bridge.checkUpdate(false);
  });
  document.getElementById("updDownloadBtn").addEventListener("click", (e) => {
    if (e.target.dataset.url) Bridge.downloadApk(e.target.dataset.url);
  });
  document.getElementById("updBrowserBtn").addEventListener("click", (e) => {
    Bridge.openBrowser(e.target.dataset.url || `https://github.com/${REPO_SLUG}/releases`);
  });

  document.getElementById("popNowBtn").addEventListener("click", (e) => {
    if (e.target.dataset.url) Bridge.downloadApk(e.target.dataset.url);
  });
  document.getElementById("popBrowserBtn").addEventListener("click", (e) => {
    Bridge.openBrowser(e.target.dataset.url || `https://github.com/${REPO_SLUG}/releases`);
  });
  document.getElementById("popLaterBtn").addEventListener("click", () => {
    if (State.latestRelease) State.dismissedUpdateTag = State.latestRelease.latestTag || "";
    document.getElementById("updatePopupModal").style.display = "none";
  });

  // =========================================================
  // 専用管理者ページ
  // =========================================================
  let logoTimer = null;
  const titleLogo = document.getElementById("titleLogo");
  const startHold = () => { logoTimer = setTimeout(openPassModal, 2500); };
  const stopHold = () => { if (logoTimer) clearTimeout(logoTimer); };
  titleLogo.addEventListener("pointerdown", startHold);
  titleLogo.addEventListener("pointerup", stopHold);
  titleLogo.addEventListener("pointercancel", stopHold);

  let verTaps = 0, verLast = 0;
  document.getElementById("versionTag").addEventListener("click", () => {
    const now = Date.now();
    verTaps = (now - verLast < 1200) ? verTaps + 1 : 1;
    verLast = now;
    if (verTaps >= 7) { verTaps = 0; openPassModal(); }
  });

  function openPassModal() {
    if (State.admin.unlocked) { document.getElementById("adminPage").style.display = "flex"; return; }
    document.getElementById("passInput").value = "";
    document.getElementById("passModal").style.display = "flex";
  }

  document.getElementById("passCancel").addEventListener("click", () => document.getElementById("passModal").style.display = "none");
  document.getElementById("passOk").addEventListener("click", () => {
    if (document.getElementById("passInput").value.trim() === "0444") {
      State.admin.unlocked = true;
      document.getElementById("passModal").style.display = "none";
      document.querySelectorAll(".dev-btn").forEach(b => b.style.display = "block");
      document.getElementById("openAdminTitleBtn").style.display = "block";
      document.getElementById("adminPage").style.display = "flex";
      Bridge.vibrateOneShot(60, 180);
    } else {
      document.getElementById("passInput").value = "";
      Bridge.vibrateOneShot(180, 220);
    }
  });

  document.getElementById("openAdminTitleBtn").addEventListener("click", () => document.getElementById("adminPage").style.display = "flex");
  document.getElementById("devOpenBtn").addEventListener("click", () => document.getElementById("adminPage").style.display = "flex");
  document.getElementById("adminCloseBtn").addEventListener("click", () => document.getElementById("adminPage").style.display = "none");

  document.querySelectorAll(".adm-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".adm-tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".adm-pane").forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(tab.dataset.pane).classList.add("active");
    });
  });

  const syncRadar = () => {
    document.getElementById("admRadarToggle").textContent = "神視点レーダー: " + (State.admin.radar ? "ON" : "OFF");
    document.getElementById("admRadarToggle").classList.toggle("on", State.admin.radar);
    document.getElementById("radarQuickBtn").textContent = "レーダー:" + (State.admin.radar ? "ON" : "OFF");
  };
  document.getElementById("admRadarToggle").addEventListener("click", () => { State.admin.radar = !State.admin.radar; syncRadar(); });
  document.getElementById("radarQuickBtn").addEventListener("click", () => { State.admin.radar = !State.admin.radar; syncRadar(); });

  document.getElementById("admGodToggle").addEventListener("click", (e) => {
    State.admin.godMode = !State.admin.godMode;
    e.target.textContent = "ステルス無敵: " + (State.admin.godMode ? "ON" : "OFF");
    e.target.classList.toggle("on", State.admin.godMode);
  });
  document.getElementById("admFreeTicketToggle").addEventListener("click", (e) => {
    State.admin.freeTickets = !State.admin.freeTickets;
    e.target.textContent = "参拝札消費なし: " + (State.admin.freeTickets ? "ON" : "OFF");
    e.target.classList.toggle("on", State.admin.freeTickets);
  });
  document.getElementById("admAddTicket5").addEventListener("click", () => { Save.tickets = Math.min(99, Save.tickets + 5); persistSave(); refreshTitleTicketUI(); });
  document.getElementById("admAddRealStep300").addEventListener("click", () => { Bridge.addDebugSteps(300); State.native.totalSteps += 300; State.native.todaySteps += 300; window.onNativeSensorUpdate(State.native); });
  document.getElementById("admUnlockSeals").addEventListener("click", () => { State.seals.forEach(s => s.sealed = true); State.exit.open = true; showBanner("[DEV] 全封印解除"); });
  document.getElementById("admUnlockAllItems").addEventListener("click", () => {
    Save.unlockedCharms = CHARMS.map(c => c.id);
    Save.stamps = STAMPS.map(s => s.id);
    persistSave();
    alert("全てのお守り・御朱印を解放しました。");
  });
  document.querySelectorAll(".adm-jump").forEach(btn => {
    btn.addEventListener("click", () => {
      AudioEngine.init();
      clearAllPointers();
      State.mode = btn.dataset.m;
      State.endlessFloor = Number(btn.dataset.f || 1);
      loadCurrentStage();
      State.running = true;
      document.getElementById("titleScreen").style.display = "none";
      document.getElementById("hud").style.display = "flex";
      document.getElementById("adminPage").style.display = "none";
    });
  });

  document.getElementById("admSpoofToggle").addEventListener("click", (e) => {
    State.admin.spoof = !State.admin.spoof;
    e.target.textContent = "スプーフィング: " + (State.admin.spoof ? "ON" : "OFF");
    e.target.classList.toggle("on", State.admin.spoof);
  });
  document.getElementById("admUshimitsuToggle").addEventListener("click", (e) => {
    State.admin.forceUshimitsu = !State.admin.forceUshimitsu;
    e.target.textContent = "丑三つ時強制: " + (State.admin.forceUshimitsu ? "ON" : "OFF");
    e.target.classList.toggle("on", State.admin.forceUshimitsu);
    refreshTitleTicketUI();
  });
  document.getElementById("admStepPlus100").addEventListener("click", () => State.stepsRemaining += 100);
  document.getElementById("admStepZero").addEventListener("click", () => State.stepsRemaining = 0);
  document.getElementById("admLightMax").addEventListener("click", () => State.lightEnergy = 100);
  document.getElementById("admLightZero").addEventListener("click", () => State.lightEnergy = 0);

  document.getElementById("admBatSlider").addEventListener("input", (e) => { State.admin.spoofBattery = Number(e.target.value); document.getElementById("admBatVal").textContent = e.target.value + "%"; });
  document.getElementById("admChargingToggle").addEventListener("click", (e) => {
    State.admin.spoofCharging = !State.admin.spoofCharging;
    e.target.textContent = "充電中: " + (State.admin.spoofCharging ? "ON" : "OFF");
    e.target.classList.toggle("on", State.admin.spoofCharging);
  });
  document.getElementById("admLuxSlider").addEventListener("input", (e) => { State.admin.spoofLux = Number(e.target.value); document.getElementById("admLuxVal").textContent = e.target.value + " lux"; });
  document.getElementById("admMicSlider").addEventListener("input", (e) => { State.admin.spoofMic = Number(e.target.value) / 100; document.getElementById("admMicVal").textContent = e.target.value + "%"; });
  document.getElementById("admVolSlider").addEventListener("input", (e) => { State.admin.spoofVol = Number(e.target.value) / 100; document.getElementById("admVolVal").textContent = e.target.value + "%"; });

  document.querySelectorAll(".adm-posture").forEach(btn => {
    btn.addEventListener("click", () => {
      State.admin.spoof = true;
      document.getElementById("admSpoofToggle").textContent = "スプーフィング: ON";
      document.getElementById("admSpoofToggle").classList.add("on");
      State.admin.spoofPosture = btn.dataset.p;
    });
  });

  document.querySelectorAll(".adm-spawn").forEach(btn => {
    btn.addEventListener("click", () => {
      const ang = State.player.angle;
      const sx = State.player.x + Math.cos(ang) * 2.2, sy = State.player.y + Math.sin(ang) * 2.2;
      State.enemies.push({ type: btn.dataset.t, x: sx, y: sy, homeX: sx, homeY: sy, stunTimer: 0, soundTimer: 0.2, silentDashTimer: 0, targetX: sx, targetY: sy, alert: 0.5 });
      showBanner(`[DEV] ${btn.dataset.t} 召喚`);
    });
  });
  document.getElementById("admClearEnemies").addEventListener("click", () => { State.enemies = []; showBanner("[DEV] 全怪異消去"); });

  const angSlider = document.getElementById("admAngleSlider");
  angSlider.addEventListener("input", () => document.getElementById("admAngleVal").textContent = angSlider.value + "°");
  document.querySelectorAll(".adm-snd").forEach(btn => {
    btn.addEventListener("click", () => {
      AudioEngine.init();
      AudioEngine.updateListener(0, 0, 0);
      const rad = (Number(angSlider.value) * Math.PI) / 180;
      const tx = Math.cos(rad) * 2.0, ty = Math.sin(rad) * 2.0;
      const s = btn.dataset.s;
      if (s === "suzunari")  AudioEngine.playSuzunari(tx, ty);
      if (s === "haizuri")   AudioEngine.playHaizuri(tx, ty);
      if (s === "ikitsugi")  AudioEngine.playIkitsugi(tx, ty);
      if (s === "tsuzumi")   AudioEngine.playTsuzumi(tx, ty);
      if (s === "warabeuta") AudioEngine.playWarabeuta(tx, ty);
      if (s === "kagami")    AudioEngine.playKagami(tx, ty);
      if (s === "clap")      AudioEngine.playClap();
    });
  });

  document.querySelectorAll(".adm-vib").forEach(btn => {
    btn.addEventListener("click", () => {
      const v = btn.dataset.v;
      if (v === "heart_low")  Bridge.vibratePattern([0, 45, 75, 35], [0, 85, 0, 50]);
      if (v === "heart_high") Bridge.vibratePattern([0, 60, 65, 50], [0, 255, 0, 190]);
      if (v === "trap")       Bridge.vibratePattern([0, 20, 20, 20, 20, 25], [0, 160, 0, 200, 0, 240]);
      if (v === "bell")       Bridge.vibratePattern([0, 70, 90, 130, 110, 80], [0, 200, 0, 120, 0, 45]);
    });
  });

  document.getElementById("admCheckUpd").addEventListener("click", () => {
    document.getElementById("adminPage").style.display = "none";
    syncSettingsUI();
    document.getElementById("settingsModal").style.display = "flex";
    document.getElementById("updCheckBtn").click();
  });
  document.getElementById("admResetSave").addEventListener("click", () => {
    if (confirm("セーブデータ（参拝札・お守り・御朱印）を初期化しますか？")) {
      localStorage.removeItem(SAVE_KEY);
      Save = loadSave();
      refreshTitleTicketUI();
      alert("初期化しました。");
    }
  });

  refreshTitleTicketUI();
  syncSettingsUI();

  // 起動1.2秒後に自動で最新リリースを確認（静かにバックグラウンド実行）
  if (Save.settings.autoCheckUpdate) {
    setTimeout(() => Bridge.checkUpdate(true), 1200);
  }
})();
