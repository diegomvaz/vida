from rest_framework.routers import SimpleRouter

from .api import Tarefas

rotas = SimpleRouter(trailing_slash=False)
rotas.register("tarefas", Tarefas, basename="tarefa")
urlpatterns = rotas.urls
