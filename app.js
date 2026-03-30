/* ═══════════════════════════════════════════════════════
   GALACTIC LIGHT CONTROL — PRO  |  app.js
   Modular vanilla JS — no frameworks
═══════════════════════════════════════════════════════ */

'use strict';

// ─────────────────────────────────────────────────────
//  ★  CONFIGURATION — edit these values to match your setup
// ─────────────────────────────────────────────────────
const CONFIG = {
  // IP address printed by ESP32 in Arduino Serial Monitor
  ESP32_IP: '192.168.1.5',

  // Supabase project credentials (Settings → API)
  SUPABASE_URL: 'https://soqykzldzbrgroubdcnu.supabase.co',
  SUPABASE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvcXlremxkemJyZ3JvdWJkY251Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ4NzQ4MTQsImV4cCI6MjA5MDQ1MDgxNH0.c5xvruvCAnLQxe_dGj7MklyZ8m9oS59GuY55ENGqYFk',
};

// ─────────────────────────────────────────────────────
//  1. STATE
// ─────────────────────────────────────────────────────
const state = {
  espIp: CONFIG.ESP32_IP,
  espConnected: false,
  supabaseUrl: CONFIG.SUPABASE_URL,
  supabaseKey: CONFIG.SUPABASE_KEY,
  dbConnected: false,

  ledState: false,   // true = ON
  blinkActive: false,

  logs: [],  // local log entries
};

// ─────────────────────────────────────────────────────
//  2. DOM REFERENCES
// ─────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const els = {
  statusBadge: $('statusBadge'),
  statusDot: $('statusDot'),
  statusLabel: $('statusLabel'),

  powerBtn: $('powerBtn'),
  powerLabel: $('powerLabel'),
  stateBadge: $('stateBadge'),

  blinkInterval: $('blinkInterval'),
  delayValue: $('delayValue'),
  btnBlink: $('btnBlink'),
  btnStop: $('btnStop'),
  btnDelay: $('btnDelay'),

  logBody: $('logBody'),
  btnClear: $('btnClear'),

  toast: $('toast'),
};

// ─────────────────────────────────────────────────────
//  3. TOAST
// ─────────────────────────────────────────────────────
let toastTimer = null;

function showToast(msg, type = '') {
  const t = els.toast;
  t.textContent = msg;
  t.className = 'toast show' + (type ? ' ' + type : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 2800);
}

// ─────────────────────────────────────────────────────
//  4. ESP32 API CALLS
// ─────────────────────────────────────────────────────

function espUrl(path) {
  return `http://${state.espIp}${path}`;
}

