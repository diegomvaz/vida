POLITICA = "; ".join(
    [
        "default-src 'self'",
        "img-src 'self' data: https://tile.openstreetmap.org",
        # O blob é o vídeo escolhido no aparelho, para tirar dele a capa.
        "media-src 'self' blob:",
        # Players dos links de recordações; a lista espelha `frontend/src/modulos/embeds.ts`.
        "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://open.spotify.com"
        " https://w.soundcloud.com https://embed.music.apple.com https://embed.podcasts.apple.com",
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
