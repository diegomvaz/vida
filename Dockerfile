FROM node:22-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim-trixie
# O pg_dump do backup precisa ser igual ou mais novo que o Postgres.
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-client-17 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 FRONTEND_DIR=/app/interface
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend /frontend/dist ./interface
RUN useradd --create-home vida && mkdir /envios && chown vida /envios
ENV PASTA_ENVIOS=/envios
USER vida
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
    CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://localhost:8000/saude-app', timeout=4)"]
# Com threads, um vídeo tocando não prende o app inteiro.
# A demonstração usa um processo só, para os limites por visitante valerem no total.
# O log guarda só o caminho: a parte depois do “?” pode ter códigos e dados pessoais.
CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn vida.wsgi --bind 0.0.0.0:8000 --workers $([ \"$DEMO\" = true ] && echo 1 || echo 2) --worker-class gthread --threads 8 --timeout 120 --access-logfile - --access-logformat '%(t)s %(m)s %(U)s %(s)s %(b)s'"]
