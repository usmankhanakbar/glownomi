"""Settings for the GlowNomi API (Django + Django REST framework).

Every deploy-specific value comes from the environment (or ``backend/.env``); see ``.env.example``.
"""

import os
import secrets
import sys
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env(name: str, default: str = "") -> str:
    return os.getenv(name, default)


def env_bool(name: str, default: bool = False) -> bool:
    return env(name, "true" if default else "false").strip().lower() in ("1", "true", "yes", "on")


def env_list(name: str, default: str = "") -> list[str]:
    return [item.strip() for item in env(name, default).split(",") if item.strip()]


TESTING = "test" in sys.argv[1:2]
DEBUG = env_bool("DJANGO_DEBUG", False)

SECRET_KEY = env("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    if not (DEBUG or TESTING):
        raise RuntimeError("Set DJANGO_SECRET_KEY in backend/.env (see .env.example).")
    SECRET_KEY = "dev-only-" + secrets.token_urlsafe(32)  # fresh per start: dev sessions reset on restart

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")

# Where the Next.js app runs. The browser talks to Django through Next's /api/v1 rewrite, so requests are
# same-origin for the browser; this origin is still needed for CSRF checks and for links in emails/redirects.
FRONTEND_URL = env("FRONTEND_URL", "http://localhost:3000").rstrip("/")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", FRONTEND_URL)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "core",
    "accounts",
    "catalog",
    "userdata",
    "finder",
    "billing",
    "contact",
    "staff",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# SQLite by default; set DATABASE_URL-style parts for PostgreSQL in production.
if env("POSTGRES_DB"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": env("POSTGRES_DB"),
            "USER": env("POSTGRES_USER"),
            "PASSWORD": env("POSTGRES_PASSWORD"),
            "HOST": env("POSTGRES_HOST", "localhost"),
            "PORT": env("POSTGRES_PORT", "5432"),
            "CONN_MAX_AGE": 60,
        }
    }
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
     "OPTIONS": {"user_attributes": ("email", "name")}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    # The frontend's own rules (12+ characters, a letter, a number and a symbol), with the same wording.
    {"NAME": "accounts.validators.GlowNomiPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --- Sessions and cookies -------------------------------------------------------------------------------------
SESSION_COOKIE_NAME = "glownomi_session"
SESSION_COOKIE_AGE = 60 * 60 * 24 * 30
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False  # the Next.js client reads it to send X-CSRFToken
SECURE_COOKIES = env_bool("SECURE_COOKIES", not DEBUG)
SESSION_COOKIE_SECURE = SECURE_COOKIES
CSRF_COOKIE_SECURE = SECURE_COOKIES
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"

# --- Email (password-reset codes, contact notifications) ------------------------------------------------------
EMAIL_BACKEND = env("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST")
EMAIL_PORT = int(env("EMAIL_PORT", "587"))
EMAIL_HOST_USER = env("EMAIL_HOST_USER")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD")
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", True)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", "GlowNomi <no-reply@glownomi.com>")
ADMINS = [("GlowNomi", e) for e in env_list("DJANGO_ADMIN_EMAILS")]
PASSWORD_RESET_CODE_MINUTES = int(env("PASSWORD_RESET_CODE_MINUTES", "15"))

# --- Uploads (Finder photos: up to 5 × 10 MB) -----------------------------------------------------------------
DATA_UPLOAD_MAX_MEMORY_SIZE = 60 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024

CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "glownomi"}}
if env("REDIS_URL"):
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.redis.RedisCache", "LOCATION": env("REDIS_URL")}}

# --- Django REST framework ------------------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["core.auth.CsrfSessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"]
    + (["rest_framework.renderers.BrowsableAPIRenderer"] if DEBUG else []),
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
        "rest_framework.parsers.MultiPartParser",
        "rest_framework.parsers.FormParser",
    ],
    "EXCEPTION_HANDLER": "core.api.exception_handler",
    "DEFAULT_THROTTLE_RATES": {
        "auth": env("THROTTLE_AUTH", "20/min"),
        "reset": env("THROTTLE_RESET", "5/hour"),
        "contact": env("THROTTLE_CONTACT", "5/hour"),
        "analysis": env("THROTTLE_ANALYSIS", "30/hour"),
    },
    "UNAUTHENTICATED_USER": "django.contrib.auth.models.AnonymousUser",
}

