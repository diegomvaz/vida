from django.core.management.base import BaseCommand, CommandError
from django_otp.plugins.otp_static.models import StaticDevice
from django_otp.plugins.otp_totp.models import TOTPDevice

from nucleo.models import Usuario


class Command(BaseCommand):
    help = "Remove o segundo fator de um usuário; ele é recadastrado na próxima entrada."

    def add_arguments(self, parser):
        parser.add_argument("usuario")

    def handle(self, usuario, **opcoes):
        try:
            alvo = Usuario.objects.get(username=usuario)
        except Usuario.DoesNotExist:
            raise CommandError("Usuário não encontrado.")
        TOTPDevice.objects.filter(user=alvo).delete()
        StaticDevice.objects.filter(user=alvo).delete()
        self.stdout.write("Segundo fator removido.")
