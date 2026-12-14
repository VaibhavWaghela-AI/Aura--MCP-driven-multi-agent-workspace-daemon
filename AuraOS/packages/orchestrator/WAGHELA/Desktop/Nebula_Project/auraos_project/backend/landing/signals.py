from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.core.mail import send_mail
from django.conf import settings

from .models import LandingPageContent, Feature, Testimonial, NewsletterSubscriber


@receiver(pre_save, sender=LandingPageContent)
def ensure_single_active_landing(sender, instance, **kwargs):
    """Ensure only one landing page content is active at a time"""
    if instance.is_active:
        LandingPageContent.objects.exclude(pk=instance.pk).filter(is_active=True).update(is_active=False)


@receiver(post_save, sender=NewsletterSubscriber)
def send_welcome_email(sender, instance, created, **kwargs):
    """Send welcome email when new subscriber is created"""
    if created and hasattr(settings, 'EMAIL_HOST') and settings.EMAIL_HOST:
        try:
            send_mail(
                subject='Welcome to AuraOS Newsletter!',
                message=f'Hi {instance.name or "there"},\n\n'
                        f'Thanks for subscribing to the AuraOS newsletter!\n\n'
                        f'Best regards,\nThe AuraOS Team',
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[instance.email],
                fail_silently=True,
            )
        except Exception:
            pass  # Fail silently


@receiver(post_save, sender=Feature)
def invalidate_feature_cache(sender, instance, **kwargs):
    """Invalidate cache when feature is updated"""
    from django.core.cache import cache
    cache.delete('landing_features')


@receiver(post_save, sender=Testimonial)
def invalidate_testimonial_cache(sender, instance, **kwargs):
    """Invalidate cache when testimonial is updated"""
    from django.core.cache import cache
    cache.delete('landing_testimonials')


@receiver(post_save, sender=LandingPageContent)
def invalidate_landing_cache(sender, instance, **kwargs):
    """Invalidate cache when landing content is updated"""
    from django.core.cache import cache
    cache.delete('landing_content')
    cache.delete('landing_features')
    cache.delete('landing_testimonials')