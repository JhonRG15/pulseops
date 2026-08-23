"""Configuracion compartida por los bots de automatizacion de PulseOps."""

import os

BASE_URL = os.environ.get("PULSEOPS_BASE_URL", "http://localhost:4100/api")
API_KEY = os.environ.get("PULSEOPS_API_KEY", "demo-key-2026")

HEADERS = {"Content-Type": "application/json", "x-api-key": API_KEY}


def log(message):
    from datetime import datetime

    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {message}")
