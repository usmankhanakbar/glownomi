from django.urls import path

from . import views as v

urlpatterns = [
    path("saved-data/", v.SavedDataView.as_view(), name="saved-data"),
    path("shelves/", v.ShelvesView.as_view(), name="shelves"),
    path("shelves/<str:shelf_id>/", v.ShelfView.as_view(), name="shelf"),
    path("shelves/<str:shelf_id>/items/", v.ShelfItemsView.as_view(), name="shelf-items"),
    path("shelves/<str:shelf_id>/items/<str:product_id>/", v.ShelfItemView.as_view(), name="shelf-item"),
    path("shelves/<str:shelf_id>/move/", v.ShelfMoveView.as_view(), name="shelf-move"),
    path("routines/", v.RoutinesView.as_view(), name="routines"),
    path("routines/reminders/", v.RemindersView.as_view(), name="routine-reminders"),
    path("routines/<str:routine_id>/", v.RoutineView.as_view(), name="routine"),
    path("routines/<str:routine_id>/main/", v.RoutineMainView.as_view(), name="routine-main"),
    path("routines/<str:routine_id>/select/", v.RoutineSelectView.as_view(), name="routine-select"),
    path("routines/<str:routine_id>/steps/", v.RoutineStepsView.as_view(), name="routine-steps"),
    path("routines/<str:routine_id>/steps/<str:step_id>/", v.RoutineStepView.as_view(), name="routine-step"),
    path("routines/<str:routine_id>/steps/<str:step_id>/move/", v.RoutineStepMoveView.as_view(), name="routine-step-move"),
    path("routines/<str:routine_id>/check-ins/", v.CheckInView.as_view(), name="routine-checkins"),
    path("routines/<str:routine_id>/today/", v.TodayView.as_view(), name="routine-today"),
    path("routines/<str:routine_id>/progress/", v.ProgressView.as_view(), name="routine-progress"),
    path("recent-comparisons/", v.RecentComparisonsView.as_view(), name="recent-comparisons"),
    path("profile/", v.BeautyProfileView.as_view(), name="beauty-profile"),
]
