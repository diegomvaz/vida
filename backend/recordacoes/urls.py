from django.urls import path
from rest_framework.routers import SimpleRouter

from .api import Recordacoes
from .obras import DetalhesObra, ImagemObra, Obras

rotas = SimpleRouter(trailing_slash=False)
rotas.register("recordacoes", Recordacoes)
urlpatterns = [
    path("obras", Obras.as_view()),
    path("obras/detalhes", DetalhesObra.as_view()),
    path("obras/imagem", ImagemObra.as_view()),
    *rotas.urls,
]
