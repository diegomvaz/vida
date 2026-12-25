from django.core.exceptions import ValidationError
from django.db.models import ProtectedError
from rest_framework.response import Response
from rest_framework.views import exception_handler


def tratar(erro, contexto):
    if isinstance(erro, ProtectedError):
        return Response(
            {"detail": "Não dá para excluir: outros registros usam este."}, status=409
        )
    if isinstance(erro, ValidationError):
        return Response({"detail": " ".join(erro.messages)}, status=400)
    return exception_handler(erro, contexto)
