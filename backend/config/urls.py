"""URL map. Everything the Next.js app calls lives under /api/v1/; Django's own admin is at /django-admin/."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from core.views import ApiIndexView, CsrfView, HealthView
from staff.views import PublicSiteView

admin.site.site_header = "GlowNomi administration"
admin.site.site_title = "GlowNomi admin"

api_v1 = [
    path("", ApiIndexView.as_view(), name="api-index"),
    path("health/", HealthView.as_view(), name="health"),
    path("site/", PublicSiteView.as_view(), name="site"),
    path("auth/csrf/", CsrfView.as_view(), name="csrf"),
    path("auth/", include("accounts.urls")),
    path("", include("catalog.urls")),
    path("me/", include("userdata.urls")),
    path("finder/", include("finder.urls")),
    path("billing/", include("billing.urls")),
    path("contact/", include("contact.urls")),
    path("admin/", include("staff.urls")),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/v1/", include(api_v1)),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
