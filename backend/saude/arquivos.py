TAMANHO_MAXIMO = 15 * 1024 * 1024


def tipo_do_arquivo(inicio):
    """Reconhece o tipo pelos primeiros bytes; nome e tipo enviados podem mentir."""
    if inicio.startswith(b"%PDF-"):
        return "application/pdf"
    if inicio.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if inicio.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if inicio[:4] == b"RIFF" and inicio[8:12] == b"WEBP":
        return "image/webp"
    return None
