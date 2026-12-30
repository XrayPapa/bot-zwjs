(function () {
  "use strict";

  const TASKS = Array.isArray(window.NIUMIU_TASKS)
    ? window.NIUMIU_TASKS.slice().sort((a, b) => a.id - b.id)
    : [];
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  const inTelegram = Boolean(tg && tg.platform && tg.platform !== "unknown");
  const PROFILE_PUBLIC_KEY_B64 =
    "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE0yASCVhvXc1v9cMQcqQGsMIQG9DYaJGjAFQQ+7XH30E2BpB7Kh9w7JYdn/i3SRKYny3bS8OJ6hvo/uis+GAEBg==";
  const STORAGE_KEY = "niumiu49_v2_state";
  const STATE_VERSION = 2;
  const MAIN_LINE = [0, 8, 16, 24, 32, 40, 48];
  const ANTI_LINE = [6, 12, 18, 24, 30, 36, 42];
  const DIAGONAL_UNION = [...new Set([...MAIN_LINE, ...ANTI_LINE])];
  const REPENT_SECONDS = 120;
  const CHANNEL_URL = "https://t.me/XrayPapaGame_bot";

  const KIND_META = {
    task: { idle: "任", done: "赎", skipped: "悔", label: "普通任务", event: false },
    refuge: {
      idle: "避",
      done: "避",
      skipped: "悔",
      label: "特殊格 · 避难所",
      event: true,
      title: "避难所",
      short: "下一次计时任务持续时间减半。",
    },
    prank: {
      idle: "厄",
      done: "厄",
      skipped: "悔",
      label: "特殊格 · 作者来捣蛋",
      event: true,
      title: "作者来捣蛋",
      short: "最近三次普通完成记录将被重新打开。",
    },
    inspection: {
      idle: "检",
      done: "检",
      skipped: "悔",
      label: "特殊格 · 身体检查",
      event: true,
      title: "身体检查",
      short: "需要在线下完成或自行选择替代内容，应用不会收集照片。",
    },
    vow: {
      idle: "誓",
      done: "誓",
      skipped: "悔",
      label: "特殊格 · 禁射誓约",
      event: true,
      title: "禁射誓约",
      short: "这是离线誓约记录格；应用不会强制执行或自动施加惩罚。",
    },
    wallpaper: {
      idle: "壁",
      done: "壁",
      skipped: "悔",
      label: "特殊格 · 壁纸任务",
      event: true,
      title: "壁纸任务",
      short: "属于离线持续任务；是否保留与如何保管完全由玩家自行决定。",
    },
  };

  const TAG_COPY = {
    public: { text: "公共场景 · 请改为完全私密环境", tone: "warning" },
    capture: { text: "涉及拍摄 · 应用不上传", tone: "warning" },
    intensity: { text: "强度提示 · 量力而行", tone: "warning" },
    hygiene: { text: "卫生提示 · 注意清洁", tone: "warning" },
    offline: { text: "线下内容 · 自行确认", tone: "safe" },
  };

  const SKIP_META = {
    repent: { mark: "悔", label: "忏悔跳过" },
    permit: { mark: "许", label: "特别许可" },
    echo: { mark: "响", label: "双倍回响" },
  };

  const createState = () => ({
    version: STATE_VERSION,
    cells: Array(49).fill(0),
    drawnOrder: [],
    skippedKinds: {},
    completedOrder: [],
    permits: 3,
    permitsUsed: 0,
    refuge: false,
    activeIndex: -1,
    paused: null,
    startedAt: null,
    finishedAt: null,
    won: false,
    lineBonus: { main: false, anti: false },
    sound: true,
    patEffects: true,
    urineRule: false,
    vowUntil: null,
    wallpaperUntil: null,
  });

  let state = createState();
  let playerProfile = {
    verified: false,
    uid: null,
    xpid: null,
    lv: null,
    pat: false,
    name: null,
  };
  let profileError = "missing";
  let timer = null;
  let beatEngine = null;
  let executionSnapshot = null;
  let drawing = false;
  let ceremonyRunning = false;
  let toastTimer = null;
  let cloudSaveTimer = null;
  let activeSheetMode = "";
  let modalConfirm = null;
  let modalCancel = null;

  const $ = (id) => document.getElementById(id);
  const ui = {
    auth: $("authScreen"),
    authReason: $("authReason"),
    authBotBtn: $("authBotBtn"),
    consent: $("consentScreen"),
    home: $("homeScreen"),
    game: $("gameScreen"),
    playerName: $("playerName"),
    identityStrip: $("identityStrip"),
    profileXpid: $("profileXpid"),
    profileLevel: $("profileLevel"),
    profilePat: $("profilePat"),
    patStar: $("patStar"),
    adultCheck: $("adultCheck"),
    consentCheck: $("consentCheck"),
    privacyCheck: $("privacyCheck"),
    enterBtn: $("enterBtn"),
    homeTitle: $("homeTitle"),
    homeDescription: $("homeDescription"),
    homeResolved: $("homeResolved"),
    homeMain: $("homeMain"),
    homeAnti: $("homeAnti"),
    homeMainBar: $("homeMainBar"),
    homeAntiBar: $("homeAntiBar"),
    startBtn: $("startBtn"),
    startBtnText: $("startBtnText"),
    rulesBtn: $("rulesBtn"),
    resetBtn: $("resetBtn"),
    hudResolved: $("hudResolved"),
    hudLines: $("hudLines"),
    hudPermits: $("hudPermits"),
    board: $("boardGrid"),
    boardWrap: $("boardWrap"),
    mainLine: $("mainLine"),
    antiLine: $("antiLine"),
    drawBtn: $("drawBtn"),
    drawHint: $("drawHint"),
    gameMenuBtn: $("gameMenuBtn"),
    sheetLayer: $("sheetLayer"),
    sheetBackdrop: $("sheetBackdrop"),
    sheetClose: $("sheetClose"),
    sheetKicker: $("sheetKicker"),
    sheetTitle: $("sheetTitle"),
    sheetBody: $("sheetBody"),
    pageTransition: $("pageTransition"),
    launchRitual: $("launchRitual"),
    ritualMark: $("ritualMark"),
    ritualKicker: $("ritualKicker"),
    ritualTitle: $("ritualTitle"),
    ritualXpid: $("ritualXpid"),
    ritualLevel: $("ritualLevel"),
    ritualPat: $("ritualPat"),
    ritualMessage: $("ritualMessage"),
    ritualEnterBtn: $("ritualEnterBtn"),
    ritualEnterText: $("ritualEnterText"),
    sealCeremony: $("sealCeremony"),
    sealBurst: $("sealBurst"),
    modalLayer: $("modalLayer"),
    modalMark: $("modalMark"),
    modalKicker: $("modalKicker"),
    modalTitle: $("modalTitle"),
    modalText: $("modalText"),
    modalCancel: $("modalCancel"),
    modalConfirm: $("modalConfirm"),
    toast: $("toast"),
  };

  let telegramUser = null;

  function readTelegramUser() {
    const direct = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (direct) return direct;

    const sources = [];
    if (tg && tg.initData) sources.push(tg.initData);
    try {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const hashData = hash.get("tgWebAppData");
      if (hashData) sources.push(decodeURIComponent(hashData));
    } catch (_) {
      // Some Telegram clients do not expose URL hash data.
    }

    for (const source of sources) {
      try {
        const rawUser = new URLSearchParams(source).get("user");
        if (rawUser) return JSON.parse(rawUser);
      } catch (_) {
        // Continue to the signed-ticket fallback.
      }
    }
    return null;
  }

  function initializeTelegram() {
    if (!inTelegram) return;
    try {
      tg.ready();
      tg.expand();
      if (tg.setHeaderColor) tg.setHeaderColor("#050711");
      if (tg.setBackgroundColor) tg.setBackgroundColor("#050711");
      if (tg.setBottomBarColor) tg.setBottomBarColor("#03050d");
      tg.disableVerticalSwipes && tg.disableVerticalSwipes();
      if (tg.onEvent) {
        tg.onEvent("activated", () => {
          SoundEngine.unlock();
        });
        tg.onEvent("fullscreenChanged", syncFullscreenClass);
        tg.onEvent("viewportChanged", syncTelegramViewport);
        tg.onEvent("safeAreaChanged", syncTelegramViewport);
        tg.onEvent("contentSafeAreaChanged", syncTelegramViewport);
        tg.onEvent("fullscreenFailed", () => {
          document.body.classList.remove("is-fullscreen");
          tg.expand();
          syncTelegramViewport();
          requestAnimationFrame(syncTelegramViewport);
          window.setTimeout(syncTelegramViewport, 120);
        });
      }
    } catch (error) {
      console.warn("Telegram Mini App initialization:", error);
    }

    telegramUser = readTelegramUser();
    window.addEventListener("resize", syncTelegramViewport);
    window.addEventListener("orientationchange", syncTelegramViewport);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncTelegramViewport);
    }
    syncFullscreenClass();
  }

  function syncFullscreenClass() {
    const active = Boolean(inTelegram && tg && tg.isFullscreen);
    document.body.classList.toggle("is-fullscreen", active);
    syncTelegramViewport();
  }

  function insetValue(source, side) {
    const value = source && Number(source[side]);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }

  function syncTelegramInsets() {
    if (!inTelegram || !tg || !document.documentElement) return;
    const safe = tg.safeAreaInset || {};
    const content = tg.contentSafeAreaInset || {};
    const platform = String(tg.platform || "");
    const mobile = ["android", "ios", "ipados"].includes(platform);
    const fallbackTop = tg.isFullscreen && mobile
      ? (platform === "android" ? 32 : 48)
      : 0;
    const top = Math.max(
      insetValue(safe, "top"),
      insetValue(content, "top"),
      fallbackTop
    );
    const right = Math.max(
      insetValue(safe, "right"),
      insetValue(content, "right")
    );
    const bottom = Math.max(
      insetValue(safe, "bottom"),
      insetValue(content, "bottom")
    );
    const left = Math.max(
      insetValue(safe, "left"),
      insetValue(content, "left")
    );
    const root = document.documentElement.style;
    root.setProperty("--app-safe-top", `${top}px`);
    root.setProperty("--app-safe-right", `${right}px`);
    root.setProperty("--app-safe-bottom", `${bottom}px`);
    root.setProperty("--app-safe-left", `${left}px`);
  }

  function syncTelegramViewport() {
    if (!document.documentElement) return;
    const candidates = [
      window.innerHeight,
      window.visualViewport && window.visualViewport.height,
      tg && tg.viewportHeight,
      tg && tg.viewportStableHeight,
    ].filter((value) => Number.isFinite(Number(value)) && Number(value) > 0);
    if (candidates.length) {
      const height = Math.floor(Math.min(...candidates.map(Number)));
      document.documentElement.style.setProperty(
        "--app-viewport-height",
        `${height}px`
      );
    }
    syncTelegramInsets();
  }

  function requestImmersiveMode(reportFailure = false) {
    if (!inTelegram || !tg) return;
    try {
      const supported =
        typeof tg.requestFullscreen === "function" &&
        (!tg.isVersionAtLeast || tg.isVersionAtLeast("8.0"));
      if (!supported) {
        tg.expand();
        if (reportFailure) showToast("当前 Telegram 客户端不支持沉浸式全屏");
        return;
      }
      const result = tg.requestFullscreen();
      if (result && typeof result.then === "function") {
        result
          .then(() => {
            syncFullscreenClass();
            window.setTimeout(syncTelegramViewport, 80);
            window.setTimeout(syncTelegramViewport, 120);
            window.setTimeout(syncTelegramViewport, 500);
          })
          .catch(() => {
            document.body.classList.remove("is-fullscreen");
            tg.expand();
            syncTelegramViewport();
            if (reportFailure) showToast("全屏切换失败，已保持当前显示模式");
          });
      }
    } catch (_) {
      document.body.classList.remove("is-fullscreen");
      tg.expand();
      syncTelegramViewport();
      if (reportFailure) showToast("全屏切换失败，已保持当前显示模式");
    }
  }

  function base64ToBytes(value) {
    const binary = window.atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  function base64UrlToBytes(value) {
    const normalized = String(value)
      .replaceAll("-", "+")
      .replaceAll("_", "/");
    const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
    return base64ToBytes(normalized + padding);
  }

  async function verifyProfileTicket(ticket) {
    try {
      const [payloadPart, signaturePart] = String(ticket || "").split(".");
      if (!payloadPart || !signaturePart || !window.crypto || !window.crypto.subtle) {
        return { ok: false, reason: "crypto_unavailable" };
      }
      const payloadBytes = base64UrlToBytes(payloadPart);
      const signature = base64UrlToBytes(signaturePart);
      const publicKey = await window.crypto.subtle.importKey(
        "spki",
        base64ToBytes(PROFILE_PUBLIC_KEY_B64),
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const valid = await window.crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        signature,
        payloadBytes
      );
      if (!valid) return { ok: false, reason: "signature_invalid" };
      const payload = JSON.parse(new TextDecoder().decode(payloadBytes));
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (!payload || payload.v !== 1) return { ok: false, reason: "invalid_payload" };
      if (!Number.isFinite(payload.exp) || payload.exp <= nowSeconds) {
        return { ok: false, reason: "expired" };
      }
      if (!Number.isFinite(payload.iat) || payload.iat > nowSeconds + 300) {
        return { ok: false, reason: "invalid_payload" };
      }
      if (!/^\d{4}$/.test(String(payload.xpid || ""))) {
        return { ok: false, reason: "invalid_payload" };
      }
      if (!Number.isInteger(payload.lv) || payload.lv < 1 || payload.lv > 3) {
        return { ok: false, reason: "invalid_payload" };
      }
      if (inTelegram) {
        if (telegramUser && Number(payload.uid) !== Number(telegramUser.id)) {
          return { ok: false, reason: "wrong_user" };
        }
      }
      return {
        ok: true,
        profile: {
          verified: true,
          uid: Number(payload.uid),
          xpid: String(payload.xpid),
          lv: payload.lv,
          pat: Boolean(payload.pat),
          name: String(payload.name || "").slice(0, 32) || null,
        },
      };
    } catch (error) {
      console.warn("Profile ticket rejected:", error);
      return { ok: false, reason: "signature_invalid" };
    }
  }

  async function resolvePlayerProfile() {
    const fallbackName =
      (telegramUser && (telegramUser.first_name || telegramUser.username)) ||
      (inTelegram && telegramUser ? `用户 ${telegramUser.id}` : "未授权访客");
    playerProfile = {
      verified: false,
      uid: telegramUser ? telegramUser.id : null,
      xpid: null,
      lv: null,
      pat: false,
      name: fallbackName,
    };
    const ticket = new URLSearchParams(window.location.search).get("ticket");
    if (!ticket) {
      profileError = "missing";
      return;
    }
    const verification = await verifyProfileTicket(ticket);
    if (verification.ok) {
      playerProfile = verification.profile;
      profileError = null;
    } else {
      profileError = verification.reason;
    }
  }

  function renderProfile() {
    const verified = playerProfile.verified;
    const patActive = verified && playerProfile.pat;
    ui.playerName.textContent = playerProfile.name || "Telegram 玩家";
    ui.profileXpid.textContent = verified
      ? `XP-${playerProfile.xpid}`
      : "XP-未同步";
    ui.profileLevel.textContent = verified ? `LV ${playerProfile.lv}` : "LV --";
    ui.profilePat.textContent = verified
      ? playerProfile.pat
        ? "PAT · 永恒者"
        : "普通玩家"
      : "未同步";
    ui.patStar.hidden = !patActive;
    document.body.classList.toggle("pat-user", patActive);
    document.body.classList.toggle(
      "pat-effects-on",
      patActive && state.patEffects
    );
    ui.identityStrip?.classList.toggle("is-pat", patActive);
  }

  function haptic(type = "impact", strength = "light") {
    if (!tg || !tg.HapticFeedback) return;
    try {
      if (type === "notification") tg.HapticFeedback.notificationOccurred(strength);
      else if (type === "selection") tg.HapticFeedback.selectionChanged();
      else tg.HapticFeedback.impactOccurred(strength);
    } catch (_) {
      // Haptics are best-effort.
    }
  }

  const SoundEngine = {
    context: null,
    master: null,
    compressor: null,
    noiseBuffer: null,

    ensure() {
      if (this.context) return this.context;
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        this.context = new AudioCtor();
        this.master = this.context.createGain();
        this.master.gain.value = 0.82;
        this.compressor = this.context.createDynamicsCompressor();
        this.compressor.threshold.value = -18;
        this.compressor.knee.value = 16;
        this.compressor.ratio.value = 5;
        this.compressor.attack.value = 0.004;
        this.compressor.release.value = 0.18;
        this.master.connect(this.compressor);
        this.compressor.connect(this.context.destination);
        this.context.addEventListener("statechange", () => {
          if (this.context && ["suspended", "interrupted"].includes(this.context.state)) {
            this.resume();
          }
        });
        const length = Math.max(1, Math.floor(this.context.sampleRate * 0.28));
        this.noiseBuffer = this.context.createBuffer(1, length, this.context.sampleRate);
        const channel = this.noiseBuffer.getChannelData(0);
        for (let index = 0; index < length; index += 1) {
          channel[index] = (Math.random() * 2 - 1) * (1 - index / length);
        }
      } catch (error) {
        console.warn("Audio initialization failed:", error);
        this.context = null;
      }
      return this.context;
    },

    unlock() {
      const context = this.ensure();
      return this.resume() && context;
    },

    resume() {
      const context = this.ensure();
      if (!context) return false;
      if (context.state !== "running") {
        context.resume().catch(() => {});
      }
      return true;
    },

    tone(frequency, duration = 0.09, type = "sine", volume = 0.05, delay = 0, endRatio = 0.72) {
      if (!state.sound || !this.resume()) return;
      const context = this.context;
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(20, frequency), start);
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, frequency * endRatio),
        start + duration
      );
      gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(start);
      oscillator.stop(start + duration);
    },

    noise(duration = 0.07, volume = 0.08, delay = 0) {
      if (!state.sound || !this.resume() || !this.noiseBuffer) return;
      const context = this.context;
      const start = context.currentTime + delay;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = this.noiseBuffer;
      filter.type = "bandpass";
      filter.frequency.value = 1400;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      source.start(start, 0, duration);
    },

    beat(bpm, isPat = false) {
      const lite = Math.min(1, Math.max(0, (Number(bpm) - 60) / 160));
      const base = 430 + lite * 260;
      this.tone(base, 0.055, "square", 0.09, 0, 0.84);
      this.tone(base * 1.5, 0.04, "sine", isPat ? 0.07 : 0.045, 0.006, 0.92);
      this.noise(0.025, 0.028);
    },

    countdownTick(remaining) {
      const urgent = remaining <= 3;
      const finalTick = remaining <= 10;
      this.tone(
        urgent ? 1040 : finalTick ? 880 : 740,
        urgent ? 0.095 : 0.065,
        urgent ? "square" : "sine",
        urgent ? 0.16 : finalTick ? 0.11 : 0.075,
        0,
        0.82
      );
      if (urgent) {
        this.tone(1560, 0.055, "sine", 0.08, 0.035, 0.94);
      }
    },

    complete(isPat = false) {
      this.noise(0.085, 0.2);
      this.tone(92, 0.24, "sine", 0.34, 0, 0.42);
      this.tone(52, 0.19, "triangle", 0.28, 0.012, 0.55);
      this.tone(523.25, 0.17, "sine", 0.11, 0.04, 0.92);
      this.tone(659.25, 0.22, "sine", 0.1, 0.09, 0.92);
      if (isPat) {
        this.tone(987.77, 0.34, "sine", 0.11, 0.13, 0.96);
        this.tone(1318.51, 0.36, "sine", 0.08, 0.17, 0.96);
      }
    },

    drawLock(isPat = false) {
      this.noise(0.045, 0.12);
      this.tone(260, 0.12, "triangle", 0.18, 0, 0.5);
      this.tone(620, 0.15, "sine", 0.12, 0.035, 0.9);
      if (isPat) this.tone(930, 0.2, "sine", 0.11, 0.08, 0.96);
    },

    ritual(isPat = false) {
      this.tone(392, 0.22, "triangle", 0.15, 0, 0.82);
      this.tone(523.25, 0.26, "sine", 0.13, 0.08, 0.9);
      if (isPat) {
        this.tone(659.25, 0.3, "sine", 0.13, 0.15, 0.96);
        this.tone(987.77, 0.42, "sine", 0.13, 0.23, 0.97);
        this.tone(1318.51, 0.48, "sine", 0.1, 0.31, 0.98);
      }
    },
  };

  function playTone(frequency = 420, duration = 0.09, type = "sine", volume = 0.07) {
    SoundEngine.tone(frequency, duration, type, volume);
  }

  function showToast(message, duration = 1800) {
    window.clearTimeout(toastTimer);
    ui.toast.textContent = message;
    ui.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => ui.toast.classList.remove("is-visible"), duration);
  }

  function safeRandomIndex(length) {
    if (!length) return -1;
    if (window.crypto && window.crypto.getRandomValues) {
      const max = Math.floor(0x100000000 / length) * length;
      const buffer = new Uint32Array(1);
      let value;
      do {
        window.crypto.getRandomValues(buffer);
        value = buffer[0];
      } while (value >= max);
      return value % length;
    }
    return Math.floor(Math.random() * length);
  }

  function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function showScreen(name) {
    const screens = {
      auth: ui.auth,
      consent: ui.consent,
      home: ui.home,
      game: ui.game,
    };
    Object.entries(screens).forEach(([key, element]) => {
      element.hidden = key !== name;
    });
    window.scrollTo({ top: 0, behavior: "auto" });
    playPageTurn();
  }

  function playPageTurn() {
    if (!ui.pageTransition) return;
    ui.pageTransition.classList.remove("is-running");
    void ui.pageTransition.offsetWidth;
    ui.pageTransition.classList.add("is-running");
    window.setTimeout(() => ui.pageTransition.classList.remove("is-running"), 720);
  }

  function lineMetrics(line) {
    const resolved = line.filter((index) => state.cells[index] !== 0).length;
    return { resolved, complete: resolved === line.length };
  }

  function getLineState() {
    const main = lineMetrics(MAIN_LINE);
    const anti = lineMetrics(ANTI_LINE);
    return {
      main,
      anti,
      count: Number(main.complete) + Number(anti.complete),
      win: main.complete && anti.complete,
    };
  }

  function protectedCompletedCells() {
    const lines = getLineState();
    const protectedSet = new Set();
    if (lines.main.complete) MAIN_LINE.forEach((index) => protectedSet.add(index));
    if (lines.anti.complete) ANTI_LINE.forEach((index) => protectedSet.add(index));
    return protectedSet;
  }

  function currentTask(index = state.activeIndex) {
    return index >= 0 ? TASKS[index] : null;
  }

  function pausedFor(index) {
    return state.paused && state.paused.index === index ? state.paused : null;
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Number(seconds) || 0);
    const minutes = Math.floor(safe / 60);
    const remaining = safe % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }

  function compactState() {
    return {
      v: STATE_VERSION,
      c: state.cells,
      d: state.drawnOrder,
      k: state.skippedKinds,
      o: state.completedOrder,
      p: state.permits,
      pu: state.permitsUsed,
      r: state.refuge,
      a: state.activeIndex,
      z: state.paused,
      s: state.startedAt,
      f: state.finishedAt,
      w: state.won,
      l: state.lineBonus,
      so: state.sound,
      pe: state.patEffects,
      ur: state.urineRule,
      vw: state.vowUntil,
      wa: state.wallpaperUntil,
    };
  }

  function expandState(saved) {
    if (!saved || saved.v !== STATE_VERSION) return null;
    if (!Array.isArray(saved.c) || saved.c.length !== 49) return null;
    return {
      ...createState(),
      cells: saved.c.map((value) => (value === 1 || value === 2 ? value : 0)),
      drawnOrder: Array.isArray(saved.d) ? saved.d.filter(Number.isFinite) : [],
      skippedKinds: saved.k && typeof saved.k === "object" ? saved.k : {},
      completedOrder: Array.isArray(saved.o) ? saved.o.filter(Number.isFinite) : [],
      permits: Number.isInteger(saved.p) ? Math.max(0, Math.min(3, saved.p)) : 3,
      permitsUsed: Number.isInteger(saved.pu) ? Math.max(0, saved.pu) : 0,
      refuge: Boolean(saved.r),
      activeIndex: Number.isInteger(saved.a) ? saved.a : -1,
      paused: saved.z && typeof saved.z === "object" ? saved.z : null,
      startedAt: Number.isFinite(saved.s) ? saved.s : null,
      finishedAt: Number.isFinite(saved.f) ? saved.f : null,
      won: Boolean(saved.w),
      lineBonus: {
        main: Boolean(saved.l && saved.l.main),
        anti: Boolean(saved.l && saved.l.anti),
      },
      sound: saved.so !== false,
      patEffects: saved.pe !== false,
      urineRule: Boolean(saved.ur),
      vowUntil: Number.isFinite(saved.vw) ? saved.vw : null,
      wallpaperUntil: Number.isFinite(saved.wa) ? saved.wa : null,
    };
  }

  function localRead() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function localWrite() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compactState()));
    } catch (_) {
      // Local storage is a fallback.
    }
  }

  function cloudGet() {
    if (!inTelegram || !tg || !tg.CloudStorage || !tg.CloudStorage.getItem) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const timeout = window.setTimeout(() => finish(null), 2600);
      try {
        tg.CloudStorage.getItem(STORAGE_KEY, (error, value) => {
          window.clearTimeout(timeout);
          if (error || !value) {
            finish(null);
            return;
          }
          try {
            finish(JSON.parse(value));
          } catch (_) {
            finish(null);
          }
        });
      } catch (_) {
        window.clearTimeout(timeout);
        finish(null);
      }
    });
  }

  function cloudWriteNow() {
    if (!inTelegram || !tg || !tg.CloudStorage || !tg.CloudStorage.setItem) return;
    try {
      tg.CloudStorage.setItem(STORAGE_KEY, JSON.stringify(compactState()), () => {});
    } catch (_) {
      // Cloud storage is optional outside Telegram.
    }
  }

  function saveState(immediateCloud = false) {
    localWrite();
    window.clearTimeout(cloudSaveTimer);
    if (immediateCloud) cloudWriteNow();
    else cloudSaveTimer = window.setTimeout(cloudWriteNow, 350);
  }

  async function loadState() {
    const cloud = await cloudGet();
    const saved = expandState(cloud) || expandState(localRead());
    if (saved) {
      state = saved;
      if (state.activeIndex >= 0 && state.cells[state.activeIndex] !== 0) {
        state.activeIndex = -1;
        state.paused = null;
      }
    } else {
      state = createState();
    }
  }

  function renderBoard() {
    if (!TASKS.length) {
      ui.board.innerHTML = '<p class="microcopy">任务数据加载失败。</p>';
      return;
    }
    const protectedSet = protectedCompletedCells();
    ui.board.innerHTML = TASKS.map((task, index) => {
      const status = state.cells[index];
      const meta = KIND_META[task.kind] || KIND_META.task;
      const skippedMeta = SKIP_META[state.skippedKinds[index]];
      let kindMark = meta.idle;
      if (status === 1) kindMark = meta.done;
      if (status === 2) kindMark = skippedMeta ? skippedMeta.mark : meta.skipped;
      const classes = ["cell"];
      if (meta.event) classes.push("is-event");
      if (status === 1) classes.push("is-done");
      if (status === 2) classes.push("is-skipped");
      if (state.activeIndex === index && status === 0) {
        classes.push(drawing ? "is-scanning" : "is-active");
      }
      if (drawing && status === 0 && state.activeIndex !== index) classes.push("is-dimmed");
      const ariaState = status === 1 ? "已完成" : status === 2 ? "已跳过" : "未处理";
      return `
        <div class="${classes.join(" ")}" role="gridcell"
          data-index="${index}" data-kind="${task.kind}"
          aria-label="第 ${task.id} 格，${meta.label}，${ariaState}">
          <span class="cell-number">${String(task.id).padStart(2, "0")}</span>
          <span class="cell-kind">${kindMark}</span>
        </div>
      `;
    }).join("");
  }

  function renderLines() {
    const lines = getLineState();
    ui.mainLine.classList.add("is-visible");
    ui.antiLine.classList.add("is-visible");
    ui.mainLine.classList.toggle("is-complete", lines.main.complete);
    ui.antiLine.classList.toggle("is-complete", lines.anti.complete);
  }

  function renderMetrics() {
    const lines = getLineState();
    const resolved = state.cells.filter(Boolean).length;
    ui.hudResolved.textContent = String(resolved);
    ui.hudLines.textContent = `${lines.count} / 2`;
    ui.hudPermits.textContent = String(state.permits);
    ui.homeResolved.textContent = `${resolved} / 49`;
    ui.homeMain.textContent = `${lines.main.resolved} / 7`;
    ui.homeAnti.textContent = `${lines.anti.resolved} / 7`;
    ui.homeMainBar.style.width = `${(lines.main.resolved / 7) * 100}%`;
    ui.homeAntiBar.style.width = `${(lines.anti.resolved / 7) * 100}%`;

    const hasProgress = resolved > 0 || state.startedAt;
    ui.homeTitle.textContent = state.won
      ? "本局已完成自我救赎"
      : hasProgress
        ? "忏悔录进行中"
        : "尚未写下第一格";
    const homeCopy = state.won
      ? "两条对角线已经全部完成。你可以查看救赎证明、把战绩交回 Bot，或重新开始一局。"
      : hasProgress
        ? "进度已经恢复。继续处理尚未完成的格子，直到主、副两条对角线全部完成。"
        : "每条对角线有七个格子。普通任务、特殊格和跳过都会留下记录；两条对角线全部完成，才算自我救赎。";
    const activeEffects = [];
    if (state.urineRule) activeEffects.push("排尿前需完成 2 次边缘");
    if (state.vowUntil && state.vowUntil > Date.now()) {
      activeEffects.push(`五日誓约有效至 ${new Date(state.vowUntil).toLocaleDateString("zh-CN")}`);
    }
    if (state.wallpaperUntil && state.wallpaperUntil > Date.now()) {
      activeEffects.push(`壁纸任务有效至 ${new Date(state.wallpaperUntil).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}`);
    }
    ui.homeDescription.textContent =
      homeCopy + (activeEffects.length ? ` 本局附带规则：${activeEffects.join("；")}。` : "");
    ui.startBtnText.textContent = state.won
      ? "重新开始一局"
      : hasProgress
        ? "继续本局忏悔录"
        : "开始本局忏悔录";
  }

  function renderControls() {
    if (state.won) {
      const drawTitle = ui.drawBtn.querySelector("b");
      if (drawTitle) drawTitle.textContent = "查看救赎证明";
      ui.drawHint.textContent = "两条对角线均已完成";
      return;
    }
    const drawTitle = ui.drawBtn.querySelector("b");
    if (state.activeIndex >= 0 && state.cells[state.activeIndex] === 0) {
      if (drawTitle) drawTitle.textContent = "继续当前任务";
      ui.drawHint.textContent = `第 ${String(state.activeIndex + 1).padStart(2, "0")} 格正在等待处理`;
    } else {
      const remaining = state.cells.filter((value) => value === 0).length;
      if (drawTitle) drawTitle.textContent = "抽取下一格";
      ui.drawHint.textContent =
        `${remaining} 个格子尚未完成` + (state.urineRule ? " · 排尿前需 2 次边缘" : "");
    }
  }

  function renderAll() {
    renderProfile();
    renderBoard();
    renderLines();
    renderMetrics();
    renderControls();
  }

  function updateTimerUI(remaining, total, purpose) {
    if (purpose === "repent") {
      const repentTimer = $("repentTimer");
      if (repentTimer) repentTimer.textContent = formatTime(remaining);
      return;
    }
    const timerDisplay = $("timerDisplay");
    const timerRing = $("timerRing");
    if (!timerDisplay || !timerRing) return;
    timerDisplay.textContent = formatTime(remaining);
    const safeTotal = Math.max(1, total);
    const progress = Math.max(0, Math.min(1, remaining / safeTotal));
    timerRing.style.setProperty("--progress", `${progress * 360}deg`);
  }

  function stopBeat() {
    if (beatEngine) {
      window.cancelAnimationFrame(beatEngine.frame);
      (beatEngine.timers || []).forEach((timerId) => window.clearTimeout(timerId));
    }
    beatEngine = null;
    const target = $("rhythmTarget");
    const notesLayer = $("rhythmNotes");
    if (notesLayer) notesLayer.innerHTML = "";
    if (target) {
      target.style.transform = "translateY(-50%) scale(.92)";
      target.style.boxShadow = "";
      target.classList.remove("is-hit");
    }
  }

  function randomUnit() {
    if (window.crypto && window.crypto.getRandomValues) {
      const value = new Uint32Array(1);
      window.crypto.getRandomValues(value);
      return value[0] / 0x100000000;
    }
    return Math.random();
  }

  function randomBetween(minimum, maximum) {
    return minimum + (maximum - minimum) * randomUnit();
  }

  function startBeat(initialBpm) {
    stopBeat();
    const lane = $("rhythmLane");
    const notesLayer = $("rhythmNotes");
    const target = $("rhythmTarget");
    const tempoValue = $("tempoValue");
    const tempoStatus = $("tempoStatus");
    const now = performance.now();
    const initial = Math.max(60, Math.min(220, Number(initialBpm) || 80));
    beatEngine = {
      frame: 0,
      currentBpm: initial,
      fromBpm: initial,
      targetBpm: initial,
      transitionStart: now,
      transitionDuration: 1,
      nextChangeAt: now + randomBetween(3000, 6000),
      lastTime: now,
      phase: 0,
      statusUntil: 0,
      timers: [],
      lastHaptic: 0,
      notes: [],
    };
    if (tempoValue) tempoValue.textContent = String(Math.round(initial));
    if (tempoStatus) tempoStatus.textContent = "3–6 秒后随机变奏 · 60–220 BPM";

    const travelMsForBpm = (bpm) => {
      const normalized = Math.max(0, Math.min(1, (bpm - 60) / 160));
      return 1900 - normalized * 300;
    };

    const triggerHit = (note, timeNow) => {
      if (note.element && note.element.isConnected) note.element.remove();
      beatEngine.notes = beatEngine.notes.filter((item) => item !== note);
      SoundEngine.beat(
        beatEngine.currentBpm,
        playerProfile.verified && playerProfile.pat
      );
      if (target) {
        target.classList.remove("is-hit");
        void target.offsetWidth;
        target.classList.add("is-hit");
      }
      if (timeNow - beatEngine.lastHaptic >= 180) {
        beatEngine.lastHaptic = timeNow;
        haptic("selection");
      }
    };

    const spawnNote = (hitAt, travelMs, timeNow) => {
      if (!notesLayer || !beatEngine) return;
      const element = document.createElement("i");
      element.className = "rhythm-note";
      notesLayer.appendChild(element);
      beatEngine.notes.push({
        element,
        hitAt,
        travelMs,
        spawnAt: hitAt - travelMs,
      });
    };

    const seedInitialNotes = () => {
      const period = 60000 / initial;
      const travel = travelMsForBpm(initial);
      spawnNote(now + travel, travel, now);
      for (let step = 1; step <= 16; step += 1) {
        const hitAt = now + travel - step * period;
        if (hitAt - now < 420) break;
        spawnNote(hitAt, travel, now);
      }
    };

    const chooseNewTempo = (timeNow) => {
      if (!beatEngine) return;
      let target = 60 + safeRandomIndex(161);
      for (let attempt = 0; attempt < 6 && Math.abs(target - beatEngine.currentBpm) < 15; attempt += 1) {
        target = 60 + safeRandomIndex(161);
      }
      beatEngine.fromBpm = beatEngine.currentBpm;
      beatEngine.targetBpm = target;
      beatEngine.transitionStart = timeNow;
      beatEngine.transitionDuration = randomBetween(900, 1800);
      beatEngine.nextChangeAt = timeNow + randomBetween(3000, 6000);
      beatEngine.statusUntil = beatEngine.transitionStart + beatEngine.transitionDuration;
      if (tempoStatus) tempoStatus.textContent = `正在变奏 → ${target} BPM`;
    };

    const renderBeat = () => {
      if (!beatEngine) return;
      const timeNow = performance.now();
      if (timeNow >= beatEngine.nextChangeAt) chooseNewTempo(timeNow);

      const transitionProgress = Math.max(
        0,
        Math.min(1, (timeNow - beatEngine.transitionStart) / beatEngine.transitionDuration)
      );
      const eased =
        transitionProgress < 0.5
          ? 4 * transitionProgress ** 3
          : 1 - ((-2 * transitionProgress + 2) ** 3) / 2;
      beatEngine.currentBpm =
        beatEngine.fromBpm +
        (beatEngine.targetBpm - beatEngine.fromBpm) * eased;

      if (timeNow >= beatEngine.statusUntil && tempoStatus) {
        const waitSeconds = Math.max(0, (beatEngine.nextChangeAt - timeNow) / 1000);
        tempoStatus.textContent = `${waitSeconds.toFixed(1)} 秒后再次变奏`;
      }
      if (tempoValue) tempoValue.textContent = String(Math.round(beatEngine.currentBpm));

      const deltaSeconds = Math.min(0.08, (timeNow - beatEngine.lastTime) / 1000);
      beatEngine.lastTime = timeNow;
      beatEngine.phase += deltaSeconds * (beatEngine.currentBpm / 60);
      if (beatEngine.phase >= 1) {
        beatEngine.phase %= 1;
        const travel = travelMsForBpm(beatEngine.currentBpm);
        spawnNote(timeNow + travel, travel, timeNow);
      }

      const distance = lane ? Math.max(0, lane.clientWidth - 42) : 0;
      let leadNote = null;
      let leadProgress = 0;
      for (const note of [...beatEngine.notes]) {
        const progress = (timeNow - note.spawnAt) / note.travelMs;
        if (progress >= 1) {
          triggerHit(note, timeNow);
          continue;
        }
        const clamped = Math.max(0, progress);
        if (note.element && note.element.isConnected) {
          note.element.style.transform = `translate3d(${(clamped * distance).toFixed(1)}px, -50%, 0) scale(${(0.88 + clamped * 0.16).toFixed(3)})`;
          note.element.style.opacity = String(0.42 + clamped * 0.58);
        }
        if (clamped > leadProgress) {
          leadProgress = clamped;
          leadNote = note;
        }
      }
      for (const note of beatEngine.notes) {
        if (note.element) note.element.classList.toggle("is-lead", note === leadNote);
      }

      const phase = leadNote ? leadProgress : 0;
      if (target) {
        target.style.transform = `translateY(-50%) scale(${(0.92 + phase * 0.14).toFixed(3)})`;
        target.style.boxShadow = `0 0 ${(7 + phase * 15).toFixed(1)}px rgba(213, 72, 64, ${(0.16 + phase * 0.34).toFixed(2)})`;
      }
      beatEngine.frame = window.requestAnimationFrame(renderBeat);
    };

    seedInitialNotes();
    beatEngine.frame = window.requestAnimationFrame(renderBeat);
  }

  function stopTimer(keepPaused = false) {
    if (!timer) return;
    stopBeat();
    if (timer.handle) window.clearInterval(timer.handle);
    if (timer.deadline) {
      timer.remaining = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
    }
    if (keepPaused && timer.remaining > 0 && activeSheetMode === "task") {
      state.paused = {
        index: timer.index,
        remaining: timer.remaining,
        total: timer.total,
        purpose: timer.purpose,
        echoSource: timer.echoSource || null,
        usedRefuge: Boolean(timer.usedRefuge),
        ...(typeof timer.getRuntime === "function" ? timer.getRuntime() : {}),
      };
    }
    timer = null;
  }

  function startTimer(config) {
    stopTimer(false);
    timer = {
      index: config.index,
      total: config.total,
      remaining: config.remaining,
      purpose: config.purpose || "task",
      echoSource: config.echoSource || null,
      usedRefuge: Boolean(config.usedRefuge),
      getRuntime: config.getRuntime || null,
      deadline: Date.now() + config.remaining * 1000,
      handle: null,
    };
    const onDone = config.onDone;
    let lastTickSecond = null;
    const update = () => {
      if (!timer) return;
      const remaining = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
      timer.remaining = remaining;
      updateTimerUI(remaining, timer.total, timer.purpose);
      if (
        timer.purpose !== "repent" &&
        !config.suppressCountdown &&
        remaining > 0 &&
        remaining !== lastTickSecond
      ) {
        lastTickSecond = remaining;
        SoundEngine.countdownTick(remaining);
      }
      if (typeof config.onTick === "function") {
        config.onTick(remaining, timer.total);
      }
      if (remaining <= 0) {
        const finished = timer;
        if (finished.handle) window.clearInterval(finished.handle);
        timer = null;
        haptic("notification", "success");
        SoundEngine.tone(720, 0.22, "sine", 0.13, 0, 0.92);
        SoundEngine.tone(960, 0.26, "sine", 0.11, 0.09, 0.94);
        onDone(finished);
      }
    };
    updateTimerUI(config.remaining, config.total, timer.purpose);
    timer.handle = window.setInterval(update, 250);
    update();
  }

  function openSheet({ mode, kicker, title, html, onMount }) {
    activeSheetMode = mode;
    ui.sheetKicker.textContent = kicker;
    ui.sheetTitle.textContent = title;
    ui.sheetBody.innerHTML = html;
    ui.sheetBody.scrollTop = 0;
    ui.sheetLayer.hidden = false;
    if (typeof onMount === "function") onMount();
  }

  function closeSheet({ fromBackdrop = false } = {}) {
    if (activeSheetMode === "task" && state.activeIndex >= 0 && state.cells[state.activeIndex] === 0) {
      if (timer) {
        stopTimer(true);
      } else if (executionSnapshot) {
        state.paused = {
          index: state.activeIndex,
          ...executionSnapshot,
        };
      }
    } else {
      stopTimer(false);
    }
    executionSnapshot = null;
    ui.sheetLayer.hidden = true;
    activeSheetMode = "";
    renderControls();
    saveState();
    if (fromBackdrop) haptic("selection");
  }

  function openModal(config) {
    modalConfirm = config.onConfirm || null;
    modalCancel = config.onCancel || null;
    ui.modalMark.textContent = config.mark || "!";
    ui.modalKicker.textContent = config.kicker || "确认";
    ui.modalTitle.textContent = config.title || "操作确认";
    ui.modalText.textContent = config.text || "";
    ui.modalConfirm.textContent = config.confirmText || "确定";
    ui.modalCancel.textContent = config.cancelText || "取消";
    ui.modalLayer.hidden = false;
  }

  function closeModal() {
    ui.modalLayer.hidden = true;
    modalConfirm = null;
    modalCancel = null;
  }

  function tagHtml(task) {
    const tags = (task.tags || []).map((tag) => {
      const meta = TAG_COPY[tag];
      if (!meta) return "";
      return `<span class="tag ${meta.tone}">${meta.text}</span>`;
    });
    return tags.length ? `<div class="tag-row">${tags.join("")}</div>` : "";
  }

  function taskCopyHtml(task) {
    const meta = KIND_META[task.kind] || KIND_META.task;
    return `
      <div class="task-banner">
        <span class="task-index">NO. ${String(task.id).padStart(2, "0")}</span>
        <span class="task-state-tag">${meta.label}</span>
      </div>
      <article class="task-card">
        <p class="task-copy">${escapeHtml(task.text)}</p>
        ${task.tags && task.tags.includes("offline") ? '<p class="task-subnote">此项属于线下内容，应用不会要求或保存照片、视频或其他证明。</p>' : ""}
      </article>
      ${tagHtml(task)}
    `;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function renderSpecialSheet(task, index) {
    const meta = KIND_META[task.kind] || KIND_META.task;
    if (task.kind === "prank") {
      const eligible = getPrankTargets();
      const description = eligible.length
        ? `将重新打开最近 ${eligible.length} 个普通完成格。已经完成的对角线会受到保护。`
        : "当前没有可以被回退的普通完成格；本次捣蛋不产生额外影响。";
      openSheet({
        mode: "special",
        kicker: `特殊格 · NO.${String(task.id).padStart(2, "0")}`,
        title: meta.title,
        html: `
          <div class="task-card">
            <p class="task-copy">${escapeHtml(task.text)}</p>
          </div>
          <div class="special-panel">
            <strong>自动效果</strong>
            <p>${description}</p>
          </div>
          <div class="task-actions stacked">
            <button class="btn btn-primary" id="specialResolveBtn" type="button">接受捣蛋并继续</button>
            <button class="btn btn-ghost" id="specialSkipBtn" type="button">跳过此格</button>
          </div>
        `,
        onMount: () => {
          $("specialResolveBtn").addEventListener("click", () => {
            applyPrank();
            resolveCell(index, 1);
          });
          $("specialSkipBtn").addEventListener("click", () => openSkipSheet());
        },
      });
      return;
    }

    const onResolve = () => {
      if (task.kind === "refuge") {
        state.refuge = true;
        showToast("避难所已保存：下一次计时任务减半");
      }
      if (task.kind === "vow") {
        state.vowUntil = Date.now() + 5 * 24 * 60 * 60 * 1000;
        showToast("五日誓约已记录在本局进度中");
      }
      if (task.kind === "wallpaper") {
        state.wallpaperUntil = Date.now() + 24 * 60 * 60 * 1000;
        showToast("24 小时壁纸记录已写入本局");
      }
      resolveCell(index, 1);
    };

    if (task.kind === "inspection" || task.kind === "vow" || task.kind === "wallpaper") {
      openSheet({
        mode: "task",
        kicker: `特殊格 · NO.${String(task.id).padStart(2, "0")}`,
        title: meta.title,
        html: `
          ${taskCopyHtml(task)}
          <div class="special-panel">
            <strong>${meta.title}</strong>
            <p>${meta.short}</p>
          </div>
          <div class="task-actions">
            <button class="btn btn-primary" id="singleCompleteBtn" type="button">标记为已完成</button>
            <button class="btn btn-ghost" id="singleSkipBtn" type="button">跳过此格</button>
          </div>
        `,
        onMount: () => {
          $("singleCompleteBtn").addEventListener("click", onResolve);
          $("singleSkipBtn").addEventListener("click", () => openSkipSheet());
        },
      });
      return;
    }

    openSheet({
      mode: "task",
      kicker: `特殊格 · NO.${String(task.id).padStart(2, "0")}`,
      title: meta.title,
      html: `
        <div class="task-card">
          <p class="task-copy">${escapeHtml(task.text)}</p>
        </div>
        <div class="special-panel">
          <strong>${meta.short}</strong>
          <p>收下后，下一次包含时长的普通任务会按 50% 时间执行，最低不少于 30 秒。</p>
        </div>
        <div class="task-actions">
          <button class="btn btn-primary" id="specialResolveBtn" type="button">收下避难资格</button>
          <button class="btn btn-ghost" id="specialSkipBtn" type="button">跳过此格</button>
        </div>
      `,
      onMount: () => {
        $("specialResolveBtn").addEventListener("click", onResolve);
        $("specialSkipBtn").addEventListener("click", () => openSkipSheet());
      },
    });
  }

  function renderTaskSheet(index) {
    const task = currentTask(index);
    if (!task) return;
    if (task.kind !== "task") {
      renderSpecialSheet(task, index);
      return;
    }

    const paused = pausedFor(index);
    if (paused && paused.purpose === "echo" && Number.isInteger(paused.echoSource)) {
      openEchoSheet(paused.echoSource, paused);
      return;
    }
    renderExecutableTaskSheet({
      index,
      task,
      purpose: "task",
      factor: 1,
      sourceIndex: null,
      resumeData: paused,
      kicker: `第 ${String(task.id).padStart(2, "0")} 格 · ${executionLabel(task)}`,
      title: task.title || "执行任务",
      onComplete: () => resolveCell(index, 1),
    });
  }

  function executionLabel(task) {
    const type = task.exec && task.exec.type;
    const labels = {
      timer: "倒计时",
      rhythm: "节拍任务",
      count: "次数任务",
      edge: "边缘任务",
      interval: "间歇节拍",
      manual: "状态确认",
      special: "特殊格",
    };
    return labels[type] || "任务";
  }

  function renderExecutableTaskSheet(options) {
    const {
      index,
      task,
      purpose,
      factor,
      sourceIndex,
      resumeData,
      kicker,
      title,
      onComplete,
    } = options;
    const exec = task.exec || { type: task.duration > 0 ? "timer" : "manual" };
    const execType = exec.type;
    const scaledDuration = Math.max(0, Number(exec.duration || task.duration || 0) * factor);
    const target = exec.target ? Math.max(1, Math.round(exec.target * factor)) : 0;
    const unit = exec.unit || "次";
    const pendingRefuge =
      purpose === "task" &&
      scaledDuration > 0 &&
      state.refuge &&
      (!resumeData || !resumeData.usedRefuge);
    const effectiveDuration = pendingRefuge
      ? Math.max(30, Math.ceil(scaledDuration / 2))
      : scaledDuration;
    const total = resumeData && Number.isFinite(resumeData.total)
      ? resumeData.total
      : effectiveDuration;
    const remaining = resumeData && Number.isFinite(resumeData.remaining)
      ? resumeData.remaining
      : total;
    const resumeCount = resumeData && Number.isFinite(resumeData.count)
      ? resumeData.count
      : 0;
    const resumeEdges = resumeData && Number.isFinite(resumeData.edges)
      ? resumeData.edges
      : 0;
    const usedRefuge = Boolean(resumeData && resumeData.usedRefuge);
    const paused = Boolean(resumeData);
    const bpm = Math.max(30, Math.min(210, Number(exec.bpm) || (execType === "interval" ? 120 : 80)));
    const isTimed = total > 0 && ["timer", "rhythm", "edge", "interval"].includes(execType);
    const needsEdgeCounter = ["edge", "interval"].includes(execType);
    const step = Math.max(1, Math.min(10, Math.ceil(target / 18)));

    executionSnapshot = {
      purpose,
      execType,
      sourceIndex,
      count: resumeCount,
      edges: resumeEdges,
      remaining,
      total,
      usedRefuge,
    };

    const panel = (() => {
      if (execType === "count") {
        return `
          <div class="execution-panel count-panel">
            <div class="count-readout">
              <span>已完成</span>
              <b><i id="countValue">${resumeCount}</i><small> / ${target} ${unit}</small></b>
            </div>
            <div class="exec-progress"><i id="execProgress" style="width:${Math.min(100, (resumeCount / target) * 100)}%"></i></div>
            <div class="count-controls">
              <button class="count-btn" id="countMinus" type="button" ${resumeCount <= 0 ? "disabled" : ""}>− 1</button>
              <button class="count-btn strong" id="countPlusOne" type="button">+ 1</button>
              <button class="count-btn strong" id="countPlusStep" type="button">+ ${Math.min(step, Math.max(1, target - resumeCount))}</button>
            </div>
            <p>按任务文本完成动作，次数到达 ${target / factor} 后点击完成。回响模式会自动把目标翻倍。</p>
          </div>
        `;
      }
      if (execType === "manual") {
        return `
          <div class="special-panel execution-manual">
            <strong>按状态完成</strong>
            <p>${escapeHtml(exec.action || "完成文本中的状态后，由你自行确认。")} 本格不使用固定倒计时，也不会读取摄像头或相册。</p>
          </div>
        `;
      }
      const beatPanel =
        execType === "rhythm" || execType === "interval"
          ? `
            <div class="beat-meter beat-lane-panel">
              <div class="beat-lane-head">
                <b><i id="tempoValue">${bpm}</i> BPM</b>
                <small id="tempoStatus">${execType === "interval" ? "工作阶段随机变奏，休息阶段停拍" : "3–6 秒后随机变奏 · 60–220 BPM"}</small>
              </div>
              <div class="rhythm-lane" id="rhythmLane" aria-hidden="true">
                <span class="rhythm-guide"></span>
                <span class="rhythm-tick t1"></span>
                <span class="rhythm-tick t2"></span>
                <span class="rhythm-tick t3"></span>
                <div class="rhythm-notes" id="rhythmNotes"></div>
                <i class="rhythm-target" id="rhythmTarget"></i>
              </div>
            </div>
          `
          : "";
      const edgePanel = needsEdgeCounter
        ? `
          <div class="edge-panel">
            <div>
              <span>${execType === "interval" ? "间歇边缘" : "边缘进度"}</span>
              <b><i id="edgeValue">${resumeEdges}</i><small> / ${target} 次</small></b>
            </div>
            <button class="edge-hit-btn" id="edgeHitBtn" type="button" disabled>到达边缘 +1</button>
          </div>
        `
        : "";
      const intervalPanel =
        execType === "interval"
          ? `
            <div class="interval-panel">
              <span>当前阶段</span>
              <b id="intervalPhaseText">${paused ? "已暂停" : "等待开始"}</b>
              <small id="intervalCycleText">撸 ${exec.work || 10} 秒 / 停 ${exec.rest || 5} 秒</small>
            </div>
          `
          : "";
      return `
        <div class="timer-card${beatPanel || intervalPanel || edgePanel ? " has-aux" : ""}">
          <div class="timer-ring" id="timerRing" style="--progress:${total ? (remaining / total) * 360 : 0}deg">
            <div class="timer-ring-inner">
              <span class="timer-display" id="timerDisplay">${formatTime(remaining)}</span>
            </div>
          </div>
          <div class="timer-copy">
            <strong>${paused ? "任务已暂停" : pendingRefuge ? "避难所将生效" : execType === "edge" ? "边缘任务计时" : "任务倒计时"}</strong>
            <p>${pendingRefuge ? "开始后本任务时长减半，并消耗本局避难资格。" : needsEdgeCounter ? "倒计时是本次任务的时限；达到规定边缘次数后才可完成。" : "开始后可以收起并暂停，剩余时间会保存在本局进度中。"}</p>
          </div>
          ${beatPanel}
          ${intervalPanel}
          ${edgePanel}
        </div>
        <div class="tag-row">
          <span class="tag safe">安全词：停</span>
          ${pendingRefuge ? '<span class="tag">避难所 −50%</span>' : ""}
          ${factor === 2 ? '<span class="tag">回响 ×2</span>' : ""}
        </div>
      `;
    })();

    const primaryLabel =
      execType === "count"
        ? "次数达到后完成"
        : execType === "manual"
          ? "完成并确认"
          : paused
            ? "继续执行"
            : "开始执行";

    openSheet({
      mode: "task",
      kicker,
      title,
      html: `
        ${taskCopyHtml(task)}
        ${panel}
        <div class="task-actions">
          <button class="btn btn-primary" id="taskPrimaryBtn" type="button">${primaryLabel}</button>
          <button class="btn btn-ghost" id="taskSkipBtn" type="button">跳过本格</button>
        </div>
        <p class="sheet-note">关闭页面会暂停并保存当前计数或剩余时间。任何时候都可以选择跳过或安全终止。</p>
      `,
      onMount: () => {
        const primary = $("taskPrimaryBtn");
        const skip = $("taskSkipBtn");
        skip.addEventListener("click", () => openSkipSheet());

        if (execType === "manual") {
          primary.addEventListener("click", onComplete);
          return;
        }

        if (execType === "count") {
          let count = resumeCount;
          const value = $("countValue");
          const progress = $("execProgress");
          const plusStep = $("countPlusStep");
          const minus = $("countMinus");
          const sync = () => {
            count = Math.max(0, Math.min(target, count));
            value.textContent = String(count);
            progress.style.width = `${Math.min(100, (count / target) * 100)}%`;
            minus.disabled = count <= 0;
            plusStep.textContent = `+ ${Math.min(step, Math.max(1, target - count))}`;
            primary.disabled = count < target;
            primary.textContent = count >= target ? "次数完成 · 盖章" : `还差 ${target - count} ${unit}`;
            executionSnapshot = {
              purpose,
              execType: "count",
              sourceIndex,
              count,
              total: target,
              remaining: 0,
              edges: 0,
              usedRefuge: false,
            };
          };
          $("countPlusOne").addEventListener("click", () => {
            count += 1;
            sync();
            haptic("selection");
          });
          plusStep.addEventListener("click", () => {
            count += Math.min(step, Math.max(1, target - count));
            sync();
            haptic("selection");
          });
          minus.addEventListener("click", () => {
            count -= 1;
            sync();
          });
          primary.addEventListener("click", () => {
            if (count >= target) onComplete();
          });
          sync();
          return;
        }

        let running = false;
        let ready = false;
        let expired = false;
        let edges = resumeEdges;
        let phase = paused ? "paused" : "idle";
        let lastPhase = "";
        let runRemaining = remaining;
        let runTotal = total;
        let refugeUsed = usedRefuge;
        const primaryButton = $("taskPrimaryBtn");
        const edgeButton = $("edgeHitBtn");
        const intervalPhase = $("intervalPhaseText");

        const syncEdge = () => {
          if ($("edgeValue")) $("edgeValue").textContent = String(edges);
          executionSnapshot = {
            purpose,
            execType,
            sourceIndex,
            count: 0,
            edges,
            remaining: timer ? timer.remaining : runRemaining,
            total: runTotal,
            usedRefuge: refugeUsed,
          };
        };

        const finishByEdge = () => {
          ready = true;
          running = false;
          if (timer) stopTimer(false);
          if (edgeButton) edgeButton.disabled = true;
          if (primaryButton) {
            primaryButton.disabled = false;
            primaryButton.textContent = "已达到边缘 · 完成本格";
          }
          if (intervalPhase) intervalPhase.textContent = "边缘完成";
          syncEdge();
          haptic("notification", "success");
          playTone(600, 0.14, "sine", 0.04);
        };

        const updateIntervalPhase = (remainingNow) => {
          if (execType !== "interval") return;
          const elapsed = Math.max(0, runTotal - remainingNow);
          const work = Math.max(1, Number(exec.work) || 10);
          const rest = Math.max(1, Number(exec.rest) || 5);
          const cycle = work + rest;
          const inCycle = elapsed % cycle;
          const currentPhase = inCycle < work ? "work" : "rest";
          phase = currentPhase;
          const phaseLeft = currentPhase === "work" ? work - inCycle : cycle - inCycle;
          const cycleNumber = Math.floor(elapsed / cycle) + 1;
          if (intervalPhase) {
            intervalPhase.textContent =
              currentPhase === "work"
                ? `撸动 · 剩 ${Math.ceil(phaseLeft)} 秒`
                : `停手 · 剩 ${Math.ceil(phaseLeft)} 秒`;
          }
          const cycleText = $("intervalCycleText");
          if (cycleText) cycleText.textContent = `第 ${cycleNumber} 轮 · 撸 ${work} 秒 / 停 ${rest} 秒`;
          if (edgeButton) {
            edgeButton.disabled = !running || currentPhase !== "work" || edges >= target;
          }
          if (lastPhase !== currentPhase) {
            lastPhase = currentPhase;
            if (currentPhase === "work") {
              if (intervalPhase) intervalPhase.classList.remove("is-rest");
              startBeat(120);
            } else {
              stopBeat();
              if (intervalPhase) intervalPhase.classList.add("is-rest");
            }
          }
        };

        const startExecution = () => {
          if (ready) {
            onComplete();
            return;
          }
          if (running) return;
          running = true;
          expired = false;
          primaryButton.disabled = true;
          primaryButton.textContent = execType === "edge" ? "边缘任务进行中…" : "执行中…";
          if (purpose === "task" && state.refuge && !refugeUsed && runTotal > 0) {
            if (!paused) {
              runTotal = Math.max(30, Math.ceil(scaledDuration / 2));
              runRemaining = runTotal;
            }
            refugeUsed = true;
            state.refuge = false;
            showToast("避难所已生效：本任务时长 −50%");
            const ring = $("timerRing");
            if (ring) ring.style.setProperty("--progress", "360deg");
          }
          if (execType === "rhythm") startBeat(bpm);
          if (execType === "interval") startBeat(120);
          startTimer({
            index,
            total: runTotal,
            remaining: runRemaining,
            purpose: "task",
            echoSource: sourceIndex,
            usedRefuge: refugeUsed,
            suppressCountdown:
              execType === "rhythm" || execType === "interval",
            getRuntime: () => ({
              execType,
              edges,
              remaining: timer ? timer.remaining : runRemaining,
              total: runTotal,
              usedRefuge: refugeUsed,
              sourceIndex,
            }),
            onTick: (remainingNow) => {
              runRemaining = remainingNow;
              if (execType === "interval") updateIntervalPhase(remainingNow);
              syncEdge();
            },
            onDone: () => {
              running = false;
              expired = true;
              stopBeat();
              if (edgeButton) edgeButton.disabled = true;
              if (execType === "timer" || execType === "rhythm") {
                ready = true;
                primaryButton.disabled = false;
                primaryButton.textContent = "时间到 · 完成并盖章";
              } else if (edges >= target) {
                ready = true;
                primaryButton.disabled = false;
                primaryButton.textContent = "边缘完成 · 盖章";
              } else {
                ready = false;
                primaryButton.disabled = true;
                primaryButton.textContent = "时间到 · 未达到边缘次数";
              }
              syncEdge();
            },
          });
          state.paused = null;
          saveState();
          if (edgeButton) edgeButton.disabled = !(execType === "edge" || phase === "work");
          updateIntervalPhase(runRemaining);
        };

        primaryButton.addEventListener("click", startExecution);
        if (edgeButton) {
          edgeButton.addEventListener("click", () => {
            if (!running || edges >= target) return;
            if (execType === "interval" && phase !== "work") return;
            edges += 1;
            syncEdge();
            haptic("impact", "medium");
            if (edges >= target) finishByEdge();
          });
        }
        if (paused) {
          primaryButton.disabled = false;
          primaryButton.textContent = "继续执行";
          executionSnapshot = {
            purpose,
            execType,
            sourceIndex,
            count: 0,
            edges,
            remaining,
            total,
            usedRefuge: refugeUsed,
          };
        }
      },
    });
  }

  function openTaskSheet(index) {
    state.activeIndex = index;
    renderAll();
    saveState();
    renderTaskSheet(index);
  }

  async function drawNextCell() {
    if (drawing || ceremonyRunning) return;
    if (state.won) {
      showResultSheet();
      return;
    }
    if (state.activeIndex >= 0 && state.cells[state.activeIndex] === 0) {
      renderTaskSheet(state.activeIndex);
      return;
    }
    const available = state.cells
      .map((value, index) => (value === 0 ? index : -1))
      .filter((index) => index >= 0);
    if (!available.length) {
      showToast("已经没有可以抽取的格子");
      return;
    }

    drawing = true;
    state.activeIndex = -1;
    ui.drawBtn.disabled = true;
    ui.boardWrap.classList.remove("is-scanning");
    void ui.boardWrap.offsetWidth;
    ui.boardWrap.classList.add("is-scanning");
    haptic("impact", "light");
    SoundEngine.tone(240, 0.09, "triangle", 0.09, 0, 0.7);
    const steps = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 10;
    let last = -1;
    for (let step = 0; step < steps; step += 1) {
      last = available[safeRandomIndex(available.length)];
      state.activeIndex = last;
      renderBoard();
      SoundEngine.tone(
        300 + step * 34,
        0.04,
        "square",
        0.045 + step * 0.006,
        0,
        0.86
      );
      await sleep(step < steps - 2 ? 54 : 86);
    }
    drawing = false;
    const finalIndex = available[safeRandomIndex(available.length)];
    state.activeIndex = finalIndex;
    state.drawnOrder.push(finalIndex + 1);
    if (state.drawnOrder.length > 80) state.drawnOrder = state.drawnOrder.slice(-80);
    renderAll();
    const cell = ui.board.querySelector(`[data-index="${finalIndex}"]`);
    if (cell) cell.classList.add("is-special-hit");
    ui.boardWrap.classList.remove("is-scanning");
    haptic("impact", "medium");
    SoundEngine.drawLock(playerProfile.verified && playerProfile.pat);
    await sleep(360);
    ui.drawBtn.disabled = false;
    renderControls();
    renderTaskSheet(finalIndex);
    saveState();
  }

  function openSkipSheet() {
    stopTimer(true);
    const index = state.activeIndex;
    if (index < 0 || state.cells[index] !== 0) return;
    const lastNormal = state.completedOrder
      .slice()
      .reverse()
      .find((candidate) => {
        const task = TASKS[candidate];
        return task && task.kind === "task" && state.cells[candidate] === 1;
      });
    const echoAvailable = Number.isInteger(lastNormal);
    openSheet({
      mode: "skip",
      kicker: "跳过当前格",
      title: "选择跳过方式",
      html: `
        <div class="skip-options">
          <button class="skip-option" id="skipRepent" type="button">
            <span class="skip-mark">悔</span>
            <span><b>忏悔跳过</b><small>双手背后跪姿，完成 2 分钟忏悔计时。</small></span>
            <span>2:00</span>
          </button>
          <button class="skip-option" id="skipPermit" type="button" ${state.permits <= 0 ? "disabled" : ""}>
            <span class="skip-mark">许</span>
            <span><b>使用特别许可</b><small>消耗一张本局特别许可券，立即标记为跳过。</small></span>
            <span>${state.permits} 张</span>
          </button>
          <button class="skip-option" id="skipEcho" type="button" ${echoAvailable ? "" : "disabled"}>
            <span class="skip-mark">响</span>
            <span><b>双倍完成上一次任务</b><small>${echoAvailable ? `回响 NO.${String(lastNormal + 1).padStart(2, "0")}，按双倍时间或次数执行。` : "没有可回响的普通完成任务。"}</small></span>
            <span>×2</span>
          </button>
        </div>
        <p class="sheet-note">跳过会记为已处理，并计入对角线进度。请选择自己愿意承担的方式；关闭页面不会跳过本格。</p>
      `,
      onMount: () => {
        $("skipRepent").addEventListener("click", openRepentSheet);
        $("skipPermit").addEventListener("click", () => {
          if (state.permits <= 0) return;
          state.permits -= 1;
          state.permitsUsed += 1;
          resolveCell(index, 2, { skipKind: "permit" });
        });
        $("skipEcho").addEventListener("click", () => openEchoSheet(lastNormal));
      },
    });
  }

  function openRepentSheet() {
    const index = state.activeIndex;
    if (index < 0) return;
    openSheet({
      mode: "repent",
      kicker: "忏悔跳过",
      title: "两分钟忏悔",
      html: `
        <div class="repent-stage">
          <div class="repent-seal">悔</div>
          <strong>跪姿完成忏悔计时</strong>
          <div class="repent-timer" id="repentTimer">${formatTime(REPENT_SECONDS)}</div>
          <p>计时结束后，本格将记录为“忏悔跳过”。你可以随时关闭并暂停，也可以返回重新选择其他跳过方式。</p>
        </div>
        <div class="task-actions stacked">
          <button class="btn btn-primary" id="repentStartBtn" type="button">开始忏悔</button>
          <button class="btn btn-ghost" id="repentBackBtn" type="button">返回选择跳过方式</button>
        </div>
      `,
      onMount: () => {
        const start = $("repentStartBtn");
        let running = false;
        start.addEventListener("click", () => {
          if (running) return;
          running = true;
          start.disabled = true;
          start.textContent = "忏悔进行中…";
          haptic("impact", "medium");
          playTone(230, 0.18, "triangle", 0.035);
          startTimer({
            index,
            total: REPENT_SECONDS,
            remaining: REPENT_SECONDS,
            purpose: "repent",
            onDone: () => resolveCell(index, 2, { skipKind: "repent" }),
          });
        });
        $("repentBackBtn").addEventListener("click", () => {
          stopTimer(false);
          openSkipSheet();
        });
      },
    });
  }

  function openEchoSheet(sourceIndex, resumeData = null) {
    const index = state.activeIndex;
    const sourceTask = TASKS[sourceIndex];
    if (index < 0 || !sourceTask) return;
    renderExecutableTaskSheet({
      index,
      task: sourceTask,
      purpose: "echo",
      factor: 2,
      sourceIndex,
      resumeData,
      kicker: `双倍回响 · 第 ${String(sourceTask.id).padStart(2, "0")} 格`,
      title: `双倍：${sourceTask.title || "上一个任务"}`,
      onComplete: () => resolveCell(index, 2, { skipKind: "echo" }),
    });
  }

  function getPrankTargets() {
    const protectedSet = protectedCompletedCells();
    const candidates = state.completedOrder
      .slice()
      .reverse()
      .filter((index) => {
        const task = TASKS[index];
        return (
          task &&
          task.kind === "task" &&
          state.cells[index] === 1 &&
          !protectedSet.has(index)
        );
      });
    return candidates.slice(0, 3);
  }

  function applyPrank() {
    const targets = getPrankTargets();
    targets.forEach((index) => {
      state.cells[index] = 0;
      state.completedOrder = state.completedOrder.filter((value) => value !== index);
      delete state.skippedKinds[index];
    });
    if (targets.length) {
      showToast(`${targets.length} 个完成格已被重新打开`, 2300);
      haptic("notification", "warning");
    } else {
      showToast("通关线路受保护，本次捣蛋没有生效");
    }
  }

  function checkLineBonus() {
    const lines = getLineState();
    let bonus = false;
    if (lines.main.complete && !state.lineBonus.main) {
      state.lineBonus.main = true;
      bonus = true;
    }
    if (lines.anti.complete && !state.lineBonus.anti) {
      state.lineBonus.anti = true;
      bonus = true;
    }
    if (bonus) {
      const before = state.permits;
      state.permits = Math.min(3, state.permits + 1);
      if (state.permits > before) showToast("一条对角线已完成：获得 1 张特别许可");
      else showToast("一条对角线已完成");
    }
  }

  async function resolveCell(index, status, options = {}) {
    if (index < 0 || state.cells[index] !== 0 || ceremonyRunning) return;
    ceremonyRunning = true;
    stopTimer(false);
    executionSnapshot = null;
    const task = TASKS[index];
    const cell = ui.board.querySelector(`[data-index="${index}"]`);
    const isPat = playerProfile.verified && playerProfile.pat;
    const sheet = $("sheet");
    if (sheet) sheet.classList.add("is-closing");
    await sleep(160);
    ui.sheetLayer.hidden = true;
    if (sheet) sheet.classList.remove("is-closing");
    activeSheetMode = "";
    if (cell) cell.classList.add("is-sealing");

    let ceremonyMark = "赎";
    if (status === 1) {
      ceremonyMark = (KIND_META[task && task.kind] || KIND_META.task).done;
    } else {
      ceremonyMark =
        (SKIP_META[options.skipKind || "repent"] || SKIP_META.repent).mark;
    }
    ui.sealBurst.textContent = ceremonyMark;
    ui.sealCeremony.classList.toggle("is-skip", status !== 1);
    ui.sealCeremony.hidden = false;
    ui.sealCeremony.classList.remove("is-running");
    void ui.sealCeremony.offsetWidth;
    ui.sealCeremony.classList.add("is-running");

    await sleep(status === 1 ? 390 : 240);
    if (status === 1) {
      SoundEngine.complete(isPat);
      haptic("impact", isPat ? "heavy" : "medium");
      window.setTimeout(() => haptic("notification", "success"), isPat ? 130 : 90);
      if (isPat) window.setTimeout(() => haptic("impact", "medium"), 230);
    } else {
      SoundEngine.tone(190, 0.18, "triangle", 0.16, 0, 0.5);
      SoundEngine.noise(0.08, 0.11);
      haptic("notification", "warning");
    }

    state.cells[index] = status;
    state.activeIndex = -1;
    state.paused = null;
    if (status === 2) {
      state.skippedKinds[index] = options.skipKind || "repent";
    } else {
      delete state.skippedKinds[index];
      if (task && task.kind === "task") {
        state.completedOrder = state.completedOrder.filter((value) => value !== index);
        state.completedOrder.push(index);
        if (state.completedOrder.length > 49) state.completedOrder.shift();
      }
    }
    if (status === 1 && task && task.exec && task.exec.effect === "urine_rule") {
      state.urineRule = true;
      showToast("排尿规则已生效：先完成 2 次边缘");
    }
    checkLineBonus();
    renderAll();
    saveState(true);

    await sleep(status === 1 ? (isPat ? 620 : 430) : 260);
    if (cell) cell.classList.remove("is-sealing");
    ui.sealCeremony.classList.remove("is-running");
    ui.sealCeremony.hidden = true;
    ceremonyRunning = false;

    const lines = getLineState();
    if (lines.win) {
      state.won = true;
      state.finishedAt = Date.now();
      renderAll();
      saveState(true);
      window.setTimeout(showResultSheet, isPat ? 1150 : 850);
    } else {
      renderControls();
      window.setTimeout(() => {
        if (!ui.sheetLayer.hidden || !ui.modalLayer.hidden) return;
        const next = state.cells.filter((value) => value === 0).length;
        if (next) showToast(status === 1 ? "任务已盖章，继续抽取下一格" : "本格已记录为跳过");
      }, 260);
    }
  }

  function showResultSheet() {
    stopTimer(false);
    const resolved = state.cells.filter(Boolean).length;
    const completed = state.cells.filter((value) => value === 1).length;
    const skipped = state.cells.filter((value) => value === 2).length;
    const elapsedSeconds = state.startedAt
      ? Math.max(0, Math.floor(((state.finishedAt || Date.now()) - state.startedAt) / 1000))
      : 0;
    const hours = Math.floor(elapsedSeconds / 3600);
    const minutes = Math.floor((elapsedSeconds % 3600) / 60);
    openSheet({
      mode: "result",
      kicker: "自我救赎",
      title: "两条对角线全部完成",
      html: `
        <div class="result-head">
          <div class="result-seal">赎</div>
          <h3>你完成了这一局自我救赎</h3>
          <p>${new Date(state.finishedAt || Date.now()).toLocaleString("zh-CN", { hour12: false })}</p>
        </div>
        <div class="result-grid">
          <div><span>已完成</span><b>${resolved} / 49</b></div>
          <div><span>完成 / 跳过</span><b>${completed} / ${skipped}</b></div>
          <div><span>特别许可使用</span><b>${state.permitsUsed} 张</b></div>
          <div><span>总用时</span><b>${hours ? `${hours}时 ` : ""}${minutes}分</b></div>
          <div><span>XPID</span><b>${playerProfile.verified ? `XP-${playerProfile.xpid}` : "未同步"}</b></div>
          <div><span>等级 / 身份</span><b>${playerProfile.verified ? `LV${playerProfile.lv}${playerProfile.pat ? " · PAT" : ""}` : "未同步"}</b></div>
        </div>
        <p class="result-note">这条记录只代表你完成了本局两条对角线。应用不会因此强制施加禁欲、惩罚或现实指令。</p>
        <div class="task-actions stacked">
          <button class="btn btn-primary" id="sendResultBtn" type="button">把本局战绩交回 Bot</button>
          <button class="btn btn-ghost" id="newGameBtn" type="button">重新开始一局</button>
          <button class="btn btn-quiet" id="stayResultBtn" type="button">留在这份证明</button>
        </div>
      `,
      onMount: () => {
        $("sendResultBtn").addEventListener("click", sendResultToBot);
        $("newGameBtn").addEventListener("click", () => {
          openModal({
            mark: "新",
            kicker: "重新开始",
            title: "重新开始一局？",
            text: "当前这份救赎证明会被新进度覆盖。已经交回 Bot 的战绩不受影响。",
            confirmText: "开始新一局",
            onConfirm: () => {
              state = createState();
              saveState(true);
              closeSheet();
              renderAll();
              showToast("新的忏悔录已经开始");
            },
          });
        });
        $("stayResultBtn").addEventListener("click", closeSheet);
      },
    });
  }

  function buildResultPayload() {
    const elapsedSeconds = state.startedAt
      ? Math.max(0, Math.floor(((state.finishedAt || Date.now()) - state.startedAt) / 1000))
      : 0;
    return {
      type: "niumiu_redemption_result",
      version: STATE_VERSION,
      tgUserId: playerProfile.verified
        ? playerProfile.uid
        : telegramUser
          ? telegramUser.id
          : null,
      xpid: playerProfile.verified ? playerProfile.xpid : null,
      level: playerProfile.verified ? playerProfile.lv : null,
      pat: playerProfile.verified ? playerProfile.pat : null,
      board: "hard49",
      result: state.won ? "clear" : "ended",
      resolved: state.cells.filter(Boolean).length,
      completed: state.cells.filter((value) => value === 1).length,
      skipped: state.cells.filter((value) => value === 2).length,
      permitsUsed: state.permitsUsed,
      elapsedSeconds,
      finishedAt: state.finishedAt,
    };
  }

  function sendResultToBot() {
    const payload = JSON.stringify(buildResultPayload());
    if (!inTelegram || !tg || typeof tg.sendData !== "function") {
      showToast("请从 Bot 的 web_app 键盘按钮进入后再发送");
      return;
    }
    try {
      tg.sendData(payload);
    } catch (error) {
      console.warn("sendData rejected:", error);
      openModal({
        mark: "!",
        kicker: "发送失败",
        title: "当前入口不支持回传",
        text: "sendData 只能在通过 Bot 的 web_app 键盘按钮启动 Mini App 时使用。请返回 Bot 重新进入。",
        confirmText: "知道了",
        cancelText: "关闭",
        onConfirm: closeModal,
        onCancel: closeModal,
      });
    }
  }

  function openRulesSheet() {
    openSheet({
      mode: "info",
      kicker: "玩法说明",
      title: "忏悔录规则",
      html: `
        <div class="rules-copy">
          <div class="rule-block">
            <h3>通关目标</h3>
            <p>主对角线与副对角线共包含 13 个不同格子。完成或按规则跳过其中的格子，两条对角线全部完成后，本局才算完成自我救赎。</p>
          </div>
          <div class="rule-block">
            <h3>抽取与计时</h3>
            <p>每局只从未处理的格子中抽取，不重复放回。任务会按照文本实际显示倒计时、节拍、次数、边缘次数或间歇节拍，不会只给一个空泛的完成按钮。</p>
          </div>
          <div class="rule-block">
            <h3>三种跳过方式</h3>
            <ul>
              <li>忏悔跳过：完成 2 分钟跪姿忏悔计时。</li>
              <li>特别许可：消耗一张本局许可券，初始为 3 张。</li>
              <li>双倍回响：将最近一个普通任务按双倍时长或次数执行。</li>
            </ul>
          </div>
          <div class="rule-block">
            <h3>特殊格</h3>
            <ul>
              <li>避：下一次计时任务时长减半。</li>
              <li>厄：重新打开最近三个普通完成格，已经完成的对角线受保护。</li>
              <li>检 / 誓 / 壁：属于线下任务或持续任务，应用不收集证明。</li>
            </ul>
          </div>
          <div class="rule-block">
            <h3>永恒者视觉特权</h3>
            <p>PAT 玩家可以开启永恒者星环、专属银印和星辉动效。特权只改变视觉，不改变抽格概率、任务内容、特别许可数量或通关条件。</p>
          </div>
          <div class="rule-block">
            <h3>安全边界</h3>
            <p>“停”是永久有效的安全词。应用不会自动上传照片、视频，不会强制惩罚，也不会替玩家设定现实中的禁欲期限。</p>
          </div>
        </div>
      `,
    });
  }

  function openGameMenu() {
    openSheet({
      mode: "info",
      kicker: "本局忏悔录",
      title: "暂停与设置",
      html: `
        <div class="menu-list">
          <button class="menu-item" id="menuRules" type="button"><span><b>完整规则</b><small>查看胜负、跳过、特殊格与安全边界</small></span><span>→</span></button>
          <button class="menu-item" id="menuHome" type="button"><span><b>暂停并返回主菜单</b><small>当前进度立即写入本机与 CloudStorage</small></span><span>→</span></button>
          ${
            inTelegram
              ? `<button class="menu-item" id="menuFullscreen" type="button"><span><b>${tg && tg.isFullscreen ? "退出沉浸式全屏" : "进入沉浸式全屏"}</b><small>隐藏 Telegram 顶部栏并适配设备安全区域</small></span><span>${tg && tg.isFullscreen ? "全屏" : "半屏"}</span></button>`
              : ""
          }
          <button class="menu-item" id="menuSound" type="button"><span><b>${state.sound ? "关闭操作音效" : "开启操作音效"}</b><small>只影响抽格、盖章和完成提示</small></span><span>${state.sound ? "开" : "关"}</span></button>
          ${
            playerProfile.verified && playerProfile.pat
              ? `<button class="menu-item" id="menuPatEffects" type="button"><span><b>${state.patEffects ? "关闭永恒者视觉" : "开启永恒者视觉"}</b><small>星环、星辉和专属银印；不改变任务与概率</small></span><span>${state.patEffects ? "开" : "关"}</span></button>`
              : ""
          }
          <button class="menu-item" id="menuEnd" type="button"><span><b>终止本局</b><small>不会施加惩罚，可保留已处理记录</small></span><span>×</span></button>
        </div>
      `,
      onMount: () => {
        $("menuRules").addEventListener("click", openRulesSheet);
        $("menuHome").addEventListener("click", () => {
          if (timer) stopTimer(true);
          saveState(true);
          ui.sheetLayer.hidden = true;
          activeSheetMode = "";
          renderAll();
          showScreen("home");
        });
        $("menuSound").addEventListener("click", () => {
          state.sound = !state.sound;
          saveState();
          showToast(state.sound ? "操作音效已开启" : "操作音效已关闭");
          openGameMenu();
        });
        if ($("menuFullscreen")) {
          $("menuFullscreen").addEventListener("click", () => {
            if (!tg) return;
            if (tg.isFullscreen && typeof tg.exitFullscreen === "function") {
              try {
                const result = tg.exitFullscreen();
                if (result && typeof result.then === "function") {
                  result.then(() => {
                    syncFullscreenClass();
                    openGameMenu();
                  }).catch(() => showToast("退出全屏失败"));
                } else {
                  syncFullscreenClass();
                  openGameMenu();
                }
              } catch (_) {
                showToast("退出全屏失败");
              }
            } else {
              requestImmersiveMode(true);
              window.setTimeout(() => {
                syncFullscreenClass();
                openGameMenu();
              }, 320);
            }
          });
        }
        if ($("menuPatEffects")) {
          $("menuPatEffects").addEventListener("click", () => {
            state.patEffects = !state.patEffects;
            saveState();
            renderProfile();
            showToast(state.patEffects ? "永恒者视觉已开启" : "永恒者视觉已关闭");
            openGameMenu();
          });
        }
        $("menuEnd").addEventListener("click", () => {
          openModal({
            mark: "止",
            kicker: "安全退出",
            title: "现在终止本局？",
            text: "终止不会生成惩罚。你可以保留棋盘并稍后回来继续，也可以返回主菜单重新开始。",
            confirmText: "终止并回主菜单",
            onConfirm: () => {
              stopTimer(false);
              state.activeIndex = -1;
              state.paused = null;
              state.finishedAt = Date.now();
              saveState(true);
              closeModal();
              ui.sheetLayer.hidden = true;
              activeSheetMode = "";
              renderAll();
              showScreen("home");
              showToast("本局已安全暂停");
            },
          });
        });
      },
    });
  }

  function startOrResumeGame() {
    if (state.won) {
      openModal({
        mark: "新",
        kicker: "重新开始",
        title: "重新开始一局？",
        text: "当前这份救赎证明会被新进度覆盖。",
        confirmText: "开始新一局",
        onConfirm: () => {
          closeModal();
          state = createState();
          state.startedAt = Date.now();
          saveState(true);
          renderAll();
          showScreen("game");
        },
      });
      return;
    }
    if (!state.startedAt) state.startedAt = Date.now();
    renderAll();
    showScreen("game");
    haptic("impact", "medium");
    playTone(380, 0.14, "triangle", 0.035);
    saveState();
  }

  function resetEverything() {
    openModal({
      mark: "空",
      kicker: "清除进度",
      title: "清空全部进度？",
      text: "本机缓存与 Telegram CloudStorage 中的本游戏存档都会删除。此操作无法撤销。",
      confirmText: "确认清空",
      onConfirm: () => {
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch (_) {}
        if (inTelegram && tg && tg.CloudStorage && tg.CloudStorage.removeItem) {
          try {
            tg.CloudStorage.removeItem(STORAGE_KEY, () => {});
          } catch (_) {}
        }
        state = createState();
        closeModal();
        renderAll();
        showScreen("home");
        showToast("本局忏悔录已经清空");
      },
    });
  }

  function openChannel() {
    if (inTelegram && tg && tg.openTelegramLink) {
      tg.openTelegramLink(CHANNEL_URL);
    } else {
      window.location.href = CHANNEL_URL;
    }
  }

  function ritualAlreadySeen() {
    try {
      return window.sessionStorage.getItem("niumiu_launch_ritual_v3") === "1";
    } catch (_) {
      return false;
    }
  }

  function markRitualSeen() {
    try {
      window.sessionStorage.setItem("niumiu_launch_ritual_v3", "1");
    } catch (_) {
      // A storage failure only means the welcome may appear again.
    }
  }

  function prepareLaunchRitual() {
    const isPat = playerProfile.verified && playerProfile.pat;
    ui.ritualMark.textContent = isPat ? "✪" : "XP";
    ui.ritualKicker.textContent = isPat ? "永恒者频道已开启" : "Bot 授权完成";
    ui.ritualTitle.textContent = isPat
      ? `欢迎回来，${playerProfile.name || "永恒者"}`
      : "身份核验通过";
    ui.ritualXpid.textContent = `XP-${playerProfile.xpid}${isPat ? " ✪" : ""}`;
    ui.ritualLevel.textContent = `LV${playerProfile.lv}`;
    ui.ritualPat.textContent = isPat ? "PAT · 永恒者" : "普通玩家";
    ui.ritualMessage.textContent = isPat
      ? "谢谢你曾经支持 XrayPapaGame。\n本次进入忏悔录，永恒者专属星环、银印、星辉救赎线与特别欢迎仪式已经开启。\n这些特权只改变视觉，不影响抽格概率、任务内容、特别许可或通关规则。"
      : "你正通过 Telegram XrayPapaGame_bot 的游戏入口进入。\n这款游戏由 XrayPapa 制作；身份、等级和 PAT 状态已由 Bot 票据完成核验。";
    ui.ritualEnterText.textContent = isPat
      ? "以永恒者身份进入"
      : "进入忏悔录";
  }

  function bindEvents() {
    document.addEventListener(
      "pointerdown",
      () => SoundEngine.unlock(),
      { capture: true, passive: true }
    );
    const checks = [ui.adultCheck, ui.consentCheck, ui.privacyCheck];
    const syncConsent = () => {
      ui.enterBtn.disabled = !checks.every((checkbox) => checkbox.checked);
    };
    checks.forEach((checkbox) => checkbox.addEventListener("change", syncConsent));

    ui.enterBtn.addEventListener("click", () => {
      requestImmersiveMode(false);
      haptic("impact", "medium");
      playTone(320, 0.12, "triangle", 0.03);
      renderAll();
      showScreen("home");
    });
    ui.ritualEnterBtn.addEventListener("click", () => {
      requestImmersiveMode(false);
      markRitualSeen();
      ui.launchRitual.hidden = true;
      ui.consent.hidden = false;
      if (playerProfile.verified && playerProfile.pat) {
        haptic("impact", "heavy");
        window.setTimeout(() => haptic("notification", "success"), 110);
        SoundEngine.ritual(true);
      } else {
        haptic("impact", "medium");
        SoundEngine.ritual(false);
      }
    });
    ui.startBtn.addEventListener("click", startOrResumeGame);
    ui.rulesBtn.addEventListener("click", openRulesSheet);
    ui.resetBtn.addEventListener("click", resetEverything);
    ui.drawBtn.addEventListener("click", drawNextCell);
    ui.gameMenuBtn.addEventListener("click", openGameMenu);
    ui.authBotBtn.addEventListener("click", openChannel);

    ui.sheetBackdrop.addEventListener("click", () => closeSheet({ fromBackdrop: true }));
    ui.sheetClose.addEventListener("click", () => closeSheet());
    ui.modalCancel.addEventListener("click", () => {
      const callback = modalCancel;
      closeModal();
      if (callback) callback();
    });
    ui.modalConfirm.addEventListener("click", () => {
      const callback = modalConfirm;
      closeModal();
      if (callback) callback();
    });
    ui.modalLayer.addEventListener("click", (event) => {
      if (event.target === ui.modalLayer) closeModal();
    });

    if (inTelegram && tg && tg.BackButton) {
      tg.BackButton.onClick(() => {
        if (!ui.modalLayer.hidden) {
          closeModal();
          return;
        }
        if (!ui.sheetLayer.hidden) {
          closeSheet({ fromBackdrop: true });
          return;
        }
        if (!ui.game.hidden) {
          openGameMenu();
          return;
        }
        if (!ui.home.hidden) showScreen("consent");
      });
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && timer && activeSheetMode === "task") {
        stopTimer(true);
        saveState();
      }
      if (!document.hidden) SoundEngine.resume();
    });

    window.addEventListener("pagehide", () => {
      if (timer && activeSheetMode === "task") stopTimer(true);
      saveState(true);
    });
  }

  function showInitialGate() {
    const authorized = playerProfile.verified;
    document.body.classList.toggle("is-authorized", authorized);
    ui.auth.hidden = authorized;
    ui.consent.hidden = !authorized;
    ui.home.hidden = true;
    ui.game.hidden = true;
    ui.launchRitual.hidden = true;
    if (!authorized) {
      const reasons = {
        missing:
          "当前页面没有收到 Bot 签发的玩家授权。请返回 @XrayPapaGame_bot，从「游戏列表」中的专属按钮重新进入。",
        expired:
          "Bot 授权票据已经过期。请返回 @XrayPapaGame_bot，重新点击「牛牛的自我救赎」入口。",
        wrong_user:
          `这张票据签发给另一个 Telegram 账号。当前账号 ID：${telegramUser ? telegramUser.id : "未知"}。请使用对应账号从 Bot 重新进入。`,
        signature_invalid:
          "Bot 授权票据的签名校验未通过。请重新从 Bot 入口进入；如果仍然出现，请把这条提示反馈给 XrayPapa。",
        crypto_unavailable:
          "当前 Telegram 客户端不支持授权票据校验。请更新 Telegram 客户端后重新进入。",
        invalid_payload:
          "Bot 授权票据内容不完整。请返回 XrayPapaGame_bot 重新进入。",
      };
      ui.authReason.textContent =
        reasons[profileError] || reasons.signature_invalid;
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    if (!ritualAlreadySeen()) {
      ui.consent.hidden = true;
      prepareLaunchRitual();
      ui.launchRitual.hidden = false;
    }
  }

  async function init() {
    initializeTelegram();
    await loadState();
    await resolvePlayerProfile();
    bindEvents();
    renderAll();
    showInitialGate();
    document.body.classList.remove("is-booting");
  }

  init().catch((error) => {
    console.error("Game initialization failed:", error);
    bindEvents();
    renderAll();
    showInitialGate();
    document.body.classList.remove("is-booting");
  });
})();
