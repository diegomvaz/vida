from rest_framework.routers import SimpleRouter

from . import api

rotas = SimpleRouter(trailing_slash=False)
rotas.register("cursos", api.Cursos)
rotas.register("disciplinas", api.Disciplinas)
rotas.register("avaliacoes", api.Avaliacoes)
rotas.register("topicos", api.Topicos)
rotas.register("materiais", api.Materiais)
rotas.register("sessoes", api.Sessoes)
rotas.register("certificados", api.Certificados)
urlpatterns = rotas.urls
