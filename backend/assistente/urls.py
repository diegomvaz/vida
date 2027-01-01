from django.urls import path

from .api import Sugerir

urlpatterns = [path("assistente/sugerir", Sugerir.as_view())]
