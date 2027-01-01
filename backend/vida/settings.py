import os
import secrets
import sys
import tempfile
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from dotenv import dotenv_values, load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def ligado(nome, padrao=False):
    return os.environ.get(nome, str(padrao)).strip().lower() in {"1", "true", "sim"}


DEBUG = ligado("DEBUG")

# Demonstração pública, com dados fictícios (veja `nucleo/demonstracao.py`).
DEMO = ligado("DEMO")
PASTA_DEMO = Path(os.environ.get("PASTA_DEMO", Path(tempfile.gettempdir()) / "vida-demo"))


def chave_da_demo():
    """Criada no primeiro uso e guardada em arquivo, porque todos os processos precisam da mesma."""
    PASTA_DEMO.mkdir(parents=True, exist_ok=True)
    arquivo = PASTA_DEMO / "chave"
    try:
        with open(arquivo, "x", opener=lambda nome, modo: os.open(nome, modo, 0o600)) as novo:
            novo.write(secrets.token_urlsafe(50))
    except FileExistsError:
        pass
    return arquivo.read_text()


SECRET_KEY = os.environ.get("SECRET_KEY", "")
if DEMO and not SECRET_KEY:
    SECRET_KEY = chave_da_demo()
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured("Defina a variável de ambiente SECRET_KEY.")
    SECRET_KEY = "apenas-para-desenvolvimento"

# Domínio público do app, sem https://. Ex.: vida.exemplo.com
DOMINIO = os.environ.get("DOMINIO", "").strip()
ALLOWED_HOSTS = ["localhost", "127.0.0.1"] + ([DOMINIO] if DOMINIO else [])
CSRF_TRUSTED_ORIGINS = [f"https://{DOMINIO}"] if DOMINIO else []
if DEBUG:
    CSRF_TRUSTED_ORIGINS.append("http://localhost:5173")

# Endereço usado na volta da autorização do Google; precisa ser igual ao cadastrado lá.
URL_BASE = f"https://{DOMINIO}" if DOMINIO else "http://localhost:5173"
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip(" \"'\r\n")
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip(" \"'\r\n")

# Preenchimento por IA. No desenvolvimento, a chave também pode ficar no .env da raiz, que é o do
# servidor; do resto dele, nada é lido. Na demonstração fica desligado: o gasto seria seu.
ANTHROPIC_API_KEY = (
    os.environ.get("ANTHROPIC_API_KEY")
    or (DEBUG and dotenv_values(BASE_DIR.parent / ".env").get("ANTHROPIC_API_KEY"))
    or ""
).strip(" \"'\r\n")
MODELO_IA = os.environ.get("MODELO_IA", "").strip() or "claude-opus-5-6"
ASSISTENTE = bool(ANTHROPIC_API_KEY) and not DEMO

INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django_otp",
    "django_otp.plugins.otp_totp",
    "django_otp.plugins.otp_static",
    "rest_framework",
    "nucleo",
    "tarefas",
    "saude",
    "recordacoes",
    "estudos",
    "painel",
    "assistente",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "nucleo.middleware.CabecalhosPrivados",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "nucleo.demonstracao.Demonstracao",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "vida.urls"
WSGI_APPLICATION = "vida.wsgi.application"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "OPTIONS": {"context_processors": []},
    }
]

if DEMO:
    # Qualquer pessoa entra na demonstração: ela não pode nem saber do banco de verdade.
    if os.environ.get("DATABASE_URL"):
        raise ImproperlyConfigured("Com DEMO ligado, não defina DATABASE_URL.")
    PASTA_DEMO.mkdir(parents=True, exist_ok=True)
    DATABASES = {
        "default": {"ENGINE": "django.db.backends.sqlite3", "NAME": PASTA_DEMO / "base.sqlite3"}
    }
else:
    if not DEBUG and not os.environ.get("DATABASE_URL"):
        raise ImproperlyConfigured("Defina a variável de ambiente DATABASE_URL.")
    DATABASES = {
        "default": dj_database_url.config(
            default=f"sqlite:///{(BASE_DIR / 'dev.sqlite3').as_posix()}",
            conn_max_age=60,
            conn_health_checks=True,
        )
    }
# Arquivos grandes esperam aqui até chegarem ao Drive. O app e as rotinas dividem a pasta.
PASTA_ENVIOS = os.environ.get("PASTA_ENVIOS", BASE_DIR / "envios")
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_USER_MODEL = "nucleo.Usuario"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 10},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
]
if "test" in sys.argv[1:2]:
    # O hash padrão é lento de propósito; nos testes isso só custa tempo.
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
    PASTA_ENVIOS = tempfile.mkdtemp(prefix="vida-testes-")
    # Um teste nunca chama a API de verdade.
    ANTHROPIC_API_KEY, ASSISTENTE = "", False
OTP_TOTP_ISSUER = "Vida"

LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
WHITENOISE_USE_FINDERS = False
WHITENOISE_MIMETYPES = {".webmanifest": "application/manifest+json"}
# O Vite põe um hash no nome destes arquivos, então o navegador pode guardá-los.
WHITENOISE_IMMUTABLE_FILE_TEST = r"^/assets/"
# Resultado do `npm run build`. Os arquivos são servidos a partir da raiz do site.
FRONTEND_DIR = Path(os.environ.get("FRONTEND_DIR", BASE_DIR.parent / "frontend" / "dist"))
if FRONTEND_DIR.is_dir():
    WHITENOISE_ROOT = FRONTEND_DIR

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["nucleo.sessao.Sessao"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "EXCEPTION_HANDLER": "nucleo.erros.tratar",
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
}

SESSION_COOKIE_AGE = 60 * 60 * 24 * 30
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
X_FRAME_OPTIONS = "DENY"
if not DEBUG:
    # O proxy do Coolify termina o HTTPS e informa o protocolo original.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SECURE_REDIRECT_EXEMPT = [r"^saude-app$"]
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 365

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
