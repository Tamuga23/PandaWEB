// ---------------------------------------------------------------------------
// SEO: títulos, descripciones y datos estructurados (JSON-LD).
//
// Todo lo que lee Google sale de acá, con funciones puras: así las pruebas
// pueden revisar que el 0% de interés solo se anuncie donde de verdad existe,
// que la marca sea la del fabricante y que ningún dato del POS rompa el HTML.
// ---------------------------------------------------------------------------

import type { Metadata } from "next";
import {
  CATEGORIAS,
  CONTACTO,
  COORDENADAS,
  FINANCIAMIENTO,
  GARANTIA_COBERTURA,
  HORARIO,
  REDES,
  SITE,
  type CategoriaDef,
} from "@/config/site";
import { filasDeSpecs } from "./categorySpecs";
import {
  esCategoriaSinInteres,
  type ConfigFinanciamiento,
  type PlanCuotas,
} from "./financiamiento";
import {
  beneficioDesdeSpecs,
  cordobas,
  cordobasNumero,
  listaLegible,
  mesesDeGarantia,
} from "./format";
import type { Pregunta } from "./preguntas";
import { rutaCategoria, rutaDeCategoria, rutaProducto } from "./rutas";
import type { Media, Producto } from "./types";

/** Lo que Google muestra antes de cortar con "…" (aprox., en escritorio). */
const MAX_TITULO = 60;
const MAX_DESCRIPCION = 160;

const SUFIJO_TITULO = ` | ${SITE.nombre}`;

/** La corta entra cuando la larga obligaría a recortar el texto del producto. */
const ENTREGA = "Delivery en Managua y envíos a todo Nicaragua.";
const ENTREGA_CORTA = "Envíos a todo Nicaragua.";

/**
 * Título de la portada y de cualquier página sin título propio. Lo que se
 * busca va primero; la tienda, al final, igual que en el resto de páginas.
 */
export const TITULO_SITIO = `Proyectores, dashcams y smartwatches en Managua${SUFIJO_TITULO}`;

/** Identificador de la tienda en el JSON-LD: las ofertas la citan como vendedor. */
export const ID_TIENDA = `${SITE.url}/#tienda`;

/**
 * Campos de Open Graph comunes a todas las páginas. Next mezcla la metadata
 * de forma superficial: una página que define su propio `openGraph` pierde
 * los del layout, así que cada una lo arma a partir de esta base.
 */
export const OPEN_GRAPH_BASE = {
  type: "website",
  locale: "es_NI",
  siteName: SITE.nombre,
} as const satisfies Metadata["openGraph"];

/**
 * Marcas del catálogo, reconocidas por el nombre del producto: el POS no
 * guarda la marca aparte. Si no aparece ninguna, el JSON-LD omite `brand` en
 * vez de inventarla (antes decía "Panda Store", que es la tienda, no el
 * fabricante).
 */
