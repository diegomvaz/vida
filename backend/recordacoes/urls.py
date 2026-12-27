from django.urls import path, re_path
from rest_framework.routers import SimpleRouter

from .api import Recordacoes
from .links import MiniaturaVideo, TituloVideo
from .obras import DetalhesObra, ImagemObra, Obras

rotas = SimpleRouter(trailing_slash=False)
rotas.register("recordacoes", Recordacoes)
urlpatterns = [
    path("obras", Obras.as_view()),
    path("obras/detalhes", DetalhesObra.as_view()),
    path("obras/imagem", ImagemObra.as_view()),
    re_path(r"^links/youtube/(?P<video>[\w-]{6,20})$", MiniaturaVideo.as_view()),
    re_path(r"^links/youtube/(?P<video>[\w-]{6,20})/titulo$", TituloVideo.as_view()),
    *rotas.urls,
]
