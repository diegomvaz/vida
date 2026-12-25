from django.urls import path
from rest_framework.routers import SimpleRouter

from .api import Locais, Pessoas
from .busca import Busca
from .autenticacao import Entrar, Sair, SituacaoSessao

rotas = SimpleRouter(trailing_slash=False)
rotas.register("pessoas", Pessoas)
rotas.register("locais", Locais)

urlpatterns = [
    path("sessao", SituacaoSessao.as_view()),
    path("entrar", Entrar.as_view()),
    path("sair", Sair.as_view()),
    path("busca", Busca.as_view()),
    *rotas.urls,
]
