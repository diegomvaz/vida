"""Entrada com senha e segundo fator (TOTP).

A senha e o código chegam juntos na mesma requisição. Enquanto o código não é
validado, nenhuma sessão é criada.
"""

from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.db import transaction
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.debug import sensitive_variables
from django_otp import match_token
from django_otp.plugins.otp_static.models import StaticDevice, StaticToken
from django_otp.plugins.otp_totp.models import TOTPDevice
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import TentativaEntrada

MAX_FALHAS = 5
JANELA = timedelta(minutes=15)
CODIGOS_RESERVA = 8
# Acesso de teste (usuário, senha e código). Só existe com DEBUG ligado.
ACESSO_TESTE = ("admin", "admin", "123456")


def endereco_do_cliente(request):
    # O proxy acrescenta o endereço real no fim da lista; o começo pode ser forjado.
    encaminhado = request.META.get("HTTP_X_FORWARDED_FOR", "")
    ultimo = encaminhado.split(",")[-1].strip()
    try:
        return serializers.IPAddressField().run_validation(ultimo)
    except serializers.ValidationError:
        return request.META["REMOTE_ADDR"]


class DadosEntrada(serializers.Serializer):
    usuario = serializers.CharField(max_length=150)
    senha = serializers.CharField(max_length=500, trim_whitespace=False)
    codigo = serializers.CharField(max_length=20, required=False, allow_blank=True)


@method_decorator(csrf_protect, name="dispatch")
class Entrar(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @sensitive_variables()
    def post(self, request):
        endereco = endereco_do_cliente(request)
        limite = timezone.now() - JANELA
        TentativaEntrada.objects.filter(criado_em__lt=limite).delete()
        if TentativaEntrada.objects.filter(endereco=endereco).count() >= MAX_FALHAS:
            return Response(
                {"detail": "Muitas tentativas. Aguarde 15 minutos e tente de novo."}, status=429
            )

        entrada = DadosEntrada(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data
        codigo = dados.get("codigo", "").replace(" ", "")

        usuario = authenticate(request, username=dados["usuario"], password=dados["senha"])
        if usuario is None:
            return self.falha(endereco, "Usuário ou senha incorretos.")

        if settings.DEBUG and (dados["usuario"], dados["senha"]) == ACESSO_TESTE[:2]:
            if not codigo:
                return Response({"etapa": "codigo"})
            if codigo == ACESSO_TESTE[2]:
                return self.concluir(request, usuario, endereco)

        if TOTPDevice.objects.filter(user=usuario, confirmed=True).exists():
            if not codigo:
                return Response({"etapa": "codigo"})
            if match_token(usuario, codigo) is None:
                return self.falha(endereco, "Código incorreto ou já usado.")
            return self.concluir(request, usuario, endereco)
        return self.configurar(request, usuario, codigo, endereco)

    def configurar(self, request, usuario, codigo, endereco):
        """Primeiro acesso: cadastra o aplicativo autenticador."""
        dispositivo, _ = TOTPDevice.objects.get_or_create(
            user=usuario, confirmed=False, defaults={"name": "Autenticador"}
        )
        if not codigo:
            return Response({"etapa": "configurar", "uri": dispositivo.config_url})
        if not dispositivo.verify_token(codigo):
            return self.falha(endereco, "Código incorreto. Confira a hora do celular.")

        with transaction.atomic():
            dispositivo.confirmed = True
            dispositivo.save()
            StaticDevice.objects.filter(user=usuario).delete()
            reserva = StaticDevice.objects.create(user=usuario, name="Reserva")
            codigos = [StaticToken.random_token() for _ in range(CODIGOS_RESERVA)]
            for c in codigos:
                reserva.token_set.create(token=c)
        return self.concluir(request, usuario, endereco, codigos_reserva=codigos)

    def concluir(self, request, usuario, endereco, **extra):
        TentativaEntrada.objects.filter(endereco=endereco).delete()
        login(request._request, usuario)
        return Response({"etapa": "pronto", **extra})

    def falha(self, endereco, mensagem):
        TentativaEntrada.objects.create(endereco=endereco)
        return Response({"detail": mensagem}, status=400)


class Sair(APIView):
    def post(self, request):
        logout(request._request)
        return Response(status=204)


class SituacaoSessao(APIView):
    """Informa se há login e entrega o cookie CSRF usado nas gravações."""

    permission_classes = [AllowAny]

    def get(self, request):
        get_token(request._request)
        autenticado = request.user.is_authenticated
        return Response(
            {
                "autenticado": autenticado,
                "usuario": request.user.username if autenticado else None,
                "demonstracao": settings.DEMO,
                "assistente": settings.ASSISTENTE,
            }
        )
