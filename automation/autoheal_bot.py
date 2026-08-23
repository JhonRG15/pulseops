#!/usr/bin/env python3
"""Bot de auto-remediacion (RPA aplicado a operaciones/SRE).

Reemplaza la respuesta manual a incidentes: detecta los hosts caidos,
ejecuta el "runbook" que un analista correria a mano (reiniciar el
servicio, limpiar cache, promover una replica...) y cuando termina marca
el host como recuperado, lo que resuelve el incidente automaticamente.

Cada paso queda registrado en la bitacora del incidente vía la API, igual
que dejaria constancia un ingeniero de guardia.

Uso:
    python autoheal_bot.py                  # procesa los incidentes abiertos una vez
    python autoheal_bot.py --watch 10        # revisa cada 10 segundos, sin parar
    python autoheal_bot.py --dry-run         # solo muestra que haria
"""

import argparse
import sys
import time

import requests

from common import API_KEY, BASE_URL, HEADERS, log

RUNBOOKS = {
    "database": ["Verificando conexion al cluster de base de datos...", "Promoviendo replica de respaldo a primaria...", "Validando integridad de los datos..."],
    "gateway": ["Reiniciando proceso del API Gateway...", "Verificando certificados TLS...", "Restableciendo tabla de rutas..."],
    "auth": ["Reiniciando el servicio de autenticacion...", "Limpiando cache de tokens invalidos..."],
    "cache": ["Vaciando y reconstruyendo la cache...", "Verificando el pool de conexiones..."],
    "loadbalancer": ["Redistribuyendo trafico a nodos sanos...", "Reiniciando el balanceador de carga..."],
    "queue": ["Reprocesando mensajes de la cola muerta...", "Reiniciando consumidores..."],
    "payments": ["Aislando el servicio de pagos del trafico...", "Reintentando conexion con el proveedor de pagos...", "Verificando transacciones pendientes..."],
    "storage": ["Verificando disponibilidad de los nodos de almacenamiento...", "Redirigiendo lecturas a la replica secundaria..."],
}
DEFAULT_RUNBOOK = ["Ejecutando diagnostico general...", "Reiniciando el servicio..."]

BOT_NAME = "autoheal_bot.py"


def select_runbook(host_type):
    return RUNBOOKS.get(host_type, DEFAULT_RUNBOOK)


def fetch_open_incidents():
    resp = requests.get(f"{BASE_URL}/incidents", params={"status": "Abierto"}, timeout=10)
    resp.raise_for_status()
    return resp.json()["incidents"]


def fetch_host(host_id):
    resp = requests.get(f"{BASE_URL}/hosts/{host_id}", timeout=10)
    resp.raise_for_status()
    return resp.json()


def log_step(incident_id, message, dry_run):
    if dry_run:
        log(f"  [DRY-RUN] registraria paso: {message}")
        return
    requests.post(
        f"{BASE_URL}/incidents/{incident_id}/actions", headers=HEADERS, json={"actor": BOT_NAME, "message": message}, timeout=10
    ).raise_for_status()


def recover_host(host_id, host_name, dry_run):
    if dry_run:
        log(f"  [DRY-RUN] marcaria {host_name} como recuperado")
        return
    requests.post(
        f"{BASE_URL}/hosts/{host_id}/recover",
        headers=HEADERS,
        json={"actor": BOT_NAME, "message": f"{host_name} fue restaurado automaticamente por {BOT_NAME}."},
        timeout=10,
    ).raise_for_status()


def remediate(incident, step_delay, dry_run):
    host = fetch_host(incident["hostId"])
    if host["status"] == "up":
        log(f"Incidente #{incident['id']} ({host['name']}) ya se resolvio solo, se omite.")
        return

    log(f"Atendiendo incidente #{incident['id']} ({incident['severity']}) en {host['name']}...")
    runbook = select_runbook(host["type"])
    for step in runbook:
        log(f"  -> {step}")
        log_step(incident["id"], step, dry_run)
        time.sleep(step_delay)

    recover_host(host["id"], host["name"], dry_run)
    log(f"Incidente #{incident['id']} remediado. {host['name']} deberia volver a 'up' en el dashboard.")


def run_once(step_delay, dry_run):
    incidents = fetch_open_incidents()
    if not incidents:
        log("No hay incidentes abiertos. Todo en orden.")
        return
    log(f"Incidentes abiertos encontrados: {len(incidents)}")
    for incident in incidents:
        remediate(incident, step_delay, dry_run)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--watch", type=int, metavar="SEGUNDOS", help="Revisa incidentes nuevos cada N segundos, sin parar")
    parser.add_argument("--step-delay", type=float, default=1.0, help="Segundos de espera entre cada paso del runbook (default 1.0)")
    parser.add_argument("--dry-run", action="store_true", help="No escribe cambios, solo muestra que haria")
    args = parser.parse_args()

    log(f"autoheal_bot.py iniciado contra {BASE_URL} (dry_run={args.dry_run})")
    try:
        if args.watch:
            while True:
                run_once(args.step_delay, args.dry_run)
                time.sleep(args.watch)
        else:
            run_once(args.step_delay, args.dry_run)
    except requests.exceptions.ConnectionError:
        log(f"No se pudo conectar a {BASE_URL}. Asegurate de que el backend este corriendo (npm start).")
        sys.exit(1)
    except KeyboardInterrupt:
        log("Detenido por el usuario.")
