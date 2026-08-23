#!/usr/bin/env python3
"""Inyector de fallas bajo demanda, al estilo "Chaos Engineering".

Sirve para demostrar el flujo completo en vivo: correr este script tira un
host, el dashboard lo muestra caido al instante (via WebSocket) y abre un
incidente; luego autoheal_bot.py lo detecta y lo repara solo.

Uso:
    python chaos_monkey.py --list
    python chaos_monkey.py --host db-01
    python chaos_monkey.py --host pay-01 --status degraded
    python chaos_monkey.py --random
"""

import argparse
import random
import sys

import requests

from common import BASE_URL, HEADERS, log


def list_hosts():
    resp = requests.get(f"{BASE_URL}/hosts", timeout=10)
    resp.raise_for_status()
    return resp.json()["hosts"]


def trigger_chaos(host_id, status):
    resp = requests.post(f"{BASE_URL}/hosts/{host_id}/chaos", headers=HEADERS, json={"status": status}, timeout=10)
    resp.raise_for_status()
    return resp.json()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--host", help="ID del host a afectar (ver --list)")
    parser.add_argument("--status", default="down", choices=["down", "degraded"], help="Tipo de falla a simular")
    parser.add_argument("--list", action="store_true", help="Lista los hosts disponibles y su estado actual")
    parser.add_argument("--random", action="store_true", help="Elige un host operativo al azar y lo tira")
    args = parser.parse_args()

    try:
        if args.list:
            for h in list_hosts():
                log(f"{h['id']:10s} {h['name']:30s} estado={h['status']:9s} criticidad={h['criticality']}")
            sys.exit(0)

        if args.random:
            candidates = [h for h in list_hosts() if h["status"] == "up"]
            if not candidates:
                log("No hay hosts operativos para afectar en este momento.")
                sys.exit(0)
            target = random.choice(candidates)
        elif args.host:
            target = next((h for h in list_hosts() if h["id"] == args.host), None)
            if not target:
                log(f"No existe un host con id '{args.host}'. Usa --list para verlos.")
                sys.exit(1)
        else:
            parser.print_help()
            sys.exit(1)

        result = trigger_chaos(target["id"], args.status)
        log(f"Falla inyectada en {result['name']} -> estado={result['status']}. Revisa el dashboard en vivo.")
    except requests.exceptions.ConnectionError:
        log(f"No se pudo conectar a {BASE_URL}. Asegurate de que el backend este corriendo (npm start).")
        sys.exit(1)
