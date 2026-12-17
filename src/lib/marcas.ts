/**
 * Marcas del catálogo, reconocidas por el nombre del producto: el POS no
 * guarda la marca aparte. Las usan el JSON-LD (lib/seo.ts) y la línea de
 * marca de las tarjetas ("MAGCUBIC · PROYECTOR", como en las piezas de
 * redes). Si no aparece ninguna, no se inventa.
 */
const MARCAS: { marca: string; patron: RegExp }[] = [
  { marca: "Magcubic", patron: /\bmag ?cubic\b/i },
  { marca: "Everycom", patron: /\beverycom\b/i },
  { marca: "XGODY", patron: /\bx-?gody\b/i },
  { marca: "70mai", patron: /\b70 ?mai\b/i },
  { marca: "Amazfit", patron: /\bamazfit\b/i },
  // Redmi es una línea de Xiaomi.
  { marca: "Xiaomi", patron: /\b(xiaomi|redmi)\b/i },
  // Sin "Alexa": "compatible con Alexa" aparece en productos de otras marcas.
  { marca: "Amazon", patron: /\b(amazon|fire tv|echo (dot|show|pop|spot))\b/i },
  { marca: "Anker", patron: /\b(anker|soundcore)\b/i },
  { marca: "TP-Link", patron: /\btp-?link\b/i },
];

export function marcaDe(nombre: string): string | undefined {
  return MARCAS.find(({ patron }) => patron.test(nombre))?.marca;
}
