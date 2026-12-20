"""The Finder form's choices, copied from ``frontend/src/features/finder/finder-options.ts``."""

CONTEXT_FIELDS = {
    "bodyArea": ("Body area", ("Face", "Scalp", "Hair", "Neck", "Body", "Hands", "Other")),
    "duration": ("How long", ("Less than a week", "1–4 weeks", "1–6 months", "More than 6 months", "Not sure")),
    "gender": ("Gender", ("Woman", "Man", "Non-binary", "Prefer not to say")),
    "ageRange": ("Age range", ("Under 18", "18–24", "25–34", "35–44", "45–54", "55–64", "65+")),
}
# Concerns people can pick that no catalog product is tagged with (sent as labels).
EXTRA_CONCERNS = ("Fine lines", "Redness", "Uneven texture")
PHOTO_LABELS = ("Front", "Left", "Right", "Other")
MAX_PHOTOS = 5
MAX_PHOTO_BYTES = 10 * 1024 * 1024
PHOTO_TYPES = ("image/jpeg", "image/png", "image/webp")
