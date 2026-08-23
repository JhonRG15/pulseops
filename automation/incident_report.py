#!/usr/bin/env python3
"""Genera el reporte post-incidente / resumen operativo del dia.

Exporta un CSV con todos los incidentes (abiertos y resueltos) y distribuye
un resumen ejecutivo por correo. El envio esta en modo "dry run" por
defecto para poder probar el proyecto sin credenciales SMTP reales.

Uso:
    python incident_report.py
    python incident_report.py --send --to sre-lead@empresa.com
"""

import argparse
import csv
import os
import smtplib
import sys
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import requests

from common import BASE_URL, log

REPORTS_DIR = os.path.join(os.path.dirname(__file__), "reports")


def fetch_data():
    incidents = requests.get(f"{BASE_URL}/incidents", timeout=10)
    incidents.raise_for_status()
    stats = requests.get(f"{BASE_URL}/stats/summary", timeout=10)
    stats.raise_for_status()
    return incidents.json()["incidents"], stats.json()


def write_csv(incidents):
    os.makedirs(REPORTS_DIR, exist_ok=True)
    filename = os.path.join(REPORTS_DIR, f"incidentes_{datetime.now().strftime('%Y-%m-%d_%H%M')}.csv")
    with open(filename, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["ID", "Host", "Severidad", "Estado", "Abierto", "Resuelto", "MTTR (min)"])
        for i in incidents:
            writer.writerow([i["id"], i["hostName"], i["severity"], i["status"], i["openedAt"], i["resolvedAt"] or "", i["mttrMinutes"] or ""])
    return filename


def build_summary_text(stats):
    lines = [
        f"Resumen operativo de PulseOps - {datetime.now().strftime('%d/%m/%Y %H:%M')}",
        f"Hosts monitoreados: {stats['hostsMonitored']}",
        f"Uptime promedio: {stats['avgUptimePercent']}%",
        f"Incidentes abiertos: {stats['openIncidents']}",
        f"Incidentes hoy: {stats['incidentsToday']}",
        f"MTTR promedio: {stats['avgMttrMinutes']} minutos",
        "",
        "Hosts por estado: " + ", ".join(f"{k}={v}" for k, v in stats["hostsByStatus"].items()),
        "Incidentes por severidad: " + ", ".join(f"{k}={v}" for k, v in stats["incidentsBySeverity"].items()),
    ]
    return "\n".join(lines)


def send_email(to_address, subject, body, attachment_path, dry_run):
    if dry_run:
        log("[DRY-RUN] Se enviaria un correo con este contenido:")
        print("-" * 60)
        print(f"Para: {to_address}\nAsunto: {subject}\n\n{body}\nAdjunto: {attachment_path}")
        print("-" * 60)
        return

    host = os.environ["SMTP_HOST"]
    port = int(os.environ.get("SMTP_PORT", "587"))
    user = os.environ["SMTP_USER"]
    password = os.environ["SMTP_PASSWORD"]

    msg = MIMEMultipart()
    msg["From"] = user
    msg["To"] = to_address
    msg["Subject"] = subject
    msg.attach(MIMEText(body, "plain"))

    with smtplib.SMTP(host, port) as server:
        server.starttls()
        server.login(user, password)
        server.sendmail(user, [to_address], msg.as_string())
    log(f"Correo enviado a {to_address}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--send", action="store_true", help="Envia el correo de verdad (requiere variables SMTP_*)")
    parser.add_argument("--to", default="sre-lead@empresa.local", help="Destinatario del reporte")
    args = parser.parse_args()

    try:
        incidents, stats = fetch_data()
    except requests.exceptions.ConnectionError:
        log(f"No se pudo conectar a {BASE_URL}. Asegurate de que el backend este corriendo (npm start).")
        sys.exit(1)

    csv_path = write_csv(incidents)
    log(f"Reporte CSV generado en {csv_path}")

    summary = build_summary_text(stats)
    send_email(args.to, "Resumen operativo diario - PulseOps", summary, csv_path, dry_run=not args.send)
