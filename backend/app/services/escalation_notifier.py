# ABOUTME: Email, TTS, and voice call notification for escalation groups.
# ABOUTME: Sends one email + one call per engineer; falls back to simulation when API keys are empty.

import logging
from pathlib import Path
from uuid import uuid4

import httpx
from jinja2 import Environment, FileSystemLoader
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.escalation import EscalationCallModel, EscalationGroupModel
from app.schemas import EscalationCallStatus, EscalationGroupStatus

logger = logging.getLogger(__name__)

_TEMPLATE_DIR = Path(__file__).resolve().parent.parent / "templates"
_jinja_env = Environment(loader=FileSystemLoader(str(_TEMPLATE_DIR)), autoescape=True)

# In-memory cache for TTS audio files served to Twilio
_audio_cache: dict[str, bytes] = {}


async def send_email(engineer: dict, groups: list[dict], config) -> bool:
    """Render and send the escalation email via SendGrid.

    Returns True on success (or simulation), False on failure. Never raises.
    """
    try:
        template = _jinja_env.get_template("escalation_email.html")
        from datetime import datetime, timezone

        html = template.render(
            engineer_name=engineer["name"],
            groups=groups,
            timestamp=datetime.now(timezone.utc).isoformat(),
        )

        if not config.sendgrid_api_key:
            logger.info("SIMULATION: Email to %s (%s) — %d group(s)",
                        engineer["name"], engineer["email"], len(groups))
            logger.debug("SIMULATION email HTML:\n%s", html)
            return True

        async with httpx.AsyncClient() as client:
            resp = await client.post(
                "https://api.sendgrid.com/v3/mail/send",
                headers={
                    "Authorization": f"Bearer {config.sendgrid_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "personalizations": [{"to": [{"email": engineer["email"]}]}],
                    "from": {"email": config.sendgrid_from_email},
                    "subject": f"NOC Alert: {len(groups)} incident group(s) assigned to you",
                    "content": [{"type": "text/html", "value": html}],
                },
                timeout=15.0,
            )
            if resp.status_code in (200, 201, 202):
                logger.info("Email sent to %s (%s)", engineer["name"], engineer["email"])
                return True
            logger.error("SendGrid error %d: %s", resp.status_code, resp.text)
            return False
    except Exception:
        logger.exception("Failed to send email to %s", engineer.get("email", "?"))
        return False


def generate_call_script(engineer_name: str, groups: list[dict]) -> str:
    """Build the voice message text summarizing all groups for one engineer."""
    lines = [
        f"Hello, this is NOC Incident Commander.",
        f"You have {len(groups)} incident group{'s' if len(groups) != 1 else ''} assigned to you.",
    ]
    for i, g in enumerate(groups, 1):
        severity = g.get("severity", "unknown")
        category = g.get("category", "unknown")
        device_count = g.get("device_count", 0)
        lines.append(
            f"Group {i} is a {severity} {category} issue affecting {device_count} device{'s' if device_count != 1 else ''}."
        )
    lines.append("Details have been sent to your email. Thank you.")
    return " ".join(lines)


async def generate_tts_audio(text: str, config) -> bytes | None:
    """Call ElevenLabs TTS API and return audio bytes.

    Returns None on simulation or failure. Never raises.
    """
    if not config.elevenlabs_api_key:
        logger.info("SIMULATION: TTS skipped (no ElevenLabs key)")
        return None

    try:
        voice_id = config.elevenlabs_voice_id or "21m00Tcm4TlvDq8ikWAM"
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}",
                headers={
                    "xi-api-key": config.elevenlabs_api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "text": text,
                    "model_id": "eleven_monolingual_v1",
                    "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
                },
                timeout=30.0,
            )
            if resp.status_code == 200:
                logger.info("TTS audio generated (%d bytes)", len(resp.content))
                return resp.content
            logger.error("ElevenLabs error %d: %s", resp.status_code, resp.text)
            return None
    except Exception:
        logger.exception("Failed to generate TTS audio")
        return None


def get_cached_audio(audio_id: str) -> bytes | None:
    """Retrieve cached TTS audio by ID. Called by the audio serving endpoint."""
    return _audio_cache.get(audio_id)


async def make_call(phone: str, tts_text: str, config, callback_url: str) -> str | None:
    """Initiate a Twilio voice call. Uses ElevenLabs TTS if available, otherwise Twilio built-in.

    Returns call_sid on success, a simulated sid when keys are empty, or None on failure.
    Never raises.
    """
    if not config.twilio_account_sid:
        sim_sid = f"sim_{uuid4().hex[:8]}"
        logger.info("SIMULATED call to %s — sid=%s", phone, sim_sid)
        return sim_sid

    try:
        from xml.sax.saxutils import escape as xml_escape
        safe_text = xml_escape(tts_text)
        twiml = (
            f'<Response><Pause length="1"/><Say voice="Polly.Matthew" language="en-US">{safe_text}</Say></Response>'
        )
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{config.twilio_account_sid}/Calls.json",
                auth=(config.twilio_account_sid, config.twilio_auth_token),
                data={
                    "To": phone,
                    "From": config.twilio_phone_number,
                    "Twiml": twiml,
                    "StatusCallback": callback_url,
                    "StatusCallbackEvent": "initiated ringing answered completed",
                },
                timeout=15.0,
            )
            if resp.status_code in (200, 201):
                call_sid = resp.json().get("sid")
                logger.info("Twilio call initiated to %s — sid=%s", phone, call_sid)
                return call_sid
            logger.error("Twilio error %d: %s", resp.status_code, resp.text)
            return None
    except Exception:
        logger.exception("Failed to initiate call to %s", phone)
        return None


async def notify_engineer(
    engineer: dict,
    groups: list[dict],
    config,
    db: AsyncSession,
) -> dict:
    """Orchestrate email + call for one engineer. Creates a call record in DB.

    Returns {"email_sent": bool, "call_sid": str|None, "call_id": str}.
    """
    from datetime import datetime, timezone

    email_sent = await send_email(engineer, groups, config)

    script = generate_call_script(engineer["name"], groups)

    callback_url = f"{config.escalation_base_url}/api/escalation/call-status" if config.escalation_base_url else ""

    call_sid = await make_call(engineer["phone"], script, config, callback_url)

    call_id = uuid4().hex[:8]
    call_record = EscalationCallModel(
        id=call_id,
        group_id=groups[0]["id"] if groups else None,
        engineer_id=engineer["id"],
        phone_number=engineer["phone"],
        call_type="primary",
        attempt_number=1,
        twilio_call_sid=call_sid,
        status=EscalationCallStatus.INITIATED.value,
        initiated_at=datetime.now(timezone.utc),
    )
    db.add(call_record)
    await db.commit()

    return {
        "email_sent": email_sent,
        "call_sid": call_sid,
        "call_id": call_id,
    }
