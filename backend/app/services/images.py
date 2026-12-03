"""Image handling for admin uploads.

Uploaded files are never stored as sent. Each one is:
  * size-limited (settings.max_upload_bytes, also enforced by the body-size middleware),
  * opened with Pillow and checked to be a real JPEG / PNG / WebP (the extension and
    Content-Type the browser sends are ignored),
  * capped in pixel count (decompression-bomb guard),
  * re-encoded to WebP under a random server-chosen name, which strips EXIF/GPS metadata
    and any non-image payload.
"""
import secrets
import warnings
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_PIXELS = 40_000_000  # e.g. 8000 x 5000
PRODUCT_SIZES = (("", 1200, 82), ("-thumb", 480, 78))
BANNER_SIZES = (("", 1920, 80),)


class ImageRejected(ValueError):
    pass


def _open_checked(data: bytes) -> Image.Image:
    if len(data) > get_settings().max_upload_bytes:
        raise ImageRejected("Image is too large (max 5 MB).")
    if not data:
        raise ImageRejected("The file is empty.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            probe = Image.open(BytesIO(data))
            fmt = probe.format
            w, h = probe.size
            probe.verify()  # structural check; the object can't be used afterwards
    except (UnidentifiedImageError, Image.DecompressionBombWarning, Image.DecompressionBombError, OSError, SyntaxError) as e:
        raise ImageRejected("That file is not a valid image.") from e
    if fmt not in ALLOWED_FORMATS:
        raise ImageRejected("Please upload a JPEG, PNG or WebP image.")
    if w * h > MAX_PIXELS:
        raise ImageRejected("Image dimensions are too large.")
    if min(w, h) < 200:
        raise ImageRejected("Image is too small (at least 200 px on each side).")
    im = Image.open(BytesIO(data))
    im.load()
    return im


def _flatten(im: Image.Image) -> Image.Image:
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        background = Image.new("RGB", im.size, (250, 247, 242))  # brand ivory
        background.paste(im.convert("RGBA"), mask=im.convert("RGBA").getchannel("A"))
        return background
    return im.convert("RGB")


def save_image(data: bytes, subdir: str, prefix: str, sizes=PRODUCT_SIZES) -> str:
    """Validate, re-encode and store an upload. Returns the public URL path of the main image."""
    im = _flatten(_open_checked(data))
    safe_prefix = "".join(ch for ch in prefix.lower() if ch.isalnum() or ch == "-")[:40] or "img"
    stem = f"{safe_prefix}-{secrets.token_hex(6)}"
    dest = Path(get_settings().media_dir) / subdir
    dest.mkdir(parents=True, exist_ok=True)
    for suffix, max_px, quality in sizes:
        copy = im.copy()
        copy.thumbnail((max_px, max_px * 2))
        copy.save(dest / f"{stem}{suffix}.webp", "WEBP", quality=quality, method=6)
    return f"/media/{subdir}/{stem}.webp"


def delete_image(url: str | None) -> None:
    """Remove a stored image (and its thumbnail). Only touches files inside the media folder."""
    if not url or not url.startswith("/media/") or not url.endswith(".webp"):
        return
    media = Path(get_settings().media_dir).resolve()
    main = (media / url.removeprefix("/media/")).resolve()
    if media not in main.parents:
        return
    for path in (main, main.with_name(main.stem + "-thumb.webp")):
        path.unlink(missing_ok=True)
