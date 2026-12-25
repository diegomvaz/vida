from django.urls import path

from .api import Agenda, Hoje

urlpatterns = [path("hoje", Hoje.as_view()), path("agenda", Agenda.as_view())]
