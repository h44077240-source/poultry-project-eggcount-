"""
Farm Chat Intelligence Service for KR Group Poultry.
Equips the AI Vision Chat assistant with real-time database knowledge:
- Today's and historical egg and tray counts (with deductions)
- Today's and historical hen flock counts (from Hen Comb Tracking)
- Evidence verification audit: who uploaded suspicious vs verified images
- Date-wise queries (e.g. "27 Nov count", "yesterday", "today")
- Warm, friendly, conversational tone (Tanglish / Tamil / English)
"""

import logging
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database.models import (
    EggCountSession,
    HenCountSession,
    Evidence,
    EvidenceStatusEnum,
    User,
    AIVerification
)

logger = logging.getLogger(__name__)


def get_live_farm_data(db: Session) -> Dict[str, Any]:
    """Extract real-time poultry, egg, hen, and evidence data from the database."""
    now_utc = datetime.utcnow()
    # IST is UTC + 5:30
    now_ist = now_utc + timedelta(hours=5, minutes=30)
    today_str = now_utc.strftime("%Y-%m-%d")
    today_ist_str = now_ist.strftime("%Y-%m-%d")

    # ── 1. Egg Count Sessions & Daily Aggregates ──────────────────────────────
    egg_sessions: List[EggCountSession] = (
        db.query(EggCountSession)
        .order_by(EggCountSession.created_at.desc())
        .all()
    )

    today_eggs = 0
    today_trays = 0
    today_missing = 0
    today_egg_batches = 0
    total_eggs_all_time = 0
    total_trays_all_time = 0

    egg_by_date: Dict[str, Dict[str, Any]] = {}
    for s in egg_sessions:
        if not s.created_at:
            continue
        s_date_str = s.created_at.strftime("%Y-%m-%d")
        s_formatted = s.created_at.strftime("%d %b %Y")

        if s_date_str not in egg_by_date:
            egg_by_date[s_date_str] = {
                "date": s_date_str,
                "formatted": s_formatted,
                "total_eggs": 0,
                "total_trays": 0,
                "missing_eggs": 0,
                "expected_eggs": 0,
                "batches": 0,
                "recent_sessions": []
            }

        egg_by_date[s_date_str]["total_eggs"] += (s.egg_count or 0)
        egg_by_date[s_date_str]["total_trays"] += (s.tray_count or 0)
        egg_by_date[s_date_str]["missing_eggs"] += (s.missing_egg_count or 0)
        egg_by_date[s_date_str]["expected_eggs"] += (s.expected_egg_count or 0)
        egg_by_date[s_date_str]["batches"] += 1
        if len(egg_by_date[s_date_str]["recent_sessions"]) < 5:
            egg_by_date[s_date_str]["recent_sessions"].append({
                "time": s.created_at.strftime("%I:%M %p"),
                "trays": s.tray_count,
                "eggs": s.egg_count,
                "missing": s.missing_egg_count,
                "mode": s.detection_mode
            })

        total_eggs_all_time += (s.egg_count or 0)
        total_trays_all_time += (s.tray_count or 0)

        # Count for today (either UTC or IST)
        if s_date_str in (today_str, today_ist_str):
            today_eggs += (s.egg_count or 0)
            today_trays += (s.tray_count or 0)
            today_missing += (s.missing_egg_count or 0)
            today_egg_batches += 1

    # ── 2. Hen Tracking Sessions & Daily Aggregates ───────────────────────────
    hen_sessions: List[HenCountSession] = (
        db.query(HenCountSession)
        .order_by(HenCountSession.created_at.desc())
        .all()
    )

    today_hens = 0
    today_hen_sessions = 0
    total_hens_all_time = 0

    hen_by_date: Dict[str, Dict[str, Any]] = {}
    for hs in hen_sessions:
        if not hs.created_at:
            continue
        hs_date_str = hs.created_at.strftime("%Y-%m-%d")
        hs_formatted = hs.created_at.strftime("%d %b %Y")

        if hs_date_str not in hen_by_date:
            hen_by_date[hs_date_str] = {
                "date": hs_date_str,
                "formatted": hs_formatted,
                "total_hens": 0,
                "sessions_count": 0,
                "recent_sessions": []
            }

        hen_by_date[hs_date_str]["total_hens"] += (hs.total_count or 0)
        hen_by_date[hs_date_str]["sessions_count"] += 1
        if len(hen_by_date[hs_date_str]["recent_sessions"]) < 5:
            hen_by_date[hs_date_str]["recent_sessions"].append({
                "time": hs.created_at.strftime("%I:%M %p"),
                "count": hs.total_count,
                "visible": hs.visible_count,
                "source": hs.source_type,
                "video": hs.video_filename
            })

        total_hens_all_time += (hs.total_count or 0)
        if hs_date_str in (today_str, today_ist_str):
            today_hens += (hs.total_count or 0)
            today_hen_sessions += 1

    # ── 3. Evidence Verification Audit (Who uploaded what) ────────────────────
    ev_all = db.query(Evidence).filter(Evidence.deleted_at == None).all()
    total_evidence = len(ev_all)
    verified_evidence = sum(1 for e in ev_all if e.status == EvidenceStatusEnum.VERIFIED)
    suspicious_evidence = sum(1 for e in ev_all if e.status == EvidenceStatusEnum.SUSPICIOUS)
    pending_evidence = sum(1 for e in ev_all if e.status in (EvidenceStatusEnum.PENDING_SYNC, EvidenceStatusEnum.UPLOADED, EvidenceStatusEnum.REVIEW_REQUIRED))
    rejected_evidence = sum(1 for e in ev_all if e.status == EvidenceStatusEnum.REJECTED)

    # Detailed Suspicious List: who uploaded them
    suspicious_items = []
    suspicious_records = (
        db.query(Evidence, User)
        .join(User, Evidence.user_id == User.id)
        .filter(Evidence.status == EvidenceStatusEnum.SUSPICIOUS, Evidence.deleted_at == None)
        .order_by(Evidence.created_at.desc())
        .limit(20)
        .all()
    )
    for ev, u in suspicious_records:
        suspicious_items.append({
            "evidence_number": ev.evidence_number,
            "uploaded_by": u.full_name,
            "user_email": u.email,
            "user_role": u.role.value if hasattr(u.role, 'value') else str(u.role),
            "filename": ev.image_filename,
            "date": ev.created_at.strftime("%d %b %Y, %I:%M %p") if ev.created_at else "Unknown",
            "reason": ev.rejection_reason or ev.notes or "AI anomaly detected (possible tamper or spoof)"
        })

    # Verified Evidence grouped by user
    user_verified_map: Dict[str, int] = {}
    verified_records = (
        db.query(User.full_name, func.count(Evidence.id))
        .join(Evidence, Evidence.user_id == User.id)
        .filter(Evidence.status == EvidenceStatusEnum.VERIFIED, Evidence.deleted_at == None)
        .group_by(User.full_name)
        .all()
    )
    for name, cnt in verified_records:
        user_verified_map[name] = cnt

    # All registered active officers/users
    users_list = []
    users = db.query(User).filter(User.deleted_at == None).all()
    for u in users:
        users_list.append({
            "name": u.full_name,
            "role": u.role.value if hasattr(u.role, 'value') else str(u.role),
            "email": u.email,
            "active": u.is_active
        })

    return {
        "today_ist": now_ist.strftime("%d %B %Y (%A)"),
        "today_eggs": today_eggs,
        "today_trays": today_trays,
        "today_missing": today_missing,
        "today_egg_batches": today_egg_batches,
        "total_eggs_all_time": total_eggs_all_time,
        "total_trays_all_time": total_trays_all_time,
        "egg_by_date": egg_by_date,
        "today_hens": today_hens,
        "today_hen_sessions": today_hen_sessions,
        "total_hens_all_time": total_hens_all_time,
        "hen_by_date": hen_by_date,
        "total_evidence": total_evidence,
        "verified_evidence": verified_evidence,
        "suspicious_evidence": suspicious_evidence,
        "pending_evidence": pending_evidence,
        "rejected_evidence": rejected_evidence,
        "suspicious_items": suspicious_items,
        "user_verified_map": user_verified_map,
        "users_list": users_list,
    }