async function espFetch(path) {
  if (!state.espIp) throw new Error('ESP32 not connected');
  const res = await fetch(espUrl(path), { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function autoConnectEsp() {
  setStatusLabel('CONNECTING…');
  try {
    const data = await espFetch('/status');
    state.espConnected = true;
    state.ledState = data.state === 'ON';
    state.blinkActive = data.blink === true;
    updateLedUI();
    setConnectionStatus(true);
    showToast(`ESP32 connected — ${state.espIp}`, 'success');
  } catch (e) {
    state.espConnected = false;
    setConnectionStatus(false);
    showToast('Cannot reach ESP32 — check IP in app.js', 'error');
  }
}

// Generic ESP action helper
async function espAction(path, action, extra = {}) {
  try {
    const data = await espFetch(path);
    state.ledState = data.state === 'ON';
    updateLedUI();
    addLog(action, data.interval ?? null, data.delay ?? null);
  } catch (e) {
    showToast('ESP32 unreachable', 'error');
    setConnectionStatus(false);
    state.espConnected = false;
    // Still log locally so user sees the attempted action
    addLog(action + ' [OFFLINE]', null, null);
  }
}

// ─────────────────────────────────────────────────────
//  5. LED ACTIONS
// ─────────────────────────────────────────────────────

async function toggleLed() {
  if (!state.espConnected) {
    showToast('Connect ESP32 first', 'error'); return;
  }
  const action = state.ledState ? 'OFF' : 'ON';
  state.blinkActive = false;
  await espAction(state.ledState ? '/off' : '/on', action);
}

async function startBlink() {
  if (!state.espConnected) {
    showToast('Connect ESP32 first', 'error'); return;
  }
  const interval = parseInt(els.blinkInterval.value) || 500;
  state.blinkActive = true;
  await espAction(`/blink?interval=${interval}`, 'BLINK');
  updateLedUI();
}

async function stopBlink() {
  if (!state.espConnected) {
    showToast('Connect ESP32 first', 'error'); return;
  }
  state.blinkActive = false;
  await espAction('/stop', 'STOP');
  updateLedUI();
}

async function setDelay() {
  if (!state.espConnected) {
    showToast('Connect ESP32 first', 'error'); return;
  }
  const delay = parseInt(els.delayValue.value) ?? 0;
  await espAction(`/set-delay?value=${delay}`, 'DELAY');
  showToast(`Delay set to ${delay}ms`, 'success');
}

// ─────────────────────────────────────────────────────
//  6. UI STATE SYNC
// ─────────────────────────────────────────────────────

function setConnectionStatus(connected) {
  state.espConnected = connected;
  if (connected) {
    els.statusBadge.className = 'status-badge connected';
    els.statusLabel.textContent = 'ONLINE';
  } else {
    els.statusBadge.className = 'status-badge';
    els.statusLabel.textContent = 'OFFLINE';
  }
}

function setStatusLabel(text) {
  els.statusLabel.textContent = text;
}

function updateLedUI() {
  const on = state.ledState;
  const blink = state.blinkActive;

  // Power button
  els.powerBtn.classList.toggle('on', on || blink);
  els.powerBtn.classList.toggle('blinking', blink);

  // Labels
  if (blink) {
    els.powerLabel.textContent = 'BLINKING';
    els.stateBadge.className = 'state-badge blink';
    els.stateBadge.textContent = 'BLINK';
  } else if (on) {
    els.powerLabel.textContent = 'TAP TO POWER OFF';
    els.stateBadge.className = 'state-badge on';
    els.stateBadge.textContent = 'ON';
  } else {
    els.powerLabel.textContent = 'TAP TO POWER ON';
    els.stateBadge.className = 'state-badge';
    els.stateBadge.textContent = 'OFF';
  }

  // Blink button highlight
  els.btnBlink.classList.toggle('active', blink);
}

// ─────────────────────────────────────────────────────
//  7. SUPABASE
// ─────────────────────────────────────────────────────

async function autoConnectDB() {
  if (!state.supabaseUrl || !state.supabaseKey ||
    state.supabaseUrl.includes('YOUR_PROJECT') ||
    state.supabaseKey.includes('YOUR_ANON')) {
    console.warn('[Supabase] Credentials not configured in CONFIG block.');
    return;
  }
  try {
    const res = await fetch(`${state.supabaseUrl}/rest/v1/light_logs?select=id&limit=1`, {
      headers: {
        'apikey': state.supabaseKey,
        'Authorization': `Bearer ${state.supabaseKey}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Status ${res.status}`);
    state.dbConnected = true;
    showToast('Supabase cloud logging active', 'success');
  } catch (e) {
    state.dbConnected = false;
    console.warn('[Supabase] Auto-connect failed:', e.message);
  }
}

async function insertLog(entry) {
  if (!state.dbConnected) return;
  try {
    await fetch(`${state.supabaseUrl}/rest/v1/light_logs`, {
      method: 'POST',
      headers: {
        'apikey': state.supabaseKey,
        'Authorization': `Bearer ${state.supabaseKey}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({
        action: entry.action,
        state: entry.ledState,
        interval: entry.interval,
        delay: entry.delay,
      }),
    });
  } catch (e) {
    console.warn('[Supabase] Insert failed:', e.message);
  }
}

// ─────────────────────────────────────────────────────
//  8. LOG MANAGEMENT
// ─────────────────────────────────────────────────────

function addLog(action, interval = null, delay = null) {
  const entry = {
    timestamp: new Date(),
    action,
    ledState: state.ledState ? 'ON' : 'OFF',
    interval,
    delay,
  };

  state.logs.unshift(entry);              // latest first
  if (state.logs.length > 100) state.logs.pop(); // cap at 100

  renderLog();
  updateChart();
  insertLog(entry);                       // fire & forget
}

function renderLog() {
  const body = els.logBody;
  const logs = state.logs;

  if (!logs.length) {
    body.innerHTML = '<tr class="empty-row"><td colspan="4">— No activity recorded yet —</td></tr>';
    return;
  }

  // Only re-render the top row for performance (when appending)
  // Full re-render is fine for ≤100 rows
  body.innerHTML = logs.map((entry, i) => {
    const ts = formatTime(entry.timestamp);
    const cls = actionClass(entry.action);
    const isNew = i === 0 ? ' log-new' : '';
    return `
      <tr class="${isNew}">
        <td>${ts}</td>
        <td><span class="action-badge ${cls}">${entry.action}</span></td>
        <td>${entry.interval != null ? entry.interval + ' ms' : '—'}</td>
        <td>${entry.delay != null ? entry.delay + ' ms' : '—'}</td>
      </tr>`;
  }).join('');
}

function clearLogs() {
  state.logs = [];
  renderLog();
  updateChart();
}

function formatTime(date) {
  return date.toLocaleTimeString('en-US', { hour12: false }) + '.' +
    String(date.getMilliseconds()).padStart(3, '0');
}

function actionClass(action) {
  const a = action.toUpperCase();
  if (a.startsWith('ON')) return 'action-on';
  if (a.startsWith('OFF')) return 'action-off';
  if (a.startsWith('BLINK')) return 'action-blink';
  if (a.startsWith('STOP')) return 'action-stop';
  if (a.startsWith('TOGGLE')) return 'action-toggle';
  return 'action-off';
}

// ─────────────────────────────────────────────────────
//  9. CHART (Chart.js)
// ─────────────────────────────────────────────────────

let activityChart = null;

function initChart() {
  const ctx = document.getElementById('activityChart').getContext('2d');

  // Iron Man palette constants
  const arc     = '#00d4ff';
  const gold    = '#c8912a';
  const textDim = '#7a5a5a';
  const bgDark  = '#0a0204';
  const gridLine = 'rgba(200,145,42,0.08)';

  activityChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [{
        label: 'Commands',
        data: [],
        backgroundColor: 'rgba(200,145,42,0.18)',
        borderColor: gold,
        borderWidth: 1.5,
        borderRadius: 4,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(8,2,4,0.97)',
          borderColor: 'rgba(200,145,42,0.3)',
          borderWidth: 1,
          titleColor: gold,
          bodyColor: textDim,
          padding: 10,
          cornerRadius: 4,
          titleFont: { family: 'Orbitron', size: 10 },
          bodyFont: { family: 'Share Tech Mono', size: 11 },
          callbacks: {
            title: items => items[0].label,
            label: item => ` Event: ${item.raw}`,
          }
        },
      },
      scales: {
        x: {
          ticks: {
            color: textDim,
            font: { family: 'Share Tech Mono', size: 9 },
            maxRotation: 35,
          },
          grid: { color: gridLine },
        },
        y: {
          beginAtZero: true,
          ticks: {
            color: textDim,
            font: { family: 'Share Tech Mono', size: 10 },
            stepSize: 1,
            precision: 0,
          },
          grid: { color: gridLine },
        }
      }
    }
  });
}

function updateChart() {
  if (!activityChart) return;

  const MAX = 15;
  const slice = state.logs.slice(0, MAX).reverse(); // oldest first for left-to-right

  // Aggregate actions into label counts
  const counts = {};
  slice.forEach(e => {
    const key = e.action.replace(' [OFFLINE]', '');
    counts[key] = (counts[key] || 0) + 1;
  });

  // Build time-series labels from the slice
  const labels = slice.map(e =>
    e.timestamp.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  // One bar per entry (frequency can be read from height)
  const data = slice.map(() => 1);

  // Iron Man color map
  const colorMap = {
    'ON':     'rgba(0,212,255,0.55)',
    'OFF':    'rgba(80,50,50,0.35)',
    'BLINK':  'rgba(200,145,42,0.5)',
    'STOP':   'rgba(232,25,44,0.45)',
    'TOGGLE': 'rgba(125,255,176,0.4)',
    'DELAY':  'rgba(200,145,42,0.3)',
  };

  const bgColors = slice.map(e => {
    const key = e.action.replace(' [OFFLINE]', '');
    return colorMap[key] || 'rgba(90,122,153,0.3)';
  });
  const borderColors = slice.map(e => {
    const key = e.action.replace(' [OFFLINE]', '');
    const c = colorMap[key];
    return c ? c.replace(/[\d.]+\)$/, '1)') : 'rgba(90,122,153,0.7)';
  });

  activityChart.data.labels = labels;
  activityChart.data.datasets[0].data = data;
  activityChart.data.datasets[0].backgroundColor = bgColors;
  activityChart.data.datasets[0].borderColor = borderColors;
  activityChart.update('active');
}

// ─────────────────────────────────────────────────────
//  10. EVENT LISTENERS
// ─────────────────────────────────────────────────────

function bindEvents() {
  els.powerBtn.addEventListener('click', toggleLed);
  els.btnBlink.addEventListener('click', startBlink);
  els.btnStop.addEventListener('click', stopBlink);
  els.btnDelay.addEventListener('click', setDelay);
  els.btnClear.addEventListener('click', clearLogs);
}

// ─────────────────────────────────────────────────────
//  11. INIT
// ─────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initChart();
  bindEvents();
  renderLog();

  // Auto-connect to ESP32 and Supabase using embedded credentials
  autoConnectEsp();
  autoConnectDB();

  // Periodic status sync every 8s when connected
  setInterval(async () => {
    if (!state.espConnected) return;
    try {
      const data = await espFetch('/status');
      const prevLed = state.ledState;
      const prevBlink = state.blinkActive;
      state.ledState = data.state === 'ON';
      state.blinkActive = data.blink === true;
      // Only refresh UI if something changed (avoid flicker)
      if (prevLed !== state.ledState || prevBlink !== state.blinkActive) {
        updateLedUI();
      }
    } catch {
      // silently swallow — handled on next user action
    }
  }, 8000);
});
