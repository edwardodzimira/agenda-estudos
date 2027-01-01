"use strict";
/* Agenda de Estudos — rotina semanal da faculdade, dia de descanso e lembrete do dia */

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // segunda ... domingo (getDay)
const DAY_NAMES = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const DAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const COLORS = ["#7c6cff", "#22d3ee", "#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#fb7185", "#a3e635"];
const KEY = "agenda-estudos-v1";

const $ = (id) => document.getElementById(id);
const weekEl = $("week"), todayCard = $("todayCard"), statsEl = $("stats");

let state = load();
let editing = null; // {day, id} ou null

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.days) return raw;
  } catch (e) { /* começa do zero */ }
  return {
    days: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
    restDays: [0],
    notifyTime: "08:00",
    notifyEnabled: false,
    lastNotified: "",
    done: {},
  };
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

const today = () => new Date();
const todayKey = (d = today()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function dateOfWeekday(day) {
  const now = today();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const d = new Date(monday);
  d.setDate(monday.getDate() + ((day + 6) % 7));
  return d;
}
const fmtDate = (d) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const colorFor = (subject) => {
  let h = 0;
  for (const ch of subject.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};
const endTime = (start, minutes) => {
  const [h, m] = start.split(":").map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
const fmtDuration = (min) => (min < 60 ? `${min} min` : min % 60 === 0 ? `${min / 60}h` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`);
const sorted = (blocks) => blocks.slice().sort((a, b) => a.start.localeCompare(b.start));
const isRest = (day) => state.restDays.includes(day);

let toastTimer = null;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

/* ---------------- hoje ---------------- */
function todayPlan() {
  const day = today().getDay();
  return { day, rest: isRest(day), blocks: sorted(state.days[day] || []) };
}
function planText() {
  const { rest, blocks } = todayPlan();
  if (rest) return "Hoje é seu dia de descanso 🌙 Recarrega as energias!";
  if (!blocks.length) return "Nenhum estudo marcado pra hoje. Que tal montar sua semana?";
  return blocks.map((b) => `${b.start} ${b.subject}${b.topic ? " (" + b.topic + ")" : ""}`).join(" · ");
}

function renderToday() {
  const { day, rest, blocks } = todayPlan();
  $("todayLabel").textContent =
    today().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const doneIds = state.done[todayKey()] || [];
  let inner = `<div class="kicker">📌 Hoje · ${DAY_NAMES[day]}</div>`;
  if (rest) {
    inner += `<h2>Dia de descanso 🌙</h2>
      <p class="today-empty">Nada de estudar hoje, comandante. Descanso também faz parte da rotina — amanhã a gente volta com tudo. 💪</p>`;
  } else if (!blocks.length) {
    inner += `<h2>Nada marcado pra hoje</h2>
      <p class="today-empty">Sua grade de ${DAY_NAMES[day]} tá vazia. Toca em <strong>+ Estudar</strong> no card de hoje aqui embaixo e monta seu dia. 👇</p>`;
  } else {
    const doneCount = blocks.filter((b) => doneIds.includes(b.id)).length;
    inner += `<h2>Hoje você estuda ${blocks.length === 1 ? "1 matéria" : blocks.length + " matérias"} 📖</h2>
      <div class="today-list">` +
      blocks.map((b) => `
        <div class="today-item ${doneIds.includes(b.id) ? "done" : ""}" data-done="${b.id}" role="button" aria-label="Marcar ${b.subject} como feito">
          <span class="dot" style="background:${colorFor(b.subject)}"></span>
          <span class="when">${b.start}–${endTime(b.start, b.duration)}</span>
          <span class="what">${escapeHtml(b.subject)}${b.topic ? ` <span class="topic">· ${escapeHtml(b.topic)}</span>` : ""}</span>
          <span class="check">${doneIds.includes(b.id) ? "✅" : "⬜"}</span>
        </div>`).join("") +
      `</div>
      <div class="progress"><div style="width:${Math.round((doneCount / blocks.length) * 100)}%"></div></div>
      <p class="today-empty" style="margin-top:9px;font-size:13.5px">${doneCount} de ${blocks.length} feitos — toca num item pra marcar. ${doneCount === blocks.length ? "Dia vencido! 🏆" : ""}</p>`;
  }
  todayCard.innerHTML = inner;
  todayCard.querySelectorAll("[data-done]").forEach((el) =>
    el.addEventListener("click", () => toggleDone(el.dataset.done)));
}

function toggleDone(id) {
  const key = todayKey();
  const list = state.done[key] || (state.done[key] = []);
  const i = list.indexOf(id);
  if (i >= 0) list.splice(i, 1); else list.push(id);
  save(); renderToday();
}

/* ---------------- semana ---------------- */
function renderWeek() {
  const todayDay = today().getDay();
  weekEl.innerHTML = DAY_ORDER.map((day) => {
    const blocks = sorted(state.days[day] || []);
    const rest = isRest(day);
    const body = rest
      ? `<div class="rest-msg"><span class="moon">🌙</span>Dia de descanso<span>sem estudos, só recarregar</span></div>`
      : blocks.length
        ? blocks.map((b) => `
            <button class="block" type="button" data-edit="${day}:${b.id}" style="border-left-color:${colorFor(b.subject)}">
              <div class="when">${b.start}–${endTime(b.start, b.duration)} · ${fmtDuration(b.duration)}</div>
              <div class="what">${escapeHtml(b.subject)}</div>
              ${b.topic ? `<div class="topic">${escapeHtml(b.topic)}</div>` : ""}
            </button>`).join("")
        : `<p class="day-empty">Nenhum estudo marcado.</p>`;
    return `
      <article class="day ${day === todayDay ? "today" : ""} ${rest ? "rest" : ""}">
        <div class="day-head">
          <h3>${DAY_NAMES[day]}</h3><span class="date">${fmtDate(dateOfWeekday(day))}</span>
          ${day === todayDay ? `<span class="badge">HOJE</span>` : ""}
        </div>
        ${body}
        <div class="day-actions">
          <button type="button" data-add="${day}">+ Estudar</button>
          <button type="button" class="rest-btn ${rest ? "on" : ""}" data-rest="${day}">${rest ? "☀️ Voltar a estudar" : "🌙 Descanso"}</button>
        </div>
      </article>`;
  }).join("");

  weekEl.querySelectorAll("[data-add]").forEach((el) =>
    el.addEventListener("click", () => openSheet(Number(el.dataset.add))));
  weekEl.querySelectorAll("[data-rest]").forEach((el) =>
    el.addEventListener("click", () => toggleRest(Number(el.dataset.rest))));
  weekEl.querySelectorAll("[data-edit]").forEach((el) =>
    el.addEventListener("click", () => {
      const [day, id] = el.dataset.edit.split(":");
      openSheet(Number(day), id);
    }));
}

function toggleRest(day) {
  const i = state.restDays.indexOf(day);
  if (i >= 0) { state.restDays.splice(i, 1); toast(`☀️ ${cap(DAY_NAMES[day])} voltou pra grade de estudos.`); }
  else { state.restDays.push(day); toast(`🌙 ${cap(DAY_NAMES[day])} definido como dia de descanso.`); }
  save(); renderAll();
}

function renderStats() {
  let minutes = 0, count = 0;
  const subjects = new Set();
  DAY_ORDER.forEach((day) => {
    if (isRest(day)) return;
    (state.days[day] || []).forEach((b) => { minutes += b.duration; count++; subjects.add(b.subject.toLowerCase()); });
  });
  const restNames = state.restDays.length
    ? DAY_ORDER.filter(isRest).map((d) => DAY_SHORT[d]).join(", ")
    : "—";
  statsEl.innerHTML = `
    <div class="stat"><b>${fmtDuration(minutes) || "0h"}</b><span>por semana</span></div>
    <div class="stat"><b>${count}</b><span>blocos · ${subjects.size} matérias</span></div>
    <div class="stat"><b>🌙 ${restNames}</b><span>descanso</span></div>`;
}

function renderAll() { renderToday(); renderWeek(); renderStats(); paintNotify(); }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------------- formulário ---------------- */
function openSheet(day, id = null) {
  editing = id ? { day, id } : null;
  const block = id ? (state.days[day] || []).find((b) => b.id === id) : null;
  $("sheetTitle").textContent = block ? "Editar bloco de estudo" : `Estudar ${DAY_NAMES[day]}`;
  $("fSubject").value = block ? block.subject : "";
  $("fTopic").value = block ? block.topic || "" : "";
  $("fDay").value = String(day);
  $("fStart").value = block ? block.start : "19:00";
  $("fDuration").value = String(block ? block.duration : 60);
  $("deleteBtn").classList.toggle("hidden", !block);
  $("sheet").classList.remove("hidden");
  setTimeout(() => $("fSubject").focus(), 60);
}
function closeSheet() { $("sheet").classList.add("hidden"); editing = null; }

$("blockForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const day = Number($("fDay").value);
  const data = {
    subject: $("fSubject").value.trim(),
    topic: $("fTopic").value.trim(),
    start: $("fStart").value || "19:00",
    duration: Number($("fDuration").value),
  };
  if (!data.subject) return;
  if (editing) {
    const old = state.days[editing.day];
    const i = old.findIndex((b) => b.id === editing.id);
    const [moved] = old.splice(i, 1);
    (state.days[day] || (state.days[day] = [])).push({ ...moved, ...data });
    toast("✏️ Bloco atualizado!");
  } else {
    (state.days[day] || (state.days[day] = [])).push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...data });
    toast(`📖 ${data.subject} marcado pra ${DAY_NAMES[day]} às ${data.start}.`);
  }
  const ri = state.restDays.indexOf(day);
  if (ri >= 0) state.restDays.splice(ri, 1);
  save(); closeSheet(); renderAll();
});
$("cancelBtn").addEventListener("click", closeSheet);
$("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) closeSheet(); });
$("deleteBtn").addEventListener("click", () => {
  if (!editing) return;
  state.days[editing.day] = state.days[editing.day].filter((b) => b.id !== editing.id);
  save(); closeSheet(); renderAll(); toast("🗑️ Bloco excluído.");
});

/* ---------------- notificações ---------------- */
function notifySupported() { return "Notification" in window; }
function paintNotify() {
  const btn = $("notifyToggle"), bell = $("notifyBtn"), status = $("notifyStatus");
  $("notifyTime").value = state.notifyTime;
  if (!notifySupported()) {
    status.textContent = "Este navegador não suporta notificações — o card de hoje aqui em cima te mostra o plano.";
    btn.disabled = true; btn.textContent = "Indisponível";
    return;
  }
  const perm = Notification.permission;
  const on = state.notifyEnabled && perm === "granted";
  btn.textContent = on ? "Desativar" : "Ativar";
  btn.classList.toggle("on", on);
  bell.classList.toggle("on", on);
  bell.textContent = on ? "🔔" : "🔕";
  status.textContent = perm === "denied"
    ? "Notificações bloqueadas no navegador. Libera nas configurações do site pra ativar."
    : on
      ? `Ativado: todo dia às ${state.notifyTime} eu te aviso o que estudar (com a agenda aberta ou instalada).`
      : "Ative pra receber o que estudar hoje.";
}

async function showNotification(title, body) {
  if (!notifySupported() || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg && reg.showNotification) {
      await reg.showNotification(title, { body, icon: "icon.svg", badge: "icon.svg", tag: "agenda-estudos-hoje" });
    } else {
      new Notification(title, { body, icon: "icon.svg", tag: "agenda-estudos-hoje" });
    }
    return true;
  } catch (e) { return false; }
}

async function notifyToday(force = false) {
  const { rest, blocks } = todayPlan();
  const title = rest ? "🌙 Hoje é dia de descanso!" : blocks.length ? "📚 O que estudar hoje" : "📚 Agenda de Estudos";
  const ok = await showNotification(title, planText());
  if (ok && !force) { state.lastNotified = todayKey(); save(); }
  return ok;
}

function checkNotifyTime() {
  if (!state.notifyEnabled || !notifySupported() || Notification.permission !== "granted") return;
  const now = today();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  if (hhmm >= state.notifyTime && state.lastNotified !== todayKey()) notifyToday();
}

$("notifyToggle").addEventListener("click", async () => {
  if (!notifySupported()) return;
  if (state.notifyEnabled) {
    state.notifyEnabled = false; save(); paintNotify(); toast("🔕 Lembrete diário desativado.");
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { paintNotify(); toast("🔕 Permissão negada — libera as notificações nas configurações do navegador."); return; }
  state.notifyEnabled = true; save(); paintNotify();
  toast(`🔔 Lembrete ativado pras ${state.notifyTime}!`);
  notifyToday(true);
});
$("notifyBtn").addEventListener("click", () => $("notifyToggle").click());
$("notifyTest").addEventListener("click", async () => {
  if (!notifySupported()) { toast("Este navegador não suporta notificações."); return; }
  if (Notification.permission !== "granted") {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { paintNotify(); toast("🔕 Permissão negada."); return; }
  }
  const ok = await notifyToday(true);
  toast(ok ? "🔔 Notificação enviada! Confere aí." : "Não consegui enviar a notificação.");
});
$("notifyTime").addEventListener("change", (e) => {
  state.notifyTime = e.target.value || "08:00";
  state.lastNotified = "";
  save(); paintNotify(); checkNotifyTime();
  toast(`⏰ Lembrete ajustado pras ${state.notifyTime}.`);
});

/* ---------------- exportar / importar ---------------- */
$("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "agenda-estudos.json";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("importBtn").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data.days) throw new Error("formato inválido");
    state = { ...load(), ...data };
    save(); renderAll(); toast("📥 Agenda importada!");
  } catch (err) { toast("Arquivo inválido, não consegui importar."); }
  e.target.value = "";
});

/* ---------------- início ---------------- */
$("fDay").innerHTML = DAY_ORDER.map((d) => `<option value="${d}">${cap(DAY_NAMES[d])}</option>`).join("");
renderAll();
checkNotifyTime();
setInterval(() => { checkNotifyTime(); }, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { renderAll(); checkNotifyTime(); } });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
