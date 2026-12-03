"""SMTP delivery: retries brief network failures, gives up at once on a wrong password."""
import smtplib
from email.message import EmailMessage
from typing import ClassVar

import pytest

from app.services import email as mail


class FakeSMTP:
    """Stands in for smtplib.SMTP. `script` lists what each connection does: "ok", "down" or "badpass"."""

    script: ClassVar[list[str]] = []
    connections: ClassVar[int] = 0
    sent: ClassVar[list[EmailMessage]] = []

    def __init__(self, host, port, timeout):
        FakeSMTP.connections += 1
        self.outcome = FakeSMTP.script.pop(0)
        if self.outcome == "down":
            raise smtplib.SMTPServerDisconnected("Connection unexpectedly closed: timed out")

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def starttls(self, context):
        pass

    def login(self, user, password):
        if self.outcome == "badpass":
            raise smtplib.SMTPAuthenticationError(535, b"Username and Password not accepted")

    def send_message(self, msg):
        FakeSMTP.sent.append(msg)


@pytest.fixture
def smtp(monkeypatch):
    FakeSMTP.connections, FakeSMTP.sent = 0, []
    monkeypatch.setattr(mail.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(mail, "RETRY_DELAYS", (0, 0))
    monkeypatch.setattr(mail.time, "sleep", lambda _s: None)
    return FakeSMTP


def message():
    msg = EmailMessage()
    msg["To"], msg["Subject"] = "ama@example.com", "Order confirmed"
    msg.set_content("Thank you")
    return msg


def test_retries_brief_outages(smtp):
    smtp.script = ["down", "down", "ok"]
    mail._deliver(message())
    assert smtp.connections == 3 and len(smtp.sent) == 1


def test_gives_up_after_three_attempts(smtp):
    smtp.script = ["down", "down", "down"]
    mail._deliver(message())
    assert smtp.connections == 3 and smtp.sent == []


def test_wrong_password_is_not_retried(smtp):
    smtp.script = ["badpass"]
    mail._deliver(message())
    assert smtp.connections == 1 and smtp.sent == []
