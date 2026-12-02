from django.conf import settings


class SecurityHeadersMiddleware:
    """
    Middleware de endurecimiento de cabeceras HTTP de seguridad (Defense-in-Depth).
    Añade CSP (Content-Security-Policy), Permissions-Policy, Cross-Origin-Opener-Policy
    y, cuando el despliegue está detrás de HTTPS, Strict-Transport-Security (HSTS).

    Por qué HSTS se agrega aquí y no con SECURE_HSTS_SECONDS de Django:
    API Gateway recibe HTTPS y reenvía a Gunicorn por HTTP (puerto 8000). Para Django
    la petición no es segura (request.is_secure() es False) y su SecurityMiddleware
    nunca enviaría HSTS. El navegador sí recibe la respuesta por HTTPS desde el
    gateway, que es donde la cabecera tiene efecto (hallazgo ZAP 10035).
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response['Content-Security-Policy'] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; "
            "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net; "
            "img-src 'self' data: https:; "
            "connect-src 'self'; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self';"
        )
        response['Permissions-Policy'] = "camera=(), microphone=(), geolocation=(), payment=()"
        response['Cross-Origin-Opener-Policy'] = 'same-origin'
        hsts_seconds = getattr(settings, 'HSTS_BEHIND_PROXY_SECONDS', 0)
        if hsts_seconds:
            response['Strict-Transport-Security'] = f'max-age={hsts_seconds}'
        return response
