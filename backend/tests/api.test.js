const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app } = require('../src/server');

const API_KEY = 'demo-key-2026';

test('GET /api/health responde ok', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('GET /api/hosts devuelve la flota completa con uptime', async () => {
  const res = await request(app).get('/api/hosts');
  assert.equal(res.status, 200);
  assert.ok(res.body.count >= 8);
  assert.ok(res.body.hosts.every((h) => typeof h.uptimePercent === 'number'));
});

test('POST /api/hosts/:id/chaos sin api key es rechazado', async () => {
  const res = await request(app).post('/api/hosts/db-01/chaos').send({ status: 'down' });
  assert.equal(res.status, 401);
});

test('chaos -> abre incidente; recover -> lo resuelve (flujo completo)', async () => {
  const chaos = await request(app).post('/api/hosts/db-01/chaos').set('x-api-key', API_KEY).send({ status: 'down' });
  assert.equal(chaos.status, 200);
  assert.equal(chaos.body.status, 'down');

  const openList = await request(app).get('/api/incidents').query({ status: 'Abierto', hostId: 'db-01' });
  assert.equal(openList.body.count, 1);
  const incidentId = openList.body.incidents[0].id;
  assert.equal(openList.body.incidents[0].severity, 'Sev1'); // db-01 es Critica

  const action = await request(app)
    .post(`/api/incidents/${incidentId}/actions`)
    .set('x-api-key', API_KEY)
    .send({ actor: 'autoheal_bot.py', message: 'Reiniciando servicio...' });
  assert.equal(action.status, 201);
  assert.equal(action.body.timeline.length, 2);

  const recover = await request(app).post('/api/hosts/db-01/recover').set('x-api-key', API_KEY);
  assert.equal(recover.status, 200);
  assert.equal(recover.body.status, 'up');

  const incidentAfter = await request(app).get(`/api/incidents/${incidentId}`);
  assert.equal(incidentAfter.body.status, 'Resuelto');
  assert.ok(incidentAfter.body.mttrMinutes >= 0);
});

test('GET /api/stats/summary refleja el incidente resuelto', async () => {
  const res = await request(app).get('/api/stats/summary');
  assert.equal(res.status, 200);
  assert.ok(res.body.hostsMonitored >= 8);
  assert.ok(res.body.incidentsBySeverity.Sev1 >= 1);
});

test('GET /api/incidents/:id con id inexistente devuelve 404', async () => {
  const res = await request(app).get('/api/incidents/999999');
  assert.equal(res.status, 404);
});
