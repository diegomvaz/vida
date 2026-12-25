from django.db import migrations, models


def copiar_consultas(apps, schema_editor):
    for exame in apps.get_model("saude", "Exame").objects.exclude(consulta=None):
        exame.consultas.add(exame.consulta_id)


class Migration(migrations.Migration):
    # No Postgres, alterar a tabela logo após gravar linhas exige transações separadas.
    atomic = False

    dependencies = [("saude", "0002_saude_por_dia")]

    operations = [
        # Libera o nome `exames` para a nova relação.
        migrations.AlterField(
            "exame",
            "consulta",
            models.ForeignKey(
                blank=True,
                null=True,
                on_delete=models.deletion.SET_NULL,
                related_name="+",
                to="saude.consulta",
            ),
        ),
        migrations.AddField(
            "exame",
            "consultas",
            models.ManyToManyField(blank=True, related_name="exames", to="saude.consulta"),
        ),
        migrations.AddField(
            "exame", "especialidade", models.CharField(blank=True, max_length=120, default=""),
            preserve_default=False,
        ),
        migrations.RunPython(copiar_consultas, migrations.RunPython.noop),
        migrations.RemoveField("exame", "consulta"),
    ]
