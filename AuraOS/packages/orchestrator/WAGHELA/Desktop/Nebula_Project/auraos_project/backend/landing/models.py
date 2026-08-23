from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class LandingPageContent(models.Model):
    """Main landing page content - only one should be active at a time"""
    title = models.CharField(max_length=200, default="Welcome to AuraOS")
    subtitle = models.TextField(default="Your intelligent operating system for the AI era")
    hero_image = models.ImageField(upload_to='landing/hero/', blank=True, null=True)
    cta_text = models.CharField(max_length=100, default="Get Started")
    cta_link = models.CharField(max_length=200, default="/signup")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        verbose_name = "Landing Page Content"
        verbose_name_plural = "Landing Page Contents"
    
    def __str__(self):
        return f"{self.title} ({'Active' if self.is_active else 'Inactive'})"
    
    def save(self, *args, **kwargs):
        if self.is_active:
            # Ensure only one active landing page
            LandingPageContent.objects.exclude(pk=self.pk).filter(is_active=True).update(is_active=False)
        super().save(*args, **kwargs)
    
    @classmethod
    def get_active(cls):
        return cls.objects.filter(is_active=True).first()


class Feature(models.Model):
    """Features displayed on landing page"""
    ICON_CHOICES = [
        ('cpu', 'CPU/Processor'),
        ('brain', 'AI Brain'),
        ('shield', 'Security'),
        ('cloud', 'Cloud'),
        ('network', 'Network'),
        ('database', 'Database'),
        ('code', 'Code/Development'),
        ('chart', 'Analytics'),
        ('lock', 'Privacy'),
        ('speed', 'Performance'),
    ]
    
    title = models.CharField(max_length=100)
    description = models.TextField()
    icon = models.CharField(max_length=50, choices=ICON_CHOICES, default='cpu')
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['order']
        verbose_name = "Feature"
        verbose_name_plural = "Features"
    
    def __str__(self):
        return self.title


class Testimonial(models.Model):
    """Customer testimonials for landing page"""
    name = models.CharField(max_length=100)
    role = models.CharField(max_length=100)
    company = models.CharField(max_length=100, blank=True)
    content = models.TextField()
    avatar = models.ImageField(upload_to='landing/testimonials/', blank=True, null=True)
    rating = models.PositiveIntegerField(default=5, choices=[(i, i) for i in range(1, 6)])
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['-created_at']
        verbose_name = "Testimonial"
        verbose_name_plural = "Testimonials"
    
    def __str__(self):
        return f"{self.name} - {self.company}"


class NewsletterSubscriber(models.Model):
    """Newsletter subscribers from landing page"""
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)
    subscribed_at = models.DateTimeField(auto_now_add=True)
    unsubscribed_at = models.DateTimeField(null=True, blank=True)
    source = models.CharField(max_length=100, default='landing_page')
    
    class Meta:
        ordering = ['-subscribed_at']
        verbose_name = "Newsletter Subscriber"
        verbose_name_plural = "Newsletter Subscribers"
    
    def __str__(self):
        return self.email
    
    def unsubscribe(self):
        self.is_active = False
        self.unsubscribed_at = timezone.now()
        self.save()