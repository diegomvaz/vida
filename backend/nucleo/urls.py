from django.urls import path
from rest_framework.routers import SimpleRouter

from .api import Locais, Pessoas
from .busca import Busca
from .demonstracao import EntrarNaDemonstracao
from .enderecos import DadosPublicos, Enderecos
from . import api_envios as envios
from . import api_sistema as sistema
from .autenticacao import Entrar, Sair, SituacaoSessao

rotas = SimpleRouter(trailing_slash=False)
rotas.register("pessoas", Pessoas)
rotas.register("locais", Locais)

urlpatterns = [
    path("sessao", SituacaoSessao.as_view()),
    path("entrar", Entrar.as_view()),
    path("demonstracao", EntrarNaDemonstracao.as_view()),
    path("sair", Sair.as_view()),
    path("busca", Busca.as_view()),
    path("enderecos", Enderecos.as_view()),
    path("enderecos/lugar", DadosPublicos.as_view()),
    path("envios", envios.Envios.as_view()),
    path("envios/<uuid:pk>", envios.UmEnvio.as_view()),
    path("envios/<uuid:pk>/concluir", envios.ConcluirEnvio.as_view()),
    path("arquivos", sistema.Arquivos.as_view()),
    path("arquivos/<uuid:pk>", sistema.UmArquivo.as_view()),
    path("arquivos/<uuid:pk>/conteudo", sistema.ConteudoArquivo.as_view()),
    path("arquivos/<uuid:pk>/miniatura", sistema.MiniaturaArquivo.as_view()),
    path("sistema", sistema.Sistema.as_view()),
    path("google/conectar", sistema.ConectarGoogle.as_view()),
    path("google/retorno", sistema.RetornoGoogle.as_view()),
    path("google/desconectar", sistema.DesconectarGoogle.as_view()),
    path("backup/chave", sistema.NovaChaveBackup.as_view()),
    path("backup/agora", sistema.BackupAgora.as_view()),
    *rotas.urls,
]
