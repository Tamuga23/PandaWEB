// ---------------------------------------------------------------------------
// Preguntas frecuentes de la portada.
//
// Las respuestas se arman con los mismos datos que el resto de la web
// (config/site.ts y las reglas de financiamiento del POS), nunca con texto
// fijo: si cambian los plazos, el envío o la garantía, la respuesta cambia
// sola. Una respuesta fija sería la próxima promesa desactualizada, como el
// "6 cuotas" que ya pasó (ver components/PropuestaValor.tsx).
// ---------------------------------------------------------------------------

import {
  CATEGORIAS,
  CONTACTO,
  ENVIOS,
  FINANCIAMIENTO,
  GARANTIA_COBERTURA,
  GARANTIA_MESES,
  HORARIO,
} from "@/config/site";
import { esCategoriaSinInteres, type ConfigFinanciamiento } from "./financiamiento";
import { horaLegible, listaLegible } from "./format";

export interface Pregunta {
  pregunta: string;
  respuesta: string;
}

/**
 * "lunes a viernes de 9:00 a.m. a 6:00 p.m. y sábados de 9:00 a.m. a 5:00
 * p.m." El rango va con espacios duros, como en el footer (lineaHorario):
 * en el celular, "p.m." no queda sola en la línea de abajo.
 */
function horario(): string {
  const franjas = HORARIO.map((f) => {
    const rango = `${horaLegible(f.abre)} a ${horaLegible(f.cierra)}`.replace(/ /g, "\u00a0");
    return `${f.dias.toLowerCase()} de ${rango}`;
  });
  return listaLegible(franjas);
}

export function preguntasFrecuentes(config: ConfigFinanciamiento): Pregunta[] {
  const banco = FINANCIAMIENTO.banco;
  const plazos = [...config.plazos].sort((a, b) => a - b).map(String);
  // Las categorías que de verdad van al 0%, igual que la sección de
  // financiamiento: nombrarlas en vez de prometer "sin intereses" en todo.
  const categoriasCero = CATEGORIAS.filter((c) => esCategoriaSinInteres(config, c.slug)).map(
    (c) => c.nombre.toLowerCase(),
  );

  return [
    {
      pregunta: `¿Cómo funcionan las cuotas con ${banco}?`,
      respuesta:
        `Pagás en ${listaLegible(plazos, "o")} cuotas mensuales con tu tarjeta de crédito ` +
        `${banco}, sin prima y sin cargos escondidos. Se aplica directo en el POS de la ` +
        `tienda, sin trámites, en productos desde US$${config.minUsd}.`,
    },
    {
      pregunta: "¿Qué productos van en cuotas al 0% de interés?",
      // Sin decir que el resto "lleva recargo": un producto puede tener su
      // propio 0% en el POS aunque su categoría no lo tenga.
      respuesta:
        categoriasCero.length > 0
          ? `En ${listaLegible(categoriasCero)} las cuotas son al 0% de interés. En otras ` +
            "categorías puede haber recargo: cada ficha muestra la cuota exacta, y los " +
            "productos al 0% llevan el sello."
          : "Depende del producto: cada ficha muestra la cuota exacta, y los que van al 0% " +
            "de interés llevan el sello.",
    },
    {
      pregunta: "¿Puedo pagar en cuotas un producto en oferta?",
      respuesta:
        "Sí. El descuento de la oferta es de contado: las cuotas se calculan sobre el " +
        "precio regular.",
    },
    {
      pregunta: "¿Hacen envíos a todo el país?",
      respuesta: `Sí. ${ENVIOS.managua}. ${ENVIOS.departamentos}.`,
    },
    {
      pregunta: "¿Qué garantía tienen los productos?",
      respuesta:
        `Garantía de ${GARANTIA_MESES} meses ${GARANTIA_COBERTURA}, por escrito en la ` +
        "factura. Si un producto tiene otra, lo dice su ficha. Y antes de llevártelo, lo " +
        "probás en la tienda.",
    },
    {
      pregunta: "¿Cómo compro?",
      respuesta:
        `Escribinos por WhatsApp al ${CONTACTO.whatsappVisible} con el producto que te ` +
        "interesa: un asesor te confirma el precio y la disponibilidad. También podés " +
        `visitarnos en ${CONTACTO.direccion}, ${CONTACTO.ciudad}. Abrimos ${horario()}`,
    },
  ];
}
