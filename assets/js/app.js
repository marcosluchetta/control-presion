// =========================================================
// 1. ESTADO, LOCALSTORAGE Y DATOS DE EJEMPLO INICIALES
// =========================================================
const KEYS = {
  MEASUREMENTS: 'hta_app_measurements_v2',
  MEDICATIONS: 'hta_app_medications_v2',
  DOSE_LOGS: 'hta_app_doselogs_v2'
};

// Escapa texto escrito por el usuario antes de mostrarlo, para que símbolos como < > " no rompan la pantalla.
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Lee un color definido en la hoja de estilos (cambia según modo claro/oscuro).
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function getTodayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getNowHM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function createSampleMeasurements() {
  return [
    { id: 's1', date: getTodayISO(-12), time: '08:15', sys: 138, dia: 88, pulse: 76, arm: 'Izquierdo', posture: 'Sentado', notes: 'Antes del desayuno' },
    { id: 's2', date: getTodayISO(-10), time: '20:30', sys: 132, dia: 84, pulse: 74, arm: 'Izquierdo', posture: 'Sentado', notes: 'En reposo' },
    { id: 's3', date: getTodayISO(-8),  time: '08:00', sys: 142, dia: 91, pulse: 80, arm: 'Izquierdo', posture: 'Sentado', notes: 'Poco descanso nocturno' },
    { id: 's4', date: getTodayISO(-6),  time: '08:20', sys: 128, dia: 79, pulse: 71, arm: 'Izquierdo', posture: 'Sentado', notes: 'En ayunas' },
    { id: 's5', date: getTodayISO(-5),  time: '19:45', sys: 124, dia: 78, pulse: 69, arm: 'Derecho',   posture: 'Sentado', notes: 'Post caminata suave' },
    { id: 's6', date: getTodayISO(-4),  time: '08:10', sys: 118, dia: 76, pulse: 68, arm: 'Izquierdo', posture: 'Sentado', notes: 'Muy bien en reposo' },
    { id: 's7', date: getTodayISO(-3),  time: '21:00', sys: 134, dia: 85, pulse: 75, arm: 'Izquierdo', posture: 'Sentado', notes: 'Cena salada' },
    { id: 's8', date: getTodayISO(-2),  time: '08:05', sys: 119, dia: 77, pulse: 70, arm: 'Izquierdo', posture: 'Sentado', notes: 'Control matutino' },
    { id: 's9', date: getTodayISO(-1),  time: '20:15', sys: 126, dia: 79, pulse: 72, arm: 'Izquierdo', posture: 'Sentado', notes: 'Tranquilo' },
    { id: 's10', date: getTodayISO(0),  time: '08:30', sys: 117, dia: 75, pulse: 67, arm: 'Izquierdo', posture: 'Sentado', notes: 'Reposo 5 min' }
  ];
}

function createSampleMedications() {
  return [
    { id: 'm1', name: 'Losartán', dose: '50 mg', time: '08:00', freq: 'Todos los días', notes: 'Con el desayuno', active: true },
    { id: 'm2', name: 'Amlodipina', dose: '5 mg', time: '20:00', freq: 'Todos los días', notes: 'Después de cenar', active: true }
  ];
}

let measurements = [];
let medications = [];
let doseLogs = {};
let currentRange = '7'; // '7' | '30' | 'all'
let trendChart = null;
let distChart = null;
let snoozedAlarms = {};
let triggeredKeys = new Set();
let activeAlarmMed = null;

function loadState() {
  const savedM = localStorage.getItem(KEYS.MEASUREMENTS);
  const savedMed = localStorage.getItem(KEYS.MEDICATIONS);
  const savedLogs = localStorage.getItem(KEYS.DOSE_LOGS);

  // Primer uso: la app arranca vacía. (Los datos de ejemplo siguen definidos arriba
  // en createSampleMeasurements / createSampleMedications por si se quieren volver a usar.)
  if (savedM === null) {
    measurements = [];
    localStorage.setItem(KEYS.MEASUREMENTS, JSON.stringify(measurements));
  } else {
    measurements = JSON.parse(savedM) || [];
  }

  if (savedMed === null) {
    medications = [];
    localStorage.setItem(KEYS.MEDICATIONS, JSON.stringify(medications));
  } else {
    medications = JSON.parse(savedMed) || [];
  }

  doseLogs = savedLogs ? JSON.parse(savedLogs) : {};
}

function saveState() {
  localStorage.setItem(KEYS.MEASUREMENTS, JSON.stringify(measurements));
  localStorage.setItem(KEYS.MEDICATIONS, JSON.stringify(medications));
  localStorage.setItem(KEYS.DOSE_LOGS, JSON.stringify(doseLogs));
}

