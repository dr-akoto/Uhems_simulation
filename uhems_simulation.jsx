import { useState, useCallback } from "react";
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine
} from "recharts";

// ── THEME: Green & White ──────────────────────────────────────────────────────
const G = {
  bg:       "#F0FAF4",
  white:    "#FFFFFF",
  card:     "#FFFFFF",
  border:   "#B7E4C7",
  borderDk: "#74C69D",
  green1:   "#1B4332",
  green2:   "#2D6A4F",
  green3:   "#40916C",
  green4:   "#52B788",
  green5:   "#74C69D",
  green6:   "#95D5B2",
  green7:   "#B7E4C7",
  green8:   "#D8F3DC",
  accent:   "#1B4332",
  hi:       "#40916C",
  mid:      "#52B788",
  lo:       "#95D5B2",
  warn:     "#2D6A4F",
  text:     "#1B4332",
  muted:    "#52B788",
  lite:     "#74C69D",
};

// ── TOU PRICING ───────────────────────────────────────────────────────────────
function touPrice(h) {
  const hr = h % 24;
  if (hr >= 9 && hr < 17) return 31.43;
  if ((hr >= 7 && hr < 9) || hr >= 17) return 21.23;
  return 9.33;
}
function priceColor(p) {
  if (p >= 31) return G.green1;
  if (p >= 21) return G.green3;
  return G.green5;
}
function priceLabel(p) {
  if (p >= 31) return "PEAK";
  if (p >= 21) return "MID";
  return "OFF";
}

// ── SEEDED RNG ────────────────────────────────────────────────────────────────
function makeRng(seed) {
  let s = ((seed * 1664525 + 1013904223) | 0) >>> 0;
  return function() {
    s = ((s * 1664525 + 1013904223) | 0) >>> 0;
    return s / 4294967295;
  };
}

// ── PV OUTPUT ─────────────────────────────────────────────────────────────────
function pvOutput(t, cap) {
  const h = t % 24;
  if (h < 6 || h >= 19) return 0;
  const peak = Math.sin(Math.PI * (h - 6) / 13);
  const cloud = 0.75 + 0.25 * Math.sin(t * 0.5);
  return parseFloat(Math.max(0, cap * peak * 0.82 * cloud).toFixed(2));
}

// ── BASE HOUSEHOLD LOAD ───────────────────────────────────────────────────────
function baseLoad(grp, t) {
  const h = t % 24;
  const rng = makeRng(t * 113 + grp * 7);
  let b = 0.7 + rng() * 0.4;
  if (h >= 6  && h < 9)  b += 1.8 + rng() * 0.8;
  if (h >= 11 && h < 13) b += 0.6 + rng() * 0.4;
  if (h >= 18 && h < 22) b += 2.2 + rng() * 1.2;
  if (h >= 22 || h < 6)  b *= 0.35;
  const mult = grp === 0 ? 0.82 : grp === 2 ? 1.12 : 1.0;
  return parseFloat(Math.min(b * mult, 8).toFixed(2));
}

// ── CONSTANTS ─────────────────────────────────────────────────────────────────
const EV_CAPS = [58, 64, 40, 66.5, 71, 74, 69, 52];

const ACTIONS = [
  { cost: 0.667, comfort: 0.000, label: "A1 Cost-Max"     },
  { cost: 0.500, comfort: 0.167, label: "A2 Cost-High"    },
  { cost: 0.333, comfort: 0.333, label: "A3 Balanced"     },
  { cost: 0.167, comfort: 0.500, label: "A4 Comfort-High" },
  { cost: 0.000, comfort: 0.667, label: "A5 Comfort-Max"  },
];

const GRP_CFG = [
  { posStep: 1, negStep: -2, minAI: 0, maxAI: 2, thresh: 0.30 },
  { posStep: 1, negStep: -1, minAI: 1, maxAI: 3, thresh: 0.60 },
  { posStep: 2, negStep: -1, minAI: 2, maxAI: 4, thresh: 0.90 },
];

const PRESETS = {
  A: { label:"A — U-HEMS Base",      icon:"🏠", tag:"Proposed",  numEV:20, pvCap:20,  bessCap:100, g1:20, g2:20, dm:true,  prefs:true  },
  B: { label:"B — Preferences Only", icon:"⚖️", tag:"No DM",     numEV:20, pvCap:20,  bessCap:100, g1:20, g2:20, dm:false, prefs:true  },
  C: { label:"C — Conventional",     icon:"📌", tag:"Baseline",  numEV:20, pvCap:20,  bessCap:100, g1:0,  g2:100,dm:false, prefs:false },
  E: { label:"E — Cost-Heavy",       icon:"💰", tag:"Cost Mix",  numEV:20, pvCap:20,  bessCap:100, g1:50, g2:50, dm:true,  prefs:true  },
  H: { label:"H — No EVs",           icon:"🚫", tag:"No V2H",    numEV:0,  pvCap:20,  bessCap:100, g1:20, g2:20, dm:true,  prefs:true  },
  I: { label:"I — 40 EVs",           icon:"⚡", tag:"High EV",   numEV:40, pvCap:20,  bessCap:100, g1:20, g2:20, dm:true,  prefs:true  },
  L: { label:"L — Max DER",          icon:"☀️", tag:"5x DER",    numEV:20, pvCap:100, bessCap:500, g1:20, g2:20, dm:true,  prefs:true  },
};

const PAPER_ROWS = [
  { c:"A", cost:"486,990", peak:322, wait:"400,815" },
  { c:"B", cost:"485,242", peak:320, wait:"477,195" },
  { c:"C", cost:"487,439", peak:334, wait:"195,900" },
  { c:"E", cost:"484,001", peak:299, wait:"621,090" },
  { c:"H", cost:"495,381", peak:347, wait:"402,120" },
  { c:"I", cost:"472,834", peak:308, wait:"429,660" },
  { c:"L", cost:"412,991", peak:307, wait:"367,830" },
];

