// BotArena UI: Arena, Replay, Leaderboard, Version compare, Developer.
// Every screen is driven by engine.js — no hard-coded results anywhere.
import {
  BOTS, botById, runDuel, replaySteps, runLeaderboard, compareVersions,
  exportDuelLog, importDuelLog, START_CAPACITY, SEAT_PRIORITY,
} from "./engine.js";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const params = new URLSearchParams(location.search);

const state = {
  screen: params.get("shot") ?? "arena",
  botA: params.get("a") ?? "taktik2",
  botB: params.get("b") ?? "marge",
  seed: params.get("seed") ?? "20261224",
  step: 0, playing: false, timer: null,
  compareX: "taktik", compareY: "taktik2",
  imported: null,
};
let log = runDuel(state.seed, state.botA, state.botB);
let steps = replaySteps(log);
if (params.get("shot") === "arena") state.step = 37;
if (params.get("shot") === "replay") state.step = 44;

function setHeader() {
  $("#head-seed").textContent = log.seed;
  $("#head-hash").textContent = "#" + log.hash;
}
function botOptions(selected) {
  return BOTS.map((b) => `<option value="${b.id}" ${b.id === selected ? "selected" : ""}>${b.name}</option>`).join("");
}
function newDuel() {
  stopPlay();
  log = runDuel(state.seed, state.botA, state.botB);
  steps = replaySteps(log);
  state.step = 0;
  setHeader();
}
function stopPlay() { state.playing = false; clearInterval(state.timer); }

function botCard(bot, seatLabel, bid, cap, score, isWinner) {
  const bidHtml = bid == null
    ? `<span class="pass">PASS</span>`
    : `bid <b>${bid}</b> pts`;
  return `<div class="botcard ${isWinner ? "winner" : ""}">
    <div class="seat">${seatLabel}${isWinner ? " · WINS THIS ORDER ✓" : ""}</div>
    <h2><span class="dot" style="background:${bot.colour}"></span>${esc(bot.name)}</h2>
    <div class="blurb">${esc(bot.blurb)}</div>
    <div class="bignum" style="color:${bot.colour}">${score}</div>
    <div class="caplabel">running score (both legs)</div>
    <div class="bidline">${bidHtml}</div>
    <div class="bar"><i style="width:${(cap / START_CAPACITY) * 100}%;background:${bot.colour}"></i></div>
    <div class="caplabel">capacity left this leg: ${cap} / ${START_CAPACITY}</div>
  </div>`;
}

