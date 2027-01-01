from django.conf import settings
from django.http import HttpResponse, JsonResponse
from django.urls import include, path, re_path
from django.views.decorators.cache import never_cache


def saude_app(request):
    return HttpResponse("ok", content_type="text/plain")


def api_inexistente(request):
    return JsonResponse({"detail": "Endereço inexistente."}, status=404)


@never_cache
def interface(request):
    """Entrega o React em qualquer rota; os dados só saem pela API, com login."""
    pagina = settings.FRONTEND_DIR / "index.html"
    if not pagina.is_file():
        return HttpResponse("Interface não compilada. Rode `npm run build`.", status=503)
    return HttpResponse(pagina.read_bytes(), content_type="text/html; charset=utf-8")


urlpatterns = [
    path("saude-app", saude_app),
    path("api/", include("nucleo.urls")),
    path("api/", include("tarefas.urls")),
    path("api/", include("saude.urls")),
    path("api/", include("recordacoes.urls")),
    path("api/", include("estudos.urls")),
    path("api/", include("painel.urls")),
    path("api/", include("assistente.urls")),
    re_path(r"^api/", api_inexistente),
    re_path(r"^(?!static/|assets/).*$", interface),
]