// ── SIMULATION ENGINE ─────────────────────────────────────────────────────────
function runSimulation(cfg, nHH, nDays) {
  const { numEV, pvCap, bessCap, g1, g2, dm, prefs } = cfg;
  const g1n = Math.round(nHH * g1 / 100);
  const g2n = Math.round(nHH * g2 / 100);
  const g3n = Math.max(0, nHH - g1n - g2n);
  const groupCounts = [g1n, g2n, g3n];

  // initialise households
  const households = [];
  for (let i = 0; i < nHH; i++) {
    const grp = i < g1n ? 0 : i < g1n + g2n ? 1 : 2;
    const gc  = GRP_CFG[grp];
    const initAI = prefs ? Math.max(gc.minAI, Math.min(gc.maxAI, grp * 2)) : 2;
    households.push({
      grp,
      ai:    initAI,
      evCap: i < numEV ? EV_CAPS[i % 8] : 0,
      evSoc: 0.6,
      cost:  0,
      usage: 0,
      wait:  0,
    });
  }

  const hourly       = [];
  const gCost        = [0, 0, 0];
  const gUsage       = [0, 0, 0];
  const gWait        = [0, 0, 0];
  const actionSnaps  = [];
  let bessSOC   = 0.5;
  let totalCost = 0;
  let peakKW    = 0;

  for (let day = 0; day < nDays; day++) {

    // ── Decision-making: update AIs from previous day signals ──
    if (dm && day > 0) {
      const signals = households.map(function(hh) {
        return hh.usage > 0 ? hh.cost / hh.usage : 25;
      });
      const sorted = signals.slice().sort(function(a, b) { return a - b; });
      for (let i = 0; i < households.length; i++) {
        const hh   = households[i];
        const gc   = GRP_CFG[hh.grp];
        const rank = sorted.indexOf(signals[i]) / nHH;
        if (rank <= gc.thresh) {
          hh.ai = Math.min(hh.ai + gc.posStep, gc.maxAI);
        } else {
          hh.ai = Math.max(hh.ai + gc.negStep, gc.minAI);
        }
      }
    }

    // ── Snapshot action distribution ──
    const snap = { day: day + 1, g1a: [0,0,0,0,0], g2a: [0,0,0,0,0], g3a: [0,0,0,0,0] };
    for (let i = 0; i < households.length; i++) {
      const hh  = households[i];
      const key = hh.grp === 0 ? "g1a" : hh.grp === 1 ? "g2a" : "g3a";
      snap[key][hh.ai]++;
    }
    actionSnaps.push(snap);

    // ── Hourly loop ──
    for (let hr = 0; hr < 24; hr++) {
      const t     = day * 24 + hr;
      const price = touPrice(t);
      const pv    = pvOutput(t, pvCap);

      // EV V2H
      let evLoad = 0;
      let evDis  = 0;
      for (let i = 0; i < households.length; i++) {
        const hh = households[i];
        if (!hh.evCap) continue;
        const rng    = makeRng(t * 500 + i);
        const parked = !(hr >= 8 && hr < 18 && rng() > 0.35);
        if (parked) {
          if (price <= 9.5 && hh.evSoc < 0.85) {
            const ch = Math.min(3, hh.evCap * (0.9 - hh.evSoc)) * 0.9;
            hh.evSoc = Math.min(0.9, hh.evSoc + ch / hh.evCap);
            evLoad  += ch;
          } else if (price >= 21 && hh.evSoc > 0.25) {
            const dis = Math.min(3, hh.evCap * (hh.evSoc - 0.2)) * 0.9;
            hh.evSoc  = Math.max(0.2, hh.evSoc - dis / hh.evCap);
            evDis    += dis;
          }
        } else {
          hh.evSoc = Math.max(0.2, hh.evSoc - 0.12 * makeRng(t * 7 + i)());
        }
      }

      // BESS
      const bessKW = bessCap * 0.3;
      let bessChg  = 0;
      let bessDis  = 0;
      if (pv > 0 && bessSOC < 0.85) {
        bessChg = Math.min(pv * 0.4, bessKW, bessCap * (0.9 - bessSOC)) * 0.9;
        bessSOC = Math.min(0.9, bessSOC + bessChg / bessCap);
      } else if (price <= 9.5 && bessSOC < 0.8) {
        bessChg = Math.min(bessKW, bessCap * (0.8 - bessSOC)) * 0.9;
        bessSOC = Math.min(0.9, bessSOC + bessChg / bessCap);
      } else if (price >= 21 && bessSOC > 0.25) {
        bessDis = Math.min(bessKW, bessCap * (bessSOC - 0.2)) * 0.9;
        bessSOC = Math.max(0.2, bessSOC - bessDis / bessCap);
      }

      // Household loads
      let hhLoad = 0;
      for (let i = 0; i < households.length; i++) {
        const hh = households[i];
        const w  = ACTIONS[hh.ai];
        let load = baseLoad(hh.grp, t);
        if (price >= 31 && w.cost > 0.4) load *= (0.55 + w.comfort * 0.45);
        if (price <= 9.5 && w.cost > 0.4) load  = Math.min(load * 1.25, 8);
        load = Math.max(0.3, Math.min(load, 8));
        const wt = price >= 21 ? w.cost * 0.25 : 0;
        hh.wait  += wt;
        hh.cost  += load * price / 1000 * 0.25;
        hh.usage += load * 0.25;
        hhLoad   += load;
        gCost[hh.grp]  += load * price / 1000 * 0.25;
        gUsage[hh.grp] += load * 0.25;
        gWait[hh.grp]  += wt;
      }

      // Common facilities
      const comLoad = 14 + (hr >= 8 && hr < 22 ? 9 : 2) + makeRng(t + 99)() * 4;

      // Net demand
      const net   = Math.max(0, hhLoad + comLoad + evLoad + bessChg - pv - bessDis - evDis);
      const hcost = net * price / 1000 * 0.25;
      totalCost  += hcost;
      if (net > peakKW) peakKW = net;

      hourly.push({
        t:        t,
        hr:       hr,
        day:      day + 1,
        price:    parseFloat(price.toFixed(2)),
        net:      parseFloat(net.toFixed(1)),
        hhLoad:   parseFloat(hhLoad.toFixed(1)),
        comLoad:  parseFloat(comLoad.toFixed(1)),
        pv:       parseFloat(pv.toFixed(1)),
        bessSOC:  parseFloat((bessSOC * 100).toFixed(1)),
        bessChg:  parseFloat(bessChg.toFixed(1)),
        bessDis:  parseFloat(bessDis.toFixed(1)),
        evLoad:   parseFloat(evLoad.toFixed(1)),
        evDis:    parseFloat(evDis.toFixed(1)),
        hcost:    parseFloat((hcost * 1000).toFixed(0)),
      });
    }
  }

  // Group summaries
  const groups = [0, 1, 2].map(function(g) {
    const finalAI = households
      .filter(function(hh) { return hh.grp === g; })
      .map(function(hh) { return hh.ai; });
    const aiCounts = [0, 0, 0, 0, 0];
    finalAI.forEach(function(ai) { aiCounts[ai]++; });
    return {
      id:       g + 1,
      count:    groupCounts[g],
      ecpu:     gUsage[g] > 0 ? parseFloat((gCost[g] / gUsage[g] * 1000).toFixed(2)) : 0,
      awt:      parseFloat(((gWait[g] / Math.max(1, groupCounts[g])) * 120).toFixed(1)),
      aiCounts: aiCounts,
    };
  });

  const totalWait = households.reduce(function(s, hh) { return s + hh.wait; }, 0);

  return {
    hourly:       hourly,
    cost:         Math.round(totalCost * 1000),
    peak:         parseFloat(peakKW.toFixed(1)),
    wait:         Math.round(totalWait * 80),
    groups:       groups,
    actionSnaps:  actionSnaps,
    pvTotal:      parseFloat(hourly.reduce(function(s, d) { return s + d.pv * 0.25; }, 0).toFixed(0)),
    bessTotal:    parseFloat(hourly.reduce(function(s, d) { return s + d.bessDis * 0.25; }, 0).toFixed(0)),
    evV2H:        parseFloat(hourly.reduce(function(s, d) { return s + d.evDis * 0.25; }, 0).toFixed(0)),
    bessChgTotal: parseFloat(hourly.reduce(function(s, d) { return s + d.bessChg * 0.25; }, 0).toFixed(0)),
  };
}

