const express = require('express');
const store = require('../engine/store');

const router = express.Router();

function uptimePercent(host) {
  if (host.totalTicks === 0) return 100;
  return Number((100 - (host.downTicks / host.totalTicks) * 100).toFixed(2));
}

router.get('/summary', (req, res) => {
  const hosts = store.listHosts();
  const incidents = store.listIncidents();
  const resolved = incidents.filter((i) => i.status === 'Resuelto');
  const open = incidents.filter((i) => i.status !== 'Resuelto');

  const avgUptime = hosts.length
    ? Number((hosts.reduce((sum, h) => sum + uptimePercent(h), 0) / hosts.length).toFixed(2))
    : 100;
  const avgMttrMinutes = resolved.length
    ? Number((resolved.reduce((sum, i) => sum + i.mttrMinutes, 0) / resolved.length).toFixed(2))
    : 0;

  const today = new Date().toISOString().slice(0, 10);
  const incidentsToday = incidents.filter((i) => i.openedAt.slice(0, 10) === today).length;

  const bySeverity = incidents.reduce((acc, i) => {
    acc[i.severity] = (acc[i.severity] || 0) + 1;
    return acc;
  }, {});

  const byStatus = { up: 0, degraded: 0, down: 0 };
  hosts.forEach((h) => { byStatus[h.status] += 1; });

  res.json({
    hostsMonitored: hosts.length,
    hostsByStatus: byStatus,
    avgUptimePercent: avgUptime,
    openIncidents: open.length,
    incidentsToday,
    avgMttrMinutes,
    incidentsBySeverity: bySeverity,
  });
});

module.exports = router;
