from core.settings.base import *  # noqa

DEBUG = config('DJANGO_DEBUG', default=True, cast=bool)  # noqa

SECRET_KEY = SECRET_KEY or 'django-insecure-development-only-key'  # noqa

ALLOWED_HOSTS = config(  # noqa
    'DJANGO_ALLOWED_HOSTS', default='localhost,127.0.0.1,0.0.0.0,testserver', cast=Csv(),  # noqa
)

CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = config(  # noqa
    'DJANGO_CORS_ALLOWED_ORIGINS',
    default='http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000',
    cast=Csv(),  # noqa
)

REST_FRAMEWORK['DEFAULT_RENDERER_CLASSES'] = [  # noqa
    'rest_framework.renderers.JSONRenderer',
    'rest_framework.renderers.BrowsableAPIRenderer',
]

SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
