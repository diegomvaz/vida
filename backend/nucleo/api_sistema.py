"""Arquivos, conexão com o Google e backup."""

import secrets
from datetime import timedelta

from django.conf import settings
from django.http import HttpResponse, HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.http import content_disposition_header
from rest_framework import serializers
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import arquivos, copia, drive
from .models import Arquivo, Backup, ChaveBackup, ConexaoGoogle


class SerializadorArquivo(serializers.ModelSerializer):
    class Meta:
        model = Arquivo
        fields = ["id", "papel", "nome", "tipo_mime", "tamanho", "situacao", "criado_em"]


class DadosArquivo(serializers.Serializer):
    dono_tipo = serializers.ChoiceField(choices=[])
    dono_id = serializers.UUIDField()
    papel = serializers.CharField(max_length=20)
    arquivo = serializers.FileField(max_length=200)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["dono_tipo"].choices = list(arquivos.DONOS)

    def validate_arquivo(self, arquivo):
        if arquivo.size > arquivos.TAMANHO_MAXIMO:
            raise serializers.ValidationError("O arquivo passa de 25 MB.")
        inicio = arquivo.read(16)
        arquivo.seek(0)
        if arquivos.tipo_do_arquivo(inicio) is None:
            raise serializers.ValidationError("Envie um PDF ou uma foto em JPG, PNG ou WebP.")
        return arquivo

    def validate(self, dados):
        dono = arquivos.DONOS[dados["dono_tipo"]]
        if dados["papel"] not in dono.papeis:
            raise serializers.ValidationError({"papel": "Este registro não aceita esse anexo."})
        inicio = dados["arquivo"].read(16)
        dados["arquivo"].seek(0)
        if dados["papel"] in dono.foto_unica and arquivos.tipo_do_arquivo(inicio) == "application/pdf":
            raise serializers.ValidationError({"arquivo": "Envie uma foto em JPG, PNG ou WebP."})
        return dados