// =========================================================
// 2. UTILIDADES (Toast, Modal Confirmación, Clasificación)
// =========================================================
function showToast(msg, isError = false) {
  const toast = document.getElementById('toast');
  const icon = document.getElementById('toastIcon');
  document.getElementById('toastMsg').textContent = msg;
  icon.setAttribute('data-lucide', isError ? 'alert-circle' : 'check-circle-2');
  icon.setAttribute('class', isError ? 'err' : 'ok');
  lucide.createIcons();
  toast.classList.remove('hidden');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

let confirmCallback = null;
function openConfirmModal(title, message, onConfirm) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;
  confirmCallback = onConfirm;
  document.getElementById('confirmModal').classList.remove('hidden');
}

document.getElementById('confirmCancelBtn').addEventListener('click', () => {
  document.getElementById('confirmModal').classList.add('hidden');
  confirmCallback = null;
});
document.getElementById('confirmOkBtn').addEventListener('click', () => {
  if (confirmCallback) confirmCallback();
  document.getElementById('confirmModal').classList.add('hidden');
  confirmCallback = null;
});

function classifyBP(sys, dia) {
  if (sys > 180 || dia > 120) {
    return {
      key: 'HTA Grado 2 / Crisis',
      label: 'Crisis Hipertensiva',
      color: '#881337',
      tone: 'crisis',
      badgeClass: 'badge tone-crisis',
      boxClass: 'catbox tone-crisis',
      desc: 'Valores críticos. Descansá 5 minutos, volvé a controlar y consultá de urgencia.'
    };
  }
  if (sys >= 140 || dia >= 90) {
    return {
      key: 'HTA Grado 2 / Crisis',
      label: 'HTA Grado 2',
      color: '#dc2626',
      tone: 'g2',
      badgeClass: 'badge tone-g2',
      boxClass: 'catbox tone-g2',
      desc: 'Presión alta. Registrá el contexto y hacé seguimiento con tu médico.'
    };
  }
  if ((sys >= 130 && sys <= 139) || (dia >= 80 && dia <= 89)) {
    return {
      key: 'HTA Grado 1',
      label: 'HTA Grado 1',
      color: '#ea580c',
      tone: 'g1',
      badgeClass: 'badge tone-g1',
      boxClass: 'catbox tone-g1',
      desc: 'Hipertensión leve. Mantené el control diario y hábitos saludables.'
    };
  }
  if (sys >= 120 && sys <= 129 && dia < 80) {
    return {
      key: 'Elevada',
      label: 'Elevada',
      color: '#d97706',
      tone: 'elev',
      badgeClass: 'badge tone-elev',
      boxClass: 'catbox tone-elev',
      desc: 'Ligeramente por encima del rango óptimo.'
    };
  }
  return {
    key: 'Normal',
    label: 'Normal',
    color: '#059669',
    tone: 'normal',
      badgeClass: 'badge tone-normal',
    boxClass: 'catbox tone-normal',
    desc: '¡Excelente! Tus valores se encuentran en rango normal.'
  };
}

// =========================================================
// 3. NAVEGACIÓN POR SOLAPAS (TABS)
// =========================================================
const tabBtns = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');

function switchTab(tabName) {
  tabBtns.forEach(btn => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  tabPanels.forEach(panel => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
  });

  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });

  if (tabName === 'stats') {
    renderStats();
  } else if (tabName === 'history') {
    renderHistory();
  } else if (tabName === 'meds') {
    renderMeds();
  }
  lucide.createIcons();
}

tabBtns.forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

// =========================================================
// 4. SOLAPA 1: REGISTRO
// =========================================================
const inputDate = document.getElementById('inputDate');
const inputTime = document.getElementById('inputTime');
const inputSys = document.getElementById('inputSys');
const inputDia = document.getElementById('inputDia');
const inputPulse = document.getElementById('inputPulse');
const inputArm = document.getElementById('inputArm');
const inputPosture = document.getElementById('inputPosture');
const inputNotes = document.getElementById('inputNotes');

function resetBPForm() {
  inputDate.value = getTodayISO();
  inputTime.value = getNowHM();
  inputSys.value = '';
  inputDia.value = '';
  inputPulse.value = '';
  inputArm.value = 'Izquierdo';
  inputPosture.value = 'Sentado';
  inputNotes.value = '';
  document.getElementById('liveCategoryPreview').classList.add('hidden');
}

