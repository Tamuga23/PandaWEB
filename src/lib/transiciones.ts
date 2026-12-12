/**
 * Nombres de las transiciones de vista (React <ViewTransition>).
 *
 * La foto de un producto lleva el mismo nombre en la tarjeta (catálogo,
 * portada, relacionados) y en la galería de la ficha: al navegar, el
 * navegador la hace volar de un lugar al otro. Un nombre tiene que ser único
 * en la página, por eso lleva el id del producto, y un identificador CSS
 * válido: los ids del POS son UUID (hex y guiones) y van detrás de "foto-".
 */
/**
 * Tipo de transición del catálogo al filtrar u ordenar. Las tarjetas solo se
 * animan con este tipo: al navegar a una ficha, las demás no tienen que
 * desvanecerse por encima de la página nueva.
 */
export const TIPO_CATALOGO = "catalogo";

/** Animación de una tarjeta del catálogo: solo al filtrar u ordenar. */
export const SOLO_CATALOGO = { [TIPO_CATALOGO]: "auto", default: "none" };

export function nombreFoto(id: string) {
  return `foto-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}
