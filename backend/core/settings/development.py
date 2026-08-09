from core.settings.base import *  # noqa

DEBUG = config('DJANGO_DEBUG', default=True, cast=bool)  # noqa

ALLOWED_HOSTS = ['*']

CORS_ALLOW_ALL_ORIGINS = True

SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {
        'console': {'class': 'logging.StreamHandler'},
    },
    'root': {
        'handlers': ['console'],
        'level': 'INFO',
    },
    'loggers': {
        'django.db.backends': {
            'handlers': ['console'],
            'level': 'WARNING',
            'propagate': False,
        },
        'api': {
            'handlers': ['console'],
            'level': config('DJANGO_LOG_LEVEL', default='INFO'),  # noqa
            'propagate': False,
        },
    },
}