function updateLiveCategory() {
  const sys = parseInt(inputSys.value, 10);
  const dia = parseInt(inputDia.value, 10);
  const preview = document.getElementById('liveCategoryPreview');
  if (sys >= 50 && dia >= 30) {
    const cat = classifyBP(sys, dia);
    preview.className = cat.boxClass;
    document.getElementById('liveCategoryTitle').textContent = `Clasificación estimada: ${cat.label}`;
    document.getElementById('liveCategoryDesc').textContent = cat.desc;
    preview.classList.remove('hidden');
  } else {
    preview.classList.add('hidden');
  }
}

inputSys.addEventListener('input', updateLiveCategory);
inputDia.addEventListener('input', updateLiveCategory);

document.getElementById('bpForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const entry = {
    id: String(Date.now()),
    date: inputDate.value,
    time: inputTime.value,
    sys: parseInt(inputSys.value, 10),
    dia: parseInt(inputDia.value, 10),
    pulse: parseInt(inputPulse.value, 10),
    arm: inputArm.value,
    posture: inputPosture.value,
    notes: inputNotes.value.trim()
  };

  measurements.push(entry);
  saveState();
  const cat = classifyBP(entry.sys, entry.dia);
  showToast(
    cat.label === 'Crisis Hipertensiva' || cat.label === 'HTA Grado 2'
      ? `Guardado (${cat.label}). Prestá atención a tus valores.`
      : 'Medición guardada correctamente.',
    cat.label === 'Crisis Hipertensiva'
  );
  resetBPForm();
  renderLastMeasurement();
  renderStats();
  renderHistory();
});

function renderLastMeasurement() {
  const sorted = [...measurements].sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  const badge = document.getElementById('lastBadge');

  if (sorted.length === 0) {
    document.getElementById('lastBP').textContent = '--/--';
    document.getElementById('lastPulse').textContent = '--';
    document.getElementById('lastDateTime').textContent = '--';
    document.getElementById('lastContext').textContent = 'Aún no cargaste mediciones.';
    badge.textContent = 'Sin datos';
    badge.className = 'badge plain';
    document.getElementById('lastCard').className = 'card monitor';
    return;
  }

  const last = sorted[0];
  const cat = classifyBP(last.sys, last.dia);
  document.getElementById('lastBP').textContent = `${last.sys}/${last.dia}`;
  document.getElementById('lastPulse').textContent = last.pulse;
  document.getElementById('lastDateTime').textContent = `${last.date} · ${last.time}`;
  document.getElementById('lastContext').textContent = `${last.arm} · ${last.posture}${last.notes ? ` — "${last.notes}"` : ''}`;
  badge.textContent = cat.label;
  badge.className = cat.badgeClass;
  document.getElementById('lastCard').className = `card monitor tone-${cat.tone}`;
}

// =========================================================
// 5. SOLAPA 2: ESTADÍSTICAS Y GRÁFICO CON MEDIA
// =========================================================
document.querySelectorAll('.range-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    currentRange = btn.dataset.range;
    document.querySelectorAll('.range-btn').forEach(b => {
      const active = b.dataset.range === currentRange;
      b.classList.toggle('is-active', active);
    });
    renderStats();
  });
});

function getFilteredMeasurements() {
  const sorted = [...measurements].sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  if (currentRange === 'all') return sorted;
  const days = parseInt(currentRange, 10);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  cutoff.setHours(0, 0, 0, 0);
  return sorted.filter(m => new Date(`${m.date}T${m.time}`) >= cutoff);
}

