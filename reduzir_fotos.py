"""Reduz as fotos da pasta public/img para ocupar pouco espaço no GitHub.

Uso:  pip install pillow   (uma vez)
      python reduzir_fotos.py

Cada foto passa a ter no máximo 1600 px no lado maior. JPG é recompactado
(qualidade 85) e PNG é otimizado. O nome do arquivo não muda.
"""
import os, sys
from PIL import Image

PASTA = os.path.join("public", "img")
LADO = 1600

if not os.path.isdir(PASTA):
    sys.exit(f"Pasta {PASTA} não encontrada. Rode este arquivo na pasta do projeto.")

antes = depois = 0
for nome in sorted(os.listdir(PASTA)):
    ext = os.path.splitext(nome)[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        continue
    caminho = os.path.join(PASTA, nome)
    tam0 = os.path.getsize(caminho)
    with Image.open(caminho) as im:
        im.load()
        if max(im.size) > LADO:
            k = LADO / max(im.size)
            im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        if ext in (".jpg", ".jpeg"):
            im.convert("RGB").save(caminho, "JPEG", quality=85, optimize=True)
        elif ext == ".png":
            im.save(caminho, "PNG", optimize=True)
        else:
            im.save(caminho, "WEBP", quality=85)
    tam1 = os.path.getsize(caminho)
    if tam1 > tam0:  # nunca deixa a foto maior
        print(f"{nome}: já estava pequena ({tam0 // 1024} KB)")
        continue
    antes += tam0
    depois += tam1
    print(f"{nome}: {tam0 // 1024} KB -> {tam1 // 1024} KB")
print(f"Total: {antes // 1024} KB -> {depois // 1024} KB")
