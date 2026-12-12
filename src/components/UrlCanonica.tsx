"use client";

import { useEffect } from "react";

/**
 * Si se entró por una dirección vieja de la ficha (el id completo, o el
 * nombre de antes de un cambio en el POS), pone la actual en la barra del
 * navegador, sin recargar. Así lo que se copia y se comparte es la buena.
 *
 * Por qué no una redirección del servidor: una redirección pierde la parte
 * de la dirección después del "?", y ahí viene el gclid de los anuncios
 * (lib/atribucion.ts). Para Google alcanza con el canonical, que la ficha
 * declara siempre con la dirección actual.
 *
 * replaceState y no el router: no navega ni vuelve a pedir la página, y Next
 * lo integra a su historial (usePathname ve la dirección nueva).
 */
export function UrlCanonica({ ruta }: { ruta: string }) {
  useEffect(() => {
    if (window.location.pathname === ruta) return;
    const { search, hash } = window.location;
    window.history.replaceState(null, "", `${ruta}${search}${hash}`);
  }, [ruta]);
  return null;
}