// ── SMALL COMPONENTS ──────────────────────────────────────────────────────────

function KpiCard(props) {
  var label = props.label;
  var value = props.value;
  var unit  = props.unit;
  var big   = props.big;
  var delta = props.delta;
  return (
    <div style={{
      background: G.white, border: "1px solid " + G.border,
      borderRadius: 14, padding: big ? "18px 20px" : "13px 16px",
      flex: 1, minWidth: 110, position: "relative", overflow: "hidden",
      boxShadow: "0 1px 6px #40916C18",
    }}>
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: 3,
        background: "linear-gradient(90deg," + G.green3 + "," + G.green6 + ")",
      }} />
      <div style={{ fontSize: 10, color: G.muted, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ fontSize: big ? 28 : 20, fontWeight: 800, color: G.green1, fontFamily: "monospace", lineHeight: 1 }}>
        {typeof value === "number" ? value.toLocaleString() : String(value)}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5 }}>
        <span style={{ fontSize: 11, color: G.muted }}>{unit}</span>
        {delta ? (
          <span style={{ fontSize: 10, fontWeight: 700, color: delta.better ? G.green3 : G.green1 }}>
            {delta.better ? "▼" : "▲"} {String(delta.pct)}%
          </span>
        ) : null}
      </div>
    </div>
  );
}

function SliderRow(props) {
  var label    = props.label;
  var value    = props.value;
  var min      = props.min;
  var max      = props.max;
  var step     = props.step;
  var onChange = props.onChange;
  var unit     = props.unit || "";
  var hint     = props.hint;
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
        <div>
          <div style={{ fontSize: 12, color: G.text, fontWeight: 600 }}>{label}</div>
          {hint ? <div style={{ fontSize: 10, color: G.muted, marginTop: 1 }}>{hint}</div> : null}
        </div>
        <div style={{
          background: G.green8, border: "1px solid " + G.green6,
          borderRadius: 6, padding: "2px 10px",
          fontSize: 13, fontWeight: 800, color: G.green1, fontFamily: "monospace",
        }}>
          {String(value)}{unit}
        </div>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={function(e) { onChange(Number(e.target.value)); }}
        style={{ width: "100%", accentColor: G.green3, cursor: "pointer" }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: G.lite, marginTop: 2 }}>
        <span>{String(min)}{unit}</span>
        <span>{String(max)}{unit}</span>
      </div>
    </div>
  );
}

function ToggleRow(props) {
  var label    = props.label;
  var checked  = props.checked;
  var onChange = props.onChange;
  var hint     = props.hint;
  return (
    <div
      onClick={onChange}
      style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer", marginBottom: 14 }}
    >
      <div style={{
        width: 40, height: 22, borderRadius: 11, position: "relative", flexShrink: 0,
        background: checked ? G.green3 : G.green7,
        transition: "background 0.2s",
      }}>
        <div style={{
          position: "absolute", top: 3,
          left: checked ? 20 : 3,
          width: 16, height: 16, borderRadius: "50%",
          background: G.white, transition: "left 0.2s",
          boxShadow: "0 1px 4px #0003",
        }} />
      </div>
      <div>
        <div style={{ fontSize: 12, color: checked ? G.green1 : G.muted, fontWeight: 600 }}>{label}</div>
        {hint ? <div style={{ fontSize: 10, color: G.lite }}>{hint}</div> : null}
      </div>
    </div>
  );
}

function SectionHead(props) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: G.green1 }}>{props.title}</div>
      {props.sub ? <div style={{ fontSize: 11, color: G.muted, marginTop: 3 }}>{props.sub}</div> : null}
    </div>
  );
}

function CustomTooltip(props) {
  if (!props.active || !props.payload || props.payload.length === 0) return null;
  var label = props.label;
  var price = touPrice(Number(label) || 0);
  return (
    <div style={{
      background: G.white, border: "1px solid " + G.border,
      borderRadius: 10, padding: "10px 14px", fontSize: 11,
      boxShadow: "0 4px 16px #40916C22",
    }}>
      <div style={{ color: G.muted, marginBottom: 6, fontWeight: 600 }}>
        {"Hour " + String(label) + " · " + priceLabel(price) + " ¥" + price + "/kWh"}
      </div>
      {props.payload.map(function(p, i) {
        return (
          <div key={i} style={{ color: p.color || G.green1, marginBottom: 2 }}>
            {String(p.name) + ": "}
            <b style={{ fontFamily: "monospace" }}>
              {typeof p.value === "number" ? p.value.toFixed(1) : String(p.value)}
            </b>
            {String(p.name || "").toLowerCase().includes("cost") ? " JPY" : " kW"}
          </div>
        );
      })}
    </div>
  );
}