function duelView(title, controlsHtml) {
  const s = steps[Math.min(state.step, steps.length - 1)];
  const botA = botById(log.botA), botB = botById(log.botB);
  const seat1Bot = s.aIsSeat1 ? botA : botB, seat2Bot = s.aIsSeat1 ? botB : botA;
  const finished = state.step >= steps.length - 1;
  const strip = steps.map((x, i) => {
    const cls = i > state.step ? "" : x.winnerSeat == null ? "done-none"
      : ((x.winnerSeat === 1) === x.aIsSeat1 ? "done-a" : "done-b");
    return `<i class="${cls} ${i === state.step ? "now" : ""}" title="Leg ${x.leg} order ${x.index}"></i>`;
  }).join("");
  return `<section class="panel">
    <h1>${title}</h1>${controlsHtml}
    <div class="duel-grid">
      ${botCard(seat1Bot, `SEAT 1 · LEG ${s.leg}${s.leg === 2 ? " (seats swapped)" : ""}`, s.bidSeat1, s.capSeat1,
        s.aIsSeat1 ? s.runA : s.runB, s.winnerSeat === 1)}
      <div class="ordercard">
        <div class="k">ORDER ${s.index} / 30 · LEG ${s.leg} OF 2 · STEP ${s.step} / 60</div>
        <div class="size">${s.size} unit${s.size > 1 ? "s" : ""}</div>
        <div class="meta">ceiling <b>${s.ceiling} pts</b> · cost <b>${s.cost} pts</b><br>
        max profit <b>${s.ceiling - s.cost} pts</b> · ${SEAT_PRIORITY}</div>
        <div class="why" style="text-align:left">${esc(s.reason)}${s.winnerSeat ? ` Profit <b>+${s.profit}</b>.` : ""}</div>
        ${finished ? `<div class="why" style="border-color:var(--accent)"><b>Duel finished:</b>
          ${esc(botA.name)} ${log.totalA} — ${log.totalB} ${esc(botB.name)} ·
          ${log.winner ? `<b>${esc(botById(log.winner).name)} wins</b>` : "<b>draw</b>"} ·
          seed ${esc(log.seed)} · hash <span class="mono" style="font-size:18px!important">#${log.hash}</span></div>` : ""}
      </div>
      ${botCard(seat2Bot, `SEAT 2 · LEG ${s.leg}${s.leg === 2 ? " (seats swapped)" : ""}`, s.bidSeat2, s.capSeat2,
        s.aIsSeat1 ? s.runB : s.runA, s.winnerSeat === 2)}
    </div>
    <div class="strip">${strip}</div>
    <div class="caplabel" style="margin-top:6px">60 orders total (30 × 2 legs) — amber = ${esc(botA.name)} took it, teal = ${esc(botB.name)}, grey = nobody.</div>
  </section>`;
}

function renderArena() {
  const controls = `<div class="controls">
    <div><label>BOT A</label><select id="sel-a">${botOptions(state.botA)}</select></div>
    <div><label>BOT B</label><select id="sel-b">${botOptions(state.botB)}</select></div>
    <div><label>SEED</label><input id="inp-seed" type="text" value="${esc(state.seed)}" size="12"></div>
    <button class="btn" id="btn-new">New duel</button>
    <button class="btn ghost" id="btn-back">⏮ Back</button>
    <button class="btn" id="btn-play">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="btn ghost" id="btn-step">Step ⏭</button>
    <button class="btn ghost" id="btn-end">To end ⏩</button>
  </div>`;
  $("#screen").innerHTML = duelView("⚔ Arena — live duel", controls);
  $("#sel-a").onchange = (e) => { state.botA = e.target.value; newDuel(); render(); };
  $("#sel-b").onchange = (e) => { state.botB = e.target.value; newDuel(); render(); };
  $("#btn-new").onclick = () => { state.seed = $("#inp-seed").value.trim() || "1"; newDuel(); render(); };
  $("#btn-back").onclick = () => { stopPlay(); state.step = Math.max(0, state.step - 1); render(); };
  $("#btn-step").onclick = () => { stopPlay(); state.step = Math.min(59, state.step + 1); render(); };
  $("#btn-end").onclick = () => { stopPlay(); state.step = 59; render(); };
  $("#btn-play").onclick = () => {
    if (state.playing) { stopPlay(); render(); return; }
    if (state.step >= 59) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      if (state.step >= 59) { stopPlay(); render(); return; }
      state.step++; render();
    }, 650);
    render();
  };
}

function renderReplay() {
  const controls = `<div class="controls">
    <div><label>BOT A</label><select id="sel-a">${botOptions(state.botA)}</select></div>
    <div><label>BOT B</label><select id="sel-b">${botOptions(state.botB)}</select></div>
    <div><label>OPEN FROM SEED</label><input id="inp-seed" type="text" value="${esc(state.seed)}" size="12"></div>
    <button class="btn" id="btn-open">Open replay</button>
    <button class="btn ghost" id="btn-back">⏮ Prev order</button>
    <button class="btn ghost" id="btn-step">Next order ⏭</button>
    <span class="muted">Seed <b style="font-size:24px">${esc(log.seed)}</b> · log hash
      <b class="mono" style="font-size:24px!important">#${log.hash}</b> — re-running this seed must reproduce it exactly.</span>
  </div>
  <input type="range" id="rng" min="0" max="59" value="${state.step}">`;
  const rows = steps.slice(0, state.step + 1).slice(-8).map((s) => `<tr class="${s.step - 1 === state.step ? "hl" : ""}">
    <td>L${s.leg} #${s.index}</td><td>${s.size}u / ceil ${s.ceiling}</td>
    <td>${s.bidSeat1 ?? "pass"}</td><td>${s.bidSeat2 ?? "pass"}</td>
    <td>${s.winnerSeat ? "Seat " + s.winnerSeat + " +" + s.profit : "nobody"}</td>
    <td>${s.capSeat1} / ${s.capSeat2}</td><td>${esc(s.reason)}</td></tr>`).join("");
  $("#screen").innerHTML = duelView("⏪ Replay — step through every order", controls) +
    `<section class="panel"><h3>Why each order was won or lost (last 8)</h3>
     <table><tr><th>Order</th><th>Size / ceiling</th><th>Seat 1 bid</th><th>Seat 2 bid</th><th>Winner</th><th>Capacity L/R</th><th>Reason</th></tr>${rows}</table></section>`;
  $("#sel-a").onchange = (e) => { state.botA = e.target.value; newDuel(); render(); };
  $("#sel-b").onchange = (e) => { state.botB = e.target.value; newDuel(); render(); };
  $("#btn-open").onclick = () => { state.seed = $("#inp-seed").value.trim() || "1"; newDuel(); render(); };
  $("#btn-back").onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  $("#btn-step").onclick = () => { state.step = Math.min(59, state.step + 1); render(); };
  $("#rng").oninput = (e) => { state.step = Number(e.target.value); render(); };
}

function renderLeaderboard() {
  const { seeds, rows, matrix } = runLeaderboard();
  const body = rows.map((r, i) => `<tr class="${i === 0 ? "hl" : ""}">
    <td><b>${i + 1}</b></td><td><span class="dot" style="background:${r.colour}"></span><b>${esc(r.name)}</b></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td><td>${r.scoreFor} : ${r.scoreAgainst}</td></tr>`).join("");
  const pairs = Object.entries(matrix).map(([k, v]) => {
    const [a, b] = k.split("|");
    return `<tr><td>${esc(botById(a).name)} vs ${esc(botById(b).name)}</td>
      <td>${v.aWins}W · ${v.draws}D · ${v.bWins}L</td></tr>`;
  }).join("");
  $("#screen").innerHTML = `<section class="panel">
    <h1>🏆 Leaderboard — round-robin of all built-in bots</h1>
    <p class="muted">Every pair duels on the same ${seeds.length} seeds (${seeds.join(", ")}); each duel already
    plays both seat orders. League points: 3 per win, 1 per draw. Fully deterministic — reload and it is identical.</p>
    <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>Points</th><th>Avg score</th><th>Score for : against</th></tr>${body}</table>
    </section>
    <section class="panel"><h3>Head-to-head (wins from the first bot's side)</h3>
    <table>${pairs}</table></section>`;
}

function renderCompare() {
  const opponents = BOTS.filter((b) => b.id !== state.compareX && b.id !== state.compareY).slice(0, 3).map((b) => b.id);
  const r = compareVersions(state.compareX, state.compareY, opponents);
  const x = botById(state.compareX), y = botById(state.compareY);
  const rows = r.perOpponent.map((p) => `<tr><td><span class="dot" style="background:${botById(p.opponent).colour}"></span>${esc(botById(p.opponent).name)}</td>
    <td>${p.xScore}</td><td>${p.yScore}</td>
    <td class="${p.diff > 0 ? "pos" : p.diff < 0 ? "neg" : ""}"><b>${p.diff > 0 ? "+" : ""}${p.diff}</b></td>
    <td>${p.oppVsX} → ${p.oppVsY}</td></tr>`).join("");
  const changed = r.changedOrders.slice(0, 14).map((c) => `<tr>
    <td>seed ${c.seed} · L${c.leg} #${c.index}</td><td>vs ${esc(botById(c.opponent).name)}</td>
    <td>${c.size}u / ceil ${c.ceiling}</td><td>${esc(c.xOutcome)}</td><td>→ ${esc(c.yOutcome)}</td></tr>`).join("");
  $("#screen").innerHTML = `<section class="panel">
    <h1>⇄ Version comparison — same opponents, same seeds</h1>
    <div class="controls">
      <div><label>VERSION X</label><select id="sel-x">${botOptions(state.compareX)}</select></div>
      <div><label>VERSION Y</label><select id="sel-y">${botOptions(state.compareY)}</select></div>
      <span class="muted">Both face ${opponents.map((o) => esc(botById(o).name)).join(", ")} on seeds ${r.seeds.join(", ")}.</span>
    </div>
    <div class="grid3" style="margin-top:16px">
      <div class="botcard"><div class="seat">VERSION X</div><h2 style="color:${x.colour}">${esc(x.name)}</h2>
        <div class="bignum">${r.xTotal}</div><div class="caplabel">total score · ${r.xWins} duel wins</div></div>
      <div class="ordercard"><div class="k">DIFFERENCE (Y − X)</div>
        <div class="bigdiff ${r.diff > 0 ? "pos" : r.diff < 0 ? "neg" : ""}">${r.diff > 0 ? "+" : ""}${r.diff}</div>
        <div class="meta">${r.changedOrders.length} orders changed outcome</div></div>
      <div class="botcard"><div class="seat">VERSION Y</div><h2 style="color:${y.colour}">${esc(y.name)}</h2>
        <div class="bignum">${r.yTotal}</div><div class="caplabel">total score · ${r.yWins} duel wins</div></div>
    </div>
    <h3>Per opponent</h3>
    <table><tr><th>Opponent</th><th>${esc(x.name)} score</th><th>${esc(y.name)} score</th><th>Diff</th><th>Opponent score vs X → vs Y</th></tr>${rows}</table>
    <h3>Orders where the result changed (first ${Math.min(14, r.changedOrders.length)} of ${r.changedOrders.length})</h3>
    <table><tr><th>Where</th><th>Match</th><th>Order</th><th>With ${esc(x.name)}</th><th>With ${esc(y.name)}</th></tr>${changed}</table>
  </section>`;
  $("#sel-x").onchange = (e) => { state.compareX = e.target.value; render(); };
  $("#sel-y").onchange = (e) => { state.compareY = e.target.value; render(); };
}

function renderDeveloper() {
  $("#screen").innerHTML = `<section class="panel">
    <h1>&lt;/&gt; Developer — write your own bot</h1>
    <div class="grid2">
      <div>
        <h3>The bot interface</h3>
        <p class="muted">A bot is a JavaScript function (or module exporting one) that receives the visible
        state and returns an integer bid, or <code>null</code> to pass. It sees the order size, the price
        ceiling and its own remaining capacity — never the rival's bid. A bid is valid only above cost
        (3 × size), at or below the ceiling, with enough capacity left.</p>
        <pre>// my-bot.js — add it to BOTS in src/engine.js
export const myBot = {
  id: "my-bot", name: "MyBot", colour: "#ffffff",
  blurb: "What it does, in one line.",
  bid(state) {
    // state = { order:{index,size,ceiling}, cost,
    //   capacity, ordersLeft, leg, seat, score,
    //   seed, history }
    const profit = state.order.ceiling - state.cost;
    if (profit &lt; 4 || state.capacity &lt; state.order.size)
      return null;               // pass
    return state.cost + Math.ceil(profit * 0.4);
  },
};</pre>
        <p class="muted">Keep it deterministic: derive any randomness from <code>state.seed</code>
        (see Zufall-fix) so replays reproduce exactly.</p>
      </div>
      <div>
        <h3>Export this duel log (JSON)</h3>
        <textarea id="export-box" readonly>${esc(exportDuelLog(log))}</textarea>
        <p><button class="btn" id="btn-download">⬇ Download duel-${esc(log.seed)}.json</button>
        <button class="btn ghost" id="btn-copy">Copy</button></p>
        <h3>Import a duel log</h3>
        <textarea id="import-box" placeholder="Paste a botarena-duel/v1 JSON log here…"></textarea>
        <p><button class="btn" id="btn-import">Import &amp; verify hash</button>
        <span id="import-msg" class="muted">${state.imported ? esc(state.imported) : ""}</span></p>
        <p class="muted">Import re-runs the duel from its seed and bot ids and rejects the log
        unless the recomputed hash matches — a tampered or stale log cannot sneak in.</p>
      </div>
    </div>
  </section>`;
  $("#btn-download").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([exportDuelLog(log)], { type: "application/json" }));
    a.download = `duel-${log.seed}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  $("#btn-copy").onclick = () => navigator.clipboard?.writeText(exportDuelLog(log));
  $("#btn-import").onclick = () => {
    try {
      const verified = importDuelLog($("#import-box").value);
      log = verified; steps = replaySteps(log);
      state.seed = log.seed; state.botA = log.botA; state.botB = log.botB; state.step = 59;
      state.imported = `✓ Verified: seed ${log.seed}, hash #${log.hash} reproduced exactly. Open Replay to step through it.`;
      setHeader();
    } catch (err) { state.imported = "✗ " + err.message; }
    render();
  };
}

const RENDERERS = { arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
  compare: renderCompare, developer: renderDeveloper };
function render() {
  document.querySelectorAll("#tabs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.screen === state.screen));
  (RENDERERS[state.screen] ?? renderArena)();
}
document.querySelectorAll("#tabs button").forEach((b) => {
  b.onclick = () => { stopPlay(); state.screen = b.dataset.screen; render(); };
});
// Keyboard: ←/→ step through orders in Arena/Replay, space plays/pauses.
document.addEventListener("keydown", (e) => {
  if (!["arena", "replay"].includes(state.screen)) return;
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName ?? "")) return;
  if (e.key === "ArrowRight") { stopPlay(); state.step = Math.min(59, state.step + 1); render(); }
  if (e.key === "ArrowLeft") { stopPlay(); state.step = Math.max(0, state.step - 1); render(); }
  if (e.key === " " && state.screen === "arena") { e.preventDefault(); $("#btn-play")?.click(); }
});
setHeader();
render();