const MARCAS: { marca: string; patron: RegExp }[] = [
  { marca: "Magcubic", patron: /\bmag ?cubic\b/i },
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

// Las marcas (y submarcas, como Redmi o Soundcore) que pueden encabezar el
// nombre. A diferencia de MARCAS, sin líneas de producto ("Echo Dot", "Fire
// TV"): esas son parte del modelo, no la marca. Si se suma una marca a
// MARCAS, va también acá.
const PREFIJO_MARCA = /^(mag ?cubic|70 ?mai|amazfit|xiaomi|redmi|amazon|anker|soundcore|tp-?link)\b[\s\-–—·:]*/i;

/**
 * Si el nombre arranca con la marca ("Amazfit Active Max"), la separa del
 * modelo: { prefijo: "Amazfit", resto: "Active Max" }. La ficha muestra la
 * marca chica encima del modelo, dentro del mismo h1, así el texto del
 * título sigue siendo el nombre completo y la marca no se repite en el
 * eyebrow. Sin marca al principio, o sin nada después, devuelve undefined.
 */
export function prefijoMarca(nombre: string): { prefijo: string; resto: string } | undefined {
  const limpio = nombre.trim();
  const m = limpio.match(PREFIJO_MARCA);
  if (!m) return undefined;
  const resto = limpio.slice(m[0].length);
  return resto ? { prefijo: m[1], resto } : undefined;
}

/** Los nombres del POS a veces traen espacios dobles ("HY320PRO  400 ANSI"). */
function limpiar(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

/**
 * Recorta en el último espacio antes del límite, sin dejar una coma o un
 * signo colgando antes de los puntos suspensivos.
 */
function recortar(texto: string, max: number): string {
  const limpio = limpiar(texto);
  if (limpio.length <= max) return /[.!?…]$/.test(limpio) ? limpio : `${limpio}.`;
  const corte = limpio.slice(0, max - 1);
  const ultimoEspacio = corte.lastIndexOf(" ");
  const base = ultimoEspacio > 0 ? corte.slice(0, ultimoEspacio) : corte;
  return `${base.replace(/[\s,;:.\-–—]+$/, "")}…`;
}

function primeraOracion(texto: string | undefined): string | undefined {
  if (!texto) return undefined;
  const fin = texto.search(/[.!?](\s|$)/);
  return fin === -1 ? texto : texto.slice(0, fin + 1);
}

/**
 * Título de la ficha. Suma "en Nicaragua" (lo que se busca junto al modelo)
 * solo si entra completo con el sufijo de la tienda: un título largo se
 * corta justo en el modelo, que es lo que más importa.
 */
export function tituloProducto(producto: Pick<Producto, "name">): string {
  const nombre = limpiar(producto.name);
  const conLugar = `${nombre} en Nicaragua`;
  return conLugar.length + SUFIJO_TITULO.length <= MAX_TITULO ? conLugar : nombre;
}

/**
 * Precio y cuotas para la descripción. El "0% de interés" sale de los planes
 * ya calculados con las reglas del POS, nunca de la categoría a ojo: solo los
 * plazos que de verdad van sin recargo cuentan para el "hasta N cuotas".
 */
function textoPrecioYCuotas(producto: Pick<Producto, "precio" | "planes">, tasa: number): string {
  const precio = producto.precio.actual != null ? cordobas(producto.precio.actual, tasa) : null;
  const sinInteres = producto.planes.filter((p: PlanCuotas) => p.sinInteres);
  const banco = FINANCIAMIENTO.banco;
  // En oferta, el precio de oferta es de contado y las cuotas salen del
  // regular (lib/financiamiento.ts, PROMOCIONES): sin decirlo, "C$X o hasta
  // 6 cuotas al 0%" prometería cuotas sobre el precio de oferta.
  const enOferta = producto.precio.lista != null;
  const contado = precio && enOferta ? `${precio} de contado` : precio;

  if (sinInteres.length > 0) {
    const meses = Math.max(...sinInteres.map((p) => p.meses));
    const sobre = enOferta ? " sobre el precio regular" : "";
    const cuotas = `hasta ${meses} cuotas al 0% de interés${sobre} con ${banco}.`;
    return contado ? `${contado} o ${cuotas}` : `Pagalo en ${cuotas}`;
  }
  if (producto.planes.length > 0) {
    const cuotas = `en cuotas con ${banco}${enOferta ? " a precio regular" : ""}.`;
    return contado ? `${contado} o ${cuotas}` : `Pagalo ${cuotas}`;
  }
  return precio ? `${precio}.` : "";
}

/**
 * Meta descripción de la ficha: primero lo propio del producto, después
 * precio, cuotas y entrega. Lo propio es, en orden: el beneficio que carga el
 * POS, la primera oración de la descripción, el mismo resumen de specs que
 * muestra la ficha cuando no hay beneficio, y recién al final el nombre (que
 * ya está en el título). Si no entra todo, se acorta la entrega y después se
 * recorta lo propio, nunca la oferta.
 */
export function descripcionProducto(producto: Producto, tasa: number): string {
  const propio = recortar(
    producto.beneficio ??
      primeraOracion(producto.description) ??
      beneficioDesdeSpecs(filasDeSpecs(producto.categorySlug, producto.specs)) ??
      `${producto.name} en ${SITE.nombre}, Managua.`,
    MAX_DESCRIPCION,
  );
  const precioYCuotas = textoPrecioYCuotas(producto, tasa);
  const cola = (entrega: string) => [precioYCuotas, entrega].filter(Boolean).join(" ");

  for (const entrega of [ENTREGA, ENTREGA_CORTA]) {
    const completa = `${propio} ${cola(entrega)}`;
    if (completa.length <= MAX_DESCRIPCION) return completa;
  }
  const corta = cola(ENTREGA_CORTA);
  return `${recortar(propio, MAX_DESCRIPCION - corta.length - 1)} ${corta}`;
}

/**
 * Descripción de la portada. Los proyectores se anuncian al 0% solo si la
 * configuración vigente del POS los tiene así: un texto fijo seguiría
 * prometiéndolo aunque cambie la regla.
 */
export function descripcionPortada(config: ConfigFinanciamiento): string {
  const cuotas = esCategoriaSinInteres(config, "proyector")
    ? `Proyectores en cuotas al 0% de interés con ${FINANCIAMIENTO.banco}`
    : `Pagá en cuotas con ${FINANCIAMIENTO.banco}`;
  return `Proyectores Magcubic, dashcams 70mai y smartwatches en Managua, Nicaragua. ${cuotas} y envíos a todo el país.`;
}

/**
 * Descripción de una categoría del catálogo (`/catalogo/<ruta>`). Sin la
 * configuración del POS (Firestore caído) no promete 0%: es el lado seguro.
 */
export function descripcionCategoria(
  categoria: { slug: string; descripcion: string },
  config: ConfigFinanciamiento | null,
): string {
  const cuotas =
    config && esCategoriaSinInteres(config, categoria.slug)
      ? `Cuotas al 0% de interés con ${FINANCIAMIENTO.banco}`
      : `Cuotas con ${FINANCIAMIENTO.banco}`;
  return `${categoria.descripcion}. ${cuotas}, delivery en Managua y envíos a todo Nicaragua.`;
}

/** Título del catálogo completo. La tienda la suma la plantilla del layout. */
export const TITULO_CATALOGO = "Catálogo de tecnología en Managua";

/** Título de la página de una categoría: lo que se busca y el lugar. */
export function tituloCategoria(categoria: Pick<CategoriaDef, "nombre">): string {
  return `${categoria.nombre} en Managua`;
}

/**
 * Párrafo de presentación de una categoría, debajo de su título (y antes de
 * la nota de precio, que la grilla pone para todas las vistas). Es el texto
 * propio de cada página de categoría: sin él, las siete eran la misma página
 * con otro filtro. Sale de los datos (cuántos modelos hay, de qué marcas,
 * desde qué precio, si van al 0%), así nunca promete lo que el catálogo no
 * tiene. Las mismas reglas que la descripción de la ficha: el 0% sale de los
 * planes ya calculados, y un precio de oferta se aclara como de contado.
 */
export function introCategoria(
  categoria: Pick<CategoriaDef, "slug" | "descripcion">,
  productos: Producto[],
  tasa: number,
): string {
  const disponibles = productos.filter(
    (p) => p.categorySlug === categoria.slug && p.disponible,
  );
  const partes = [`${categoria.descripcion}.`];

  if (disponibles.length === 0) {
    partes.push("Por ahora no hay unidades disponibles: preguntanos por WhatsApp.");
    return partes.join(" ");
  }

  const marcas = [
    ...new Set(disponibles.map((p) => marcaDe(p.name)).filter((m): m is string => !!m)),
  ];
  const modelos =
    disponibles.length === 1 ? "1 modelo disponible" : `${disponibles.length} modelos disponibles`;
  const deMarcas = marcas.length > 0 ? ` de ${listaLegible(marcas)}` : "";
  const conPrecio = disponibles.filter((p) => p.precio.actual != null);
  const masBarato = conPrecio.reduce<Producto | undefined>(
    (min, p) => (!min || p.precio.actual! < min.precio.actual! ? p : min),
    undefined,
  );
  const desde = masBarato
    ? `, desde ${cordobas(masBarato.precio.actual, tasa)}${masBarato.precio.lista != null ? " de contado" : ""}`
    : "";
  partes.push(`Tenemos ${modelos}${deMarcas}${desde}.`);

  // Un producto sin planes no se financia (por debajo del mínimo, o el POS
  // se lo sacó): si no todos van al 0%, el 0% se acota a los que llevan el
  // sello, que es como lo marca cada tarjeta.
  const banco = FINANCIAMIENTO.banco;
  const conCero = disponibles.filter((p) => p.planes.some((plan) => plan.sinInteres));
  if (conCero.length > 0) {
    const meses = Math.max(
      ...conCero.flatMap((p) => p.planes.filter((plan) => plan.sinInteres).map((plan) => plan.meses)),
    );
    partes.push(
      conCero.length === disponibles.length
        ? `Pagalos en hasta ${meses} cuotas al 0% de interés con ${banco}.`
        : `Hasta ${meses} cuotas al 0% de interés con ${banco} en los que llevan el sello.`,
    );
  } else if (disponibles.some((p) => p.planes.length > 0)) {
    partes.push(`Pagalos en cuotas con ${banco}.`);
  }

  // Sin garantía ni envíos: valen para toda la tienda y ya están en la
  // portada, en las preguntas frecuentes y en la descripción de la página.
  // En el celular, cada línea de más baja los productos de la primera
  // pantalla.
  return partes.join(" ");
}

/** Lo que cambia arriba de la grilla del catálogo según la categoría elegida. */
export interface EncabezadoCatalogo {
  /** Título de la pestaña, completo (con la tienda). */
  titulo: string;
  /** El h1. */
  titular: string;
  intro: string;
}

export interface EncabezadosCatalogo {
  todo: EncabezadoCatalogo;
  /** Por slug de categoría. */
  categorias: Record<string, EncabezadoCatalogo>;
}

/**
 * Los encabezados de todas las vistas del catálogo. Viajan juntos al
 * navegador porque cambiar de categoría ahí no navega: el encabezado tiene
 * que pasar a ser el de la página de esa categoría sin pedirla al servidor.
 */
export function encabezadosCatalogo(productos: Producto[], tasa: number): EncabezadosCatalogo {
  return {
    todo: {
      titulo: `${TITULO_CATALOGO}${SUFIJO_TITULO}`,
      titular: "Catálogo",
      intro: "Todo lo que tenemos, con precio en córdobas y la cuota mensual de cada producto.",
    },
    categorias: Object.fromEntries(
      CATEGORIAS.map((c) => [
        c.slug,
        {
          titulo: `${tituloCategoria(c)}${SUFIJO_TITULO}`,
          titular: c.nombre,
          intro: introCategoria(c, productos, tasa),
        },
      ]),
    ),
  };
}

// ---------------------------------------------------------------------------
// JSON-LD
// ---------------------------------------------------------------------------

/**
 * Serializa para un <script type="application/ld+json">. Los textos vienen
 * del POS: un "</script>" en una descripción cerraría la etiqueta e
 * inyectaría HTML. Con `<` escapado el JSON sigue siendo el mismo para Google.
 */
export function serializarJsonLd(datos: object): string {
  return JSON.stringify(datos).replace(/</g, "\\u003c");
}

/** Tienda y sitio, en un solo grafo. Va en el layout, o sea en todas las páginas. */
export function tiendaJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        // ElectronicsStore es un LocalBusiness: habilita la ficha local con
        // dirección y mapa en búsquedas tipo "proyectores Managua".
        "@type": "ElectronicsStore",
        "@id": ID_TIENDA,
        name: SITE.nombre,
        description: SITE.descripcion,
        url: SITE.url,
        logo: `${SITE.url}/icon.png`,
        image: `${SITE.url}/opengraph-image`,
        telephone: `+${CONTACTO.whatsapp}`,
        email: CONTACTO.email,
        address: {
          "@type": "PostalAddress",
          streetAddress: CONTACTO.direccion,
          addressLocality: "Managua",
          addressRegion: "Managua",
          addressCountry: "NI",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: COORDENADAS.lat,
          longitude: COORDENADAS.lng,
        },
        hasMap: CONTACTO.mapsUrl,
        // El mismo horario que se ve en el footer: Google lo muestra en la
        // ficha local ("Abierto · Cierra a las 6 p.m.").
        openingHoursSpecification: HORARIO.map((franja) => ({
          "@type": "OpeningHoursSpecification",
          dayOfWeek: franja.diasSemana,
          opens: franja.abre,
          closes: franja.cierra,
        })),
        // sameAs le dice a Google que estos perfiles son del mismo negocio,
        // así suma la reputación de las redes a la ficha de la tienda.
        sameAs: REDES.map((r) => r.url),
        currenciesAccepted: "NIO",
        // Delivery en Managua y envíos a los departamentos.
        areaServed: [
          { "@type": "City", name: "Managua" },
          { "@type": "Country", name: "Nicaragua" },
        ],
      },
      {
        // Con WebSite, Google puede mostrar "Panda Store" como nombre del
        // sitio en los resultados en vez del dominio.
        "@type": "WebSite",
        "@id": `${SITE.url}/#sitio`,
        name: SITE.nombre,
        url: SITE.url,
        inLanguage: "es-NI",
        publisher: { "@id": ID_TIENDA },
      },
    ],
  };
}

