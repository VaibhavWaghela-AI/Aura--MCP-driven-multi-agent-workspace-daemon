from django.urls import path
from .views import (
    LandingPageAPIView,
    NewsletterSubscribeView,
    NewsletterUnsubscribeView,
    HealthCheckView,
)

app_name = 'landing'

urlpatterns = [
    path('', LandingPageAPIView.as_view(), name='landing-page'),
    path('health/', HealthCheckView.as_view(), name='health-check'),
    path('newsletter/subscribe/', NewsletterSubscribeView.as_view(), name='newsletter-subscribe'),
    path('newsletter/unsubscribe/', NewsletterUnsubscribeView.as_view(), name='newsletter-unsubscribe'),
]