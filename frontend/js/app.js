const API_BASE = '/api';
const SVG_NS = 'http://www.w3.org/2000/svg';

const state = { hosts: new Map(), incidents: new Map(), nodeEls: new Map(), chart: null };

const ICONS = {
  gateway: '\u{1F310}', database: '\u{1F5C4}', auth: '\u{1F510}', cache: '⚡',
  loadbalancer: '⚖', queue: '\u{1F4EC}', payments: '\u{1F4B3}', storage: '\u{1F4E6}',
};

// ---------- console log ----------
function consoleLine(message, level = 'info') {
  const el = document.getElementById('console-log');
  const time = new Date().toLocaleTimeString('es-ES');
  const div = document.createElement('div');
  div.className = `line lvl-${level}`;
  div.innerHTML = `<span class="t">[${time}]</span> ${message}`;
  el.prepend(div);
  while (el.children.length > 200) el.removeChild(el.lastChild);
}

// ---------- topology ----------
function buildTopology(hosts) {
  const svg = document.getElementById('topology-svg');
  svg.innerHTML = '';
  const cx = 400, cy = 300, radius = 230;
  const n = hosts.length;

  const core = document.createElementNS(SVG_NS, 'circle');
  core.setAttribute('cx', cx); core.setAttribute('cy', cy); core.setAttribute('r', 46);
  core.setAttribute('class', 'core-circle');
  svg.appendChild(core);
  const coreLabel = document.createElementNS(SVG_NS, 'text');
  coreLabel.setAttribute('x', cx); coreLabel.setAttribute('y', cy + 5);
  coreLabel.setAttribute('class', 'node-label');
  coreLabel.textContent = 'Trafico';
  svg.appendChild(coreLabel);

  hosts.forEach((host, i) => {
    const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);

    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', cx); line.setAttribute('y1', cy);
    line.setAttribute('x2', x); line.setAttribute('y2', y);
    line.setAttribute('class', 'edge-line');
    svg.appendChild(line);

    const group = document.createElementNS(SVG_NS, 'g');
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', x); circle.setAttribute('cy', y); circle.setAttribute('r', 36);
    circle.setAttribute('class', `node-circle ${host.status}`);
    circle.addEventListener('click', () => openHostDetail(host.id));
    group.appendChild(circle);

    const icon = document.createElementNS(SVG_NS, 'text');
    icon.setAttribute('x', x); icon.setAttribute('y', y - 2);
    icon.setAttribute('class', 'node-icon');
    icon.textContent = ICONS[host.type] || '\u{1F5A5}';
    group.appendChild(icon);

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('x', x); label.setAttribute('y', y + 54);
    label.setAttribute('class', 'node-label');
    label.textContent = host.name;
    group.appendChild(label);

    const sub = document.createElementNS(SVG_NS, 'text');
    sub.setAttribute('x', x); sub.setAttribute('y', y + 68);
    sub.setAttribute('class', 'node-sub');
    sub.id = `sub-${host.id}`;
    sub.textContent = latencyLabel(host);
    group.appendChild(sub);

    svg.appendChild(group);
    state.nodeEls.set(host.id, { circle, sub, line });
  });
}

function latencyLabel(host) {
  return host.status === 'down' ? 'sin respuesta' : `${host.latencyMs} ms`;
}

function updateNode(host) {
  const els = state.nodeEls.get(host.id);
  if (!els) return;
  els.circle.setAttribute('class', `node-circle ${host.status}`);
  els.line.setAttribute('class', `edge-line ${host.status === 'down' ? 'down' : ''}`);
  els.sub.textContent = latencyLabel(host);
}

// ---------- incidents feed ----------
function renderIncidentCard(incident) {
  let card = document.getElementById(`incident-${incident.id}`);
  if (!card) {
    card = document.createElement('div');
    card.id = `incident-${incident.id}`;
    card.className = 'incident-card';
    document.getElementById('incident-feed').prepend(card);
  }
  card.classList.toggle('resolved', incident.status === 'Resuelto');
  card.innerHTML = `
    <div class="incident-head">
      <strong>#${incident.id} ${incident.hostName}</strong>
      <span class="sev-badge sev-${incident.severity}">${incident.severity}</span>
    </div>
    <div class="incident-meta">${incident.status} · abierto ${new Date(incident.openedAt).toLocaleTimeString('es-ES')}${incident.mttrMinutes !== null ? ` · MTTR ${incident.mttrMinutes} min` : ''}</div>
    <div class="incident-timeline">${incident.timeline.map((t) => `<div>${t.actor}: ${t.message}</div>`).join('')}</div>
  `;
}