/**
 * URLs de foto publicables: la principal primero y sin repetidas. Los data
 * URI (base64 heredado del POS) quedan afuera, Google no los indexa.
 */
export function imagenesPublicas(media: Media): string[] {
  const urls = [media.heroImage, ...(media.gallery ?? []).map((f) => f.url)];
  return [...new Set(urls.filter((u): u is string => !!u && /^https?:\/\//.test(u)))];
}

const NOMBRE_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c) => [c.slug, c.nombre]));

/**
 * Producto con su oferta: habilita el resultado con precio y disponibilidad.
 * El precio es el mismo número en córdobas que muestra la ficha (Google
 * descarta la oferta si no coincide con lo visible).
 *
 * @param resumen texto de respaldo si el POS no cargó descripción ni beneficio
 */
export function productoJsonLd(producto: Producto, tasa: number, resumen?: string) {
  const url = `${SITE.url}${rutaProducto(producto)}`;
  const imagenes = imagenesPublicas(producto.media);
  const marca = marcaDe(producto.name);
  const descripcion = producto.description ?? producto.beneficio ?? resumen;
  const categoria = producto.categorySlug ? NOMBRE_CATEGORIA[producto.categorySlug] : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#producto`,
    name: limpiar(producto.name),
    url,
    ...(descripcion && { description: limpiar(descripcion) }),
    ...(imagenes.length > 0 && { image: imagenes }),
    ...(producto.sku && { sku: producto.sku }),
    ...(marca && { brand: { "@type": "Brand", name: marca } }),
    ...(categoria && { category: categoria }),
    ...(producto.precio.actual != null && {
      offers: {
        "@type": "Offer",
        url,
        priceCurrency: "NIO",
        price: cordobasNumero(producto.precio.actual, tasa),
        availability: producto.disponible
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        itemCondition: "https://schema.org/NewCondition",
        seller: { "@type": "Organization", "@id": ID_TIENDA, name: SITE.nombre },
        // La garantía, igual que la nota de la ficha. Va como warranty y no
        // como hasMerchantReturnPolicy: es por desperfecto de fábrica, no
        // una devolución por cambio de opinión. Sin shippingDetails: Google
        // exige una tarifa y el envío se cotiza según el destino.
        warranty: {
          "@type": "WarrantyPromise",
          durationOfWarranty: {
            "@type": "QuantitativeValue",
            value: mesesDeGarantia(producto.specs),
            unitCode: "MON",
          },
          description: `Garantía de ${mesesDeGarantia(producto.specs)} meses ${GARANTIA_COBERTURA}, por escrito en la factura.`,
        },
      },
    }),
  };
}

