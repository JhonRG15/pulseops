// Flota simulada de infraestructura. "criticality" determina la severidad
// del incidente que se abre cuando el host falla (Sev1 = mas critico).

const FLEET = [
  { id: 'gw-01', name: 'API Gateway', type: 'gateway', ip: '10.0.1.10', criticality: 'Critica', baseLatency: 25 },
  { id: 'db-01', name: 'Base de Datos Principal', type: 'database', ip: '10.0.2.20', criticality: 'Critica', baseLatency: 15 },
  { id: 'auth-01', name: 'Servicio de Autenticacion', type: 'auth', ip: '10.0.1.15', criticality: 'Alta', baseLatency: 40 },
  { id: 'cache-01', name: 'Cache Redis', type: 'cache', ip: '10.0.2.25', criticality: 'Alta', baseLatency: 5 },
  { id: 'lb-01', name: 'Balanceador de Carga', type: 'loadbalancer', ip: '10.0.1.5', criticality: 'Alta', baseLatency: 10 },
  { id: 'queue-01', name: 'Cola de Mensajes', type: 'queue', ip: '10.0.3.30', criticality: 'Media', baseLatency: 20 },
  { id: 'pay-01', name: 'Servicio de Pagos', type: 'payments', ip: '10.0.4.40', criticality: 'Critica', baseLatency: 60 },
  { id: 'cdn-01', name: 'CDN / Almacenamiento', type: 'storage', ip: '10.0.5.50', criticality: 'Media', baseLatency: 35 },
];

const CRITICALITY_TO_SEVERITY = { Critica: 'Sev1', Alta: 'Sev2', Media: 'Sev3', Baja: 'Sev4' };

module.exports = { FLEET, CRITICALITY_TO_SEVERITY };
