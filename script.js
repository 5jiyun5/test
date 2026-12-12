/* ===== OO고등학교 발표 도우미 ===== */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const els = {
    school: $("schoolName"),
    roster: $("rosterInput"),
    total: $("totalCount"),
    remain: $("remainCount"),
    exclude: $("excludePicked"),
    drawBtn: $("drawBtn"),
    stageName: $("stageName"),
    pickedList: $("pickedList"),
    pickedCount: $("pickedCount"),
    resetPicked: $("resetPicked"),
    sampleBtn: $("sampleBtn"),
    clearRoster: $("clearRoster"),
    modal: $("resultModal"),
    resultName: $("resultName"),
    closeModal: $("closeModal"),
    timer: $("timerDisplay"),
    presets: document.querySelectorAll(".btn-preset"),
    pauseBtn: $("pauseBtn"),
    resetTimerBtn: $("resetTimerBtn"),
    toast: $("toast"),
  };

  /* ---------- 저장 (localStorage, 실패해도 동작) ---------- */
  const KEY = "presentation-helper-v1";
  const store = {
    load() {
      try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
    },
    save(data) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 무시 */ }
    },
  };

  const state = {
    picked: [],
    rolling: false,
  };

  function persist() {
    store.save({
      school: els.school.textContent.trim(),
      roster: els.roster.value,
      exclude: els.exclude.checked,
      picked: state.picked,
    });
  }

  /* ---------- 명단 ---------- */
  function parseRoster() {
    const seen = new Set();
    return els.roster.value
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter((s) => s && !seen.has(s) && seen.add(s));
  }

  function pool() {
    const all = parseRoster();
    if (!els.exclude.checked) return all;
    const done = new Set(state.picked);
    return all.filter((n) => !done.has(n));
  }

  function updateCounts() {
    els.total.textContent = parseRoster().length;
    els.remain.textContent = pool().length;
  }

  function renderPicked() {
    els.pickedList.innerHTML = "";
    state.picked.forEach((name, i) => {
      const li = document.createElement("li");
      const num = document.createElement("span");
      num.textContent = `${i + 1}.`;
      li.append(num, document.createTextNode(name));
      els.pickedList.appendChild(li);
    });
    els.pickedCount.textContent = state.picked.length;
    updateCounts();
  }

  /* ---------- 공정한 난수 ---------- */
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

  /* ---------- 소리 (Web Audio, 외부 파일 없음) ---------- */
  let audioCtx = null;
  function ctx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, start, dur, type = "sine", vol = 0.25) {
    const ac = ctx();
    if (!ac) return;
    const t = ac.currentTime + start;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // 북소리처럼 짧고 낮은 '둥'
  function drumTick() {
    const ac = ctx();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.08);
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  function fanfare() {
    tone(523.25, 0, 0.18, "triangle", 0.22);
    tone(659.25, 0.12, 0.18, "triangle", 0.22);
    tone(783.99, 0.24, 0.4, "triangle", 0.25);
  }

  function alarm() {
    for (let i = 0; i < 3; i++) tone(880, i * 0.35, 0.22, "square", 0.12);
  }

  /* ---------- 토스트 ---------- */
  let toastTimer;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (els.toast.hidden = true), 2600);
  }

  /* ---------- 추첨 ---------- */
  const ROLL_MS = 2000;

  function draw() {
    if (state.rolling) return;
    const all = parseRoster();
    if (all.length === 0) {
      toast("먼저 오른쪽(아래) 명단에 이름이나 번호를 입력해 주세요.");
      els.roster.focus();
      return;
    }
    const candidates = pool();
    if (candidates.length === 0) {
      toast("모든 학생이 뽑혔어요. '기록 초기화'를 누르면 다시 시작합니다.");
      return;
    }

    ctx(); // 사용자 동작 시점에 오디오 활성화
    const winner = candidates[randInt(candidates.length)];
    state.rolling = true;
    els.drawBtn.disabled = true;
    els.stageName.className = "stage-name rolling";

    const start = performance.now();
    let last = "";

    const step = () => {
      const elapsed = performance.now() - start;
      if (elapsed >= ROLL_MS) {
        finish(winner);
        return;
      }
      let name;
      do {
        name = candidates.length > 1 ? candidates[randInt(candidates.length)] : candidates[0];
      } while (candidates.length > 1 && name === last);
      last = name;
      els.stageName.textContent = name;
      drumTick();
      // 처음엔 빠르게(약 45ms), 끝날수록 느리게(약 260ms)
      const p = elapsed / ROLL_MS;
      const delay = 45 + 215 * p * p;
      setTimeout(step, delay);
    };
    step();
  }

  function finish(winner) {
    els.stageName.textContent = winner;
    els.stageName.className = "stage-name";
    void els.stageName.offsetWidth; // 애니메이션 재시작
    els.stageName.className = "stage-name picked";

    state.picked.push(winner);
    renderPicked();
    persist();

    fanfare();
    els.resultName.textContent = winner;
    els.modal.hidden = false;
    els.closeModal.focus();

    state.rolling = false;
    els.drawBtn.disabled = false;
  }

  function closeModal() {
    els.modal.hidden = true;
    els.drawBtn.focus();
  }

  /* ---------- 타이머 ---------- */
  const timer = {
    endAt: 0,
    remaining: 0, // ms
    running: false,
    raf: 0,
  };

  function fmt(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function paintTimer(ms) {
    els.timer.textContent = fmt(ms);
    const sec = Math.ceil(ms / 1000);
    els.timer.classList.toggle("warning", timer.running && sec <= 30 && sec > 0);
  }

  function tick() {
    if (!timer.running) return;
    const left = timer.endAt - Date.now();
    if (left <= 0) {
      timeUp();
      return;
    }
    paintTimer(left);
    timer.raf = requestAnimationFrame(tick);
  }

  function startTimer(min, btn) {
    ctx();
    cancelAnimationFrame(timer.raf);
    timer.remaining = min * 60 * 1000;
    timer.endAt = Date.now() + timer.remaining;
    timer.running = true;
    els.timer.classList.remove("done", "warning");
    els.presets.forEach((b) => b.classList.toggle("active", b === btn));
    els.pauseBtn.disabled = false;
    els.pauseBtn.textContent = "일시정지";
    tick();
  }

  function togglePause() {
    if (timer.running) {
      timer.remaining = timer.endAt - Date.now();
      timer.running = false;
      cancelAnimationFrame(timer.raf);
      els.pauseBtn.textContent = "재개";
    } else if (timer.remaining > 0) {
      timer.endAt = Date.now() + timer.remaining;
      timer.running = true;
      els.pauseBtn.textContent = "일시정지";
      tick();
    }
  }

  function resetTimer() {
    cancelAnimationFrame(timer.raf);
    timer.running = false;
    timer.remaining = 0;
    els.timer.classList.remove("done", "warning");
    els.presets.forEach((b) => b.classList.remove("active"));
    els.pauseBtn.disabled = true;
    els.pauseBtn.textContent = "일시정지";
    paintTimer(0);
  }

  function timeUp() {
    timer.running = false;
    timer.remaining = 0;
    paintTimer(0);
    els.timer.classList.remove("warning");
    els.timer.classList.add("done");
    els.pauseBtn.disabled = true;
    alarm();
  }

  // 탭이 백그라운드였다가 돌아와도 시간이 맞도록
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timer.running) {
      cancelAnimationFrame(timer.raf);
      tick();
    }
  });
  // 백그라운드에서도 종료 시점을 놓치지 않도록 보조 확인
  setInterval(() => {
    if (timer.running && timer.endAt - Date.now() <= 0) timeUp();
  }, 500);

  /* ---------- 이벤트 ---------- */
  els.drawBtn.addEventListener("click", draw);
  els.closeModal.addEventListener("click", closeModal);
  els.modal.addEventListener("click", (e) => { if (e.target === els.modal) closeModal(); });

  els.roster.addEventListener("input", () => { updateCounts(); persist(); });
  els.exclude.addEventListener("change", () => { updateCounts(); persist(); });

  els.resetPicked.addEventListener("click", () => {
    state.picked = [];
    renderPicked();
    persist();
    els.stageName.textContent = "준비 완료";
    els.stageName.className = "stage-name idle";
    toast("뽑힌 기록을 초기화했어요.");
  });

  els.sampleBtn.addEventListener("click", () => {
    els.roster.value = Array.from({ length: 30 }, (_, i) => i + 1).join(", ");
    updateCounts();
    persist();
  });

  els.clearRoster.addEventListener("click", () => {
    if (!els.roster.value.trim()) return;
    els.roster.value = "";
    updateCounts();
    persist();
    els.roster.focus();
  });

  els.presets.forEach((btn) =>
    btn.addEventListener("click", () => startTimer(Number(btn.dataset.min), btn))
  );
  els.pauseBtn.addEventListener("click", togglePause);
  els.resetTimerBtn.addEventListener("click", resetTimer);

  // 학교 이름 편집
  els.school.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); els.school.blur(); }
  });
  els.school.addEventListener("blur", () => {
    const name = els.school.textContent.trim() || "OO고등학교";
    els.school.textContent = name;
    document.title = `${name} 발표 도우미`;
    persist();
  });

  // 단축키
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    const typing = t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable;
    if (e.key === "Escape" && !els.modal.hidden) { closeModal(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.code === "Space") {
      e.preventDefault();
      if (!els.modal.hidden) closeModal();
      else draw();
    } else if (e.key === "1" || e.key === "3" || e.key === "5") {
      const btn = [...els.presets].find((b) => b.dataset.min === e.key);
      startTimer(Number(e.key), btn);
    }
  });

  /* ---------- 초기화 ---------- */
  const saved = store.load();
  if (saved.school) {
    els.school.textContent = saved.school;
    document.title = `${saved.school} 발표 도우미`;
  }
  if (typeof saved.roster === "string") els.roster.value = saved.roster;
  if (typeof saved.exclude === "boolean") els.exclude.checked = saved.exclude;
  if (Array.isArray(saved.picked)) state.picked = saved.picked.filter((x) => typeof x === "string");

  renderPicked();
  paintTimer(0);
})();
