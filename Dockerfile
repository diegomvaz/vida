FROM node:22-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim-trixie
# pg_dump 17 (deve ser igual ou mais novo que o Postgres), age e rclone são usados no backup.
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-client-17 age rclone ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 FRONTEND_DIR=/app/interface
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend /frontend/dist ./interface
RUN useradd --create-home vida
USER vida
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
    CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://localhost:8000/saude-app', timeout=4)"]
CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn vida.wsgi --bind 0.0.0.0:8000 --workers 2 --access-logfile -"]
