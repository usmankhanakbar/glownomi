from django.urls import path

from . import views

urlpatterns = [
    path("", views.FinderStatusView.as_view(), name="finder"),
    path("analyses/", views.AnalysesView.as_view(), name="analyses"),
    path("analyses/<uuid:pk>/", views.AnalysisView.as_view(), name="analysis"),
    path("analyses/<uuid:pk>/follow-ups/", views.FollowUpView.as_view(), name="analysis-follow-ups"),
]