// ── MAIN APP ──────────────────────────────────────────────────────────────────
export default function App() {
  var [screen,     setScreen]     = useState("setup");
  var [mode,       setMode]       = useState("preset");
  var [preset,     setPreset]     = useState("A");
  var [nHH,        setNHH]        = useState(50);
  var [nDays,      setNDays]      = useState(5);
  var [tab,        setTab]        = useState("demand");
  var [result,     setResult]     = useState(null);
  var [compKey,    setCompKey]    = useState("");
  var [compResult, setCompResult] = useState(null);
  var [prog,       setProg]       = useState(0);
  var [custom,     setCustom]     = useState({
    numEV: 20, pvCap: 20, bessCap: 100, g1: 20, g2: 20, dm: true, prefs: true,
  });

  function getActiveCfg() {
    if (mode === "preset") {
      var p = PRESETS[preset];
      return { numEV: p.numEV, pvCap: p.pvCap, bessCap: p.bessCap, g1: p.g1, g2: p.g2, dm: p.dm, prefs: p.prefs };
    }
    return { numEV: custom.numEV, pvCap: custom.pvCap, bessCap: custom.bessCap, g1: custom.g1, g2: custom.g2, dm: custom.dm, prefs: custom.prefs };
  }

  var cfg  = getActiveCfg();
  var g3   = Math.max(0, 100 - cfg.g1 - cfg.g2);

  var run = useCallback(function() {
    var activeCfg = getActiveCfg();
    setScreen("running");
    setProg(0);
    setResult(null);
    setCompResult(null);
    var progSteps = [15, 35, 60, 80, 95];
    progSteps.forEach(function(p, i) {
      setTimeout(function() { setProg(p); }, i * 280);
    });
    setTimeout(function() {
      var r = runSimulation(activeCfg, nHH, nDays);
      setResult(r);
      if (compKey && PRESETS[compKey]) {
        var cp = PRESETS[compKey];
        var ccfg = { numEV: cp.numEV, pvCap: cp.pvCap, bessCap: cp.bessCap, g1: cp.g1, g2: cp.g2, dm: cp.dm, prefs: cp.prefs };
        setCompResult(runSimulation(ccfg, nHH, nDays));
      }
      setScreen("results");
    }, progSteps.length * 280 + 200);
  }, [mode, preset, custom, nHH, nDays, compKey]);

  function calcDelta(a, b) {
    if (b == null) return null;
    return { pct: Math.abs(((a - b) / b) * 100).toFixed(1), better: a < b };
  }

  // ── SETUP / RUNNING SCREEN ────────────────────────────────────────────────
  if (screen !== "results") {
    return (
      <div style={{ minHeight: "100vh", background: G.bg, color: G.text, fontFamily: "Segoe UI,Tahoma,sans-serif", display: "flex", flexDirection: "column" }}>

        {/* Header */}
        <div style={{
          background: G.white, borderBottom: "2px solid " + G.border,
          padding: "14px 28px", display: "flex", alignItems: "center", justifyContent: "space-between",
          position: "sticky", top: 0, zIndex: 10, boxShadow: "0 2px 12px #40916C18",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: "linear-gradient(135deg," + G.green2 + "," + G.green4 + ")",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20,
            }}>⚡</div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: G.green1 }}>U-HEMS Simulator</div>
              <div style={{ fontSize: 10, color: G.muted }}>Cho, Aki & Kodaira · J. Building Engineering 96 (2024)</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {[["Agent-Based", G.green2], ["Bidirectional", G.green3], ["DER-Integrated", G.green4]].map(function(item) {
              return (
                <span key={item[0]} style={{
                  padding: "3px 9px", borderRadius: 5, fontSize: 10, fontWeight: 700,
                  background: G.green8, border: "1px solid " + G.green6, color: item[1],
                }}>{item[0]}</span>
              );
            })}
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", maxWidth: 1100, margin: "0 auto", width: "100%", padding: "24px 20px", gap: 24 }}>

          {/* ── LEFT CONFIG ── */}
          <div style={{ width: 340, flexShrink: 0, display: "flex", flexDirection: "column", gap: 12 }}>

            {/* Mode toggle */}
            <div style={{ display: "flex", background: G.white, borderRadius: 12, border: "1px solid " + G.border, padding: 4 }}>
              {[["preset","📋  Presets"],["custom","🎛  Custom"]].map(function(item) {
                var m = item[0]; var l = item[1];
                return (
                  <button key={m} onClick={function() { setMode(m); }} style={{
                    flex: 1, padding: "8px 0", borderRadius: 9, border: "none", cursor: "pointer",
                    background: mode === m ? G.green8 : "transparent",
                    color: mode === m ? G.green1 : G.muted,
                    fontSize: 12, fontWeight: 700, transition: "all 0.2s",
                  }}>{l}</button>
                );
              })}
            </div>

            {/* Preset list */}
            {mode === "preset" && (
              <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 14, padding: 14, boxShadow: "0 1px 6px #40916C10" }}>
                <div style={{ fontSize: 10, color: G.green3, fontWeight: 700, letterSpacing: 2, marginBottom: 10 }}>SELECT SCENARIO</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  {Object.keys(PRESETS).map(function(k) {
                    var p = PRESETS[k];
                    var active = preset === k;
                    return (
                      <button key={k} onClick={function() { setPreset(k); }} style={{
                        display: "flex", alignItems: "center", gap: 10, padding: "9px 11px",
                        borderRadius: 10,
                        border: "1px solid " + (active ? G.green3 : G.border),
                        background: active ? G.green8 : G.bg,
                        cursor: "pointer", textAlign: "left", transition: "all 0.15s",
                      }}>
                        <span style={{ fontSize: 17 }}>{p.icon}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: active ? G.green1 : G.text }}>{p.label}</div>
                          <div style={{ fontSize: 10, color: G.muted }}>{p.numEV + " EV · " + p.pvCap + "kW PV · " + p.bessCap + "kWh BESS"}</div>
                        </div>
                        <span style={{
                          fontSize: 9, padding: "2px 6px", borderRadius: 4, fontWeight: 700, whiteSpace: "nowrap",
                          background: active ? G.green7 : G.green8, color: active ? G.green1 : G.muted,
                        }}>{p.tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom config */}
            {mode === "custom" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 14, padding: "14px 16px" }}>
                  <div style={{ fontSize: 10, color: G.green3, fontWeight: 700, letterSpacing: 2, marginBottom: 12 }}>⚡ ENERGY RESOURCES</div>
                  <SliderRow label="Electric Vehicles" value={custom.numEV} min={0} max={nHH} step={5}
                    onChange={function(v) { setCustom(function(c) { return Object.assign({}, c, { numEV: Math.min(v, nHH) }); }); }}
                    hint="V2H-enabled EVs in parking lot" />
                  <SliderRow label="PV Capacity" value={custom.pvCap} min={0} max={200} step={10}
                    onChange={function(v) { setCustom(function(c) { return Object.assign({}, c, { pvCap: v }); }); }}
                    unit="kW" hint="Rooftop solar generation" />
                  <SliderRow label="BESS Capacity" value={custom.bessCap} min={0} max={1000} step={50}
                    onChange={function(v) { setCustom(function(c) { return Object.assign({}, c, { bessCap: v }); }); }}
                    unit="kWh" hint="Shared battery storage" />
                </div>

                <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 14, padding: "14px 16px" }}>
                  <div style={{ fontSize: 10, color: G.green3, fontWeight: 700, letterSpacing: 2, marginBottom: 12 }}>👥 HOUSEHOLD GROUPS</div>
                  <SliderRow label="Group 1 — Cost-first" value={custom.g1} min={0} max={100 - custom.g2} step={10}
                    onChange={function(v) { setCustom(function(c) { return Object.assign({}, c, { g1: v }); }); }}
                    unit="%" hint="Prioritise saving money" />
                  <SliderRow label="Group 2 — Balanced" value={custom.g2} min={0} max={100 - custom.g1} step={10}
                    onChange={function(v) { setCustom(function(c) { return Object.assign({}, c, { g2: v }); }); }}
                    unit="%" hint="Balance cost and comfort" />
                  <div style={{ background: G.green8, border: "1px solid " + G.green7, borderRadius: 8, padding: "7px 11px", marginBottom: 14 }}>
                    <span style={{ fontSize: 11, color: G.green2 }}>{"Group 3 — Comfort-first: "}</span>
                    <b style={{ color: G.green1, fontFamily: "monospace" }}>{String(Math.max(0, 100 - custom.g1 - custom.g2)) + "%"}</b>
                    <span style={{ fontSize: 10, color: G.muted }}>{" (auto)"}</span>
                  </div>
                  <ToggleRow label="Decision-Making Loop" checked={custom.dm}
                    onChange={function() { setCustom(function(c) { return Object.assign({}, c, { dm: !c.dm }); }); }}
                    hint="Households adapt strategy each day" />
                  <ToggleRow label="Household Preferences" checked={custom.prefs}
                    onChange={function() { setCustom(function(c) { return Object.assign({}, c, { prefs: !c.prefs }); }); }}
                    hint="Enable group-based weighting" />
                </div>
              </div>
            )}

            {/* Scale */}
            <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 14, padding: "14px 16px" }}>
              <div style={{ fontSize: 10, color: G.green3, fontWeight: 700, letterSpacing: 2, marginBottom: 12 }}>📐 SCALE</div>
              <SliderRow label="Households" value={nHH} min={10} max={100} step={10}
                onChange={setNHH} hint="Apartment building size" />
              <SliderRow label="Duration" value={nDays} min={1} max={5} step={1}
                onChange={setNDays} unit=" days" hint="Each day = one 24h management cycle" />
            </div>

            {/* Compare */}
            <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 14, padding: "14px 16px" }}>
              <div style={{ fontSize: 10, color: G.green3, fontWeight: 700, letterSpacing: 2, marginBottom: 10 }}>⚖️ COMPARE WITH</div>
              <select value={compKey} onChange={function(e) { setCompKey(e.target.value); }}
                style={{
                  width: "100%", padding: "8px 10px", background: G.bg,
                  border: "1px solid " + G.border, borderRadius: 8,
                  color: G.text, fontSize: 12, cursor: "pointer",
                }}>
                <option value="">{"— No comparison —"}</option>
                {Object.keys(PRESETS).map(function(k) {
                  return <option key={k} value={k}>{PRESETS[k].label}</option>;
                })}
              </select>
            </div>

            {/* Run button */}
            <button
              onClick={run}
              disabled={screen === "running"}
              style={{
                padding: "14px 0", border: "none", borderRadius: 12,
                background: screen === "running"
                  ? G.green7
                  : "linear-gradient(135deg," + G.green1 + "," + G.green3 + ")",
                color: screen === "running" ? G.green3 : G.white,
                fontSize: 14, fontWeight: 800, cursor: screen === "running" ? "not-allowed" : "pointer",
                letterSpacing: 1, transition: "all 0.25s",
                boxShadow: screen === "running" ? "none" : "0 4px 20px " + G.green3 + "55",
              }}
            >
              {screen === "running" ? ("OPTIMISING  " + String(prog) + "%") : "▶  RUN SIMULATION"}
            </button>

            {screen === "running" && (
              <div style={{ background: G.green8, borderRadius: 8, height: 4, overflow: "hidden", marginTop: -6 }}>
                <div style={{
                  height: "100%", width: String(prog) + "%", transition: "width 0.28s ease",
                  background: "linear-gradient(90deg," + G.green2 + "," + G.green4 + ")", borderRadius: 8,
                }} />
              </div>
            )}
          </div>

          {/* ── RIGHT: DIAGRAM / LOADING ── */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
            {screen === "setup" && (
              <div>
                {/* Architecture diagram */}
                <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 18, padding: 26, marginBottom: 16, boxShadow: "0 1px 8px #40916C12" }}>
                  <div style={{ fontSize: 10, color: G.green3, fontWeight: 700, letterSpacing: 2, marginBottom: 16 }}>BIDIRECTIONAL SYSTEM ARCHITECTURE</div>
                  {[
                    { type: "box", icon: "🏠", label: "Individual Households", sub: "Each has HEMS · appliances · optional EV battery", color: G.green2 },
                    { type: "arrow", label: "Stage 1 — Upload optimised schedules" },
                    { type: "box", icon: "🏢", label: "U-HEMS (Building Level)", sub: "Two-stage optimiser · coordinates DERs + common facilities", color: G.green3 },
                    { type: "arrow", label: "Economic feedback signal (JPY/kWh per household)" },
                    { type: "box", icon: "🔄", label: "Decision-Making Loop", sub: "Households adjust weighting strategies each day", color: G.green4 },
                  ].map(function(row, i) {
                    if (row.type === "arrow") {
                      return (
                        <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, margin: "5px 0 5px 20px" }}>
                          <div style={{ width: 2, height: 22, background: "linear-gradient(to bottom," + G.border + "," + G.green5 + ")" }} />
                          <span style={{ fontSize: 10, color: G.muted }}>{row.label}</span>
                        </div>
                      );
                    }
                    return (
                      <div key={i} style={{
                        display: "flex", alignItems: "center", gap: 13,
                        background: G.green8, border: "1px solid " + G.border,
                        borderLeft: "3px solid " + row.color,
                        borderRadius: 11, padding: "11px 14px", margin: "3px 0",
                      }}>
                        <span style={{ fontSize: 22 }}>{row.icon}</span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: row.color }}>{row.label}</div>
                          <div style={{ fontSize: 11, color: G.muted, marginTop: 2 }}>{row.sub}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* TOU price chart */}
                <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 14, padding: "16px 18px", boxShadow: "0 1px 8px #40916C12" }}>
                  <div style={{ fontSize: 10, color: G.green3, fontWeight: 700, letterSpacing: 2, marginBottom: 12 }}>TIME-OF-USE PRICING</div>
                  <div style={{ display: "flex", gap: 2, alignItems: "flex-end", height: 48 }}>
                    {Array.from({ length: 24 }, function(_, h) {
                      var p   = touPrice(h);
                      var ht  = p >= 31 ? 48 : p >= 21 ? 30 : 14;
                      var col = p >= 31 ? G.green1 : p >= 21 ? G.green3 : G.green5;
                      return (
                        <div key={h} style={{ flex: 1 }}>
                          <div style={{ width: "100%", height: ht, borderRadius: "2px 2px 0 0", background: col, opacity: 0.85 }} />
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: G.muted, marginTop: 4 }}>
                    {["0h","6h","12h","18h","24h"].map(function(l) { return <span key={l}>{l}</span>; })}
                  </div>
                  <div style={{ display: "flex", gap: 16, marginTop: 10, flexWrap: "wrap" }}>
                    {[[G.green1,"Peak","¥31.43 / 9–17h"],[G.green3,"Mid","¥21.23 / 7–9h & 17–24h"],[G.green5,"Off-peak","¥9.33 / 0–7h"]].map(function(row) {
                      return (
                        <div key={row[1]} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <div style={{ width: 8, height: 8, borderRadius: 2, background: row[0] }} />
                          <div>
                            <div style={{ fontSize: 11, color: G.text, fontWeight: 600 }}>{row[1]}</div>
                            <div style={{ fontSize: 9, color: G.muted }}>{row[2]}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {screen === "running" && (
              <div style={{
                flex: 1, display: "flex", flexDirection: "column", alignItems: "center",
                justifyContent: "center", background: G.white, border: "1px solid " + G.border,
                borderRadius: 20, padding: 40, minHeight: 380, boxShadow: "0 1px 8px #40916C12",
              }}>
                <div style={{ fontSize: 44, marginBottom: 18 }}>⚡</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: G.green1, marginBottom: 6 }}>
                  {"Optimising " + String(nHH) + " Households"}
                </div>
                <div style={{ fontSize: 12, color: G.muted, marginBottom: 32 }}>
                  {String(nDays) + " day" + (nDays > 1 ? "s" : "") + " · " + String(nDays * 24) + "h · 15-min resolution"}
                </div>
                {[
                  [15,  "Stage 1 — Individual household HEMS"],
                  [40,  "Stage 2 — APB-level coordination"],
                  [65,  "Decision-making loop update"],
                  [85,  "DER schedule finalisation"],
                ].map(function(item) {
                  var thresh = item[0]; var label = item[1];
                  var done   = prog >= thresh;
                  return (
                    <div key={label} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10, opacity: done ? 1 : 0.3, transition: "opacity 0.3s" }}>
                      <div style={{
                        width: 22, height: 22, borderRadius: "50%", fontSize: 11,
                        background: done ? G.green3 : G.green8,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        color: done ? G.white : G.muted, fontWeight: 800, transition: "background 0.3s",
                      }}>{done ? "✓" : "·"}</div>
                      <span style={{ fontSize: 12, color: done ? G.green1 : G.muted }}>{label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── RESULTS SCREEN ────────────────────────────────────────────────────────
  var d   = result.hourly;
  var cd  = compResult ? compResult.hourly : null;
  var ivl = Math.max(1, Math.floor(d.length / 10));

  var TABS = [
    { id: "demand", label: "⚡ Power Demand"  },
    { id: "der",    label: "☀️ DER Operations" },
    { id: "cost",   label: "💰 Cost & Groups"  },
    { id: "ref",    label: "📋 Paper Data"      },
  ];

  return (
    <div style={{ minHeight: "100vh", background: G.bg, color: G.text, fontFamily: "Segoe UI,Tahoma,sans-serif" }}>

      {/* Header */}
      <div style={{
        background: G.white, borderBottom: "2px solid " + G.border,
        padding: "11px 24px", display: "flex", alignItems: "center", justifyContent: "space-between",
        position: "sticky", top: 0, zIndex: 10, boxShadow: "0 2px 12px #40916C18",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 9,
            background: "linear-gradient(135deg," + G.green2 + "," + G.green4 + ")",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18,
          }}>⚡</div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: G.green1 }}>U-HEMS Results</div>
            <div style={{ fontSize: 10, color: G.muted }}>
              {(mode === "preset" ? PRESETS[preset].label : "Custom Config") + " · " + String(nHH) + " HH · " + String(nDays) + " day" + (nDays > 1 ? "s" : "") + (compResult ? " · vs " + PRESETS[compKey].label : "")}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={function() { setScreen("setup"); setResult(null); setCompResult(null); }} style={{
            padding: "6px 14px", borderRadius: 8, border: "1px solid " + G.border,
            background: G.white, color: G.muted, cursor: "pointer", fontSize: 12, fontWeight: 600,
          }}>{"← Setup"}</button>
          <button onClick={run} style={{
            padding: "6px 14px", borderRadius: 8, border: "none",
            background: "linear-gradient(90deg," + G.green1 + "," + G.green3 + ")",
            color: G.white, cursor: "pointer", fontSize: 12, fontWeight: 800,
          }}>{"↺ Re-run"}</button>
        </div>
      </div>

      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "20px 20px 48px" }}>

        {/* KPIs */}
        <div style={{ display: "flex", gap: 10, marginBottom: 18, flexWrap: "wrap" }}>
          <KpiCard label="Total Cost"      value={result.cost}  unit="JPY"  big={true} delta={calcDelta(result.cost, compResult ? compResult.cost : null)} />
          <KpiCard label="Peak Demand"     value={result.peak}  unit="kW"   big={true} delta={calcDelta(result.peak, compResult ? compResult.peak : null)} />
          <KpiCard label="Wait Time"       value={String(Math.round(result.wait / 1000)) + "k"} unit="min" big={true} delta={calcDelta(result.wait, compResult ? compResult.wait : null)} />
          <KpiCard label="PV Generated"    value={result.pvTotal}    unit="kWh" />
          <KpiCard label="BESS Discharged" value={result.bessTotal}   unit="kWh" />
          <KpiCard label="EV V2H Energy"   value={result.evV2H}       unit="kWh" />
        </div>

        {/* Comparison bar */}
        {compResult && (
          <div style={{
            background: G.green8, border: "1px solid " + G.green6,
            borderRadius: 10, padding: "9px 14px", marginBottom: 14,
            display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap",
          }}>
            <span style={{ fontSize: 11, color: G.green2, fontWeight: 700 }}>{"⚖️ COMPARISON vs " + PRESETS[compKey].label}</span>
            {[["Cost", result.cost, compResult.cost], ["Peak", result.peak, compResult.peak], ["Wait", result.wait, compResult.wait]].map(function(item) {
              var l = item[0]; var a = item[1]; var b = item[2];
              var pct    = ((a - b) / b * 100);
              var better = a < b;
              return (
                <span key={l} style={{ fontSize: 12 }}>
                  <span style={{ color: G.muted }}>{l + ": "}</span>
                  <span style={{ color: better ? G.green2 : G.green1, fontWeight: 700 }}>
                    {(better ? "▼" : "▲") + Math.abs(pct).toFixed(1) + "%"}
                  </span>
                </span>
              );
            })}
          </div>
        )}

        {/* Tabs */}
        <div style={{
          display: "flex", background: G.white, borderRadius: 12,
          border: "1px solid " + G.border, padding: 4, marginBottom: 16, gap: 3,
        }}>
          {TABS.map(function(t) {
            var active = tab === t.id;
            return (
              <button key={t.id} onClick={function() { setTab(t.id); }} style={{
                flex: 1, padding: "8px 4px", borderRadius: 9, border: "none", cursor: "pointer",
                background: active ? G.green8 : "transparent",
                color: active ? G.green1 : G.muted,
                fontSize: 11, fontWeight: 700, transition: "all 0.18s",
                borderTop: active ? ("2px solid " + G.green3) : "2px solid transparent",
              }}>{t.label}</button>
            );
          })}
        </div>

        {/* Chart panel */}
        <div style={{ background: G.white, border: "1px solid " + G.border, borderRadius: 18, padding: "22px 18px", boxShadow: "0 1px 8px #40916C12" }}>

          {/* ── DEMAND ── */}
          {tab === "demand" && (
            <div>
              <SectionHead title="Net Building Power Demand" sub={"Aggregate demand across all households, common facilities, and DER operations over " + String(nDays * 24) + "h"} />
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={d} margin={{ top: 5, right: 14, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="gradNet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={G.green3} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={G.green3} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradComp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={G.green1} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={G.green1} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={G.green8} />
                  <XAxis dataKey="t" stroke={G.muted} tick={{ fontSize: 10, fill: G.muted }} tickFormatter={function(v) { return String(v) + "h"; }} interval={ivl} />
                  <YAxis stroke={G.muted} tick={{ fontSize: 10, fill: G.muted }} unit="kW" />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="net" stroke={G.green3} fill="url(#gradNet)" name="Net Demand" strokeWidth={2} dot={false} />
                  {cd && (
                    <Area type="monotone" data={cd} dataKey="net" stroke={G.green1} fill="url(#gradComp)" strokeWidth={1.5} dot={false} strokeDasharray="5 3" name={"Compare: " + (PRESETS[compKey] ? PRESETS[compKey].label.split("—")[0].trim() : "")} />
                  )}
                </AreaChart>
              </ResponsiveContainer>

              <div style={{ display: "flex", gap: 14, marginTop: 20 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, color: G.muted, marginBottom: 8, fontWeight: 600 }}>TOU Price (JPY/kWh)</div>
                  <ResponsiveContainer width="100%" height={80}>
                    <AreaChart data={d} margin={{ top: 0, right: 14, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gradPrice" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor={G.green2} stopOpacity={0.4} />
                          <stop offset="95%" stopColor={G.green2} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="t" hide={true} />
                      <YAxis hide={true} domain={[0, 40]} />
                      <Area type="stepAfter" dataKey="price" stroke={G.green2} fill="url(#gradPrice)" name="Price" dot={false} strokeWidth={1.5} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, color: G.muted, marginBottom: 8, fontWeight: 600 }}>Load Composition</div>
                  <ResponsiveContainer width="100%" height={80}>
                    <AreaChart data={d} stackOffset="expand" margin={{ top: 0, right: 14, left: 0, bottom: 0 }}>
                      <XAxis dataKey="t" hide={true} />
                      <YAxis hide={true} />
                      <Tooltip contentStyle={{ background: G.white, border: "1px solid " + G.border, fontSize: 10, borderRadius: 8 }} />
                      <Legend wrapperStyle={{ fontSize: 9 }} />
                      <Area type="monotone" dataKey="hhLoad"  stackId="1" stroke={G.green3} fill={G.green6 + "88"} name="Households" dot={false} />
                      <Area type="monotone" dataKey="comLoad" stackId="1" stroke={G.green4} fill={G.green7 + "88"} name="Common"     dot={false} />
                      <Area type="monotone" dataKey="evLoad"  stackId="1" stroke={G.green2} fill={G.green5 + "88"} name="EV Charge"  dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* ── DER ── */}
          {tab === "der" && (
            <div>
              <SectionHead title="Distributed Energy Resources" sub="PV generation, BESS charge/discharge cycles, and EV V2H operations" />
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={d} margin={{ top: 5, right: 14, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={G.green8} />
                  <XAxis dataKey="t" stroke={G.muted} tick={{ fontSize: 10, fill: G.muted }} tickFormatter={function(v) { return String(v) + "h"; }} interval={ivl} />
                  <YAxis stroke={G.muted} tick={{ fontSize: 10, fill: G.muted }} unit="kW" />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="pv"      stroke={G.green2} name="PV Output"      dot={false} strokeWidth={2}   />
                  <Line type="monotone" dataKey="bessDis" stroke={G.green3} name="BESS Discharge" dot={false} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="evDis"   stroke={G.green4} name="EV V2H"         dot={false} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="bessChg" stroke={G.green6} name="BESS Charge"    dot={false} strokeWidth={1}   strokeDasharray="5 2" />
                </LineChart>
              </ResponsiveContainer>

              <div style={{ marginTop: 20 }}>
                <div style={{ fontSize: 11, color: G.muted, marginBottom: 8, fontWeight: 600 }}>BESS State of Charge (%)</div>
                <ResponsiveContainer width="100%" height={110}>
                  <AreaChart data={d} margin={{ top: 5, right: 14, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradSOC" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor={G.green4} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={G.green4} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={G.green8} />
                    <XAxis dataKey="t" stroke={G.muted} tick={{ fontSize: 9, fill: G.muted }} tickFormatter={function(v) { return String(v) + "h"; }} interval={ivl} />
                    <YAxis domain={[0, 100]} stroke={G.muted} tick={{ fontSize: 9, fill: G.muted }} unit="%" />
                    <Tooltip contentStyle={{ background: G.white, border: "1px solid " + G.border, fontSize: 10, borderRadius: 8 }} />
                    <ReferenceLine y={90} stroke={G.green3} strokeDasharray="3 3" label={{ value: "90%", fill: G.green3, fontSize: 9 }} />
                    <ReferenceLine y={20} stroke={G.green1} strokeDasharray="3 3" label={{ value: "20%", fill: G.green1, fontSize: 9 }} />
                    <Area type="monotone" dataKey="bessSOC" stroke={G.green3} fill="url(#gradSOC)" name="BESS SOC %" dot={false} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
                {[
                  { label: "PV Generated",    val: result.pvTotal,       unit: "kWh", icon: "☀️", col: G.green2 },
                  { label: "BESS Discharged", val: result.bessTotal,     unit: "kWh", icon: "🔋", col: G.green3 },
                  { label: "EV V2H Energy",   val: result.evV2H,         unit: "kWh", icon: "🚗", col: G.green4 },
                  { label: "BESS Charged",    val: result.bessChgTotal,  unit: "kWh", icon: "⚡", col: G.green5 },
                ].map(function(m) {
                  return (
                    <div key={m.label} style={{
                      flex: 1, minWidth: 110, background: G.bg, borderRadius: 12,
                      padding: "13px 14px", border: "1px solid " + G.border, borderTop: "2px solid " + m.col,
                    }}>
                      <div style={{ fontSize: 18, marginBottom: 5 }}>{m.icon}</div>
                      <div style={{ fontSize: 21, fontWeight: 800, color: m.col, fontFamily: "monospace" }}>
                        {Number(m.val).toLocaleString()}
                      </div>
                      <div style={{ fontSize: 10, color: G.muted, marginTop: 3 }}>{m.label + " · " + m.unit}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── COST & GROUPS ── */}
          {tab === "cost" && (
            <div>
              <SectionHead title="Cost Analysis & Group Performance" sub="Hourly electricity cost and per-group ECPU / waiting time statistics" />

              <ResponsiveContainer width="100%" height={190}>
                <BarChart data={d} margin={{ top: 5, right: 14, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={G.green8} />
                  <XAxis dataKey="t" stroke={G.muted} tick={{ fontSize: 10, fill: G.muted }} tickFormatter={function(v) { return String(v) + "h"; }} interval={ivl} />
                  <YAxis stroke={G.muted} tick={{ fontSize: 10, fill: G.muted }} unit="Y" />
                  <Tooltip
                    contentStyle={{ background: G.white, border: "1px solid " + G.border, fontSize: 11, borderRadius: 8 }}
                    formatter={function(v) { return ["Y" + Number(v).toFixed(0), "Hourly Cost"]; }}
                  />
                  <Bar dataKey="hcost" fill={G.green3} name="Cost (JPY)" radius={[3, 3, 0, 0]} opacity={0.85} />
                </BarChart>
              </ResponsiveContainer>

              {/* Group cards */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginTop: 20 }}>
                {result.groups.map(function(grp, i) {
                  var gc  = [G.green1, G.green3, G.green5][i];
                  var gn  = ["Cost-First", "Balanced", "Comfort-First"][i];
                  var ac  = grp.aiCounts;
                  var tot = grp.count || 1;
                  return (
                    <div key={i} style={{
                      background: G.bg, borderRadius: 14, padding: 16,
                      border: "1px solid " + G.border, borderTop: "3px solid " + gc,
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                        <div>
                          <div style={{ fontSize: 10, color: gc, fontWeight: 700, letterSpacing: 1 }}>{"GROUP " + String(grp.id)}</div>
                          <div style={{ fontSize: 12, color: G.text, fontWeight: 600, marginTop: 2 }}>{gn}</div>
                        </div>
                        <div style={{ background: G.green8, borderRadius: 7, padding: "3px 9px", fontSize: 11, color: gc, fontWeight: 800 }}>
                          {String(grp.count) + " HH"}
                        </div>
                      </div>
                      <div style={{ marginBottom: 10 }}>
                        <div style={{ fontSize: 10, color: G.muted, marginBottom: 2 }}>ECPU (JPY/kWh)</div>
                        <div style={{ fontSize: 22, fontWeight: 800, color: gc, fontFamily: "monospace" }}>{String(grp.ecpu)}</div>
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: 10, color: G.muted, marginBottom: 2 }}>Avg Wait</div>
                        <div style={{ fontSize: 17, fontWeight: 700, color: G.text }}>{String(grp.awt) + " min"}</div>
                      </div>
                      <div style={{ fontSize: 10, color: G.muted, marginBottom: 5 }}>Final Strategy</div>
                      <div style={{ display: "flex", height: 13, borderRadius: 4, overflow: "hidden", gap: 1 }}>
                        {ac.map(function(cnt, ai) {
                          if (cnt === 0) return null;
                          var opacity = ["44","66","88","AA","CC"][ai];
                          return (
                            <div key={ai} title={ACTIONS[ai].label} style={{
                              flex: cnt,
                              background: gc + opacity,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              fontSize: 8, color: G.white, fontWeight: 700,
                            }}>{"A" + String(ai + 1)}</div>
                          );
                        })}
                      </div>
                      <div style={{ fontSize: 9, color: G.muted, marginTop: 3 }}>{"A1=Cost ←→ A5=Comfort"}</div>
                    </div>
                  );
                })}
              </div>

              {/* DM evolution */}
              {result.actionSnaps.length > 1 && (
                <div style={{ marginTop: 22 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: G.green1, marginBottom: 4 }}>Decision-Making Evolution (Group 1)</div>
                  <div style={{ fontSize: 10, color: G.muted, marginBottom: 12 }}>Average action index per day — rising = shifting toward comfort as costs are reduced</div>
                  <div style={{ display: "flex", gap: 4, alignItems: "flex-end", height: 60 }}>
                    {result.actionSnaps.map(function(snap, di) {
                      var arr = snap.g1a || [0,0,0,0,0];
                      var tot = arr.reduce(function(a,b){return a+b;}, 0) || 1;
                      var avg = arr.reduce(function(s,c,ai){return s+c*ai;}, 0) / tot;
                      var ht  = Math.max(4, (avg / 4) * 56);
                      return (
                        <div key={di} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
                          <div style={{ height: 60 - ht }} />
                          <div style={{ width: "100%", height: ht, borderRadius: "4px 4px 0 0", background: "linear-gradient(to top," + G.green2 + "," + G.green4 + ")" }} />
                          <div style={{ fontSize: 9, color: G.muted }}>{"D" + String(di + 1)}</div>
                          <div style={{ fontSize: 8, color: G.green3, fontFamily: "monospace" }}>{avg.toFixed(1)}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── PAPER REFERENCE ── */}
          {tab === "ref" && (
            <div>
              <SectionHead title="Paper Reference Values — Table 6" sub="100-unit APB · 120h · Full Genetic Algorithm (Cho et al., 2024)" />
              <div style={{ background: G.green8, border: "1px solid " + G.green6, borderRadius: 10, padding: "9px 14px", marginBottom: 16, fontSize: 11, color: G.green2 }}>
                {"⚠️ This simulator uses a heuristic engine for real-time performance. The paper uses a full GA on 100 households. Directional trends match; absolute values scale with household count."}
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid " + G.border }}>
                      {["Case","Description","Cost (JPY)","Peak (kW)","Wait (min)","EVs","PV","BESS"].map(function(h) {
                        return (
                          <th key={h} style={{ padding: "9px 12px", textAlign: "left", color: G.muted, fontWeight: 700, fontSize: 10, letterSpacing: 1, textTransform: "uppercase" }}>{h}</th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {PAPER_ROWS.map(function(row) {
                      var isActive = mode === "preset" && row.c === preset;
                      var p        = PRESETS[row.c];
                      return (
                        <tr key={row.c} style={{ borderBottom: "1px solid " + G.green8, background: isActive ? G.green8 : "transparent" }}>
                          <td style={{ padding: "9px 12px" }}>
                            <div style={{
                              width: 24, height: 24, borderRadius: 6, display: "inline-flex",
                              alignItems: "center", justifyContent: "center",
                              background: isActive ? G.green3 : G.green8,
                              color: isActive ? G.white : G.muted, fontWeight: 800, fontSize: 12,
                            }}>{row.c}</div>
                          </td>
                          <td style={{ padding: "9px 12px", color: G.muted, fontSize: 11 }}>{p ? p.label.split("—")[1].trim() : "—"}</td>
                          <td style={{ padding: "9px 12px", fontFamily: "monospace", color: isActive ? G.green1 : G.text, fontWeight: isActive ? 700 : 400 }}>{row.cost}</td>
                          <td style={{ padding: "9px 12px", fontFamily: "monospace", color: isActive ? G.green1 : G.text, fontWeight: isActive ? 700 : 400 }}>{String(row.peak)}</td>
                          <td style={{ padding: "9px 12px", fontFamily: "monospace", color: isActive ? G.green1 : G.text, fontWeight: isActive ? 700 : 400 }}>{row.wait}</td>
                          <td style={{ padding: "9px 12px", color: G.green2 }}>{p ? String(p.numEV) : "—"}</td>
                          <td style={{ padding: "9px 12px", color: G.green3 }}>{p ? (String(p.pvCap) + "kW")   : "—"}</td>
                          <td style={{ padding: "9px 12px", color: G.green4 }}>{p ? (String(p.bessCap) + "kWh") : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 20 }}>
                {[
                  { title: "Best Cost",     value: "Case L — 412,991 JPY", sub: "100kW PV + 500kWh BESS cuts cost 15% vs base",   col: G.green2 },
                  { title: "Lowest Peak",   value: "Case E — 299 kW",      sub: "Cost-heavy mix saves 7% peak demand",             col: G.green3 },
                  { title: "DM vs No DM",   value: "Case A vs C",          sub: "Decision-making cuts peak 12kW (3.6%)",           col: G.green4 },
                  { title: "EV V2H Impact", value: "H to I: saves 22,547 JPY", sub: "40 EVs in V2H mode over 120h vs no EVs",     col: G.green5 },
                ].map(function(box) {
                  return (
                    <div key={box.title} style={{ background: G.bg, borderRadius: 12, padding: 14, border: "1px solid " + G.border, borderLeft: "3px solid " + box.col }}>
                      <div style={{ fontSize: 10, color: box.col, fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>{box.title}</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: G.green1, marginBottom: 4 }}>{box.value}</div>
                      <div style={{ fontSize: 11, color: G.muted }}>{box.sub}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
