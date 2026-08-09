import logging

from rest_framework import exceptions
from rest_framework.views import exception_handler as drf_exception_handler
from django.core.exceptions import (
    PermissionDenied as DjangoPermissionDenied,
    ValidationError as DjangoValidationError,
)

logger = logging.getLogger(__name__)


def _to_drf_exception(exc):
    """خطاهای جنگو را به معادل DRF تبدیل می‌کند تا کد وضعیت درست برگردد."""
    if isinstance(exc, DjangoValidationError):
        if hasattr(exc, 'message_dict'):
            return exceptions.ValidationError(exc.message_dict)
        return exceptions.ValidationError(list(exc.messages))
    if isinstance(exc, DjangoPermissionDenied):
        return exceptions.PermissionDenied(str(exc) or None)
    return exc


def custom_exception_handler(exc, context):
    exc = _to_drf_exception(exc)

    response = drf_exception_handler(exc, context)

    view = context.get('view')
    request = context.get('request')
    location = f'{type(view).__name__}:{getattr(request, "method", "?")} {getattr(request, "path", "?")}'

    if response is None:
        # خطای مدیریت‌نشده: باید لاگ شود تا بی‌صدا به ۵۰۰ تبدیل نشود
        logger.exception('Unhandled exception in %s', location, exc_info=exc)
        return None

    if response.status_code >= 500:
        logger.error('Server error (%s) in %s', response.status_code, location, exc_info=exc)

    response.data = {
        'error': {
            'code': getattr(exc, 'default_code', 'error'),
            'message': response.data,
        }
    }

    return response
