// BotArena engine: sealed-bid delivery duels, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts a leg with 24
// capacity, cost is 3 points per unit, a valid bid is an integer above cost
// and at or below the ceiling with enough capacity left. Lowest valid bid
// wins; equal bids go to Seat 1 (fixed seat priority, shown in the UI).
// The same 30 orders are played twice with seats swapped; higher total wins.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat 1 wins ties";

/** Deterministic string hash (cyrb53) -> unsigned 32-bit integer. */
export function hashString(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) * 4294967296 + (h1 >>> 0);
}

/** Short readable hash of any JSON-serialisable value, e.g. a duel log. */
export function shortHash(value) {
  const n = hashString(typeof value === "string" ? value : JSON.stringify(value));
  return n.toString(16).padStart(14, "0").slice(0, 12);
}

/** Seeded PRNG (mulberry32). Same seed -> same stream, always. */
export function seededRandom(seed) {
  let a = hashString(String(seed)) % 4294967296;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders for a seed. Identical for both legs of a duel. */
export function generateOrders(seed) {
  const rand = seededRandom("orders:" + seed);
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i + 1,
    size: 1 + Math.floor(rand() * 5),          // 1..5 capacity units
    ceiling: 8 + Math.floor(rand() * 21),      // 8..28 points
  }));
}

export const costOf = (order) => COST_PER_UNIT * order.size;
export const maxProfitOf = (order) => order.ceiling - costOf(order);

/**
 * Bot interface: a bot is a function (state) => integer bid | null (pass).
 * state = { order:{index,size,ceiling}, cost, capacity, ordersLeft,
 *           leg, seat, score, seed, history:[own past events] }
 * A bot only ever sees its own capacity and score, never the rival bid.
 */
function clampBid(state, bid) {
  const { order, cost, capacity } = state;
  if (capacity < order.size || cost + 1 > order.ceiling) return null;
  return Math.max(cost + 1, Math.min(order.ceiling, Math.round(bid)));
}

export const BOTS = [
  {
    id: "sprint", name: "Sprint", colour: "#ffb020",
    blurb: "Bids just above cost to win volume; profit is thin, capacity burns fast.",
    bid: (s) => clampBid(s, s.cost + 1 + Math.floor(maxProfitOf(s.order) * 0.18)),
  },
  {
    id: "marge", name: "Marge", colour: "#ff5d8f",
    blurb: "Bids for margin: keeps about 65% of the available profit, passes on scraps.",
    bid: (s) => (maxProfitOf(s.order) < 3 ? null : clampBid(s, s.cost + Math.ceil(maxProfitOf(s.order) * 0.65))),
  },
  {
    id: "taktik", name: "Taktik v1", colour: "#38d6c4",
    blurb: "Adapts to remaining capacity and orders left: cheap early, dear when capacity is scarce.",
    bid: (s) => {
      const scarcity = 1 - s.capacity / START_CAPACITY;
      const urgency = s.ordersLeft <= 6 ? 0.2 : 0;
      if (maxProfitOf(s.order) < 2) return null;
      return clampBid(s, s.cost + 1 + Math.round(maxProfitOf(s.order) * (0.3 + scarcity * 0.4 + urgency)));
    },
  },
  {
    id: "taktik2", name: "Taktik v2", colour: "#7ee081",
    blurb: "Taktik, retuned: reserves capacity for fat orders, discounts small ones late.",
    bid: (s) => {
      const profit = maxProfitOf(s.order);
      if (profit < 4) return null;
      const reserve = s.ordersLeft > 10 && s.capacity <= 10 && profit < 7 ? 0.4 : 0;
      const late = s.ordersLeft <= 5 ? -0.25 : 0;
      const share = 0.5 + (1 - s.capacity / START_CAPACITY) * 0.3 + reserve + late;
      return clampBid(s, s.cost + Math.max(1, Math.round(profit * share)));
    },
  },
  {
    id: "sniper", name: "Sniper", colour: "#b18cff",
    blurb: "Only fires on high-margin orders, and then bids to actually take them.",
    bid: (s) => (maxProfitOf(s.order) < 8 ? null : clampBid(s, s.cost + Math.ceil(maxProfitOf(s.order) * 0.35))),
  },
  {
    id: "zufall", name: "Zufall-fix", colour: "#5db9ff",
    blurb: "Seeded pseudo-random bids: chaotic, but the same seed replays identically.",
    bid: (s) => {
      const r = seededRandom(`zufall:${s.seed}:${s.leg}:${s.seat}:${s.order.index}`)();
      if (r < 0.12) return null;
      return clampBid(s, s.cost + 1 + Math.floor(r * Math.max(1, maxProfitOf(s.order))));
    },
  },
];

export const botById = (id) => BOTS.find((b) => b.id === id) ?? BOTS[0];

