from django.urls import path

from . import views

urlpatterns = [
    path("plans/", views.PlansView.as_view(), name="plans"),
    path("status/", views.BillingStatusView.as_view(), name="billing-status"),
    path("checkout/", views.CheckoutView.as_view(), name="checkout"),
    path("portal/", views.PortalView.as_view(), name="portal"),
    path("return/", views.checkout_return, name="checkout-return"),
    path("webhook/", views.webhook, name="stripe-webhook"),
]
