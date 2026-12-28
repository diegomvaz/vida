from django.urls import path, re_path
from rest_framework.routers import SimpleRouter

from .api import Recordacoes
from .links import CapaSpotify, MiniaturaVideo, TituloSpotify, TituloVideo
from .musicas import DetalhesMusica, Musicas
from .obras import DetalhesObra, ImagemObra, Obras

SPOTIFY = r"(?P<tipo>track|album|playlist|artist|episode|show)/(?P<ident>[A-Za-z0-9]{10,40})"

rotas = SimpleRouter(trailing_slash=False)
rotas.register("recordacoes", Recordacoes)
urlpatterns = [
    path("obras", Obras.as_view()),
    path("obras/detalhes", DetalhesObra.as_view()),
    path("obras/musicas", Musicas.as_view()),
    path("obras/musicas/detalhes", DetalhesMusica.as_view()),
    path("obras/imagem", ImagemObra.as_view()),
    re_path(r"^links/youtube/(?P<video>[\w-]{6,20})$", MiniaturaVideo.as_view()),
    re_path(r"^links/youtube/(?P<video>[\w-]{6,20})/titulo$", TituloVideo.as_view()),
    re_path(rf"^links/spotify/{SPOTIFY}$", CapaSpotify.as_view()),
    re_path(rf"^links/spotify/{SPOTIFY}/titulo$", TituloSpotify.as_view()),
    *rotas.urls,
]