function judgeOrder(order, bidSeat1, bidSeat2, capSeat1, capSeat2) {
  const cost = costOf(order);
  const valid = (bid, cap) =>
    Number.isInteger(bid) && bid > cost && bid <= order.ceiling && cap >= order.size;
  const v1 = valid(bidSeat1, capSeat1), v2 = valid(bidSeat2, capSeat2);
  const whyInvalid = (bid, cap) =>
    bid == null ? "passed"
    : cap < order.size ? `only ${cap} capacity left, needs ${order.size}`
    : bid <= cost ? `bid ${bid} is not above cost ${cost}`
    : bid > order.ceiling ? `bid ${bid} is above ceiling ${order.ceiling}`
    : "invalid";
  if (!v1 && !v2) return { winnerSeat: null, reason: `No valid bid (${whyInvalid(bidSeat1, capSeat1)} / ${whyInvalid(bidSeat2, capSeat2)}) — order goes to nobody.` };
  if (v1 && !v2) return { winnerSeat: 1, reason: `Only Seat 1 bid validly; Seat 2 ${whyInvalid(bidSeat2, capSeat2)}.` };
  if (!v1 && v2) return { winnerSeat: 2, reason: `Only Seat 2 bid validly; Seat 1 ${whyInvalid(bidSeat1, capSeat1)}.` };
  if (bidSeat1 < bidSeat2) return { winnerSeat: 1, reason: `Seat 1 bid lower (${bidSeat1} < ${bidSeat2}) and takes the order.` };
  if (bidSeat2 < bidSeat1) return { winnerSeat: 2, reason: `Seat 2 bid lower (${bidSeat2} < ${bidSeat1}) and takes the order.` };
  return { winnerSeat: 1, reason: `Equal bids at ${bidSeat1} — fixed seat priority gives it to Seat 1.` };
}

/** Play one leg: botSeat1 vs botSeat2 over the orders, fresh 24 capacity each. */
export function playLeg(seed, orders, botSeat1, botSeat2, leg) {
  let cap1 = START_CAPACITY, cap2 = START_CAPACITY, score1 = 0, score2 = 0;
  const hist1 = [], hist2 = [], events = [];
  orders.forEach((order, i) => {
    const base = { order, cost: costOf(order), ordersLeft: ORDERS_PER_DUEL - i, leg, seed };
    const bid1 = botSeat1.bid({ ...base, capacity: cap1, seat: 1, score: score1, history: hist1 });
    const bid2 = botSeat2.bid({ ...base, capacity: cap2, seat: 2, score: score2, history: hist2 });
    const { winnerSeat, reason } = judgeOrder(order, bid1, bid2, cap1, cap2);
    let profit = 0;
    if (winnerSeat === 1) { profit = bid1 - costOf(order); cap1 -= order.size; score1 += profit; }
    if (winnerSeat === 2) { profit = bid2 - costOf(order); cap2 -= order.size; score2 += profit; }
    const event = {
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: costOf(order),
      bidSeat1: bid1 ?? null, bidSeat2: bid2 ?? null,
      winnerSeat, profit, reason,
      capSeat1: cap1, capSeat2: cap2, scoreSeat1: score1, scoreSeat2: score2,
    };
    events.push(event); hist1.push(event); hist2.push(event);
  });
  return { leg, seat1: botSeat1.id, seat2: botSeat2.id, events, scoreSeat1: score1, scoreSeat2: score2 };
}

/** A full duel: same orders twice, seats swapped, totals decide. */
export function runDuel(seed, botAId, botBId) {
  const botA = botById(botAId), botB = botById(botBId);
  const orders = generateOrders(seed);
  const leg1 = playLeg(seed, orders, botA, botB, 1);
  const leg2 = playLeg(seed, orders, botB, botA, 2);
  const totalA = leg1.scoreSeat1 + leg2.scoreSeat2;
  const totalB = leg1.scoreSeat2 + leg2.scoreSeat1;
  const log = {
    format: "botarena-duel/v1", seed: String(seed),
    botA: botA.id, botB: botB.id, seatPriority: SEAT_PRIORITY,
    orders, legs: [leg1, leg2], totalA, totalB,
    winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : null,
  };
  log.hash = shortHash({ ...log });
  return log;
}

/** Flatten a duel log into 60 replay steps with running totals per bot. */
export function replaySteps(log) {
  const steps = [];
  let runA = 0, runB = 0;
  for (const leg of log.legs) {
    for (const e of leg.events) {
      const aIsSeat1 = leg.seat1 === log.botA;
      if (e.winnerSeat) {
        const winnerIsA = (e.winnerSeat === 1) === aIsSeat1;
        if (winnerIsA) runA += e.profit; else runB += e.profit;
      }
      steps.push({ ...e, aIsSeat1, runA, runB, step: steps.length + 1 });
    }
  }
  return steps;
}

