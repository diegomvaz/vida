from django.urls import path

from .api import Agenda, Dia, Hoje

urlpatterns = [path("hoje", Hoje.as_view()), path("agenda", Agenda.as_view()), path("dia/<str:data>", Dia.as_view())]
