from rest_framework.routers import SimpleRouter

from .api import Recordacoes

rotas = SimpleRouter(trailing_slash=False)
rotas.register("recordacoes", Recordacoes)
urlpatterns = rotas.urls
