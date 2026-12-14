from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone


class LandingPageContent(models.Model):
    """
    Model for storing landing page content that can be managed via admin.
    """
    title = models.CharField(max_length=200, default="Welcome to AuraOS")
    subtitle = models.TextField(default="Your intelligent AI-powered operating system")
    hero_image = models.ImageField(upload_to='landing/', blank=True, null=True)
    cta_text = models.CharField(max_length=100, default="Get Started")
    cta_link = models.CharField(max_length=200, default="/dashboard")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Landing Page Content"
        verbose_name_plural = "Landing Page Contents"

    def __str__(self):
        return self.title


class Feature(models.Model):
    """
    Model for landing page features.
    """
    title = models.CharField(max_length=100)
    description = models.TextField()
    icon = models.CharField(max_length=50, help_text="FontAwesome icon class (e.g., fa-brain)")
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['order']
        verbose_name = "Feature"
        verbose_name_plural = "Features"

    def __str__(self):
        return self.title


class Testimonial(models.Model):
    """
    Model for customer testimonials on landing page.
    """
    name = models.CharField(max_length=100)
    role = models.CharField(max_length=100)
    company = models.CharField(max_length=100, blank=True)
    content = models.TextField()
    avatar = models.ImageField(upload_to='testimonials/', blank=True, null=True)
    rating = models.PositiveIntegerField(default=5, choices=[(i, i) for i in range(1, 6)])
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Testimonial"
        verbose_name_plural = "Testimonials"

    def __str__(self):
        return f"{self.name} - {self.company}"


class NewsletterSubscriber(models.Model):
    """
    Model for newsletter subscribers from landing page.
    """
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)
    subscribed_at = models.DateTimeField(auto_now_add=True)
    unsubscribed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Newsletter Subscriber"
        verbose_name_plural = "Newsletter Subscribers"

    def __str__(self):
        return self.email