function renderStats() {
  const data = getFilteredMeasurements();
  const total = data.length;

  let avgSys = null;
  let avgDia = null;
  let avgPulse = null;
  let normalPct = 0;

  const counts = {
    'Normal': 0,
    'Elevada': 0,
    'HTA Grado 1': 0,
    'HTA Grado 2 / Crisis': 0
  };

  if (total > 0) {
    avgSys = Math.round(data.reduce((s, m) => s + m.sys, 0) / total);
    avgDia = Math.round(data.reduce((s, m) => s + m.dia, 0) / total);
    avgPulse = Math.round(data.reduce((s, m) => s + m.pulse, 0) / total);
    data.forEach(m => {
      const c = classifyBP(m.sys, m.dia).key;
      counts[c] = (counts[c] || 0) + 1;
    });
    normalPct = Math.round((counts['Normal'] / total) * 100);
  }

  document.getElementById('kpiAvgSys').textContent = avgSys ?? '--';
  document.getElementById('kpiAvgDia').textContent = avgDia ?? '--';
  document.getElementById('kpiAvgPulse').textContent = avgPulse ?? '--';
  document.getElementById('kpiTotal').textContent = total;
  document.getElementById('kpiNormalPct').textContent = normalPct;
  document.getElementById('kpiNormalBar').style.width = `${normalPct}%`;

  // Actualizar encabezado de impresión
  document.getElementById('printCount').textContent = measurements.length;
  document.getElementById('printAvg').textContent = avgSys && avgDia ? `${avgSys}/${avgDia} mmHg` : '--/-- mmHg';
  document.getElementById('printDate').textContent = new Date().toLocaleString('es-AR');

  // Colores del tema actual (claro u oscuro)
  const C = {
    sys: cssVar('--sys'), dia: cssVar('--dia'), pulse: cssVar('--pulse'),
    ink: cssVar('--ink-3'), line: cssVar('--line'), surface: cssVar('--surface'),
    normal: cssVar('--t-normal'), elev: cssVar('--t-elev'), g1: cssVar('--t-g1'), g2: cssVar('--t-g2'),
    empty: cssVar('--surface-3')
  };
  const alpha = (hex, a) => {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  };
  Chart.defaults.color = C.ink;
  Chart.defaults.borderColor = C.line;
  Chart.defaults.font.family = 'Atkinson, system-ui, sans-serif';

  // Render Gráfico de Evolución + Líneas de Media
  const trendCtx = document.getElementById('trendChart').getContext('2d');
  if (trendChart) trendChart.destroy();

  const labels = data.map(m => `${m.date.slice(5)} ${m.time}`);
  const sysArr = data.map(m => m.sys);
  const diaArr = data.map(m => m.dia);
  const pulseArr = data.map(m => m.pulse);
  const meanSysArr = avgSys !== null ? data.map(() => avgSys) : [];
  const meanDiaArr = avgDia !== null ? data.map(() => avgDia) : [];

  trendChart = new Chart(trendCtx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Sistólica / Máx',
          data: sysArr,
          borderColor: C.sys,
          backgroundColor: alpha(C.sys, 0.08),
          pointBackgroundColor: C.sys,
          borderWidth: 2.5,
          tension: 0.3,
          pointRadius: 4,
          pointHoverRadius: 6
        },
        {
          label: 'Diastólica / Mín',
          data: diaArr,
          borderColor: C.dia,
          backgroundColor: alpha(C.dia, 0.08),
          pointBackgroundColor: C.dia,
          borderWidth: 2.5,
          tension: 0.3,
          pointRadius: 4,
          pointHoverRadius: 6
        },
        {
          label: 'Pulso (lpm)',
          data: pulseArr,
          borderColor: C.pulse,
          pointBackgroundColor: C.pulse,
          borderWidth: 1.8,
          borderDash: [3, 3],
          tension: 0.3,
          pointRadius: 3
        },
        {
          label: `Media Sistólica (${avgSys ?? '--'})`,
          data: meanSysArr,
          borderColor: alpha(C.sys, 0.75),
          borderWidth: 2,
          borderDash: [8, 6],
          pointRadius: 0,
          fill: false
        },
        {
          label: `Media Diastólica (${avgDia ?? '--'})`,
          data: meanDiaArr,
          borderColor: alpha(C.dia, 0.75),
          borderWidth: 2,
          borderDash: [8, 6],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { font: { size: 12, weight: '700' }, boxWidth: 14, boxHeight: 3, padding: 14 } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 12 } },
        y: { beginAtZero: false, suggestedMin: 55, suggestedMax: 155, grid: { color: C.line } }
      }
    }
  });

  // Render Gráfico de Distribución (Doughnut)
  const distCtx = document.getElementById('distChart').getContext('2d');
  if (distChart) distChart.destroy();

  const catLabels = ['Normal', 'Elevada', 'HTA Grado 1', 'HTA Grado 2 / Crisis'];
  const catValues = catLabels.map(k => counts[k]);
  const catColors = [C.normal, C.elev, C.g1, C.g2];

  distChart = new Chart(distCtx, {
    type: 'doughnut',
    data: {
      labels: catLabels,
      datasets: [{
        data: total > 0 ? catValues : [1],
        backgroundColor: total > 0 ? catColors : [C.empty],
        borderWidth: 3,
        borderColor: C.surface
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { font: { size: 12, weight: '700' }, boxWidth: 12, padding: 12 } }
      },
      cutout: '62%'
    }
  });

  // Desglose en barras de porcentaje
  const breakdownEl = document.getElementById('distBreakdown');
  breakdownEl.innerHTML = catLabels.map((label, i) => {
    const count = counts[label];
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return `
      <div>
        <div class="bd-head">
          <span>${label}</span>
          <span>${count} toma${count === 1 ? '' : 's'} (${pct}%)</span>
        </div>
        <div class="bd-track">
          <div class="bd-fill" style="width:${pct}%; background-color:${catColors[i]}"></div>
        </div>
      </div>
    `;
  }).join('');
}

