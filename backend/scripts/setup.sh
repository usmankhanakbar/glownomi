#!/usr/bin/env sh
# First-time setup for the GlowNomi API (macOS/Linux). Safe to re-run.
set -e
cd "$(dirname "$0")/.."
[ -d .venv ] || python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
[ -f .env ] || { cp .env.example .env; echo "Created backend/.env from .env.example — review it."; }
python manage.py migrate
python manage.py seed_catalog
python manage.py seed_workspace
echo
echo "Done. Next: python manage.py createsuperuser   (then: python manage.py seed_workspace --owner <that email>)"
echo "      python manage.py runserver 8000"