/** Round-robin leaderboard: every pair, fixed seed set, 3/1/0 league points. */
export function runLeaderboard(seeds = [11, 23, 37, 41, 53, 67, 71, 83, 97, 101, 113, 127]) {
  const table = new Map(BOTS.map((b) => [b.id, {
    id: b.id, name: b.name, colour: b.colour, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const matrix = {};
  for (let i = 0; i < BOTS.length; i++) for (let j = i + 1; j < BOTS.length; j++) {
    const A = BOTS[i], B = BOTS[j];
    let aWins = 0, bWins = 0, draws = 0;
    for (const seed of seeds) {
      const log = runDuel(seed, A.id, B.id);
      const ra = table.get(A.id), rb = table.get(B.id);
      ra.played++; rb.played++;
      ra.scoreFor += log.totalA; ra.scoreAgainst += log.totalB;
      rb.scoreFor += log.totalB; rb.scoreAgainst += log.totalA;
      if (log.winner === A.id) { ra.wins++; rb.losses++; ra.points += 3; aWins++; }
      else if (log.winner === B.id) { rb.wins++; ra.losses++; rb.points += 3; bWins++; }
      else { ra.draws++; rb.draws++; ra.points++; rb.points++; draws++; }
    }
    matrix[`${A.id}|${B.id}`] = { aWins, draws, bWins };
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreFor / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore);
  return { seeds, rows, matrix };
}

/**
 * Version comparison: X and Y each face the same three opponents on the
 * same seeds; returns per-opponent diffs and every order whose outcome
 * (winner or winning bid) changed between the X-run and the Y-run.
 */
export function compareVersions(xId, yId, opponentIds, seeds = [7, 19, 29, 43, 59, 73, 89, 103]) {
  const perOpponent = [], changedOrders = [];
  let xTotal = 0, yTotal = 0, xWins = 0, yWins = 0, draws = 0;
  for (const oppId of opponentIds) {
    let xScore = 0, yScore = 0, oppVsX = 0, oppVsY = 0;
    for (const seed of seeds) {
      const lx = runDuel(seed, xId, oppId), ly = runDuel(seed, yId, oppId);
      xScore += lx.totalA; yScore += ly.totalA;
      oppVsX += lx.totalB; oppVsY += ly.totalB;
      const sx = replaySteps(lx), sy = replaySteps(ly);
      sx.forEach((ex, k) => {
        const ey = sy[k];
        const winnerX = ex.winnerSeat == null ? "nobody" : (ex.winnerSeat === 1) === ex.aIsSeat1 ? xId : oppId;
        const winnerY = ey.winnerSeat == null ? "nobody" : (ey.winnerSeat === 1) === ey.aIsSeat1 ? yId : oppId;
        const normX = winnerX === xId ? "candidate" : winnerX;
        const normY = winnerY === yId ? "candidate" : winnerY;
        if (normX !== normY) changedOrders.push({
          opponent: oppId, seed, leg: ex.leg, index: ex.index, size: ex.size, ceiling: ex.ceiling,
          xOutcome: winnerX === xId ? `${botById(xId).name} +${ex.profit}` : winnerX === "nobody" ? "nobody" : `${botById(oppId).name} +${ex.profit}`,
          yOutcome: winnerY === yId ? `${botById(yId).name} +${ey.profit}` : winnerY === "nobody" ? "nobody" : `${botById(oppId).name} +${ey.profit}`,
        });
      });
    }
    perOpponent.push({ opponent: oppId, xScore, yScore, diff: yScore - xScore, oppVsX, oppVsY });
    xTotal += xScore; yTotal += yScore;
  }
  for (const seed of seeds) for (const oppId of opponentIds) {
    const lx = runDuel(seed, xId, oppId), ly = runDuel(seed, yId, oppId);
    if (lx.winner === xId) xWins++; if (ly.winner === yId) yWins++;
    if (!lx.winner) draws++; if (!ly.winner) draws++;
  }
  return { xId, yId, opponentIds, seeds, perOpponent, changedOrders, xTotal, yTotal, diff: yTotal - xTotal, xWins, yWins, draws };
}

/** Export a duel log as pretty JSON (hash included, verifiable on import). */
export function exportDuelLog(log) { return JSON.stringify(log, null, 2); }

/** Import + verify: re-runs the duel from seed/bots and checks the hash. */
export function importDuelLog(text) {
  const log = JSON.parse(text);
  if (log.format !== "botarena-duel/v1") throw new Error("Not a botarena-duel/v1 log.");
  const rerun = runDuel(log.seed, log.botA, log.botB);
  if (rerun.hash !== log.hash) throw new Error(`Hash mismatch: log says ${log.hash}, replay computes ${rerun.hash}.`);
  return rerun;
}
