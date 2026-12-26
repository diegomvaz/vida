from django.db import migrations
from django.utils import timezone


def mover(apps, schema_editor):
    """Leva pedidos e laudos para o modelo comum, sem mexer no conteúdo."""
    Arquivo = apps.get_model("nucleo", "Arquivo")
    for anexo in apps.get_model("saude", "AnexoExame").objects.select_related("exame").iterator(1):
        ano = (anexo.exame.data_realizacao or timezone.localtime(anexo.criado_em)).year
        # Se a migração for interrompida e repetida, nada se duplica.
        Arquivo.objects.update_or_create(
            id=anexo.pk,
            defaults=dict(
                dono_tipo="exame",
                dono_id=anexo.exame_id,
                papel=anexo.tipo,
                nome=anexo.nome,
                tipo_mime=anexo.tipo_mime,
                tamanho=anexo.tamanho,
                pasta=f"Vida/Saúde/Exames/{ano}",
                conteudo=anexo.conteudo,
            ),
        )


class Migration(migrations.Migration):
    atomic = False

    dependencies = [("saude", "0004_anexo_exame"), ("nucleo", "0003_arquivos_e_drive")]

    operations = [
        migrations.RunPython(mover, migrations.RunPython.noop),
        migrations.DeleteModel("AnexoExame"),
    ]
