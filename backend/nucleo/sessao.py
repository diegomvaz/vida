from rest_framework.authentication import SessionAuthentication


class Sessao(SessionAuthentication):
    def authenticate_header(self, request):
        # Faz a API responder 401 (e não 403) quando falta login.
        return "Session"
