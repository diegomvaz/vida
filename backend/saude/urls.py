from django.urls import path
from rest_framework.routers import SimpleRouter

from . import api

rotas = SimpleRouter(trailing_slash=False)
rotas.register("refeicoes", api.Refeicoes)
rotas.register("pesos", api.Pesos)
rotas.register("atividades", api.Atividades)
rotas.register("profissionais", api.Profissionais)
rotas.register("consultas", api.Consultas)
rotas.register("exames", api.Exames)

urlpatterns = [
    path("anexos-exame/<uuid:pk>", api.Anexo.as_view()),
    path("marcadores", api.Marcadores.as_view()),
    path("historico.pdf", api.Historico.as_view()),
    *rotas.urls,
]
