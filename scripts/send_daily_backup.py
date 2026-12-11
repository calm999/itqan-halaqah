#!/usr/bin/env python3
"""Daily end-of-day backup script for Itqan Halaqah DB.

Fetches the latest synced JSON state from Supabase (or reads a local JSON file),
stores a dated snapshot in backups/itqan-backup-YYYY-MM-DD.json, and sends an email
summary + JSON attachment via SMTP.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import smtplib
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage
from pathlib import Path


def fetch_supabase_state(supabase_url: str, anon_key: str, room_id: str) -> dict | None:
    base = supabase_url.rstrip("/")
    query = urllib.parse.urlencode(
        {"room_id": f"eq.{room_id}", "select": "room_id,state,updated_at"}
    )
    url = f"{base}/rest/v1/itqan_sync?{query}"
    req = urllib.request.Request(
        url,
        headers={
            "apikey": anon_key,
            "Authorization": f"Bearer {anon_key}",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        rows = json.loads(resp.read().decode("utf-8"))
        if isinstance(rows, list) and rows and isinstance(rows[0].get("state"), dict):
            return rows[0]["state"]
    return None


def compute_stats(db: dict, today: str) -> dict:
    students = db.get("students") or []
    sessions = db.get("sessions") or []
    circles = db.get("circles") or []
    teachers = db.get("teachers") or []
    exams = db.get("exams") or []
    archived = db.get("archivedStudents") or []
    today_sessions = [s for s in sessions if s.get("date") == today]
    today_pages = sum(float(s.get("pagesRecited") or 0) for s in today_sessions)
    total_pages = sum(float(s.get("pagesRecited") or 0) for s in sessions)
    marked_mistakes = sum(
        sum(len(entries or {}) for entries in (st.get("mushafMistakes") or {}).values())
        for st in students
    )
    return {
        "date": today,
        "circles": len(circles),
        "teachers": len(teachers),
        "students": len(students),
        "archived_students": len(archived),
        "sessions": len(sessions),
        "today_sessions": len(today_sessions),
        "today_pages": round(today_pages, 2),
        "total_pages": round(total_pages, 2),
        "exams": len(exams),
        "marked_mistakes": marked_mistakes,
        "revision": db.get("revision", 1),
    }


def build_email_body(stats: dict, backup_filename: str) -> tuple[str, str]:
    today = stats["date"]
    subject = f"النسخة الاحتياطية اليومية لمنصة إتقان | Itqan Daily DB Backup — {today}"
    body = (
        f"السلام عليكم ورحمة الله وبركاته،\n\n"
        f"التقرير والنسخة الاحتياطية اليومية لمنصة إتقان لحلقات تحفيظ القرآن الكريم ({today}):\n"
        f"- عدد الحلقات: {stats['circles']}\n"
        f"- عدد المعلمين: {stats['teachers']}\n"
        f"- الطلاب النشطون: {stats['students']} (الأرشيف: {stats['archived_students']})\n"
        f"- إجمالي جلسات التسميع: {stats['sessions']} ({stats['total_pages']} صفحة)\n"
        f"- جلسات اليوم ({today}): {stats['today_sessions']} جلسة ({stats['today_pages']} صفحة)\n"
        f"- الاختبارات المسجلة: {stats['exams']}\n"
        f"- مواضع أخطاء المصحف المحفوظة للمتابعة: {stats['marked_mistakes']}\n"
        f"- رقم مراجعة قاعدة البيانات: {stats['revision']}\n\n"
        f"---\n"
        f"Daily Itqan Quran Circle Database Backup ({today})\n"
        f"Circles: {stats['circles']} | Teachers: {stats['teachers']} | Students: {stats['students']}\n"
        f"Total Sessions: {stats['sessions']} ({stats['total_pages']} pages) | Today: {stats['today_sessions']} ({stats['today_pages']} pages)\n"
        f"Attached JSON backup file: {backup_filename}\n"
    )
    return subject, body


def send_smtp_email(
    *,
    host: str,
    port: int,
    user: str,
    password: str,
    recipient: str,
    subject: str,
    body: str,
    attachment_path: Path,
) -> None:
    msg = EmailMessage()
    msg["From"] = user
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(body)
    msg.add_attachment(
        attachment_path.read_bytes(),
        maintype="application",
        subtype="json",
        filename=attachment_path.name,
    )

    context = ssl.create_default_context()
    if port == 465:
        with smtplib.SMTP_SSL(host, port, context=context, timeout=30) as server:
            if user and password:
                server.login(user, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=30) as server:
            server.ehlo()
            server.starttls(context=context)
            server.ehlo()
            if user and password:
                server.login(user, password)
            server.send_message(msg)


def main() -> int:
    parser = argparse.ArgumentParser(description="Save daily Itqan backup JSON and email it.")
    parser.add_argument("--input", help="Optional local database JSON path", default="")
    parser.add_argument("--output-dir", help="Directory to store dated JSON backup", default="backups")
    parser.add_argument("--dry-run", action="store_true", help="Write backup & print email summary without SMTP send")
    args = parser.parse_args()

    today = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    db: dict | None = None

    sup_url = os.environ.get("SUPABASE_URL", "").strip()
    sup_key = os.environ.get("SUPABASE_ANON_KEY", "").strip()
    sync_room = os.environ.get("SYNC_ROOM", "itqan_main").strip() or "itqan_main"

    if sup_url and sup_key:
        try:
            db = fetch_supabase_state(sup_url, sup_key, sync_room)
            if db:
                print(f"Fetched synced database state from Supabase room '{sync_room}'.")
        except (urllib.error.URLError, json.JSONDecodeError, OSError) as exc:
            print(f"Warning: Supabase pull failed ({exc}); falling back to local JSON if available.", file=sys.stderr)

    candidate_paths = [
        Path(args.input) if args.input else None,
        Path("data/itqan-db.json"),
    ]
    if db is None:
        for p in candidate_paths:
            if p and p.is_file():
                db = json.loads(p.read_text(encoding="utf-8"))
                print(f"Loaded database JSON from {p}.")
                break

    if db is None:
        if args.dry_run:
            db = {
                "version": 6,
                "revision": 1,
                "circles": [],
                "teachers": [],
                "students": [],
                "sessions": [],
                "exams": [],
                "archivedStudents": [],
            }
            print("Dry-run: initialized minimal placeholder schema since no live DB file was provided.")
        else:
            print("Error: No database source found (set SUPABASE_URL/SUPABASE_ANON_KEY or provide data/itqan-db.json).", file=sys.stderr)
            return 1

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / f"itqan-backup-{today}.json"
    out_file.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote daily backup snapshot: {out_file}")

    stats = compute_stats(db, today)
    subject, body = build_email_body(stats, out_file.name)

    recipient = os.environ.get("BACKUP_RECIPIENT_EMAIL", "").strip() or (db.get("backupSettings") or {}).get("recipientEmail", "").strip()
    smtp_host = os.environ.get("SMTP_HOST", "").strip()
    smtp_port = int(os.environ.get("SMTP_PORT", "587") or "587")
    smtp_user = os.environ.get("SMTP_USER", "").strip()
    smtp_pass = os.environ.get("SMTP_PASS", "").strip()

    if args.dry_run or not (smtp_host and recipient):
        print("--- DRY RUN / SKIPPED SMTP ---")
        print(f"Recipient: {recipient or '(not set)'}")
        print(f"Subject: {subject}")
        print(body)
        return 0

    send_smtp_email(
        host=smtp_host,
        port=smtp_port,
        user=smtp_user or recipient,
        password=smtp_pass,
        recipient=recipient,
        subject=subject,
        body=body,
        attachment_path=out_file,
    )
    print(f"Daily backup email sent successfully to {recipient}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