// =========================================================
// 6. SOLAPA 3: MEDICACIÓN Y ALARMAS (Web Audio API)
// =========================================================
function playAlarmSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [0, 0.3, 0.6].forEach(offset => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.25, now + offset + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    });
  } catch (err) {
    console.warn('Error al reproducir sonido:', err);
  }
}

document.getElementById('testSoundBtn').addEventListener('click', () => {
  playAlarmSound();
  showToast('Reproduciendo sonido de prueba...');
});

document.getElementById('enableNotifBtn').addEventListener('click', () => {
  if (!('Notification' in window)) {
    showToast('Este navegador no soporta notificaciones.', true);
    return;
  }
  Notification.requestPermission().then(p => {
    showToast(p === 'granted' ? 'Notificaciones activadas.' : 'Permiso denegado.', p !== 'granted');
  });
});

function triggerAlarm(med) {
  activeAlarmMed = med;
  document.getElementById('alarmText').textContent = `${med.name} (${med.dose}) — ${med.time} hs${med.notes ? ` · ${med.notes}` : ''}`;
  document.getElementById('alarmBanner').classList.remove('hidden');
  playAlarmSound();

  if ('Notification' in window && Notification.permission === 'granted') {
    const title = 'Recordatorio de Medicación';
    const options = {
      body: `Tomar ${med.name} (${med.dose}) - ${med.time} hs`,
      icon: './icons/icon-192.png',
      badge: './icons/icon-maskable-192.png',
      tag: `med-${med.id}`,
      renotify: true
    };
    // En celulares Android el aviso tiene que salir desde el service worker.
    const fallback = () => { try { new Notification(title, options); } catch (err) { console.warn('Aviso no disponible:', err); } };
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(reg => reg.showNotification(title, options)).catch(fallback);
    } else {
      fallback();
    }
  }
}

function hideAlarm() {
  document.getElementById('alarmBanner').classList.add('hidden');
  activeAlarmMed = null;
}

document.getElementById('alarmCloseBtn').addEventListener('click', hideAlarm);
document.getElementById('alarmTakeBtn').addEventListener('click', () => {
  if (activeAlarmMed) {
    toggleDoseTaken(activeAlarmMed.id, true);
    hideAlarm();
  }
});
document.getElementById('alarmSnoozeBtn').addEventListener('click', () => {
  if (activeAlarmMed) {
    snoozedAlarms[activeAlarmMed.id] = Date.now() + 15 * 60 * 1000;
    showToast(`Alarma de ${activeAlarmMed.name} pospuesta 15 min.`);
    hideAlarm();
  }
});

