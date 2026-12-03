"""Outgoing email. Backends: console (dev log), memory (tests), smtp (production)."""
import logging
import smtplib
import ssl
import threading
import time
from dataclasses import dataclass
from email.message import EmailMessage
from html import escape

from app.core.config import get_settings

log = logging.getLogger("nellora.email")


@dataclass
class SentEmail:
    to: str
    subject: str
    text: str


outbox: list[SentEmail] = []  # used by the "memory" backend in tests


def send_email(to: str, subject: str, text: str, html: str | None = None) -> None:
    s = get_settings()
    if s.email_backend == "memory":
        outbox.append(SentEmail(to, subject, text))
        return
    if s.email_backend == "console":
        log.warning("EMAIL (console backend, not sent)\nTo: %s\nSubject: %s\n\n%s", to, subject, text)
        return
    msg = EmailMessage()
    msg["From"] = s.email_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    # Send in the background so the customer's page doesn't wait on the mail server.
    threading.Thread(target=_deliver, args=(msg,), name="send-email", daemon=True).start()


RETRY_DELAYS = (5, 30)  # seconds to wait before the 2nd and 3rd attempts


def _deliver(msg: EmailMessage) -> None:
    """Hand the message to the SMTP server, retrying brief network failures.

    Failures never reach the customer's request: they are logged for follow-up. A message that
    still fails after three attempts is lost (there is no persistent queue); the customer can use
    "Resend" for verification and reset emails.
    """
    s = get_settings()
    for attempt in range(len(RETRY_DELAYS) + 1):
        try:
            with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=30) as smtp:
                if s.smtp_starttls:
                    smtp.starttls(context=ssl.create_default_context())
                if s.smtp_username:
                    smtp.login(s.smtp_username, s.smtp_password)
                smtp.send_message(msg)
            return
        except smtplib.SMTPAuthenticationError:
            log.exception("Email login rejected; check SMTP_USERNAME / SMTP_PASSWORD. Not sent to %s (%s)",
                          msg["To"], msg["Subject"])
            return  # retrying a wrong password won't help
        except (OSError, smtplib.SMTPException):
            if attempt == len(RETRY_DELAYS):
                log.exception("Failed to send email to %s (%s) after %d attempts", msg["To"], msg["Subject"], attempt + 1)
                return
            log.warning("Email to %s not sent (attempt %d); retrying", msg["To"], attempt + 1)
            time.sleep(RETRY_DELAYS[attempt])


def _wrap(title: str, body_lines: list[str], link: tuple[str, str] | None = None) -> tuple[str, str]:
    text = "\n\n".join(body_lines + ([f"{link[0]}: {link[1]}"] if link else [])) + "\n\n— Nellora"
    paras = "".join(f"<p>{escape(line)}</p>" for line in body_lines)
    button = (
        f'<p><a href="{escape(link[1], quote=True)}" style="background:#B4532A;color:#fff;'
        f'padding:12px 20px;border-radius:4px;text-decoration:none">{escape(link[0])}</a></p>'
        if link
        else ""
    )
    html = (
        f'<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1C1917">'
        f'<h2 style="font-family:Georgia,serif">{escape(title)}</h2>{paras}{button}'
        f'<p style="color:#78716C;font-size:12px">Nellora · Ghana</p></div>'
    )
    return text, html


def send_verification_email(to: str, first_name: str, token: str) -> None:
    url = f"{get_settings().frontend_url}/verify-email?token={token}"
    text, html = _wrap(
        "Confirm your email",
        [f"Hi {first_name},", "Welcome to Nellora! Please confirm your email address. The link expires in 24 hours."],
        ("Confirm email", url),
    )
    send_email(to, "Confirm your Nellora email", text, html)


def send_password_reset_email(to: str, first_name: str, token: str) -> None:
    url = f"{get_settings().frontend_url}/reset-password?token={token}"
    text, html = _wrap(
        "Reset your password",
        [
            f"Hi {first_name},",
            "We received a request to reset your Nellora password. The link expires in 1 hour.",
            "If you did not ask for this, you can ignore this email — your password will not change.",
        ],
        ("Reset password", url),
    )
    send_email(to, "Reset your Nellora password", text, html)


def send_password_changed_email(to: str, first_name: str) -> None:
    text, html = _wrap(
        "Your password was changed",
        [f"Hi {first_name},", "Your Nellora password was just changed. If this wasn't you, reset it immediately."],
    )
    send_email(to, "Your Nellora password was changed", text, html)


def send_order_email(to: str, subject: str, title: str, lines: list[str], order_number: str) -> None:
    url = f"{get_settings().frontend_url}/account/orders/{order_number}"
    text, html = _wrap(title, lines, ("View your order", url))
    send_email(to, subject, text, html)