# --- AI (Finder analysis) --------------------------------------------------------------------------------------
# AI_PROVIDER: "auto" (Kimi when MOONSHOT_API_KEY is set, else Ollama), "kimi", "ollama" or "off".
AI_PROVIDER = env("AI_PROVIDER", "auto").lower()
MOONSHOT_API_KEY = env("MOONSHOT_API_KEY")
KIMI_BASE_URL = env("KIMI_BASE_URL", "https://api.moonshot.ai/v1")
KIMI_MODEL = env("KIMI_MODEL", "kimi-k3")
KIMI_REASONING_EFFORT = env("KIMI_REASONING_EFFORT", "low")
OLLAMA_API_URL = env("OLLAMA_API_URL", "http://localhost:11434/api/chat")
OLLAMA_MODEL = env("OLLAMA_MODEL", "llama3.2")
FINDER_WORKERS = int(env("FINDER_WORKERS", "2"))
FINDER_RUN_INLINE = env_bool("FINDER_RUN_INLINE", TESTING)  # run analyses in the request (tests, simple hosting)
FINDER_KEEP_PHOTOS = env_bool("FINDER_KEEP_PHOTOS", False)  # True keeps photo files forever
FINDER_PHOTO_HOURS = int(env("FINDER_PHOTO_HOURS", "24"))  # photos are kept this long so follow-ups can reuse them
FINDER_MAX_FOLLOW_UPS = int(env("FINDER_MAX_FOLLOW_UPS", "10"))  # follow-ups per conversation
FREE_ANALYSES = int(env("FREE_ANALYSES", "3"))  # completed AI analyses a free account gets; Premium is unlimited

# --- Videos and retailers (each one turns on when its keys are set) -------------------------------------------
YOUTUBE_API_KEY = env("YOUTUBE_API_KEY")
EBAY_CLIENT_ID = env("EBAY_CLIENT_ID")
EBAY_CLIENT_SECRET = env("EBAY_CLIENT_SECRET")
EBAY_MARKETPLACE_ID = env("EBAY_MARKETPLACE_ID", "EBAY_US")
EBAY_OAUTH_URL = env("EBAY_OAUTH_URL", "https://api.ebay.com/identity/v1/oauth2/token")
EBAY_BROWSE_URL = env("EBAY_BROWSE_URL", "https://api.ebay.com/buy/browse/v1/item_summary/search")
EBAY_CAMPAIGN_ID = env("EBAY_CAMPAIGN_ID")
ALIEXPRESS_APP_KEY = env("ALIEXPRESS_APP_KEY")
ALIEXPRESS_APP_SECRET = env("ALIEXPRESS_APP_SECRET")
ALIEXPRESS_TRACKING_ID = env("ALIEXPRESS_TRACKING_ID")
ALIEXPRESS_SHIP_TO = env("ALIEXPRESS_SHIP_TO", "US")
AMAZON_CREDENTIAL_ID = env("AMAZON_CREDENTIAL_ID")
AMAZON_CREDENTIAL_SECRET = env("AMAZON_CREDENTIAL_SECRET")
AMAZON_CREDENTIAL_VERSION = env("AMAZON_CREDENTIAL_VERSION", "3.1")
AMAZON_PARTNER_TAG = env("AMAZON_PARTNER_TAG")
AMAZON_MARKETPLACE = env("AMAZON_MARKETPLACE", "www.amazon.com")
APIFY_TOKEN = env("APIFY_TOKEN")
ALIBABA_APIFY_ACTOR = env("ALIBABA_APIFY_ACTOR", "easyapi~alibaba-product-search-scraper")
SHOPIFY_STORES = env_list("SHOPIFY_STORES")
SHOPIFY_ACCESS_TOKEN = env("SHOPIFY_ACCESS_TOKEN")

# --- Real products (scripts/scrape_products.py writes this file; seed_catalog imports it when it exists) ---------
SCRAPED_PRODUCTS_DB = Path(env("SCRAPED_PRODUCTS_DB", str(BASE_DIR / "data" / "scraped_products.sqlite3")))
if not SCRAPED_PRODUCTS_DB.is_absolute():
    SCRAPED_PRODUCTS_DB = BASE_DIR / SCRAPED_PRODUCTS_DB
# The 10 fictional example products: "auto" shows them only while the catalog has no real (imported) products;
# "true" or "false" always shows or hides them. Applied by seed_catalog and import_scraped_products.
SHOW_EXAMPLE_PRODUCTS = env("SHOW_EXAMPLE_PRODUCTS", "auto").strip().lower()
if SHOW_EXAMPLE_PRODUCTS not in {"auto", "true", "false"}:
    SHOW_EXAMPLE_PRODUCTS = "auto"

# --- Premium (Stripe) ------------------------------------------------------------------------------------------
STRIPE_SECRET_KEY = env("STRIPE_SECRET_KEY")
STRIPE_WEBHOOK_SECRET = env("STRIPE_WEBHOOK_SECRET")
STRIPE_PRICE_MONTHLY = env("STRIPE_PRICE_MONTHLY")
STRIPE_PRICE_YEARLY = env("STRIPE_PRICE_YEARLY")
PREMIUM_PRICE_MONTHLY_LABEL = env("PREMIUM_PRICE_MONTHLY_LABEL", "Price TBD")
PREMIUM_PRICE_YEARLY_LABEL = env("PREMIUM_PRICE_YEARLY_LABEL", "Price TBD")
SUPERUSERS_ARE_PREMIUM = env_bool("SUPERUSERS_ARE_PREMIUM", True)  # superusers get Premium without a subscription

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"simple": {"format": "[{asctime}] {levelname} {name}: {message}", "style": "{"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "simple"}},
    "root": {"handlers": ["console"], "level": "INFO"},
    "loggers": {"django.request": {"handlers": ["console"], "level": "WARNING", "propagate": False}},
}
