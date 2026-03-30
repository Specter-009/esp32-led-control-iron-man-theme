/* ═══════════════════════════════════════════════════════
   GALACTIC LIGHT CONTROL — PRO  |  app.js
   Modular vanilla JS — no frameworks
═══════════════════════════════════════════════════════ */

'use strict';

// ─────────────────────────────────────────────────────
//  1. STATE
// ─────────────────────────────────────────────────────
const state = {
  espIp:       '',
  espConnected: false,
  supabaseUrl: '',
  supabaseKey: '',
  dbConnected: false,

  ledState:    false,   // true = ON
  blinkActive: false,

  logs: [],  // local log entries
};

// ─────────────────────────────────────────────────────
//  2. DOM REFERENCES
// ─────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const els = {
  espIp:       $('espIp'),
  btnConnectEsp: $('btnConnectEsp'),
  espHint:     $('espHint'),

  supabaseUrl: $('supabaseUrl'),
  supabaseKey: $('supabaseKey'),
  btnConnectDB: $('btnConnectDB'),
  dbHint:      $('dbHint'),

  statusBadge: $('statusBadge'),
  statusDot:   $('statusDot'),
  statusLabel: $('statusLabel'),

  powerBtn:    $('powerBtn'),
  powerLabel:  $('powerLabel'),
  stateBadge:  $('stateBadge'),

  blinkInterval: $('blinkInterval'),
  delayValue:  $('delayValue'),
  btnBlink:    $('btnBlink'),
  btnStop:     $('btnStop'),
  btnDelay:    $('btnDelay'),

  logBody:     $('logBody'),
  btnClear:    $('btnClear'),

  toast:       $('toast'),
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

async function connectEsp() {
  const ip = els.espIp.value.trim();
  if (!ip) { showToast('Enter an IP address', 'error'); return; }

  els.btnConnectEsp.textContent = 'CONNECTING…';
  els.btnConnectEsp.disabled = true;

  try {
    state.espIp = ip;
    const data = await espFetch('/status');
    state.espConnected = true;
    state.ledState = data.state === 'ON';
    state.blinkActive = data.blink === true;

    // Sync UI
    updateLedUI();
    setConnectionStatus(true);
    els.espHint.textContent = `Connected — IP: ${ip}`;
    els.btnConnectEsp.textContent = 'RECONNECT';
    showToast('ESP32 connected', 'success');
  } catch (e) {
    state.espIp = '';
    state.espConnected = false;
    setConnectionStatus(false);
    els.espHint.textContent = 'Connection failed — check IP & Wi-Fi';
    els.btnConnectEsp.textContent = 'CONNECT';
    showToast('Cannot reach ESP32', 'error');
  } finally {
    els.btnConnectEsp.disabled = false;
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

async function connectDB() {
  const url = els.supabaseUrl.value.trim();
  const key = els.supabaseKey.value.trim();

  if (!url || !key) {
    showToast('Enter Supabase URL and key', 'error'); return;
  }

  els.btnConnectDB.textContent = 'TESTING…';
  els.btnConnectDB.disabled = true;

  try {
    // Ping the table with a simple select
    const res = await fetch(`${url}/rest/v1/light_logs?select=id&limit=1`, {
      headers: {
        'apikey': key,
        'Authorization': `Bearer ${key}`,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) throw new Error(`Status ${res.status}`);

    state.supabaseUrl = url;
    state.supabaseKey = key;
    state.dbConnected = true;

    els.btnConnectDB.textContent = 'DATABASE LINKED';
    els.btnConnectDB.className = 'btn btn-db connected';
    els.dbHint.textContent = 'Cloud logging active';
    showToast('Supabase connected', 'success');
  } catch (e) {
    state.dbConnected = false;
    els.dbHint.textContent = 'Connection failed — check URL & key';
    els.btnConnectDB.textContent = 'CONNECT DATABASE';
    showToast('Supabase connection failed', 'error');
  } finally {
    els.btnConnectDB.disabled = false;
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
        action:    entry.action,
        state:     entry.ledState,
        interval:  entry.interval,
        delay:     entry.delay,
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
  if (a.startsWith('ON'))     return 'action-on';
  if (a.startsWith('OFF'))    return 'action-off';
  if (a.startsWith('BLINK'))  return 'action-blink';
  if (a.startsWith('STOP'))   return 'action-stop';
  if (a.startsWith('TOGGLE')) return 'action-toggle';
  return 'action-off';
}

// ─────────────────────────────────────────────────────
//  9. CHART (Chart.js)
// ─────────────────────────────────────────────────────

let activityChart = null;

function initChart() {
  const ctx = document.getElementById('activityChart').getContext('2d');

  const style = getComputedStyle(document.documentElement);
  const blue = style.getPropertyValue('--blue').trim() || '#00d4ff';
  const blueDim = style.getPropertyValue('--blue-dim').trim() || '#0099cc';
  const textDim = style.getPropertyValue('--text-dim').trim() || '#5a7a99';
  const bg3 = style.getPropertyValue('--bg3').trim() || '#0f1a2e';

  activityChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [{
        label: 'Actions',
        data: [],
        backgroundColor: 'rgba(0,212,255,0.18)',
        borderColor: blue,
        borderWidth: 1.5,
        borderRadius: 3,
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
          backgroundColor: '#0b1220',
          borderColor: '#1a3050',
          borderWidth: 1,
          titleColor: blue,
          bodyColor: textDim,
          titleFont: { family: 'Orbitron', size: 10 },
          bodyFont: { family: 'Share Tech Mono', size: 11 },
          callbacks: {
            title: items => items[0].label,
            label: item => ` Count: ${item.raw}`,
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
          grid: { color: 'rgba(26,48,80,0.4)' },
        },
        y: {
          beginAtZero: true,
          ticks: {
            color: textDim,
            font: { family: 'Share Tech Mono', size: 10 },
            stepSize: 1,
            precision: 0,
          },
          grid: { color: 'rgba(26,48,80,0.4)' },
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

  // Color bars by action type
  const colorMap = {
    'ON':     'rgba(0,212,255,0.55)',
    'OFF':    'rgba(90,122,153,0.35)',
    'BLINK':  'rgba(255,224,64,0.45)',
    'STOP':   'rgba(255,48,96,0.45)',
    'TOGGLE': 'rgba(0,255,157,0.4)',
    'DELAY':  'rgba(150,100,255,0.35)',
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
  els.btnConnectEsp.addEventListener('click', connectEsp);
  els.btnConnectDB.addEventListener('click', connectDB);

  els.powerBtn.addEventListener('click', toggleLed);
  els.btnBlink.addEventListener('click', startBlink);
  els.btnStop.addEventListener('click', stopBlink);
  els.btnDelay.addEventListener('click', setDelay);
  els.btnClear.addEventListener('click', clearLogs);

  // Allow pressing Enter in the IP field to connect
  els.espIp.addEventListener('keydown', e => {
    if (e.key === 'Enter') connectEsp();
  });
}

// ─────────────────────────────────────────────────────
//  11. INIT
// ─────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initChart();
  bindEvents();
  renderLog();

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