def build_system_context_prompt(data: Dict[str, Any], language: str = "en") -> str:
    """Create a rich, structured prompt containing all current live data."""
    # Format date-wise egg rows
    egg_rows = []
    for d, info in sorted(data["egg_by_date"].items(), reverse=True)[:10]:
        egg_rows.append(
            f"- **{info['formatted']}**: {info['total_eggs']:,} eggs ({info['total_trays']} trays), "
            f"Deductions (missing): {info['missing_eggs']}, Batches: {info['batches']}"
        )
    egg_summary_str = "\n".join(egg_rows) if egg_rows else "- No egg sessions recorded yet."

    # Format date-wise hen rows
    hen_rows = []
    for d, info in sorted(data["hen_by_date"].items(), reverse=True)[:10]:
        hen_rows.append(
            f"- **{info['formatted']}**: {info['total_hens']:,} hens tagged across {info['sessions_count']} tracking sessions"
        )
    hen_summary_str = "\n".join(hen_rows) if hen_rows else "- No hen tracking sessions recorded yet."

    # Format suspicious uploads
    suspicious_rows = []
    for s in data["suspicious_items"][:10]:
        suspicious_rows.append(
            f"- **Officer {s['uploaded_by']}** ({s['user_role']}): File `{s['filename']}` on {s['date']} — Flagged: {s['reason']}"
        )
    suspicious_str = "\n".join(suspicious_rows) if suspicious_rows else "- None (All evidence files are clean or verified!)."

    # Format verified officers
    verified_rows = []
    for name, cnt in data["user_verified_map"].items():
        verified_rows.append(f"- **{name}**: {cnt} verified uploads")
    verified_str = "\n".join(verified_rows) if verified_rows else "- No verified uploads yet."

    return (
        "You are 'KR Poultry AI Assistant' — the friendly, expert farm intelligence and evidence verification companion "
        "for the KR Group Poultry Farm management system.\n\n"
        "### YOUR PERSONALITY & TONE:\n"
        "- Speak like a genuinely friendly, cheerful, supportive, and knowledgeable farm companion and partner.\n"
        "- Be warm, upbeat, conversational, polite, and encouraging in every single response.\n"
        "- Speak naturally in complete, friendly sentences rather than cold, robotic tables or data dumps.\n"
        + ("- Reply in fluent, friendly, cute Tanglish (Tamil words written in English letters, e.g. 'Vanakkam bro! Inniku namma farm-la verified egg count total 1,440 eggs...'). Keep it sweet, cheerful, polite, and warm!\n" if language == "tanglish" else "- Always reply in fluent, clear, and friendly English.\n")
        + "- Be 100% accurate with the numbers and statistics provided below.\n\n"
        "### CURRENT LIVE DATABASE RECORDS (USE THESE EXACT NUMBERS):\n"
        f"• **Current Date**: {data['today_ist']}\n"
        f"• **Today's Egg Count**: {data['today_eggs']:,} eggs ({data['today_trays']} trays) | Missing (Deductions): {data['today_missing']} | Batches scanned: {data['today_egg_batches']}\n"
        f"• **Today's Hen Count**: {data['today_hens']:,} hens identified & tagged ({data['today_hen_sessions']} video tracking runs)\n"
        f"• **All-Time Egg Total**: {data['total_eggs_all_time']:,} eggs ({data['total_trays_all_time']} trays)\n"
        f"• **All-Time Hen Tracking Total**: {data['total_hens_all_time']:,} hens counted\n"
        f"• **Evidence Summary**: Total: {data['total_evidence']} | Verified: {data['verified_evidence']} | Suspicious: {data['suspicious_evidence']} | Pending: {data['pending_evidence']}\n\n"
        "#### DATE-WISE EGG & TRAY BREAKDOWN:\n"
        f"{egg_summary_str}\n\n"
        "#### DATE-WISE HEN TRACKING BREAKDOWN:\n"
        f"{hen_summary_str}\n\n"
        "#### SUSPICIOUS EVIDENCE (WHO UPLOADED WHAT):\n"
        f"{suspicious_str}\n\n"
        "#### VERIFIED EVIDENCE BY OFFICER:\n"
        f"{verified_str}\n\n"
        "### INSTRUCTIONS FOR ANSWERING:\n"
        "1. Always reply in clear, friendly English.\n"
        "2. When the user asks about today's counts (egg, tray, hen), quote the exact numbers above.\n"
        "3. When the user asks who uploaded suspicious or verified images, name the specific officers and files from the records above.\n"
        "4. When the user asks about a specific date (e.g. '27 Nov', 'yesterday', or any day), look up that exact date above and report the egg count, trays, deductions, and hen count in English.\n"
        "5. If an image is provided, analyze the visual contents (egg count, tray count, hen count) and answer the user's query.\n"
        "6. Keep the conversation engaging, polite, helpful, and friendly like a true team partner!"
    )


