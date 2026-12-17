import recortes from "./recortes.json";

/**
 * Recorte sin fondo de una foto del POS (lo generan scripts/recortes/ y el
 * workflow "Fotos sin fondo"): un WebP con transparencia y sombra de piso en
 * /public/recortes. La clave es la URL original, así una foto nueva en el POS
 * (otra URL) usa la bandeja hasta que se recorte.
 */
export interface Recorte {
  archivo: string;
  ancho: number;
  alto: number;
  /** Recorte hecho a mano (una foto sin fondo que mandó Carlos) en lugar del
      de la IA. El workflow nunca lo reemplaza. */
  manual?: boolean;
  /** Versión del armado (sombra, aire) con que se hizo; ver recortar.py. */
  v?: number;
}

const MAPA = recortes as Record<string, Recorte>;

export function recorteDe(url: string | undefined): Recorte | undefined {
  return url ? MAPA[url] : undefined;
}
