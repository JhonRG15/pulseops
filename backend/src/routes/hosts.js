const express = require('express');
const store = require('../engine/store');
const { transition } = require('../engine/monitor');
const { requireApiKey } = require('../middleware/auth');
const { ApiError } = require('../middleware/errorHandler');

const router = express.Router();

function uptimePercent(host) {
  if (host.totalTicks === 0) return 100;
  return Number((100 - (host.downTicks / host.totalTicks) * 100).toFixed(2));
}

function serialize(host) {
  return { ...host, uptimePercent: uptimePercent(host) };
}

router.get('/', (req, res) => {
  res.json({ count: store.hosts.size, hosts: store.listHosts().map(serialize) });
});

router.get('/:id', (req, res, next) => {
  const host = store.getHost(req.params.id);
  if (!host) return next(new ApiError(404, `Host ${req.params.id} no existe`));
  res.json(serialize(host));
});

// Inyecta una falla simulada (usado por automation/chaos_monkey.py para demostrar el flujo completo).
router.post('/:id/chaos', requireApiKey, (req, res, next) => {
  const host = store.getHost(req.params.id);
  if (!host) return next(new ApiError(404, `Host ${req.params.id} no existe`));
  const status = ['degraded', 'down'].includes(req.body.status) ? req.body.status : 'down';
  transition(host, status);
  store.pushHistory(host);
  store.bus.emit('host:update', host);
  res.json(serialize(host));
});

// Fuerza la recuperacion de un host (usado por automation/autoheal_bot.py tras remediar).
router.post('/:id/recover', requireApiKey, (req, res, next) => {
  const host = store.getHost(req.params.id);
  if (!host) return next(new ApiError(404, `Host ${req.params.id} no existe`));
  const actor = req.body.actor || 'operador';
  const message = req.body.message || `${host.name} fue restaurado manualmente.`;
  transition(host, 'up', { actor, message });
  store.pushHistory(host);
  store.bus.emit('host:update', host);
  res.json(serialize(host));
});

module.exports = router;