/** Migas de la ficha, las mismas que muestra la página arriba del producto. */
export function migasJsonLd(producto: Pick<Producto, "id" | "name" | "categorySlug">) {
  const categoria = producto.categorySlug ? NOMBRE_CATEGORIA[producto.categorySlug] : undefined;
  return listaDeMigas([
    { name: "Catálogo", item: `${SITE.url}/catalogo` },
    ...(categoria
      ? [{ name: categoria, item: `${SITE.url}${rutaDeCategoria(producto.categorySlug)}` }]
      : []),
    { name: limpiar(producto.name), item: `${SITE.url}${rutaProducto(producto)}` },
  ]);
}

/** Migas de la página de una categoría: Catálogo › Proyectores. */
export function migasCategoriaJsonLd(categoria: Pick<CategoriaDef, "nombre" | "ruta">) {
  return listaDeMigas([
    { name: "Catálogo", item: `${SITE.url}/catalogo` },
    { name: categoria.nombre, item: `${SITE.url}${rutaCategoria(categoria)}` },
  ]);
}

function listaDeMigas(migas: { name: string; item: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: migas.map((m, i) => ({ "@type": "ListItem", position: i + 1, ...m })),
  };
}

/**
 * Las preguntas frecuentes de la portada, para Google y los asistentes de
 * IA. Son las mismas que se ven en la página (FAQPage exige que estén a la
 * vista). Google ya no muestra este resultado enriquecido salvo en sitios de
 * gobierno y salud, pero el marcado sigue siendo la forma explícita de decir
 * "esta es la pregunta y esta la respuesta" a quien lee la página.
 */
export function preguntasJsonLd(preguntas: Pregunta[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: preguntas.map((p) => ({
      "@type": "Question",
      name: p.pregunta,
      acceptedAnswer: { "@type": "Answer", text: p.respuesta },
    })),
  };
}
