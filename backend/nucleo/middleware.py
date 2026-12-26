POLITICA = "; ".join(
    [
        "default-src 'self'",
        "img-src 'self' data: https://tile.openstreetmap.org",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)


class CabecalhosPrivados:
    """Bloqueia buscadores, restringe conteúdo externo e impede cache da API."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        resposta = self.get_response(request)
        resposta["X-Robots-Tag"] = "noindex, nofollow, noarchive"
        resposta.headers.setdefault("Content-Security-Policy", POLITICA)
        if request.path.startswith("/api/"):
            resposta["Cache-Control"] = "no-store"
        return resposta
