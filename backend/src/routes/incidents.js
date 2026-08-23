const express = require('express');
const store = require('../engine/store');
const { requireApiKey } = require('../middleware/auth');
const { ApiError } = require('../middleware/errorHandler');

const router = express.Router();

router.get('/', (req, res) => {
  const { status, severity, hostId } = req.query;
  const incidents = store.listIncidents({ status, severity, hostId });
  res.json({ count: incidents.length, incidents });
});

router.get('/:id', (req, res, next) => {
  const incident = store.getIncident(req.params.id);
  if (!incident) return next(new ApiError(404, `Incidente ${req.params.id} no existe`));
  res.json(incident);
});

// Registra un paso de remediacion en la bitacora del incidente (usado por autoheal_bot.py).
router.post('/:id/actions', requireApiKey, (req, res, next) => {
  const { actor, message } = req.body;
  if (!actor || !message) return next(new ApiError(400, 'actor y message son obligatorios'));
  const incident = store.addTimelineEntry(req.params.id, actor, message);
  if (!incident) return next(new ApiError(404, `Incidente ${req.params.id} no existe`));
  res.status(201).json(incident);
});

router.patch('/:id', requireApiKey, (req, res, next) => {
  const incident = store.getIncident(req.params.id);
  if (!incident) return next(new ApiError(404, `Incidente ${req.params.id} no existe`));
  if (req.body.status === 'Resuelto') {
    store.resolveIncident(incident.id, req.body.actor || 'operador');
  }
  res.json(incident);
});

module.exports = router;