// ---------- stats ----------
async function refreshStats() {
  try {
    const res = await fetch(`${API_BASE}/stats/summary`);
    const s = await res.json();
    document.getElementById('stat-uptime').textContent = `${s.avgUptimePercent}%`;
    document.getElementById('stat-open').textContent = s.openIncidents;
    document.getElementById('stat-mttr').textContent = `${s.avgMttrMinutes} min`;
    document.getElementById('stat-hosts').textContent = s.hostsMonitored;
    document.getElementById('stat-today').textContent = s.incidentsToday;
  } catch {
    // silencioso: se reintenta en el proximo ciclo
  }
}

// ---------- host detail modal ----------
function openHostDetail(hostId) {
  const host = state.hosts.get(hostId);
  if (!host) return;
  const modal = document.getElementById('modal-host');
  const content = document.getElementById('host-detail-content');
  content.innerHTML = `
    <h3>${ICONS[host.type] || ''} ${host.name}</h3>
    <div class="kv"><span>Estado</span><span>${host.status}</span></div>
    <div class="kv"><span>IP</span><span>${host.ip}</span></div>
    <div class="kv"><span>Criticidad</span><span>${host.criticality}</span></div>
    <div class="kv"><span>Latencia actual</span><span>${latencyLabel(host)}</span></div>
    <div class="kv"><span>Ultimo cambio</span><span>${new Date(host.lastChangeAt).toLocaleString('es-ES')}</span></div>
    <canvas id="host-chart"></canvas>
  `;
  modal.classList.remove('hidden');

  if (state.chart) state.chart.destroy();
  state.chart = new Chart(document.getElementById('host-chart'), {
    type: 'line',
    data: {
      labels: host.history.map((_, i) => i),
      datasets: [{
        data: host.history.map((h) => h.latencyMs),
        borderColor: '#5b8cff',
        tension: 0.3,
        pointRadius: 0,
      }],
    },
    options: {
      animation: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { display: false },
        y: { ticks: { color: '#8b96b3' }, grid: { color: '#232c40' } },
      },
    },
  });
  state.openHostId = hostId;
}

document.getElementById('btn-close-host-modal').addEventListener('click', () => {
  document.getElementById('modal-host').classList.add('hidden');
  state.openHostId = null;
});

// ---------- tabs ----------
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.toggle('active', c.id === `tab-${btn.dataset.tab}`));
  });
});

// ---------- socket wiring ----------
const socket = io();

socket.on('connect', () => {
  document.getElementById('conn-dot').className = 'brand-dot ok';
  document.getElementById('conn-text').textContent = 'Conectado en vivo';
  consoleLine('Conexion WebSocket establecida.', 'ok');
});

socket.on('disconnect', () => {
  document.getElementById('conn-dot').className = 'brand-dot error';
  document.getElementById('conn-text').textContent = 'Desconectado';
  consoleLine('Se perdio la conexion con el servidor.', 'error');
});

socket.on('snapshot', ({ hosts, incidents }) => {
  state.hosts = new Map(hosts.map((h) => [h.id, h]));
  buildTopology(hosts);
  incidents.forEach((i) => { state.incidents.set(i.id, i); renderIncidentCard(i); });
  consoleLine(`Snapshot inicial recibido: ${hosts.length} hosts, ${incidents.length} incidentes.`);
  refreshStats();
});

socket.on('host:update', (host) => {
  const previous = state.hosts.get(host.id);
  state.hosts.set(host.id, host);
  updateNode(host);
  if (previous && previous.status !== host.status) {
    const level = host.status === 'up' ? 'ok' : host.status === 'degraded' ? 'warn' : 'error';
    consoleLine(`${host.name} cambio de <b>${previous.status}</b> a <b>${host.status}</b>.`, level);
  }
  if (state.openHostId === host.id) openHostDetail(host.id);
});

socket.on('incident:created', (incident) => {
  state.incidents.set(incident.id, incident);
  renderIncidentCard(incident);
  consoleLine(`Nuevo incidente #${incident.id} (${incident.severity}) en ${incident.hostName}.`, 'error');
});

socket.on('incident:updated', (incident) => {
  state.incidents.set(incident.id, incident);
  renderIncidentCard(incident);
});

socket.on('incident:resolved', (incident) => {
  state.incidents.set(incident.id, incident);
  renderIncidentCard(incident);
  consoleLine(`Incidente #${incident.id} resuelto (MTTR ${incident.mttrMinutes} min).`, 'ok');
});

refreshStats();
setInterval(refreshStats, 4000);
