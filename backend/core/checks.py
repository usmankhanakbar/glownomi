"""Startup check: warns when the models have changed but the migrations haven't (the database would then be
missing columns and API calls would fail). Runs with runserver, migrate and check."""

from django.apps import apps
from django.core.checks import Warning, register
from django.db import connections
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.loader import MigrationLoader
from django.db.migrations.questioner import NonInteractiveMigrationQuestioner
from django.db.migrations.state import ProjectState

OUR_APPS = ("accounts", "catalog", "userdata", "finder", "billing", "contact", "staff")


@register()
def migrations_match_models(app_configs=None, **kwargs):
    try:
        loader = MigrationLoader(connections["default"], ignore_no_migrations=True)
        changes = MigrationAutodetector(
            loader.project_state(), ProjectState.from_apps(apps), NonInteractiveMigrationQuestioner(specified_apps=OUR_APPS)
        ).changes(graph=loader.graph)
    except Exception:  # never block startup because of this check
        return []
    stale = sorted(app for app in changes if app in OUR_APPS)
    if not stale:
        return []
    return [Warning(
        f"The models in {', '.join(stale)} have changes that no migration describes, so the database is missing them.",
        hint="Run: python manage.py makemigrations && python manage.py migrate",
        id="glownomi.W001",
    )]
