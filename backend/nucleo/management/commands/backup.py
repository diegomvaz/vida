from django.core.management.base import BaseCommand, CommandError

from nucleo import copia, drive


class Command(BaseCommand):
    help = "Faz agora uma cópia criptografada do banco no Google Drive."

    def handle(self, **opcoes):
        servico = drive.atual()
        if servico is None:
            raise CommandError("Conecte o Google Drive em Configurações.")
        resultado = copia.executar(servico)
        if resultado.situacao == "falhou":
            raise CommandError(resultado.erro)
        self.stdout.write(f"Backup concluído: {resultado.nome}")
