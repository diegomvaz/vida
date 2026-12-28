from django.db import migrations, models


def aproveitar_escolhas(apps, _):
    apps.get_model("recordacoes", "Recordacao").objects.filter(capa_cortada=True).update(capa_formato="cortada")


def voltar(apps, _):
    apps.get_model("recordacoes", "Recordacao").objects.exclude(capa_formato="inteira").update(capa_cortada=True)


class Migration(migrations.Migration):
    dependencies = [("recordacoes", "0008_capa")]

    operations = [
        migrations.AddField(
            model_name="recordacao",
            name="capa_formato",
            field=models.CharField(
                choices=[("inteira", "Inteira"), ("cortada", "Cortada"), ("larga", "Larga")],
                default="inteira",
                max_length=10,
            ),
        ),
        migrations.RunPython(aproveitar_escolhas, voltar),
        migrations.RemoveField(model_name="recordacao", name="capa_cortada"),
    ]
