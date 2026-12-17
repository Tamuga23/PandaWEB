"""Saca el fondo de la foto principal de cada producto.

Las fotos del POS son de estudio, con fondo blanco. En la web oscura eran
cuadros claros (la bandeja), lo más brillante de la pantalla. Este script las
recorta con un modelo de IA (BiRefNet, vía rembg), les agrega una sombra de
piso y guarda un WebP con transparencia en public/recortes/. La web usa el
recorte cuando existe (src/lib/recortes.ts) y, si no, la foto de siempre sobre
la bandeja: un producto nuevo se ve bien desde el primer minuto y gana el
recorte en la próxima corrida.

Uso (lo corre el workflow .github/workflows/recortes.yml):

    python scripts/recortes/recortar.py fotos.json

- Solo procesa URLs nuevas: el manifiesto (src/lib/recortes.json) guarda cada
  URL ya recortada. Si en el POS se cambia la foto, la URL cambia y se recorta
  de nuevo.
- scripts/recortes/excluir.json: URLs que no se recortan (un recorte que salió
  mal). Se borra su recorte y la web vuelve a la bandeja.
- Borra los recortes de fotos que ya no están en el catálogo.
- Si la foto del POS ya viene sin fondo (PNG con transparencia), se usa tal
  cual, sin IA: es la forma de arreglar un recorte que salió mal.
- Una entrada del manifiesto con "manual": true es un recorte hecho a mano
  (p. ej. HY350 MAX, dic-2026): como su URL ya está en el manifiesto, nunca
  se vuelve a procesar.
"""

from __future__ import annotations

import hashlib
import io
import json
import sys
import time
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parents[2]
CARPETA = RAIZ / "public" / "recortes"
MANIFIESTO = RAIZ / "src" / "lib" / "recortes.json"
EXCLUIR = Path(__file__).resolve().parent / "excluir.json"

LADO_MAX = 1000  # px del lado más largo del recorte final
MODELO = "birefnet-general"


def nombre_archivo(url: str) -> str:
    return hashlib.sha1(url.encode()).hexdigest()[:16] + ".webp"


def descargar(url: str) -> Image.Image:
    req = urllib.request.Request(url, headers={"User-Agent": "PandaWEB-recortes/1.0"})
    for intento in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return Image.open(io.BytesIO(r.read()))
        except Exception:  # noqa: BLE001 — reintenta y en el último intento deja pasar el error
            if intento == 2:
                raise
            time.sleep(3 * (intento + 1))
    raise RuntimeError("inalcanzable")


def ya_tiene_transparencia(im: Image.Image) -> bool:
    if im.mode not in ("RGBA", "LA") and "transparency" not in im.info:
        return False
    alfa = im.convert("RGBA").getchannel("A")
    transparentes = sum(alfa.histogram()[:16])
    return transparentes > 0.05 * im.width * im.height


def con_sombra(producto: Image.Image) -> Image.Image:
    """Recorta al contorno y suma una sombra de piso suave debajo.

    La sombra va dentro del archivo (y no en CSS) porque solo acá se sabe dónde
    termina el producto: un reloj alto y un proyector ancho la necesitan en
    alturas distintas.
    """
    caja = producto.getchannel("A").point(lambda a: 255 if a > 10 else 0).getbbox()
    producto = producto.crop(caja)
    w, h = producto.size
    alto_sombra = max(8, int(w * 0.09))
    margen = int(w * 0.06)
    lienzo = Image.new("RGBA", (w + 2 * margen, h + alto_sombra + margen), (0, 0, 0, 0))

    sombra = Image.new("L", lienzo.size, 0)
    piso = margen + h - int(alto_sombra * 0.35)
    ImageDraw.Draw(sombra).ellipse(
        (margen + w * 0.12, piso, margen + w * 0.88, piso + alto_sombra * 0.7), fill=150
    )
    sombra = sombra.filter(ImageFilter.GaussianBlur(alto_sombra * 0.45))
    negro = Image.new("RGBA", lienzo.size, (0, 0, 0, 255))
    negro.putalpha(sombra)
    lienzo.alpha_composite(negro)
    lienzo.alpha_composite(producto, (margen, margen))
    return lienzo


def recortar(im: Image.Image, sesion) -> Image.Image | None:
    from rembg import remove

    if ya_tiene_transparencia(im):
        producto = im.convert("RGBA")
    else:
        producto = remove(im.convert("RGB"), session=sesion)

    alfa = producto.getchannel("A")
    caja = alfa.point(lambda a: 255 if a > 10 else 0).getbbox()
    if caja is None:
        return None
    ocupa = (caja[2] - caja[0]) * (caja[3] - caja[1]) / (im.width * im.height)
    visibles = sum(alfa.histogram()[128:]) / (im.width * im.height)
    # Un recorte que no encontró nada, o que se quedó con casi toda la foto
    # (no distinguió el producto del fondo), es peor que la bandeja.
    if visibles < 0.03 or (ocupa > 0.985 and visibles > 0.92):
        return None

    final = con_sombra(producto)
    final.thumbnail((LADO_MAX, LADO_MAX), Image.LANCZOS)
    return final


def main() -> int:
    fotos = json.loads(Path(sys.argv[1]).read_text())
    manifiesto = json.loads(MANIFIESTO.read_text()) if MANIFIESTO.exists() else {}
    excluidas = {e["url"] for e in json.loads(EXCLUIR.read_text())} if EXCLUIR.exists() else set()
    CARPETA.mkdir(parents=True, exist_ok=True)

    vigentes = {f["url"] for f in fotos} - excluidas
    pendientes = [f for f in fotos if f["url"] in vigentes and f["url"] not in manifiesto]
    # Sin duplicados: dos productos pueden compartir foto.
    vistos: set[str] = set()
    pendientes = [f for f in pendientes if not (f["url"] in vistos or vistos.add(f["url"]))]

    sesion = None
    if pendientes:
        from rembg import new_session

        sesion = new_session(MODELO)

    for f in pendientes:
        try:
            original = descargar(f["url"])
            recorte = recortar(original, sesion)
        except Exception as e:  # noqa: BLE001 — una foto caída no frena las demás
            print(f"✗ {f['sku']} {f['nombre']}: {e}")
            continue
        if recorte is None:
            print(f"– {f['sku']} {f['nombre']}: el recorte no salió limpio, queda la bandeja")
            continue
        archivo = nombre_archivo(f["url"])
        recorte.save(CARPETA / archivo, "WEBP", quality=86, method=6, exact=True)
        manifiesto[f["url"]] = {
            "archivo": f"/recortes/{archivo}",
            "ancho": recorte.width,
            "alto": recorte.height,
        }
        print(f"✓ {f['sku']} {f['nombre']}")

    # Limpieza: fotos que salieron del catálogo o que se excluyeron.
    for url in list(manifiesto):
        if url not in vigentes:
            (RAIZ / "public" / manifiesto[url]["archivo"].lstrip("/")).unlink(missing_ok=True)
            del manifiesto[url]
            print(f"🗑 {url}")

    MANIFIESTO.write_text(json.dumps(dict(sorted(manifiesto.items())), indent=2, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
