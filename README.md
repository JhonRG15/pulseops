# PulseOps

> Plataforma de monitoreo de infraestructura en tiempo real (WebSockets) con deteccion automatica de incidentes y bots de auto-remediacion en Python. Incluye un inyector de fallas tipo "Chaos Engineering" para demostrar el flujo completo en vivo: **falla -> incidente -> el bot lo repara solo**, todo visible en el dashboard al instante.

[![CI](https://github.com/JhonRG15/pulseops/actions/workflows/ci.yml/badge.svg)](https://github.com/JhonRG15/pulseops/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/Node.js-18%2B-3ddc97?logo=node.js&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-realtime-black?logo=socket.io&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.9%2B-5b8cff?logo=python&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-yellow)

## Demo en 30 segundos

Con el proyecto corriendo (ver [Puesta en marcha](#puesta-en-marcha-rapida)), abre el dashboard y en otra terminal:

```bash
cd automation
python chaos_monkey.py --host db-01      # tira la base de datos -> el nodo se pone rojo al instante
python autoheal_bot.py                   # detecta el incidente, ejecuta el runbook y lo repara solo
```

Todo el flujo se ve en vivo en el navegador sin recargar la pagina: el nodo cambia de color, aparece el incidente en el panel lateral con severidad Sev1-Sev4, y la bitacora de remediacion se llena paso a paso hasta que el host vuelve a "operativo".

## Por que este proyecto

| Rol | Donde se ve en este repo |
|---|---|
| **Desarrollador Backend Junior** | API REST + servidor de WebSockets (Socket.IO) en Node.js/Express ([backend/](backend)): arquitectura orientada a eventos, motor de simulacion desacoplado del transporte, tests automatizados. |
| **Desarrollador Web Junior** | Dashboard en tiempo real ([frontend/](frontend)): topologia de red animada en SVG generado dinamicamente, graficas con Chart.js, actualizacion en vivo sin recargar via WebSockets. |
| **Soporte Tecnico / Analista de Sistemas Junior** | Dominio de operaciones/SRE: incidentes, severidad (Sev1-Sev4), MTTR, uptime, bitacora de remediacion — el vocabulario real de un centro de operaciones. |
| **Analista de Automatizacion de Procesos / RPA Junior** | `autoheal_bot.py` ejecuta "runbooks" de remediacion por tipo de servicio y deja registro de cada paso, exactamente como automatizaria un analista RPA la respuesta a incidentes repetitivos. |

## Arquitectura

```mermaid
flowchart LR
    subgraph Cliente[Dashboard - navegador]
        FE[Topologia SVG en vivo<br/>+ graficas Chart.js]
    end

    subgraph Servidor[Backend - Node.js/Express + Socket.IO]
        ENGINE[Motor de monitoreo<br/>simula latencia y fallas]
        STORE[(Estado en memoria<br/>hosts + incidentes)]
        WS[Socket.IO]
        API[API REST]
        ENGINE --> STORE
        STORE --> WS
        API --> STORE
    end

    subgraph Bots[Bots RPA - Python]
        CHAOS[chaos_monkey.py<br/>inyecta fallas bajo demanda]
        HEAL[autoheal_bot.py<br/>ejecuta runbooks y repara]
        REPORT[incident_report.py<br/>reporte + correo]
    end

    WS -- eventos en vivo --> FE
    CHAOS -- HTTP/JSON --> API
    HEAL -- HTTP/JSON --> API
    REPORT -- HTTP/JSON --> API
```

## Funcionalidades

- **Motor de monitoreo en tiempo real**: simula 8 servicios de infraestructura (gateway, base de datos, cache, auth, balanceador, cola, pagos, storage) con latencia variable y fallas ocasionales, sin necesitar infraestructura externa.
- **Topologia animada**: cada host es un nodo SVG que cambia de color y pulsa segun su estado (operativo / degradado / caido), conectado a un nodo central de trafico.
- **Deteccion automatica de incidentes**: al caer un host se abre un incidente con severidad Sev1-Sev4 segun su criticidad, visible al instante via WebSocket.
- **Bitacora de remediacion**: cada incidente lleva un timeline con quien hizo que y cuando (motor, bot o un operador).
- **`chaos_monkey.py`**: inyecta fallas bajo demanda para poder demostrar el flujo completo en cualquier momento (`--host`, `--random`, `--list`).
- **`autoheal_bot.py`**: detecta incidentes abiertos, ejecuta un runbook especifico por tipo de servicio (ej. "promover replica" para bases de datos, "vaciar cache" para Redis) y resuelve el incidente automaticamente, dejando constancia de cada paso.
- **`incident_report.py`**: exporta un CSV con todos los incidentes y un resumen ejecutivo (uptime, MTTR, incidentes por severidad), con envio por correo en modo dry-run por defecto.
- **Dashboard con metricas en vivo**: uptime promedio, incidentes abiertos, MTTR promedio, incidentes del dia.
- **Tests automatizados** en backend (`node:test` + Supertest) y automatizacion (Pytest), con CI en GitHub Actions.

## Stack tecnico

- **Backend**: Node.js, Express, Socket.IO, arquitectura basada en eventos (EventEmitter desacopla el motor de simulacion del transporte WebSocket).
- **Frontend**: HTML, CSS y JavaScript sin frameworks, SVG generado dinamicamente para la topologia, Chart.js para graficas de latencia.
- **Automatizacion**: Python 3, `requests` para consumir la API REST como lo haria cualquier herramienta RPA.
- **Testing**: `node:test` + Supertest (backend), Pytest (automatizacion).
- **CI/CD**: GitHub Actions.

## Puesta en marcha rapida

Requisitos: Node.js 18+ y Python 3.9+.

```bash
git clone https://github.com/JhonRG15/pulseops.git
cd pulseops/backend
npm install
npm start
```

Abre **http://localhost:4100** — el dashboard se conecta por WebSocket automaticamente y empieza a mostrar la simulacion en vivo (los hosts fallan y se recuperan solos ocasionalmente, incluso sin tocar nada).

### Bots de automatizacion

Con el backend corriendo, en otra terminal:

```bash
cd automation
python -m venv .venv
.venv/Scripts/activate        # En macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

python chaos_monkey.py --list             # ver el estado de todos los hosts
python chaos_monkey.py --host pay-01      # simular una caida
python autoheal_bot.py --watch 10         # atiende incidentes cada 10s, sin parar
python incident_report.py                 # genera el reporte del dia
```

### Pruebas

```bash
# Backend
cd backend && npm test

# Automatizacion
cd automation && pip install -r requirements-dev.txt && pytest -q
```

## Referencia de la API

Base URL: `http://localhost:4100/api` · Las operaciones de escritura requieren `x-api-key: demo-key-2026`.

| Metodo | Ruta | Descripcion |
|---|---|---|
| GET | `/health` | Estado del servicio. |
| GET | `/hosts` | Lista los hosts monitoreados con su estado y uptime. |
| GET | `/hosts/:id` | Detalle de un host, incluye historial de latencia. |
| POST | `/hosts/:id/chaos` | Inyecta una falla simulada (`{"status": "down"\|"degraded"}`). |
| POST | `/hosts/:id/recover` | Fuerza la recuperacion de un host y resuelve su incidente. |
| GET | `/incidents` | Lista incidentes. Filtros: `status`, `severity`, `hostId`. |
| GET | `/incidents/:id` | Detalle de un incidente, incluye bitacora completa. |
| POST | `/incidents/:id/actions` | Agrega un paso a la bitacora de remediacion. |
| PATCH | `/incidents/:id` | Marca un incidente como resuelto manualmente. |
| GET | `/stats/summary` | Uptime promedio, MTTR, incidentes abiertos/hoy, desglose por severidad. |

**Eventos WebSocket** emitidos por el servidor: `snapshot` (estado inicial al conectar), `host:update`, `incident:created`, `incident:updated`, `incident:resolved`.

## Estructura del proyecto

```
pulseops/
├── backend/
│   ├── src/
│   │   ├── engine/      motor de simulacion (hosts, store, monitor)
│   │   ├── routes/      hosts, incidentes, estadisticas
│   │   ├── middleware/  autenticacion, manejo de errores
│   │   └── server.js    Express + Socket.IO
│   └── tests/
├── frontend/             Dashboard en tiempo real (HTML/CSS/JS)
├── automation/           Bots RPA en Python
│   └── tests/
└── .github/workflows/    CI
```

## Decisiones de diseño

- **Estado en memoria, no en disco**: PulseOps simula infraestructura en vivo; persistir el estado no aporta nada a la demo y reiniciar el servidor vuelve a un estado limpio, ideal para practicar el flujo cuantas veces se quiera.
- **El motor de simulacion no conoce Socket.IO**: emite eventos a un `EventEmitter` interno (`store.bus`) y es `server.js` quien los reenvia por WebSocket. Así el motor se podria conectar a health-checks reales sin tocar el transporte.
- **Los bots hablan HTTP con la API**, nunca acceden al estado interno directamente — se comportan igual que si estuvieran automatizando un sistema de terceros.
- **Runbooks por tipo de servicio**: cada tipo de host tiene sus propios pasos de remediacion (`automation/autoheal_bot.py`), reflejando que "reiniciar el servicio" no es igual para una base de datos que para una cache.

## Posibles mejoras

- Reemplazar el motor de simulacion por health-checks HTTP/TCP reales.
- Persistir el historial de incidentes para analisis de tendencias a largo plazo.
- Politicas de escalamiento (notificar a un humano si el bot no logra resolver el incidente tras N intentos).
- Autenticacion de usuarios reales y roles (operador / administrador).

## Autor

Jhon Ruiz — [lauravictoriapolo@gmail.com](mailto:lauravictoriapolo@gmail.com)

## Licencia

MIT. Ver [LICENSE](LICENSE).