function renderMeds() {
  const today = getTodayISO();
  const todayLogs = doseLogs[today] || {};
  document.getElementById('medTodayLabel').textContent = new Date().toLocaleDateString('es-AR', {
    weekday: 'long', day: 'numeric', month: 'long'
  });

  const activeMeds = medications.filter(m => m.active);
  const takenCount = activeMeds.filter(m => todayLogs[m.id]).length;
  document.getElementById('adherenceBadge').textContent = `${takenCount}/${activeMeds.length} tomadas hoy`;

  const listEl = document.getElementById('medsList');
  if (medications.length === 0) {
    listEl.innerHTML = `<p class="empty">No tenés medicación configurada. Agregá tu primer recordatorio a la derecha.</p>`;
    return;
  }

  const sorted = [...medications].sort((a, b) => a.time.localeCompare(b.time));
  listEl.innerHTML = sorted.map(med => {
    const isTaken = !!todayLogs[med.id];
    const id = esc(med.id);
    return `
      <div class="med ${isTaken ? 'is-taken' : ''}">
        <div class="med-main">
          <div class="med-time ${med.active ? '' : 'is-off'}">${esc(med.time)}</div>
          <div>
            <p class="med-name">${esc(med.name)} <small>(${esc(med.dose)})</small>${isTaken ? `<span class="taken-tag">Tomada hoy</span>` : ''}</p>
            <p class="med-sub">${esc(med.freq)}${med.notes ? ` · <em>${esc(med.notes)}</em>` : ''}</p>
          </div>
        </div>

        <div class="med-actions">
          <button onclick="toggleDoseTaken('${id}')" class="btn btn-sm ${isTaken ? 'btn-ghost' : 'btn-ok'}">
            <i data-lucide="${isTaken ? 'rotate-ccw' : 'check'}" class="ic-sm"></i>
            ${isTaken ? 'Deshacer' : 'Tomada hoy'}
          </button>
          <button onclick="toggleMedActive('${id}')" class="sq-btn ${med.active ? 'is-on' : ''}" title="${med.active ? 'Alarma activa' : 'Alarma pausada'}" aria-label="${med.active ? 'Alarma activa' : 'Alarma pausada'}">
            <i data-lucide="${med.active ? 'bell' : 'bell-off'}"></i>
          </button>
          <button onclick="editMed('${id}')" class="sq-btn" title="Editar" aria-label="Editar">
            <i data-lucide="pencil"></i>
          </button>
          <button onclick="deleteMed('${id}')" class="sq-btn danger" title="Eliminar" aria-label="Eliminar">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
  lucide.createIcons();
}

window.toggleDoseTaken = function(id, forceTrue = false) {
  const today = getTodayISO();
  if (!doseLogs[today]) doseLogs[today] = {};
  if (forceTrue) {
    doseLogs[today][id] = true;
  } else {
    doseLogs[today][id] = !doseLogs[today][id];
    if (!doseLogs[today][id]) delete doseLogs[today][id];
  }
  saveState();
  renderMeds();
  if (doseLogs[today][id]) showToast('¡Dosis marcada como tomada hoy!');
};

window.toggleMedActive = function(id) {
  const m = medications.find(x => x.id === id);
  if (!m) return;
  m.active = !m.active;
  saveState();
  renderMeds();
  showToast(m.active ? 'Alarma activada.' : 'Alarma desactivada.');
};

window.editMed = function(id) {
  const m = medications.find(x => x.id === id);
  if (!m) return;
  document.getElementById('medEditId').value = m.id;
  document.getElementById('medName').value = m.name;
  document.getElementById('medDose').value = m.dose;
  document.getElementById('medTime').value = m.time;
  document.getElementById('medFreq').value = m.freq;
  document.getElementById('medNotes').value = m.notes || '';
  document.getElementById('medFormTitle').innerHTML = `<i data-lucide="pencil"></i> Editar Recordatorio`;
  document.getElementById('medSubmitBtn').innerHTML = `<i data-lucide="check"></i> Actualizar`;
  document.getElementById('cancelMedEditBtn').classList.remove('hidden');
  lucide.createIcons();
  document.getElementById('medForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.deleteMed = function(id) {
  openConfirmModal('Eliminar medicamento', '¿Querés eliminar este recordatorio de tu lista?', () => {
    medications = medications.filter(x => x.id !== id);
    saveState();
    renderMeds();
    showToast('Recordatorio eliminado.');
  });
};

function resetMedForm() {
  document.getElementById('medForm').reset();
  document.getElementById('medEditId').value = '';
  document.getElementById('medFormTitle').innerHTML = `<i data-lucide="plus-square"></i> Nuevo Recordatorio`;
  document.getElementById('medSubmitBtn').innerHTML = `<i data-lucide="alarm-clock-plus"></i> Guardar Alarma`;
  document.getElementById('cancelMedEditBtn').classList.add('hidden');
  lucide.createIcons();
}

document.getElementById('cancelMedEditBtn').addEventListener('click', resetMedForm);

document.getElementById('medForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const editId = document.getElementById('medEditId').value;
  const entry = {
    id: editId || String(Date.now()),
    name: document.getElementById('medName').value.trim(),
    dose: document.getElementById('medDose').value.trim(),
    time: document.getElementById('medTime').value,
    freq: document.getElementById('medFreq').value,
    notes: document.getElementById('medNotes').value.trim(),
    active: true
  };

  if (editId) {
    const idx = medications.findIndex(x => x.id === editId);
    if (idx !== -1) {
      entry.active = medications[idx].active;
      medications[idx] = entry;
    }
    showToast('Recordatorio actualizado.');
  } else {
    medications.push(entry);
    showToast('Nueva alarma guardada.');
  }

  saveState();
  resetMedForm();
  renderMeds();
});

// =========================================================
// 7. SOLAPA 4: HISTORIAL, CSV, IMPRESIÓN Y RESET
// =========================================================
function renderHistory() {
  const tbody = document.getElementById('historyBody');
  const sorted = [...measurements].sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));

  if (sorted.length === 0) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="7">No hay mediciones guardadas.</td></tr>`;
    return;
  }

  tbody.innerHTML = sorted.map(m => {
    const cat = classifyBP(m.sys, m.dia);
    return `
      <tr>
        <td class="c-date num">${esc(m.date)}<span class="c-time-inline"> · ${esc(m.time)}</span></td>
        <td class="c-time num">${esc(m.time)}</td>
        <td class="c-bp num">${esc(m.sys)}/${esc(m.dia)}<small class="pulse-inline">${esc(m.pulse)} lpm</small></td>
        <td class="c-pulse num">${esc(m.pulse)} lpm</td>
        <td class="c-cat"><span class="${cat.badgeClass}">${cat.label}</span></td>
        <td class="c-notes">
          <b>${esc(m.arm)}</b> · ${esc(m.posture)}
          ${m.notes ? `<em>"${esc(m.notes)}"</em>` : ''}
        </td>
        <td class="c-act no-print">
          <button onclick="deleteMeasurement('${esc(m.id)}')" class="sq-btn danger" title="Eliminar registro" aria-label="Eliminar registro">
            <i data-lucide="trash-2"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
  lucide.createIcons();
}

window.deleteMeasurement = function(id) {
  openConfirmModal('Eliminar medición', '¿Seguro que querés borrar este registro del historial?', () => {
    measurements = measurements.filter(m => m.id !== id);
    saveState();
    renderLastMeasurement();
    renderStats();
    renderHistory();
    showToast('Registro eliminado.');
  });
};

document.getElementById('exportCsvBtn').addEventListener('click', () => {
  if (measurements.length === 0) {
    showToast('No hay mediciones para exportar.', true);
    return;
  }
  const header = ['Fecha', 'Hora', 'Sistolica_mmHg', 'Diastolica_mmHg', 'Pulso_lpm', 'Clasificacion', 'Brazo', 'Postura', 'Notas'];
  const rows = measurements.map(m => [
    m.date, m.time, m.sys, m.dia, m.pulse, classifyBP(m.sys, m.dia).label,
    m.arm, m.posture, `"${(m.notes || '').replace(/"/g, '""')}"`
  ]);
  const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `control_hipertension_${getTodayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Archivo CSV descargado.');
});

document.getElementById('printBtn').addEventListener('click', () => {
  renderStats();
  renderHistory();
  setTimeout(() => window.print(), 200);
});

document.getElementById('resetDataBtn').addEventListener('click', () => {
  openConfirmModal('Limpiar todos los datos', 'Se borrarán todas las mediciones e historial para empezar desde cero. ¿Continuar?', () => {
    measurements = [];
    saveState();
    renderLastMeasurement();
    renderStats();
    renderHistory();
    showToast('Datos borrados. ¡Listo para empezar de cero!');
  });
});

// =========================================================
// 7b. COPIA DE SEGURIDAD: EXPORTAR E IMPORTAR
// =========================================================
document.getElementById('backupExportBtn').addEventListener('click', () => {
  const data = {
    app: 'control-hipertension',
    formato: 1,
    exportado: new Date().toISOString(),
    measurements,
    medications,
    doseLogs
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `copia_presion_${getTodayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Copia descargada: ${measurements.length} mediciones y ${medications.length} remedios.`);
});

const backupFile = document.getElementById('backupFile');
document.getElementById('backupImportBtn').addEventListener('click', () => backupFile.click());

backupFile.addEventListener('change', () => {
  const file = backupFile.files && backupFile.files[0];
  backupFile.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try {
      data = JSON.parse(reader.result);
    } catch (err) {
      showToast('Ese archivo no es una copia válida.', true);
      return;
    }
    const okM = x => x && typeof x.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && /^\d{2}:\d{2}$/.test(x.time)
      && Number.isFinite(x.sys) && Number.isFinite(x.dia) && Number.isFinite(x.pulse);
    const okMed = x => x && typeof x.id === 'string' && typeof x.name === 'string' && /^\d{2}:\d{2}$/.test(x.time);
    if (!data || !Array.isArray(data.measurements) || !Array.isArray(data.medications)) {
      showToast('Ese archivo no es una copia de esta app.', true);
      return;
    }
    const inM = data.measurements.filter(okM);
    const inMed = data.medications.filter(okMed);
    const haveM = new Set(measurements.map(m => m.id));
    const haveMed = new Set(medications.map(m => m.id));
    const newM = inM.filter(m => !haveM.has(m.id));
    const newMed = inMed.filter(m => !haveMed.has(m.id));

    if (newM.length === 0 && newMed.length === 0) {
      showToast('Todo lo de esa copia ya estaba cargado.');
      return;
    }

    openConfirmModal(
      'Importar copia',
      `Se van a agregar ${newM.length} mediciones y ${newMed.length} remedios de la copia. Lo que ya tenés no se borra. ¿Continuar?`,
      () => {
        newM.forEach(m => measurements.push({
          id: m.id, date: m.date, time: m.time, sys: m.sys, dia: m.dia, pulse: m.pulse,
          arm: String(m.arm || 'Izquierdo'), posture: String(m.posture || 'Sentado'), notes: String(m.notes || '')
        }));
        newMed.forEach(m => medications.push({
          id: m.id, name: m.name, dose: String(m.dose || ''), time: m.time,
          freq: String(m.freq || 'Todos los días'), notes: String(m.notes || ''), active: m.active !== false
        }));
        if (data.doseLogs && typeof data.doseLogs === 'object') {
          Object.entries(data.doseLogs).forEach(([day, logs]) => {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !logs || typeof logs !== 'object') return;
            doseLogs[day] = doseLogs[day] || {};
            Object.keys(logs).forEach(id => { if (logs[id]) doseLogs[day][id] = true; });
          });
        }
        saveState();
        renderLastMeasurement();
        renderStats();
        renderHistory();
        renderMeds();
        showToast(`Copia importada: ${newM.length} mediciones y ${newMed.length} remedios.`);
      }
    );
  };
  reader.onerror = () => showToast('No se pudo leer el archivo.', true);
  reader.readAsText(file);
});

// =========================================================
// 7c. APP INSTALABLE (SERVICE WORKER) Y ACTUALIZACIÓN AUTOMÁTICA
// =========================================================
function showAppVersion() {
  if (!('caches' in window)) return;
  caches.keys().then(keys => {
    const k = keys.filter(x => x.startsWith('hta-')).sort().pop();
    if (k) document.getElementById('appVersion').textContent = `Versión ${k.replace('hta-', '')}`;
  }).catch(() => {});
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;

    // Cuando hay una versión nueva y toma el control, la app se recarga sola una vez.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) { showAppVersion(); return; }
      reloading = true;
      sessionStorage.setItem('hta_updated', '1');
      location.reload();
    });

    navigator.serviceWorker.register('./sw.js').then(reg => {
      showAppVersion();
      // Revisa si hay cambios cada vez que volvés a la app y cada 30 minutos.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    }).catch(err => console.warn('No se pudo activar el modo sin conexión:', err));

    if (sessionStorage.getItem('hta_updated')) {
      sessionStorage.removeItem('hta_updated');
      setTimeout(() => showToast('La app se actualizó a la última versión.'), 600);
    }
  });
}

// =========================================================
// 8. RELOJ EN VIVO Y MOTOR DE ALARMAS
// =========================================================
function tickClockAndAlarms() {
  const now = new Date();
  document.getElementById('liveClock').textContent = now.toLocaleTimeString('es-AR', { hour12: false });

  const today = getTodayISO();
  const hm = getNowHM();
  const todayLogs = doseLogs[today] || {};

  medications.forEach(med => {
    if (!med.active || todayLogs[med.id]) return;

    // Verificar si está pospuesta
    if (snoozedAlarms[med.id] && Date.now() >= snoozedAlarms[med.id]) {
      delete snoozedAlarms[med.id];
      triggerAlarm(med);
      return;
    }

    // Verificar hora exacta
    const key = `${today}|${med.id}|${hm}`;
    if (med.time === hm && !triggeredKeys.has(key)) {
      triggeredKeys.add(key);
      triggerAlarm(med);
    }
  });
}

// =========================================================
// 8b. TEMA: AUTOMÁTICO / CLARO / OSCURO
// =========================================================
const THEME_KEY = 'hta_theme';
const THEME_INFO = {
  auto:  { icon: 'sun-moon', label: 'Tema: automático' },
  light: { icon: 'sun',      label: 'Tema: claro' },
  dark:  { icon: 'moon',     label: 'Tema: oscuro' }
};

function getTheme() {
  const t = localStorage.getItem(THEME_KEY);
  return t === 'light' || t === 'dark' ? t : 'auto';
}

function applyTheme(theme) {
  if (theme === 'auto') {
    document.documentElement.removeAttribute('data-theme');
    localStorage.removeItem(THEME_KEY);
  } else {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }
  const btn = document.getElementById('themeBtn');
  const info = THEME_INFO[theme];
  btn.innerHTML = `<i data-lucide="${info.icon}"></i>`;
  btn.setAttribute('aria-label', info.label);
  btn.setAttribute('title', info.label);
  lucide.createIcons();
  // Color de la barra del sistema en el celular
  const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', dark ? '#0d1412' : '#f3efe7'));
  renderStats(); // los gráficos toman los colores del tema
}

document.getElementById('themeBtn').addEventListener('click', () => {
  const order = ['auto', 'light', 'dark'];
  const next = order[(order.indexOf(getTheme()) + 1) % order.length];
  applyTheme(next);
  showToast(THEME_INFO[next].label.replace('Tema: ', 'Tema ') + '.');
});

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (getTheme() === 'auto') applyTheme('auto');
});

// =========================================================
// 9. INICIALIZACIÓN
// =========================================================
window.addEventListener('DOMContentLoaded', () => {
  loadState();
  resetBPForm();
  renderLastMeasurement();
  renderMeds();
  renderHistory();
  applyTheme(getTheme());
  tickClockAndAlarms();
  setInterval(tickClockAndAlarms, 1000);
  lucide.createIcons();
});
