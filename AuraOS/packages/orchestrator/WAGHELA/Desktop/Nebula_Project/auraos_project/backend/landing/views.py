from django.shortcuts import render
from django.http import JsonResponse
from django.views import View
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.core.mail import send_mail
from django.conf import settings
import json

from .models import LandingPageContent, Feature, Testimonial, NewsletterSubscriber


class LandingPageAPIView(View):
    """API endpoint for landing page data"""
    
    def get(self, request):
        # Get active landing page content
        content = LandingPageContent.get_active()
        
        # Get active features
        features = Feature.objects.filter(is_active=True).values(
            'title', 'description', 'icon', 'order'
        )
        
        # Get active testimonials
        testimonials = Testimonial.objects.filter(is_active=True).values(
            'name', 'role', 'company', 'content', 'rating'
        )[:6]  # Limit to 6 testimonials
        
        data = {
            'hero': {
                'title': content.title if content else "Welcome to AuraOS",
                'subtitle': content.subtitle if content else "Your intelligent operating system for the AI era",
                'cta_text': content.cta_text if content else "Get Started",
                'cta_link': content.cta_link if content else "/signup",
                'hero_image': content.hero_image.url if content and content.hero_image else None,
            },
            'features': list(features),
            'testimonials': list(testimonials),
        }
        
        return JsonResponse(data)


@method_decorator(csrf_exempt, name='dispatch')
class NewsletterSubscribeView(View):
    """API endpoint for newsletter subscription"""
    
    def post(self, request):
        try:
            data = json.loads(request.body)
            email = data.get('email', '').strip().lower()
            name = data.get('name', '').strip()
            
            if not email:
                return JsonResponse(
                    {'success': False, 'error': 'Email is required'},
                    status=400
                )
            
            # Basic email validation
            if '@' not in email or '.' not in email.split('@')[-1]:
                return JsonResponse(
                    {'success': False, 'error': 'Invalid email format'},
                    status=400
                )
            
            # Check if already subscribed
            subscriber, created = NewsletterSubscriber.objects.get_or_create(
                email=email,
                defaults={'name': name, 'source': 'landing_page'}
            )
            
            if not created:
                if not subscriber.is_active:
                    # Reactivate if previously unsubscribed
                    subscriber.is_active = True
                    subscriber.unsubscribed_at = None
                    subscriber.save()
                    return JsonResponse({
                        'success': True,
                        'message': 'Welcome back! You\'ve been resubscribed.',
                        'created': False
                    })
                else:
                    return JsonResponse({
                        'success': False,
                        'error': 'This email is already subscribed',
                        'created': False
                    }, status=400)
            
            # Send welcome email (optional)
            try:
                if hasattr(settings, 'EMAIL_HOST') and settings.EMAIL_HOST:
                    send_mail(
                        subject='Welcome to AuraOS Newsletter!',
                        message=f'Hi {name or "there"},\n\nThanks for subscribing to the AuraOS newsletter!\n\nBest regards,\nThe AuraOS Team',
                        from_email=settings.DEFAULT_FROM_EMAIL,
                        recipient_list=[email],
                        fail_silently=True,
                    )
            except Exception:
                pass  # Fail silently for email
            
            return JsonResponse({
                'success': True,
                'message': 'Successfully subscribed to newsletter!',
                'created': True
            })
            
        except json.JSONDecodeError:
            return JsonResponse(
                {'success': False, 'error': 'Invalid JSON'},
                status=400
            )
        except Exception as e:
            return JsonResponse(
                {'success': False, 'error': str(e)},
                status=500
            )


@method_decorator(csrf_exempt, name='dispatch')
class NewsletterUnsubscribeView(View):
    """API endpoint for newsletter unsubscription"""
    
    def post(self, request):
        try:
            data = json.loads(request.body)
            email = data.get('email', '').strip().lower()
            
            if not email:
                return JsonResponse(
                    {'success': False, 'error': 'Email is required'},
                    status=400
                )
            
            try:
                subscriber = NewsletterSubscriber.objects.get(email=email)
                subscriber.unsubscribe()
                return JsonResponse({
                    'success': True,
                    'message': 'Successfully unsubscribed'
                })
            except NewsletterSubscriber.DoesNotExist:
                return JsonResponse(
                    {'success': False, 'error': 'Email not found'},
                    status=404
                )
                
        except json.JSONDecodeError:
            return JsonResponse(
                {'success': False, 'error': 'Invalid JSON'},
                status=400
            )
        except Exception as e:
            return JsonResponse(
                {'success': False, 'error': str(e)},
                status=500
            )


class HealthCheckView(View):
    """Health check endpoint for monitoring"""
    
    def get(self, request):
        return JsonResponse({
            'status': 'healthy',
            'service': 'landing-api',
            'version': '1.0.0'
        })