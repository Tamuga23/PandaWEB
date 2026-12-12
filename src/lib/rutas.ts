// ---------------------------------------------------------------------------
// Direcciones públicas de productos y categorías.
//
// Todas las salen de acá: tarjetas, migas, sitemap, canonical y JSON-LD. Así
// una misma página no puede tener dos direcciones distintas según quién la
// enlace. Funciones puras y sin nada del servidor: las usan también los
// componentes del navegador (catálogo, comparador).
// ---------------------------------------------------------------------------

import { CATEGORIAS, type CategoriaDef } from "@/config/site";
import type { Producto } from "./types";

/**
 * Cuántos caracteres del id cierran la dirección de un producto. Los ids del
 * POS son UUID (los más viejos, números cortos como "1210", que quedan
 * enteros): con 8 caracteres hexadecimales, que dos productos empiecen igual
 * es una en cuatro mil millones, y aun así se resuelve (ver productoDeRuta).
 */
const LARGO_ID_CORTO = 8;

/** Tope de la parte legible. Más largo, Google la corta igual al mostrarla. */
const MAX_TEXTO_RUTA = 60;

/**
 * Texto apto para una dirección: minúsculas, sin tildes y con guiones.
 * "MagCubic Proyector Portátil HY450MAX" → "magcubic-proyector-portatil-hy450max".
 */
export function textoParaRuta(texto: string): string {
  const limpio = texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (limpio.length <= MAX_TEXTO_RUTA) return limpio;
  // Se corta en el último guion que entra, para no dejar una palabra a medias.
  const corte = limpio.slice(0, MAX_TEXTO_RUTA + 1);
  const guion = corte.lastIndexOf("-");
  return guion > 0 ? corte.slice(0, guion) : limpio.slice(0, MAX_TEXTO_RUTA);
}

/** El principio del id, sin guiones: "9b7b26de-ac11-…" → "9b7b26de". */
export function idCorto(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, LARGO_ID_CORTO);
}

/**
 * Lo que va después de /producto/: el nombre, que es lo que se busca, y al
 * final el id corto, que es lo que identifica al producto. Si en el POS le
 * cambian el nombre, la dirección vieja sigue llevando al mismo producto,
 * porque se busca por el id corto (ver productoDeRuta).
 */
export function slugProducto(producto: Pick<Producto, "id" | "name">): string {
  const nombre = textoParaRuta(producto.name);
  const corto = idCorto(producto.id);
  return nombre ? `${nombre}-${corto}` : corto;
}

/** "/producto/magcubic-proyector-portatil-hy450max-1100-ansi-9b7b26de" */
export function rutaProducto(producto: Pick<Producto, "id" | "name">): string {
  return `/producto/${slugProducto(producto)}`;
}

/**
 * El producto que corresponde a lo que vino en la dirección, o `undefined`.
 * Acepta:
 *   - la dirección actual (nombre + id corto);
 *   - una con otro nombre delante del mismo id corto: el producto se renombró
 *     en el POS y la dirección vieja quedó en Google o en un chat;
 *   - el id completo: las direcciones de antes de que la ficha llevara el
 *     nombre, que siguen en WhatsApp, en Google y quizá en los anuncios.
 * La página siempre declara como canonical la dirección actual.
 */
export function productoDeRuta<P extends Pick<Producto, "id" | "name">>(
  productos: readonly P[],
  param: string,
): P | undefined {
  const exacto = productos.find((p) => p.id === param);
  if (exacto) return exacto;

  const valor = param.toLowerCase();
  const corto = valor.slice(valor.lastIndexOf("-") + 1);
  if (!corto) return undefined;
  const candidatos = productos.filter((p) => idCorto(p.id) === corto);
  if (candidatos.length <= 1) return candidatos[0];
  // Dos ids que empiezan igual: decide la dirección completa.
  return candidatos.find((p) => slugProducto(p) === valor);
}

/** "/catalogo/proyectores" */
export function rutaCategoria(categoria: Pick<CategoriaDef, "ruta">): string {
  return `/catalogo/${categoria.ruta}`;
}

/**
 * Página de una categoría a partir del slug del POS. Sin categoría, o con una
 * que la web no conoce (no tiene página propia), es el catálogo completo.
 */
export function rutaDeCategoria(slug: string | null | undefined): string {
  const categoria = slug ? CATEGORIAS.find((c) => c.slug === slug) : undefined;
  return categoria ? rutaCategoria(categoria) : "/catalogo";
}

/** La categoría de una dirección del catálogo ("/catalogo/dashcams"), si tiene. */
export function categoriaDeRuta(pathname: string): CategoriaDef | undefined {
  const [, base, ruta] = pathname.split("/");
  if (base !== "catalogo" || !ruta) return undefined;
  return CATEGORIAS.find((c) => c.ruta === ruta);
}
