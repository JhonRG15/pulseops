const { EventEmitter } = require('events');
const { FLEET } = require('./hosts');

// Estado en memoria: es una simulacion en vivo, no un registro que deba
// sobrevivir reinicios. El EventEmitter desacopla el motor de monitoreo
// (que solo conoce el estado) del transporte (Socket.IO en server.js).

const HISTORY_LENGTH = 30;

const hosts = new Map(
  FLEET.map((h) => [
    h.id,
    {
      ...h,
      status: 'up',
      latencyMs: h.baseLatency,
      history: Array.from({ length: HISTORY_LENGTH }, () => ({ latencyMs: h.baseLatency, status: 'up' })),
      lastChangeAt: new Date().toISOString(),
      totalTicks: 0,
      downTicks: 0,
    },
  ])
);

let incidents = [];
let nextIncidentId = 1;

const bus = new EventEmitter();
bus.setMaxListeners(50);

function listHosts() {
  return Array.from(hosts.values());
}

function getHost(id) {
  return hosts.get(id);
}

function pushHistory(host) {
  host.history.push({ latencyMs: host.latencyMs, status: host.status });
  if (host.history.length > HISTORY_LENGTH) host.history.shift();
}

function listIncidents({ status, severity, hostId } = {}) {
  let results = incidents;
  if (status) results = results.filter((i) => i.status === status);
  if (severity) results = results.filter((i) => i.severity === severity);
  if (hostId) results = results.filter((i) => i.hostId === hostId);
  return [...results].sort((a, b) => new Date(b.openedAt) - new Date(a.openedAt));
}

function getIncident(id) {
  return incidents.find((i) => i.id === Number(id));
}

function openIncident({ hostId, hostName, severity }) {
  const incident = {
    id: nextIncidentId++,
    hostId,
    hostName,
    severity,
    status: 'Abierto',
    openedAt: new Date().toISOString(),
    resolvedAt: null,
    mttrMinutes: null,
    timeline: [{ at: new Date().toISOString(), actor: 'monitor-engine', message: `Se detecto una falla en ${hostName}.` }],
  };
  incidents.push(incident);
  bus.emit('incident:created', incident);
  return incident;
}

function addTimelineEntry(incidentId, actor, message) {
  const incident = getIncident(incidentId);
  if (!incident) return null;
  const entry = { at: new Date().toISOString(), actor, message };
  incident.timeline.push(entry);
  bus.emit('incident:updated', incident);
  return incident;
}

function resolveIncident(incidentId, actor) {
  const incident = getIncident(incidentId);
  if (!incident || incident.status === 'Resuelto') return incident;
  incident.status = 'Resuelto';
  incident.resolvedAt = new Date().toISOString();
  incident.mttrMinutes = Number(((new Date(incident.resolvedAt) - new Date(incident.openedAt)) / 60000).toFixed(2));
  incident.timeline.push({ at: incident.resolvedAt, actor, message: 'Incidente resuelto, servicio restablecido.' });
  bus.emit('incident:resolved', incident);
  return incident;
}

function findOpenIncidentForHost(hostId) {
  return incidents.find((i) => i.hostId === hostId && i.status !== 'Resuelto');
}

module.exports = {
  bus,
  hosts,
  listHosts,
  getHost,
  pushHistory,
  listIncidents,
  getIncident,
  openIncident,
  addTimelineEntry,
  resolveIncident,
  findOpenIncidentForHost,
};