class Arquivos(APIView):
    parser_classes = [MultiPartParser]

    def get(self, request):
        """`?dono_tipo=consulta&dono_id=...`"""
        lista = arquivos.visiveis().filter(
            dono_tipo=request.query_params.get("dono_tipo", ""),
            dono_id=request.query_params.get("dono_id"),
        )
        return Response(SerializadorArquivo(lista, many=True).data)

    def post(self, request):
        entrada = DadosArquivo(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data
        dono = get_object_or_404(arquivos.DONOS[dados["dono_tipo"]].modelo, pk=dados["dono_id"])
        novo = arquivos.guardar(
            dados["dono_tipo"], dono, dados["papel"], dados["arquivo"].name, dados["arquivo"].read()
        )
        return Response(SerializadorArquivo(novo).data, status=201)


class UmArquivo(APIView):
    def delete(self, request, pk):
        arquivos.excluir(get_object_or_404(arquivos.visiveis(), pk=pk))
        return Response(status=204)


class ConteudoArquivo(APIView):
    def get(self, request, pk):
        arquivo = get_object_or_404(Arquivo.objects.exclude(situacao="excluindo"), pk=pk)
        try:
            conteudo = arquivos.conteudo_de(arquivo)
        except drive.NaoEncontrado as erro:
            return Response({"detail": str(erro)}, status=404)
        except drive.ErroDrive as erro:
            return Response({"detail": str(erro)}, status=503)
        resposta = HttpResponse(conteudo, content_type=arquivo.tipo_mime)
        resposta["Content-Disposition"] = content_disposition_header(False, arquivo.nome)
        # A política geral impede o leitor de PDF do navegador. Aqui o tipo já foi
        # conferido pelo conteúdo e nunca é HTML.
        resposta["Content-Security-Policy"] = "frame-ancestors 'none'"
        return resposta


class MiniaturaArquivo(APIView):
    def get(self, request, pk):
        arquivo = get_object_or_404(Arquivo.objects.defer("conteudo"), pk=pk)
        if arquivo.miniatura is None:
            return Response({"detail": "Este arquivo não tem miniatura."}, status=404)
        return HttpResponse(bytes(arquivo.miniatura), content_type="image/jpeg")


def avisos():
    lista = []
    conexao = ConexaoGoogle.objects.first()
    if conexao and conexao.situacao == "revogado":
        lista.append("A autorização do Google Drive venceu. Conecte de novo para enviar arquivos.")
    if not copia.suportado():
        return lista
    if conexao is None or not ChaveBackup.objects.exists():
        lista.append("O backup automático ainda não está configurado.")
    else:
        limite = timezone.now() - timedelta(days=2)
        recente = Backup.objects.filter(situacao="concluido", criado_em__gte=limite).exists()
        if not recente and ChaveBackup.objects.filter(criado_em__lt=limite).exists():
            lista.append("Nenhum backup foi concluído nos últimos dois dias.")
    return lista


class SerializadorBackup(serializers.ModelSerializer):
    class Meta:
        model = Backup
        fields = ["id", "criado_em", "situacao", "tamanho", "erro"]


class Sistema(APIView):
    def get(self, request):
        conexao = ConexaoGoogle.objects.first()
        guardados = Arquivo.objects.all()
        chave = ChaveBackup.objects.first()
        return Response(
            {
                "avisos": avisos(),
                "google": {
                    "configurado": drive.configurado(),
                    "endereco_de_retorno": drive.endereco_de_retorno(),
                    "situacao": conexao.situacao if conexao else "desconectado",
                    "email": conexao.email if conexao else "",
                },
                "arquivos": {
                    "no_drive": guardados.filter(situacao="no_drive").count(),
                    "no_app": guardados.filter(situacao="local").count(),
                    "ausentes": guardados.filter(situacao="ausente").count(),
                },
                "backup": {
                    "suportado": copia.suportado(),
                    "chave_criada_em": chave and timezone.localtime(chave.criado_em),
                    "historico": SerializadorBackup(Backup.objects.all()[:10], many=True).data,
                },
            }
        )


class ConectarGoogle(APIView):
    def post(self, request):
        if not drive.configurado():
            raise serializers.ValidationError(
                {"detail": "Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no servidor."}
            )
        estado = secrets.token_urlsafe(32)
        request.session["google_estado"] = estado
        return Response({"url": drive.url_de_autorizacao(estado)})


class RetornoGoogle(APIView):
    """Para onde o Google devolve a pessoa depois da autorização."""

    def get(self, request):
        estado = request.session.pop("google_estado", None)
        recebido = request.query_params.get("state", "")
        codigo = request.query_params.get("code")
        resultado = "conectado"
        if not estado or not secrets.compare_digest(estado.encode(), recebido.encode()) or not codigo:
            resultado = "cancelado"
        else:
            try:
                token, email = drive.trocar_codigo(codigo)
                anterior = ConexaoGoogle.objects.first()
                outra_conta = anterior and anterior.email != email
                if outra_conta and Arquivo.objects.exclude(drive_id="").exists():
                    resultado = "outra-conta"
                else:
                    drive.salvar_conexao(token, email)
            except drive.FalhaAoConectar as erro:
                resultado = erro.motivo
            except drive.ErroDrive:
                resultado = "conexao"
        return HttpResponseRedirect(f"{settings.URL_BASE}/configuracoes?google={resultado}")


class DesconectarGoogle(APIView):
    def post(self, request):
        drive.desconectar()
        return Response(status=204)


class NovaChaveBackup(APIView):
    parser_classes = [JSONParser]

    def post(self, request):
        if ChaveBackup.objects.exists() and request.data.get("substituir") is not True:
            raise serializers.ValidationError({"detail": "Já existe uma chave de backup."})
        return Response({"chave_privada": copia.criar_chave()}, status=201)


class BackupAgora(APIView):
    def post(self, request):
        if not copia.suportado():
            raise serializers.ValidationError({"detail": "O backup só funciona com PostgreSQL."})
        if drive.atual() is None or not ChaveBackup.objects.exists():
            raise serializers.ValidationError(
                {"detail": "Conecte o Google Drive e crie a chave de backup antes."}
            )
        if not Backup.objects.filter(situacao="pedido").exists():
            Backup.objects.create(situacao="pedido")
        return Response(status=202)
