from django.urls import path

from . import views

urlpatterns = [
    path("state/", views.StateView.as_view(), name="admin-state"),
    path("records/<str:module>/", views.RecordsView.as_view(), name="admin-records"),
    path("records/<str:module>/<str:key>/", views.RecordView.as_view(), name="admin-record"),
    path("settings/", views.SettingsView.as_view(), name="admin-settings"),
    path("activity/", views.ActivityView.as_view(), name="admin-activity"),
]
