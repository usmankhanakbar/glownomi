"""Form rules: port of ``frontend/src/lib/validation.ts``.

Error messages match the frontend word for word, and errors come back as ``{field: message}`` — the same
``Errors<K>`` shape the forms already render.
"""

from __future__ import annotations

import re

EMAIL_ERROR = "Enter an email address like name@example.com."
_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

PASSWORD_RULES = (
    ("At least 12 characters", lambda p: len(p) >= 12),
    ("A letter", lambda p: re.search(r"[a-z]", p, re.I) is not None),
    ("A number", lambda p: re.search(r"\d", p) is not None),
    ("A symbol, such as ! or #", lambda p: re.search(r"[^a-z0-9\s]", p, re.I) is not None),
)

CONTACT_TOPICS = ("General question", "Product information", "Accessibility", "Partnerships", "Something else")
MESSAGE_MIN, MESSAGE_MAX = 20, 1000
MAX_NAME = 120


def is_email(value: str) -> bool:
    return bool(_EMAIL_RE.match((value or "").strip()))


def password_strength(password: str) -> dict:
    missing = [label for label, met in PASSWORD_RULES if not met(password)]
    score = len(PASSWORD_RULES) - len(missing)
    label = "" if password == "" else "Strong" if not missing else "Fair" if score >= 3 else "Weak"
    return {"score": score, "label": label, "missing": missing}


def sign_in_errors(email: str, password: str) -> dict:
    errors = {}
    if not is_email(email):
        errors["email"] = EMAIL_ERROR
    if not password:
        errors["password"] = "Enter your password."
    return errors


def new_password_errors(password: str, confirm: str) -> dict:
    errors = {}
    missing = password_strength(password)["missing"]
    if missing:
        errors["password"] = f"Your password still needs: {', '.join(missing).lower()}."
    if confirm != password:
        errors["confirm"] = "The two passwords don’t match."
    return errors


def sign_up_errors(name: str, email: str, password: str, confirm: str) -> dict:
    errors = {}
    if not (name or "").strip():
        errors["name"] = "Enter your name."
    elif len(name.strip()) > MAX_NAME:
        errors["name"] = f"Use {MAX_NAME} characters or fewer."
    if not is_email(email):
        errors["email"] = EMAIL_ERROR
    errors.update(new_password_errors(password, confirm))
    return errors


def contact_errors(name: str, email: str, topic: str, message: str) -> dict:
    length = len((message or "").strip())
    errors = {}
    if not (name or "").strip():
        errors["name"] = "Enter your name."
    if not is_email(email):
        errors["email"] = EMAIL_ERROR
    if topic not in CONTACT_TOPICS:
        errors["topic"] = "Choose a topic."
    if length < MESSAGE_MIN:
        errors["message"] = f"Write at least {MESSAGE_MIN} characters ({length} so far)."
    elif length > MESSAGE_MAX:
        errors["message"] = f"Keep your message to {MESSAGE_MAX:,} characters."
    return errors
