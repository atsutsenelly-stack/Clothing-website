from fastapi import APIRouter, Depends
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select

from app.api.deps import DB
from app.core.config import get_settings
from app.core.rate_limit import rate_limit
from app.core.security import hash_token, new_opaque_token
from app.db.session import utcnow
from app.models.content import NewsletterSubscriber
from app.schemas.auth import MessageOut
from app.services import email as mail

router = APIRouter(prefix="/newsletter", tags=["newsletter"])


class SubscribeIn(BaseModel):
    email: EmailStr


class UnsubscribeIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)


SUBSCRIBED = "Thank you! You're on the NellyShop list."


@router.post("/subscribe", response_model=MessageOut, dependencies=[Depends(rate_limit("newsletter", 5, 3600))])
def subscribe(data: SubscribeIn, db: DB):
    email = data.email.lower()
    sub = db.scalar(select(NewsletterSubscriber).where(NewsletterSubscriber.email == email))
    token = new_opaque_token()
    if sub is None:
        db.add(NewsletterSubscriber(email=email, unsubscribe_token_hash=hash_token(token)))
    elif sub.unsubscribed_at is not None:
        sub.unsubscribed_at = None
        sub.unsubscribe_token_hash = hash_token(token)
    else:
        return MessageOut(message=SUBSCRIBED)  # same answer: does not reveal who is subscribed
    db.commit()
    url = f"{get_settings().frontend_url}/newsletter/unsubscribe?token={token}"
    mail.send_email(
        email,
        "Welcome to the NellyShop newsletter",
        f"Thanks for subscribing to NellyShop news and offers.\n\nUnsubscribe at any time: {url}\n\n— NellyShop",
    )
    return MessageOut(message=SUBSCRIBED)


@router.post("/unsubscribe", response_model=MessageOut)
def unsubscribe(data: UnsubscribeIn, db: DB):
    sub = db.scalar(
        select(NewsletterSubscriber).where(NewsletterSubscriber.unsubscribe_token_hash == hash_token(data.token))
    )
    if sub and sub.unsubscribed_at is None:
        sub.unsubscribed_at = utcnow()
        db.commit()
    return MessageOut(message="You have been unsubscribed.")
