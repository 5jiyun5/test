/* ===== 교실 도구 공통 스크립트 ===== */
window.CH = (() => {
  "use strict";

  /* ---------- 저장 ---------- */
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v === null ? fallback : JSON.parse(v);
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 불가 환경 */ }
    },
  };

  /* ---------- 명단 (두 앱이 함께 사용) ---------- */
  const ROSTER_KEY = "classroom-roster-v1";
  function loadRosterText() {
    const text = store.get(ROSTER_KEY, null);
    if (typeof text === "string") return text;
    const old = store.get("presentation-helper-v1", {}); // 이전 버전에서 옮겨오기
    return typeof old.roster === "string" ? old.roster : "";
  }
  function saveRosterText(text) { store.set(ROSTER_KEY, text); }
  function parseRoster(text) {
    const seen = new Set();
    return String(text)
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter((s) => s && !seen.has(s) && seen.add(s));
  }

  /* ---------- 난수 ---------- */
  function randInt(max) {
    if (window.crypto && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      const limit = Math.floor(0x100000000 / max) * max;
      let x;
      do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
      return x % max;
    }
    return Math.floor(Math.random() * max);
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- 소리 ---------- */
  let ac = null;
  function audio() {
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    } catch { return null; }
  }
  function tone(freq, start, dur, type = "sine", vol = 0.25) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + start;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  const sound = {
    drum() {
      const a = audio();
      if (!a) return;
      const t = a.currentTime;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.08);
      g.gain.setValueAtTime(0.35, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + 0.12);
    },
    fanfare() {
      tone(523.25, 0, 0.18, "triangle", 0.22);
      tone(659.25, 0.12, 0.18, "triangle", 0.22);
      tone(783.99, 0.24, 0.4, "triangle", 0.25);
    },
    alarm() { for (let i = 0; i < 3; i++) tone(880, i * 0.35, 0.22, "square", 0.12); },
    click() { tone(660, 0, 0.06, "sine", 0.12); },
    unlock: audio,
  };

  /* ---------- 토스트 ---------- */
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.hidden = true), 2600);
  }

  /* ---------- 학교 이름 ---------- */
  const SCHOOL_KEY = "classroom-school";
  function initSchool(el, suffix) {
    const saved = store.get(SCHOOL_KEY, null) || store.get("presentation-helper-v1", {}).school;
    if (saved) el.textContent = saved;
    const sync = () => (document.title = `${el.textContent.trim()} ${suffix}`);
    sync();
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); el.blur(); }
    });
    el.addEventListener("blur", () => {
      el.textContent = el.textContent.trim() || "OO고등학교";
      store.set(SCHOOL_KEY, el.textContent);
      sync();
    });
  }

  /* ---------- 전체화면 ---------- */
  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else {
        const p = document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => toast("이 화면에서는 전체화면을 쓸 수 없어요. 브라우저의 F11을 눌러 주세요."));
      }
    } catch { toast("이 화면에서는 전체화면을 쓸 수 없어요. 브라우저의 F11을 눌러 주세요."); }
  }

  function isTyping(t) {
    return t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable);
  }

  /* ---------- 명단 카드 연결 ---------- */
  function bindRoster({ input, total, onChange, sampleBtn, clearBtn }) {
    input.value = loadRosterText();
    let ready = false;
    const update = () => {
      total.textContent = parseRoster(input.value).length;
      if (ready && onChange) onChange(parseRoster(input.value));
    };
    input.addEventListener("input", () => { saveRosterText(input.value); update(); });
    sampleBtn && sampleBtn.addEventListener("click", () => {
      input.value = Array.from({ length: 30 }, (_, i) => i + 1).join(", ");
      saveRosterText(input.value);
      update();
    });
    clearBtn && clearBtn.addEventListener("click", () => {
      if (!input.value.trim()) return;
      input.value = "";
      saveRosterText("");
      update();
      input.focus();
    });
    // 다른 탭(다른 앱)에서 명단을 바꾸면 반영
    window.addEventListener("storage", (e) => {
      if (e.key === ROSTER_KEY) { input.value = loadRosterText(); update(); }
    });
    update();
    ready = true; // 첫 그리기는 각 앱이 직접 하므로 이후 변경부터 알림
    return () => parseRoster(input.value);
  }

  return { store, parseRoster, randInt, shuffle, sound, toast, initSchool, toggleFullscreen, isTyping, bindRoster };
})();
