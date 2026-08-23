require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const hostsRouter = require('./routes/hosts');
const incidentsRouter = require('./routes/incidents');
const statsRouter = require('./routes/stats');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const store = require('./engine/store');
const { startMonitor } = require('./engine/monitor');

const PORT = process.env.PORT || 4100;
const TICK_MS = Number(process.env.TICK_MS || 4000);

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()), timestamp: new Date().toISOString() });
});

app.use('/api/hosts', hostsRouter);
app.use('/api/incidents', incidentsRouter);
app.use('/api/stats', statsRouter);

app.use(express.static(path.join(__dirname, '..', '..', 'frontend')));

app.use(notFoundHandler);
app.use(errorHandler);

const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

io.on('connection', (socket) => {
  socket.emit('snapshot', { hosts: store.listHosts(), incidents: store.listIncidents() });
});

store.bus.on('host:update', (host) => io.emit('host:update', host));
store.bus.on('incident:created', (incident) => io.emit('incident:created', incident));
store.bus.on('incident:updated', (incident) => io.emit('incident:updated', incident));
store.bus.on('incident:resolved', (incident) => io.emit('incident:resolved', incident));

if (require.main === module) {
  startMonitor(TICK_MS);
  httpServer.listen(PORT, () => {
    console.log(`PulseOps escuchando en http://localhost:${PORT}`);
    console.log(`Motor de monitoreo activo (tick cada ${TICK_MS}ms)`);
  });
}

module.exports = { app, httpServer, io };
