"""Deletes Finder photos older than FINDER_PHOTO_HOURS. Runs automatically with each analysis; schedule it (cron)
too if analyses are rare:   python manage.py purge_finder_photos"""

from django.core.management.base import BaseCommand

from finder.services.orchestrator import purge_expired_photos


class Command(BaseCommand):
    help = "Delete Finder photos older than FINDER_PHOTO_HOURS."

    def handle(self, *args, **opts):
        self.stdout.write(self.style.SUCCESS(f"Deleted {purge_expired_photos()} photo(s)."))
