/* ===== 발표 도우미 ===== */
(() => {
  "use strict";
  const { store, randInt, shuffle, sound, toast, initSchool, toggleFullscreen, isTyping, bindRoster } = window.CH;
  const $ = (id) => document.getElementById(id);
  const KEY = "presentation-helper-v2";

  const saved = store.get(KEY, {});
  const old = store.get("presentation-helper-v1", {});
  const state = {
    tab: saved.tab || "pick",
    exclude: typeof saved.exclude === "boolean" ? saved.exclude : (typeof old.exclude === "boolean" ? old.exclude : true),
    picked: Array.isArray(saved.picked) ? saved.picked : (Array.isArray(old.picked) ? old.picked : []),
    order: Array.isArray(saved.order) ? saved.order : [],
    done: Array.isArray(saved.done) ? saved.done : [],
    current: Number.isInteger(saved.current) ? saved.current : -1,
    autoTimer: !!saved.autoTimer,
    groupMode: saved.groupMode === "size" ? "size" : "count",
    groupN: Number(saved.groupN) || 6,
    groups: Array.isArray(saved.groups) ? saved.groups : [],
    lastMin: Number(saved.lastMin) || 3,
    rolling: false,
  };
  const persist = () => {
    const { rolling, ...rest } = state;
    store.set(KEY, rest);
  };

  initSchool($("schoolName"), "발표 도우미");
  $("fsBtn").addEventListener("click", toggleFullscreen);

  /* ---------- 명단 ---------- */
  const getRoster = bindRoster({
    input: $("rosterInput"),
    total: $("totalCount"),
    sampleBtn: $("sampleBtn"),
    clearBtn: $("clearRoster"),
    onChange: () => updateRemain(),
  });

  /* ---------- 탭 ---------- */
  const tabs = ["pick", "order", "groups"];
  function showTab(name) {
    state.tab = name;
    tabs.forEach((t) => {
      $("tab-" + t).setAttribute("aria-selected", String(t === name));
      $("panel-" + t).hidden = t !== name;
    });
    persist();
  }
  tabs.forEach((t) => $("tab-" + t).addEventListener("click", () => showTab(t)));
  $("tab-pick").parentElement.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = tabs.indexOf(state.tab);
    const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    showTab(n);
    $("tab-" + n).focus();
  });

  /* ---------- 한 명 뽑기 ---------- */
  const els = {
    stage: $("stageName"), draw: $("drawBtn"), exclude: $("excludePicked"),
    remain: $("remainCount"), list: $("pickedList"), empty: $("pickedEmpty"),
    modal: $("resultModal"), result: $("resultName"),
  };
  els.exclude.checked = state.exclude;

  function pool() {
    const all = getRoster();
    if (!state.exclude) return all;
    const done = new Set(state.picked);
    return all.filter((n) => !done.has(n));
  }
  function updateRemain() { els.remain.textContent = pool().length; }

  function renderPicked() {
    els.list.innerHTML = "";
    state.picked.forEach((name, i) => {
      const li = document.createElement("li");
      const s = document.createElement("span");
      s.textContent = `${i + 1}.`;
      li.append(s, document.createTextNode(name));
      els.list.appendChild(li);
    });
    els.empty.hidden = state.picked.length > 0;
    updateRemain();
  }

  const ROLL_MS = 2000;
  function draw() {
    if (state.rolling) return;
    if (!getRoster().length) { toast("먼저 명단에 이름이나 번호를 입력해 주세요."); $("rosterInput").focus(); return; }
    const c = pool();
    if (!c.length) { toast("모두 뽑혔어요. '기록 초기화'를 누르면 다시 시작합니다."); return; }
    sound.unlock();
    const winner = c[randInt(c.length)];
    state.rolling = true;
    els.draw.disabled = true;
    els.stage.className = "stage-name rolling";
    const start = performance.now();
    let last = "";
    const step = () => {
      const t = performance.now() - start;
      if (t >= ROLL_MS) return finish(winner);
      let n;
      do { n = c[randInt(c.length)]; } while (c.length > 1 && n === last);
      last = n;
      els.stage.textContent = n;
      sound.drum();
      const p = t / ROLL_MS;
      setTimeout(step, 45 + 215 * p * p);
    };
    step();
  }
  function finish(winner) {
    els.stage.textContent = winner;
    els.stage.className = "stage-name";
    void els.stage.offsetWidth;
    els.stage.className = "stage-name picked";
    state.picked.push(winner);
    state.rolling = false;
    els.draw.disabled = false;
    renderPicked();
    persist();
    sound.fanfare();
    els.result.textContent = winner;
    els.modal.hidden = false;
    $("closeModal").focus();
  }
  function closeModal() { els.modal.hidden = true; els.draw.focus(); }

  els.draw.addEventListener("click", draw);
  $("closeModal").addEventListener("click", closeModal);
  els.modal.addEventListener("click", (e) => { if (e.target === els.modal) closeModal(); });
  els.exclude.addEventListener("change", () => { state.exclude = els.exclude.checked; updateRemain(); persist(); });
  $("resetPicked").addEventListener("click", () => {
    state.picked = [];
    els.stage.textContent = "준비 완료";
    els.stage.className = "stage-name idle";
    renderPicked();
    persist();
    toast("뽑힌 기록을 초기화했어요.");
  });

  /* ---------- 발표 순서 ---------- */
  const oEls = { list: $("orderList"), now: $("nowName"), next: $("nextName"), progress: $("orderProgress"), auto: $("autoTimer") };
  oEls.auto.checked = state.autoTimer;

  function nextUndone(from) {
    for (let i = from + 1; i < state.order.length; i++) if (!state.done.includes(i)) return i;
    return -1;
  }

  function renderOrder(animate) {
    oEls.list.innerHTML = "";
    state.order.forEach((name, i) => {
      const li = document.createElement("li");
      if (state.done.includes(i)) li.className = "done";
      if (i === state.current) li.className = "current";
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.i = i;
      if (animate) b.style.animationDelay = `${Math.min(i * 35, 900)}ms`;
      else b.style.animation = "none";
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = state.done.includes(i) ? "✓" : i + 1;
      const label = document.createElement("span");
      label.textContent = name;
      b.append(num, label);
      li.appendChild(b);
      oEls.list.appendChild(li);
    });
    const cur = state.order[state.current];
    const nx = state.order[nextUndone(state.current)];
    oEls.now.textContent = cur ?? (state.order.length && state.done.length === state.order.length ? "모두 끝!" : "—");
    oEls.next.textContent = nx ?? "—";
    oEls.progress.textContent = `${state.done.length} / ${state.order.length}`;
  }

  function bumpNow() {
    oEls.now.classList.remove("bump");
    void oEls.now.offsetWidth;
    oEls.now.classList.add("bump");
  }

  function shuffleOrder() {
    const all = getRoster();
    if (!all.length) { toast("먼저 명단에 이름이나 번호를 입력해 주세요."); $("rosterInput").focus(); return; }
    sound.unlock();
    state.order = shuffle(all);
    state.done = [];
    state.current = 0;
    renderOrder(true);
    bumpNow();
    for (let i = 0; i < 6; i++) setTimeout(sound.drum, i * 70);
    setTimeout(sound.fanfare, 450);
    persist();
  }

  function nextPresenter() {
    if (!state.order.length) { shuffleOrder(); return; }
    if (state.current >= 0 && !state.done.includes(state.current)) state.done.push(state.current);
    const n = nextUndone(state.current);
    const fallback = state.order.findIndex((_, i) => !state.done.includes(i));
    state.current = n !== -1 ? n : fallback;
    if (state.current === -1) toast("모든 학생이 발표를 마쳤어요.");
    else {
      sound.click();
      bumpNow();
      if (state.autoTimer) startTimer(state.lastMin);
    }
    renderOrder(false);
    persist();
  }

  oEls.list.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (!b) return;
    const i = Number(b.dataset.i);
    state.done = state.done.filter((d) => d !== i);
    state.current = i;
    renderOrder(false);
    bumpNow();
    persist();
  });
  $("shuffleOrder").addEventListener("click", shuffleOrder);
  $("nextBtn").addEventListener("click", nextPresenter);
  oEls.auto.addEventListener("change", () => { state.autoTimer = oEls.auto.checked; persist(); });

  /* ---------- 모둠 나누기 ---------- */
  const gEls = { count: $("modeCount"), size: $("modeSize"), n: $("groupN"), unit: $("groupUnit"), grid: $("groupGrid"), empty: $("groupEmpty") };
  function setMode(m) {
    state.groupMode = m;
    gEls.count.setAttribute("aria-pressed", String(m === "count"));
    gEls.size.setAttribute("aria-pressed", String(m === "size"));
    gEls.unit.textContent = m === "count" ? "개 모둠" : "명씩";
    persist();
  }
  gEls.n.value = state.groupN;
  setMode(state.groupMode);
  gEls.count.addEventListener("click", () => setMode("count"));
  gEls.size.addEventListener("click", () => setMode("size"));
  gEls.n.addEventListener("change", () => {
    state.groupN = Math.max(1, Math.min(30, Math.round(Number(gEls.n.value) || 1)));
    gEls.n.value = state.groupN;
    persist();
  });

  function renderGroups(animate) {
    gEls.grid.innerHTML = "";
    state.groups.forEach((members, gi) => {
      const box = document.createElement("article");
      box.className = "group";
      box.style.animationDelay = animate ? `${gi * 80}ms` : "0ms";
      if (!animate) box.style.animation = "none";
      const h = document.createElement("h3");
      h.textContent = `${gi + 1}모둠`;
      const sm = document.createElement("small");
      sm.textContent = `${members.length}명`;
      h.appendChild(sm);
      const ul = document.createElement("ul");
      members.forEach((m) => {
        const li = document.createElement("li");
        li.textContent = m;
        ul.appendChild(li);
      });
      box.append(h, ul);
      gEls.grid.appendChild(box);
    });
    gEls.empty.hidden = state.groups.length > 0;
  }

  function makeGroups() {
    const all = getRoster();
    if (!all.length) { toast("먼저 명단에 이름이나 번호를 입력해 주세요."); $("rosterInput").focus(); return; }
    gEls.n.dispatchEvent(new Event("change"));
    const n = state.groupN;
    let count = state.groupMode === "count" ? n : Math.ceil(all.length / n);
    count = Math.max(1, Math.min(count, all.length));
    const list = shuffle(all);
    const groups = Array.from({ length: count }, () => []);
    list.forEach((name, i) => groups[i % count].push(name));
    state.groups = groups;
    sound.unlock();
    for (let i = 0; i < 6; i++) setTimeout(sound.drum, i * 70);
    setTimeout(sound.fanfare, 450);
    renderGroups(true);
    persist();
  }
  $("makeGroups").addEventListener("click", makeGroups);

  /* ---------- 타이머 ---------- */
  const tEls = { display: $("timerDisplay"), pause: $("pauseBtn"), presets: document.querySelectorAll(".preset") };
  const timer = { endAt: 0, remaining: 0, running: false, raf: 0 };

  const fmt = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };
  function paint(ms) {
    tEls.display.textContent = fmt(ms);
    const s = Math.ceil(ms / 1000);
    tEls.display.classList.toggle("warning", s <= 30 && s > 0 && (timer.running || timer.remaining > 0));
  }
  function tick() {
    if (!timer.running) return;
    const left = timer.endAt - Date.now();
    if (left <= 0) return timeUp();
    paint(left);
    timer.raf = requestAnimationFrame(tick);
  }
  function startTimer(min) {
    sound.unlock();
    cancelAnimationFrame(timer.raf);
    state.lastMin = min;
    persist();
    timer.remaining = min * 60000;
    timer.endAt = Date.now() + timer.remaining;
    timer.running = true;
    tEls.display.classList.remove("done", "warning");
    tEls.presets.forEach((b) => b.classList.toggle("active", Number(b.dataset.min) === min));
    tEls.pause.disabled = false;
    tEls.pause.textContent = "일시정지";
    tick();
  }
  function togglePause() {
    if (timer.running) {
      timer.remaining = timer.endAt - Date.now();
      timer.running = false;
      cancelAnimationFrame(timer.raf);
      tEls.pause.textContent = "재개";
    } else if (timer.remaining > 0) {
      timer.endAt = Date.now() + timer.remaining;
      timer.running = true;
      tEls.pause.textContent = "일시정지";
      tick();
    }
  }
  function addTime(ms) {
    if (timer.running) timer.endAt += ms;
    else if (timer.remaining > 0) { timer.remaining += ms; paint(timer.remaining); }
    else {
      timer.remaining = ms;
      timer.endAt = Date.now() + ms;
      timer.running = true;
      tEls.display.classList.remove("done");
      tEls.pause.disabled = false;
      tEls.pause.textContent = "일시정지";
      tick();
    }
  }
  function resetTimer() {
    cancelAnimationFrame(timer.raf);
    timer.running = false;
    timer.remaining = 0;
    tEls.display.classList.remove("done", "warning");
    tEls.presets.forEach((b) => b.classList.remove("active"));
    tEls.pause.disabled = true;
    tEls.pause.textContent = "일시정지";
    paint(0);
  }
  function timeUp() {
    timer.running = false;
    timer.remaining = 0;
    paint(0);
    tEls.display.classList.remove("warning");
    tEls.display.classList.add("done");
    tEls.pause.disabled = true;
    sound.alarm();
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timer.running) { cancelAnimationFrame(timer.raf); tick(); }
  });
  setInterval(() => { if (timer.running && timer.endAt <= Date.now()) timeUp(); }, 500);

  tEls.presets.forEach((b) => b.addEventListener("click", () => startTimer(Number(b.dataset.min))));
  $("customForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = Number($("customMin").value);
    if (!(v > 0)) { toast("시간을 분 단위 숫자로 입력해 주세요. (예: 2, 1.5)"); return; }
    startTimer(Math.min(99, Math.round(v * 2) / 2));
  });
  tEls.pause.addEventListener("click", togglePause);
  $("plusBtn").addEventListener("click", () => addTime(30000));
  $("resetTimerBtn").addEventListener("click", resetTimer);

  /* ---------- 단축키 ---------- */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !els.modal.hidden) { closeModal(); return; }
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "Space") {
      if (e.target.tagName === "BUTTON") return; // 버튼에 포커스가 있으면 기본 동작
      e.preventDefault();
      if (!els.modal.hidden) closeModal();
      else if (state.tab === "pick") draw();
      else if (state.tab === "order") nextPresenter();
      else makeGroups();
    } else if (["1", "3", "5"].includes(e.key)) startTimer(Number(e.key));
    else if (e.key === "f" || e.key === "F") toggleFullscreen();
  });

  /* ---------- 시작 ---------- */
  if (state.current >= state.order.length) state.current = -1;
  showTab(tabs.includes(state.tab) ? state.tab : "pick");
  renderPicked();
  renderOrder(false);
  renderGroups(false);
  paint(0);
})();