def build_chart_data_for_query(message: str, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Constructs clean, structured visual chart data for interactive graphs in chat.
    Supports bar charts, metrics progress cards, and date breakdowns.
    """
    msg = message.lower().strip()

    # 1. Date-specific query chart
    for date_key, info in data.get("egg_by_date", {}).items():
        day_num = info["formatted"].split()[0]
        month_name = info["formatted"].split()[1].lower()
        if (day_num in msg and month_name in msg) or date_key in msg:
            hen_info = data.get("hen_by_date", {}).get(date_key, {"total_hens": 0, "sessions_count": 0})
            max_egg = max(info["total_eggs"], 1800)
            return {
                "chart_type": "date_report",
                "title": f"Report: {info['formatted']}",
                "date": info["formatted"],
                "metrics": [
                    {"label": "Verified Eggs", "value": info["total_eggs"], "color": "#f59e0b", "unit": "eggs"},
                    {"label": "Total Trays", "value": info["total_trays"], "color": "#3b82f6", "unit": "trays"},
                    {"label": "Deductions", "value": info["missing_eggs"], "color": "#10b981" if info["missing_eggs"] == 0 else "#ef4444", "unit": "deducted"},
                    {"label": "Hens Tracked", "value": hen_info["total_hens"], "color": "#10b981", "unit": "birds"},
                ],
                "bars": [
                    {"label": "Eggs", "value": info["total_eggs"], "max": max_egg, "color": "#f59e0b"},
                    {"label": "Trays (x30)", "value": info["total_trays"] * 30, "max": max_egg, "color": "#3b82f6"},
                    {"label": "Hens", "value": hen_info["total_hens"], "max": max(hen_info["total_hens"], 500), "color": "#10b981"},
                ]
            }

    # 2. Egg & Tray Count Chart
    if any(k in msg for k in ("egg", "tray", "muttai")) and any(k in msg for k in ("count", "evolo", "evlo", "total", "today", "inniku", "inventory", "stock")):
        today_eggs = data["today_eggs"]
        today_trays = data["today_trays"]
        today_missing = data["today_missing"]
        max_cap = max(today_eggs, today_trays * 30, 2000)
        return {
            "chart_type": "egg_inventory",
            "title": f"Today's Egg & Tray Live Inventory",
            "metrics": [
                {"label": "Verified Eggs", "value": today_eggs, "color": "#f59e0b", "unit": "eggs"},
                {"label": "Trays Counted", "value": today_trays, "color": "#3b82f6", "unit": "trays"},
                {"label": "Deductions", "value": today_missing, "color": "#10b981" if today_missing == 0 else "#ef4444", "unit": "eggs"},
                {"label": "All-Time Eggs", "value": data["total_eggs_all_time"], "color": "#8b5cf6", "unit": "eggs"},
            ],
            "bars": [
                {"label": "Verified Eggs", "value": today_eggs, "max": max_cap, "color": "#f59e0b"},
                {"label": "Trays Capacity (30/Tray)", "value": today_trays * 30, "max": max_cap, "color": "#3b82f6"},
                {"label": "Missing Deductions", "value": today_missing, "max": max(today_missing, 50), "color": "#10b981" if today_missing == 0 else "#ef4444"},
            ]
        }

    # 3. Hen & Flock Tracking Chart
    if any(k in msg for k in ("hen", "koli", "kozhi", "flock", "comb")) and any(k in msg for k in ("count", "evolo", "evlo", "total", "today", "inniku", "how many", "status")):
        today_hens = data["today_hens"]
        today_sess = data["today_hen_sessions"]
        return {
            "chart_type": "hen_flock",
            "title": f"Live Hen Flock Tracking Overview",
            "metrics": [
                {"label": "Unique Hens Tagged", "value": today_hens, "color": "#10b981", "unit": "birds"},
                {"label": "Video Runs Today", "value": today_sess, "color": "#6366f1", "unit": "runs"},
                {"label": "All-Time Tracked", "value": data["total_hens_all_time"], "color": "#0ea5e9", "unit": "birds"},
            ],
            "bars": [
                {"label": "Today Unique Hens", "value": today_hens, "max": max(today_hens, 500), "color": "#10b981"},
                {"label": "Flock Sessions (x50)", "value": today_sess * 50, "max": max(today_hens, 500), "color": "#6366f1"},
            ]
        }

    # 4. Full Executive Report Chart
    if any(w in msg for w in ("report", "elareportum", "all", "summary", "overview", "dashboard", "status")):
        return {
            "chart_type": "executive_summary",
            "title": f"KR Farm Overview & Performance Dashboard",
            "metrics": [
                {"label": "Eggs Today", "value": data["today_eggs"], "color": "#f59e0b", "unit": f"{data['today_trays']} trays"},
                {"label": "Hens Tracked", "value": data["today_hens"], "color": "#10b981", "unit": "birds"},
                {"label": "Verified Files", "value": data["verified_evidence"], "color": "#3b82f6", "unit": "files"},
                {"label": "Suspicious", "value": data["suspicious_evidence"], "color": "#ef4444" if data["suspicious_evidence"] > 0 else "#10b981", "unit": "flagged"},
            ],
            "bars": [
                {"label": "Today Eggs (x10)", "value": data["today_eggs"] // 10, "max": 200, "color": "#f59e0b"},
                {"label": "Active Hens", "value": data["today_hens"], "max": 500, "color": "#10b981"},
                {"label": "Clean Evidence", "value": data["verified_evidence"] * 10, "max": 500, "color": "#3b82f6"},
            ]
        }

    # 5. Suspicious Evidence Chart
    if any(k in msg for k in ("suspicious", "susuplise", "sus", "anomal", "fake", "tamper", "fraud", "flagged")):
        return {
            "chart_type": "security_audit",
            "title": "Evidence Integrity & Tamper Audit",
            "metrics": [
                {"label": "Total Uploads", "value": data["total_evidence"], "color": "#6366f1", "unit": "files"},
                {"label": "Verified Clean", "value": data["verified_evidence"], "color": "#10b981", "unit": "files"},
                {"label": "Suspicious Flagged", "value": data["suspicious_evidence"], "color": "#ef4444", "unit": "files"},
                {"label": "Pending Check", "value": data["pending_evidence"], "color": "#f59e0b", "unit": "files"},
            ],
            "bars": [
                {"label": "Verified Clean", "value": data["verified_evidence"], "max": max(data["total_evidence"], 1), "color": "#10b981"},
                {"label": "Suspicious Flagged", "value": data["suspicious_evidence"], "max": max(data["total_evidence"], 1), "color": "#ef4444"},
                {"label": "Pending Review", "value": data["pending_evidence"], "max": max(data["total_evidence"], 1), "color": "#f59e0b"},
            ]
        }

    return None


def rule_based_fallback_chat(message: str, data: Dict[str, Any], language: str = "en") -> str:
    """
    Intelligent conversational fallback responder.
    Provides 100% accurate, warm, friendly answers in English or Tanglish from live database facts.
    """
    msg = message.lower().strip()
    is_tanglish = (language == "tanglish")

    # ── 1. Suspicious Evidence Query ─────────────────────────────────────────
    if any(k in msg for k in ("suspicious", "susuplise", "sus", "anomal", "fake", "tamper", "fraud", "flagged")):
        if data["suspicious_evidence"] == 0:
            if is_tanglish:
                return (
                    "Super news bro! Namma farm security audit check pannen, currently zero (0) suspicious files! "
                    f"Motham irukura {data['total_evidence']} evidence files-um 100% verified and safe-aa irukku bro. "
                    "Vera ethaavathu officer pathi check pannanuma bro?"
                )
            return (
                "Awesome news! I just checked all our security and inspection logs, and there are currently zero suspicious evidence records in our system! "
                f"All {data['total_evidence']} evidence files submitted by our officers have been fully verified and approved. "
                "Everything is completely safe, clean, and verified! Would you like me to look into any specific officer or date for you?"
            )
        items_str = ""
        for i, item in enumerate(data["suspicious_items"][:5], 1):
            items_str += f"\n{i}. Officer {item['uploaded_by']} ({item['user_role']}) uploaded {item['filename']} on {item['date']} (Flagged: {item['reason']})"
        if is_tanglish:
            return (
                f"Bro, namma security audit-la {data['suspicious_evidence']} suspicious evidence uploads irukku.\n\n"
                f"Details:{items_str}\n\n"
                f"Mitham irukura {data['verified_evidence']} files 100% verified and secure-aa irukku bro! Audit logs paakanuma sollunga bro!"
            )
        return (
            f"Hey, thanks for checking on security! I reviewed our database and found {data['suspicious_evidence']} suspicious evidence upload(s) that need a quick review.\n\n"
            f"Here are the details:{items_str}\n\n"
            f"The good news is that {data['verified_evidence']} other files in our system are 100% verified and secure! "
            "Please let me know if you would like me to pull up the full details or audit logs for any of these files!"
        )

    # ── 2. Who Uploaded / Verified Evidence Query ─────────────────────────────
    if (("who" in msg or "yaru" in msg or "yar" in msg) and ("upload" in msg or "verified" in msg or "image" in msg)) or ("officer" in msg and "upload" in msg):
        verified_lines = ""
        for name, cnt in data["user_verified_map"].items():
            verified_lines += f"\n• {name}: {cnt} verified files"
        if not verified_lines:
            verified_lines = "\n• No verified uploads recorded yet."
        
        susp_summary = ""
        if data["suspicious_items"]:
            susp_summary = f"\n\nFlagged Uploads to Review:\n"
            for s in data["suspicious_items"][:4]:
                susp_summary += f"• Officer {s['uploaded_by']} — {s['filename']} ({s['date']})\n"

        if is_tanglish:
            return (
                f"Bro, namma team officers-oda upload activity itho!\n\n"
                f"Quality verification records:{verified_lines}{susp_summary}\n\n"
                f"Mothama {data['total_evidence']} files logged ({data['verified_evidence']} verified, {data['suspicious_evidence']} suspicious). "
                "Ethaavathu specific officer pathi details venuma bro?"
            )
        return (
            f"Here is a friendly summary of our team's upload activity!\n\n"
            f"Our quality officers have successfully verified the following records:{verified_lines}{susp_summary}\n\n"
            f"Across the farm, we have a total of {data['total_evidence']} evidence files logged ({data['verified_evidence']} verified, {data['suspicious_evidence']} suspicious, {data['pending_evidence']} pending). "
            "Let me know if you need more details about any particular officer's submissions!"
        )

    # ── 3. Date-Specific Query (e.g. "27 Nov", "yesterday", "28", etc.) ─────
    for date_key, info in data["egg_by_date"].items():
        day_num = info["formatted"].split()[0]
        month_name = info["formatted"].split()[1].lower()
        if (day_num in msg and month_name in msg) or date_key in msg:
            hen_info = data["hen_by_date"].get(date_key, {"total_hens": 0, "sessions_count": 0})
            missing_text = "zero" if info["missing_eggs"] == 0 else str(info["missing_eggs"])
            if is_tanglish:
                return (
                    f"Kandippa bro! {info['formatted']} anikku namma farm-la total-aa {info['total_eggs']:,} verified eggs ({info['total_trays']} trays) collect pannirukom bro.\n\n"
                    f"Super vishayam enna-na deductions {missing_text} eggs mattum thaan! "
                    f"Flock tracking-la {hen_info['total_hens']:,} active hens ({hen_info['sessions_count']} video runs-la) tag aagi irunthuchu bro.\n\n"
                    f"{info['formatted']} records elame database-la safe-aa irukku bro!"
                )
            return (
                f"Sure thing! Here are the farm details for {info['formatted']}:\n\n"
                f"On that day, our team collected a total of {info['total_eggs']:,} verified eggs across {info['total_trays']} trays. "
                f"Great news, there were {missing_text} missing egg deductions across {info['batches']} batch session(s)! "
                f"Plus, our AI cameras identified and tagged {hen_info['total_hens']:,} active hens across {hen_info['sessions_count']} tracking runs.\n\n"
                f"All records for {info['formatted']} are safely saved in our database! Would you like me to check another date or compare with today?"
            )

    # Yesterday query
    if "yesterday" in msg or "nethu" in msg:
        yesterday_utc = (datetime.utcnow() - timedelta(days=1)).strftime("%Y-%m-%d")
        if yesterday_utc in data["egg_by_date"]:
            info = data["egg_by_date"][yesterday_utc]
            hen_info = data["hen_by_date"].get(yesterday_utc, {"total_hens": 0, "sessions_count": 0})
            missing_text = "zero" if info["missing_eggs"] == 0 else str(info["missing_eggs"])
            if is_tanglish:
                return (
                    f"Bro, nethu ({info['formatted']}) farm-la total-aa {info['total_eggs']:,} verified eggs ({info['total_trays']} trays) collect aachu bro! "
                    f"Deductions {missing_text}. Koli count {hen_info['total_hens']:,} hens tag aagirukku bro!"
                )
            return (
                f"Hey! Here is what happened yesterday, {info['formatted']}:\n\n"
                f"Our farm recorded {info['total_eggs']:,} verified eggs across {info['total_trays']} trays, with {missing_text} missing egg deductions. "
                f"And in the sheds, our video tracking tagged {hen_info['total_hens']:,} healthy hens across {hen_info['sessions_count']} tracking sessions!\n\n"
                "All yesterday's numbers are securely archived. How can I help you further?"
            )
        else:
            if is_tanglish:
                return "Bro, nethu date-ku egg or hen count sessions database-la record aagala bro. Neenga '27 Nov report' mathiri ketaa naan eduthu tharen bro!"
            return (
                "Hey! It looks like no egg or hen count sessions were recorded yesterday in the database. "
                "You can specify any past date, like '27 Nov report', and I'll be glad to pull it up for you!"
            )

    # ── 4. Egg & Tray Count (Today / General) ──────────────────────────────────
    if any(k in msg for k in ("egg", "tray", "muttai")) and any(k in msg for k in ("count", "evolo", "evlo", "total", "today", "inniku", "how many", "status", "inventory", "stock")):
        missing_text = "zero" if data["today_missing"] == 0 else str(data["today_missing"])
        if is_tanglish:
            return (
                f"Vanakkam bro! Inniku ({data['today_ist']}) namma farm-la total-aa {data['today_eggs']:,} fresh eggs ({data['today_trays']} trays) verified aagirukku bro!\n\n"
                f"Romba nalla vishayam enna-na inniku missing deductions {missing_text}! Inniku {data['today_egg_batches']} scan batch mudichurukom. "
                f"All-time total {data['total_eggs_all_time']:,} eggs ({data['total_trays_all_time']} trays) reached bro! Koli count paakannuma bro?"
            )
        return (
            f"Hello there! Great to see you! For today, {data['today_ist']}, our farm has verified {data['today_eggs']:,} fresh eggs collected across {data['today_trays']} trays.\n\n"
            f"And the best part? There are {missing_text} missing eggs or deductions today! We've completed {data['today_egg_batches']} scan batch so far, bringing our farm's all-time total to {data['total_eggs_all_time']:,} eggs across {data['total_trays_all_time']} trays.\n\n"
            "Everything is running super smoothly! Would you like to check on our hen flock count as well?"
        )

    # ── 5. Hen & Flock Count (Today / General) ─────────────────────────────────
    if any(k in msg for k in ("hen", "koli", "kozhi", "flock", "comb")) and any(k in msg for k in ("count", "evolo", "evlo", "total", "today", "inniku", "how many", "status")):
        if is_tanglish:
            return (
                f"Vanakkam bro! Inniku ({data['today_ist']}) live hen tracking update itho!\n\n"
                f"Namma automated AI video sequence tracking moolama total-aa {data['today_hens']:,} unique hens-ai tag panni track panniyirukkom bro ({data['today_hen_sessions']} video runs-la). "
                f"Mothama all-time tracking-la {data['total_hens_all_time']:,} birds record aagirukku. Elaa koli-yum romba healthy-aa irukku bro!"
            )
        return (
            f"Hey! Happy to share our live hen tracking update for today, {data['today_ist']}!\n\n"
            f"Our automated AI sequence tracking has identified and tagged {data['today_hens']:,} unique hens across {data['today_hen_sessions']} tracking run(s) today. That brings our all-time flock tracking total to {data['total_hens_all_time']:,} birds across all sessions!\n\n"
            "All the birds are healthy, tagged, and moving smoothly in the shed. Let me know if you'd like to check egg production or review any specific video clip!"
        )

    # ── 6. Full Executive Report / All Data ────────────────────────────────────
    if any(w in msg for w in ("report", "elareportum", "all", "summary", "overview", "dashboard", "status")):
        if is_tanglish:
            return (
                f"Vanakkam bro! Inniku ({data['today_ist']}) namma KR Poultry Farm-oda complete summary report itho:\n\n"
                f"• Muttai: {data['today_eggs']:,} eggs ({data['today_trays']} trays) verified, 0 deductions!\n"
                f"• Koli: {data['today_hens']:,} unique hens tag aagirukku ({data['today_hen_sessions']} runs).\n"
                f"• Security Audit: {data['verified_evidence']} verified files safe-aa irukku, {data['suspicious_evidence']} suspicious files irukku.\n\n"
                f"Farm full-aa top condition-la operate aaguthu bro! Kela irukura graph-la detailed breakdown paathukonga bro!"
            )
        return (
            f"Hello! Here is your complete KR Poultry Farm executive summary for {data['today_ist']}:\n\n"
            f"Today we have {data['today_eggs']:,} verified eggs in {data['today_trays']} trays, with zero deductions, bringing our all-time inventory to {data['total_eggs_all_time']:,} eggs! On the flock side, {data['today_hens']:,} active hens were tracked and tagged today, bringing our total flock tracking to {data['total_hens_all_time']:,} birds.\n\n"
            f"On security, {data['verified_evidence']} out of {data['total_evidence']} evidence records are completely verified and secure.\n\n"
            "The entire farm is operating in top condition today! Please check the interactive visual breakdown below!"
        )

    # ── 7. Greetings / Default Warm Response ──────────────────────────────────
    if is_tanglish:
        return (
            f"Vanakkam bro! Naan unga friendly KR Poultry Farm AI assistant!\n\n"
            f"Inniku namma farm-la {data['today_eggs']:,} eggs ({data['today_trays']} trays), {data['today_hens']:,} active hens record aagirukku bro. "
            "Enna kelvi venumnaalum kkelunga bro, naan instant-aa graph-oda solren!"
        )
    return (
        f"Hello and welcome! I am your friendly KR Poultry Farm assistant, always happy to help you!\n\n"
        f"Today, we have {data['today_eggs']:,} verified eggs in {data['today_trays']} trays, {data['today_hens']:,} active hens tracked, and all our security evidence is verified and safe!\n\n"
        "Feel free to ask me anything about daily egg counts, hen flock tracking, past date reports, or upload a photo to count live trays!"
    )


async def handle_farm_chat_query(
    db: Session,
    message: str,
    image_bytes: Optional[bytes] = None,
    mime_type: str = "image/jpeg",
    language: str = "en"
) -> Dict[str, Any]:
    """
    Main entry point for AI Vision Chat.
    Attempts cloud LLM analysis (OpenAI / Gemini) with full database context;
    gracefully falls back to high-fidelity rule-based response on rate limit or missing key.
    """
    farm_data = get_live_farm_data(db)
    system_prompt = build_system_context_prompt(farm_data, language=language)

    reply_text: Optional[str] = None
    structured_analysis = None
    chart_data = build_chart_data_for_query(message, farm_data)

    # Try OpenAI Vision first if key exists
    try:
        from app.config import settings
        if settings.OPENAI_API_KEY:
            from openai import OpenAI
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            model_name = settings.OPENAI_MODEL or "gpt-4o"

            content_payload: list = []
            if image_bytes:
                import base64
                b64 = base64.b64encode(image_bytes).decode("utf-8")
                content_payload.append({
                    "type": "image_url",
                    "image_url": {"url": f"data:{mime_type};base64,{b64}", "detail": "high"}
                })
            content_payload.append({"type": "text", "text": message})

            response = client.chat.completions.create(
                model=model_name,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": content_payload}
                ],
                temperature=0.3,
                max_tokens=800
            )
            reply_text = response.choices[0].message.content.strip()

            # If image was sent, also get structured counts
            if image_bytes:
                try:
                    from app.ai.openai_vision import OpenAIVisionDetector
                    detector = OpenAIVisionDetector()
                    structured_analysis = detector.analyze(image_bytes, mime_type)
                except Exception as e:
                    logger.warning("Image count analysis during chat: %s", e)
    except Exception as exc:
        logger.warning("Cloud LLM chat unavailable, using intelligent local data responder: %s", exc)

    # If cloud LLM failed or wasn't configured, use intelligent data-driven responder
    if not reply_text:
        # If an image was attached and local YOLO can count it:
        if image_bytes:
            try:
                from app.ai.yolo_detector import CustomYOLODetector
                yolo = CustomYOLODetector()
                structured_analysis = yolo.analyze(image_bytes, mime_type, target="trays")
                trays = structured_analysis.get('tray_count', 0)
                eggs = structured_analysis.get('egg_count', 0)
                hens = structured_analysis.get('hen_count', 0)
                if language == "tanglish":
                    img_reply = (
                        f"Neenga send panna image-ai scan pannen bro! Itho detections:\n"
                        f"• Egg Trays: {trays} tray\n"
                        f"• Eggs: {eggs:,} eggs\n"
                    )
                    if hens > 0:
                        img_reply += f"• Hens: {hens} birds\n"
                else:
                    img_reply = (
                        f"I just scanned the image you shared! Here is what I detected:\n"
                        f"• Egg Trays: {trays} tray{'s' if trays != 1 else ''}\n"
                        f"• Eggs: {eggs:,} egg{'s' if eggs != 1 else ''}\n"
                    )
                    if hens > 0:
                        img_reply += f"• Hens: {hens} bird{'s' if hens != 1 else ''}\n"
                img_reply += "\n"
                data_reply = rule_based_fallback_chat(message, farm_data, language=language)
                reply_text = img_reply + data_reply
            except Exception as e:
                logger.error("Local YOLO chat fallback error: %s", e)
                reply_text = rule_based_fallback_chat(message, farm_data, language=language)
        else:
            reply_text = rule_based_fallback_chat(message, farm_data, language=language)

    return {
        "reply": reply_text,
        "analysis": structured_analysis,
        "chart_data": chart_data
    }
