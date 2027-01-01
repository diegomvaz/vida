from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("recordacoes", "0009_capa_formato")]

    operations = [
        migrations.AddField(
            model_name="recordacao",
            name="emojis",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
