from django.core.exceptions import ValidationError

from domain.validation import password_strength


class GlowNomiPasswordValidator:
    """The frontend's password rules (12+ characters, a letter, a number, a symbol), with its wording."""

    def validate(self, password, user=None):
        missing = password_strength(password or "")["missing"]
        if missing:
            raise ValidationError(f"Your password still needs: {', '.join(missing).lower()}.", code="password_rules")

    def get_help_text(self):
        return "Use at least 12 characters with a letter, a number and a symbol."
