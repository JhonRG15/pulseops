const store = require('./store');
const { CRITICALITY_TO_SEVERITY } = require('./hosts');

// Motor de simulacion: en un sistema real este modulo seria reemplazado por
// pings/health-checks reales (HTTP, TCP, ICMP). Aqui genera una senal
// realista (ruido normal + fallas ocasionales) para poder demostrar el
// pipeline completo de deteccion -> incidente -> auto-remediacion sin
// depender de infraestructura externa.

const PROB_DEGRADE_FROM_UP = 0.025;
const PROB_DOWN_FROM_UP = 0.01;
const PROB_RECOVER_FROM_DEGRADED = 0.3;
const PROB_WORSEN_FROM_DEGRADED = 0.12;
const PROB_SELF_RECOVER_FROM_DOWN = 0.08;

function jitter(base, spread) {
  return Math.max(1, Math.round(base + (Math.random() - 0.5) * spread));
}

function transition(host, newStatus, recoveryMeta) {
  const previous = host.status;
  if (previous === newStatus) return;
  host.status = newStatus;
  host.lastChangeAt = new Date().toISOString();

  if (newStatus === 'down' && previous !== 'down') {
    host.latencyMs = null;
    if (!store.findOpenIncidentForHost(host.id)) {
      store.openIncident({ hostId: host.id, hostName: host.name, severity: CRITICALITY_TO_SEVERITY[host.criticality] });
    }
  }

  if (newStatus === 'up' && previous === 'down') {
    host.latencyMs = host.baseLatency;
    const incident = store.findOpenIncidentForHost(host.id);
    if (incident) {
      const actor = recoveryMeta?.actor || 'monitor-engine';
      const message = recoveryMeta?.message || `${host.name} volvio a responder por si solo.`;
      store.addTimelineEntry(incident.id, actor, message);
      store.resolveIncident(incident.id, actor);
    }
  }
}

function tick(hostId) {
  const host = store.getHost(hostId);
  host.totalTicks += 1;

  if (host.status === 'up') {
    host.latencyMs = jitter(host.baseLatency, host.baseLatency * 0.6);
    const roll = Math.random();
    if (roll < PROB_DOWN_FROM_UP) transition(host, 'down');
    else if (roll < PROB_DOWN_FROM_UP + PROB_DEGRADE_FROM_UP) transition(host, 'degraded');
  } else if (host.status === 'degraded') {
    host.downTicks += 0; // degradado no cuenta como caido para el uptime
    host.latencyMs = jitter(host.baseLatency * 5, host.baseLatency * 2);
    const roll = Math.random();
    if (roll < PROB_WORSEN_FROM_DEGRADED) transition(host, 'down');
    else if (roll < PROB_WORSEN_FROM_DEGRADED + PROB_RECOVER_FROM_DEGRADED) transition(host, 'up');
  } else if (host.status === 'down') {
    host.downTicks += 1;
    if (Math.random() < PROB_SELF_RECOVER_FROM_DOWN) transition(host, 'up');
  }

  store.pushHistory(host);
  store.bus.emit('host:update', host);
}

function startMonitor(tickMs) {
  const interval = setInterval(() => {
    for (const host of store.listHosts()) tick(host.id);
  }, tickMs);
  return () => clearInterval(interval);
}

module.exports = { startMonitor, tick, transition };
