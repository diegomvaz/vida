import uuid

import django.core.validators
import django.utils.timezone
from django.db import migrations, models
from django.db.models.functions import TruncDate


def copiar_data(apps, schema_editor):
    """O dia de cada atividade já registrada é preservado; hora e minutos saem."""
    apps.get_model("saude", "Atividade").objects.update(data=TruncDate("data_hora"))


class Migration(migrations.Migration):
    # No Postgres, alterar a tabela logo após atualizar as linhas exige transações separadas.
    atomic = False

    dependencies = [("saude", "0001_initial")]

    operations = [
        migrations.AddField(
            "refeicao",
            "calorias",
            models.PositiveIntegerField(
                blank=True, null=True, validators=[django.core.validators.MaxValueValidator(20000)]
            ),
        ),
        migrations.CreateModel(
            name="Peso",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("criado_em", models.DateTimeField(auto_now_add=True)),
                ("atualizado_em", models.DateTimeField(auto_now=True)),
                ("data", models.DateField(default=django.utils.timezone.localdate, unique=True)),
                (
                    "peso_kg",
                    models.DecimalField(
                        decimal_places=2,
                        max_digits=5,
                        validators=[
                            django.core.validators.MinValueValidator(20),
                            django.core.validators.MaxValueValidator(500),
                        ],
                    ),
                ),
            ],
            options={"ordering": ["-data"]},
        ),
        migrations.AddField(
            "atividade",
            "data",
            models.DateField(db_index=True, default=django.utils.timezone.localdate),
        ),
        migrations.RunPython(copiar_data, migrations.RunPython.noop),
        migrations.AlterModelOptions("atividade", {"ordering": ["-data", "-criado_em"]}),
        migrations.RemoveField("atividade", "data_hora"),
        migrations.RemoveField("atividade", "duracao_min"),
    ]
