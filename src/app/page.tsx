import type { Metadata } from "next";
import Link from "next/link";
import { EnlaceConversion } from "@/components/EnlaceConversion";
import { EnlaceWhatsApp } from "@/components/EnlaceWhatsApp";
import { ErrorDatos } from "@/components/ErrorDatos";
import { Cifra } from "@/components/Cifra";
import { Escenario } from "@/components/Escenario";
import { IconoCategoria, colorDeMarca } from "@/components/IconoCategoria";
import { ProductCard } from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";
import { ProductImage } from "@/components/ProductImage";
import { itemsPropuestaValor } from "@/components/PropuestaValor";
import {
  IconoCheck,
  IconoChevron,
  IconoFlecha,
  IconoReloj,
  IconoUbicacion,
  IconoWhatsApp,
} from "@/components/iconos";
import {
  CATEGORIAS,
  CONTACTO,
  ENVIOS,
  FINANCIAMIENTO,
  GARANTIA_COBERTURA,
  GARANTIA_MESES,
  HORARIO,
  SITE,
} from "@/config/site";
import { contarPorCategoria, destacados, getCatalogo } from "@/lib/catalog";
import { esCategoriaSinInteres, type ConfigFinanciamiento } from "@/lib/financiamiento";
import { cordobas, lineaHorario, linkWhatsApp } from "@/lib/format";
import { CONVERSIONES } from "@/lib/gtag";
import { elegirHero } from "@/lib/portada";
import { preguntasFrecuentes } from "@/lib/preguntas";
import { rutaCategoria, rutaProducto } from "@/lib/rutas";
import { TITULO_SITIO, descripcionPortada, preguntasJsonLd } from "@/lib/seo";
import { nombreFoto } from "@/lib/transiciones";
import type { Producto } from "@/lib/types";
import { ViewTransition, type CSSProperties } from "react";

/** Turno de una pieza en la entrada escalonada del hero (ver .entrada). */
const turno = (i: number) => ({ "--i": i }) as CSSProperties;

export const revalidate = 900;

/**
 * Sin `openGraph` propio: Next mezcla la metadata de forma superficial y la
 * portada perdería la imagen de app/opengraph-image.tsx, que cuelga del
 * layout. Comparte el título y la descripción general del sitio.
 */
export async function generateMetadata(): Promise<Metadata> {
  let descripcion: string = SITE.descripcion;
  try {
    // La misma lectura en caché que usa la página: no suma lecturas.
    const { configFinanciamiento } = await getCatalogo();
    descripcion = descripcionPortada(configFinanciamiento);
  } catch {
    // Sin catálogo queda la descripción general, que no promete 0%.
  }

  return {
    // absolute: TITULO_SITIO ya trae "| Panda Store".
    title: { absolute: TITULO_SITIO },
    description: descripcion,
    alternates: { canonical: "/" },
  };
}

export default async function Home() {
  let datos;
  try {
    datos = await getCatalogo();
  } catch (e) {
    return <ErrorDatos error={e} />;
  }

  const { productos, tasa, configFinanciamiento } = datos;
  const conteo = contarPorCategoria(productos);
  const catsConProductos = CATEGORIAS.filter((c) => (conteo[c.slug] ?? 0) > 0);
  const top = destacados(productos, 12);
  // Lo que ya salió en la vitrina del hero no se repite en "Lo más pedido",
  // dos secciones más abajo.
  const vitrina = elegirHero(top, 4);
  const idsVitrina = new Set(vitrina.map((p) => p.id));
  const masPedidos = top.filter((p) => !idsVitrina.has(p.id)).slice(0, 8);

  return (
    <>
      <Hero config={configFinanciamiento} vitrina={vitrina} tasa={tasa} />
      <Ventajas config={configFinanciamiento} />
      {catsConProductos.length > 0 && (
        <Categorias
          categorias={catsConProductos.map((c) => ({ ...c, total: conteo[c.slug] }))}
        />
      )}
      {masPedidos.length > 0 && <Destacados productos={masPedidos} tasa={tasa} />}
      <Financiamiento config={configFinanciamiento} />
      <Preguntas config={configFinanciamiento} />
      <Ubicacion />
      {/* Los datos del negocio para Google (ElectronicsStore) están en el
          layout, en todas las páginas: ver tiendaJsonLd en lib/seo.ts. */}
    </>
  );
}

// ---------------------------------------------------------------------------

function Hero({
  config,
  vitrina,
  tasa,
}: {
  config: ConfigFinanciamiento;
  vitrina: Producto[];
  tasa: number;
}) {
  const plazoMaximo = Math.max(...config.plazos);

  // La profundidad la dan los productos reales sobre el escenario de los
  // afiches (brillo y dial detrás de la vitrina, nunca detrás del texto).
  // overflow-x-clip recorta el dial, que se sale de la vitrina a propósito.
  return (
    <section className="overflow-x-clip border-b border-borde">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:py-16 lg:grid-cols-2 lg:gap-12 lg:py-20">
        <div>
          {/* La pastilla de estado de las piezas ("● Disponible"): borde y
              texto en el verde de precio, no un botón. */}
          <span
            style={turno(0)}
            className="entrada inline-flex items-center gap-2 rounded-full border border-precio/35 bg-precio/10 px-3.5 py-1.5 text-xs font-semibold text-precio-sello">
            <span className="h-1.5 w-1.5 rounded-full bg-precio" aria-hidden="true" />
            Entrega inmediata en Managua
          </span>

          {/* El titular de dos líneas de la marca: la primera en blanco y el
              remate en degradado (Regla del Remate, DESIGN.md), en la escala
              display. text-balance reparte la primera línea si no entra. */}
          {/* entrada-lcp: en el celular el h1 puede ser el LCP, y con
              opacidad 0 Chrome lo contaría recién al final de la animación. */}
          <h1 style={turno(1)} className="entrada-lcp mt-6 text-balance text-display">
            Tecnología para tu casa{" "}
            {/* w-fit: el degradado se reparte en el ancho de la caja; con
                block a secas ocupaba toda la columna y no llegaba al azul. */}
            <span className="block w-fit text-marca">y tu negocio</span>
          </h1>

          <p style={turno(2)} className="entrada mt-5 max-w-xl text-lg leading-relaxed text-suave">
            Proyectores Magcubic, dashcams 70mai, smartwatches y más. Pagá hasta en{" "}
            <Cifra valor={plazoMaximo} al="carga" turno={2} /> cuotas y llevate{" "}
            <Cifra valor={GARANTIA_MESES} al="carga" turno={3} /> meses de garantía.
          </p>

          <div style={turno(3)} className="entrada mt-8 flex flex-wrap gap-3">
            <Link
              href="/catalogo"
              className="btn-primary inline-flex items-center gap-2 px-6 py-3.5 text-sm"
            >
              Ver catálogo
              <IconoFlecha className="h-4 w-4" />
            </Link>
            <EnlaceWhatsApp
              href={linkWhatsApp(CONTACTO.whatsapp)}
              // El secundario de todo el sitio: borde y texto, sin relleno, y
              // acento en hover (también el de WhatsApp: el verde es del precio).
              className="inline-flex items-center gap-2 rounded-full border border-borde2 px-6 py-3.5 text-sm font-semibold text-texto transition hover:border-acento hover:text-acento"
            >
              <IconoWhatsApp className="h-4 w-4" />
              Hablar con un asesor
            </EnlaceWhatsApp>
          </div>
        </div>

        {vitrina.length > 0 && (
          <Escenario dial="escritorio">
            <Vitrina productos={vitrina} tasa={tasa} />
          </Escenario>
        )}
      </div>
    </section>
  );
}

/**
 * Vitrina del hero. En el celular es una tira que se desliza justo debajo de
 * los botones, así lo primero que se ve ya son productos con precio; en
 * escritorio, un mosaico al lado del texto (el primero ancho arriba, dos
 * abajo; el cuarto solo existe en la tira).
 *
 * Es el mismo marcado en los dos tamaños y solo cambia el layout: con dos
 * versiones ocultas por CSS, el celular descargaría también las fotos del
 * mosaico.
 */
function Vitrina({ productos, tasa }: { productos: Producto[]; tasa: number }) {
  return (
    // -my-2 py-2: overflow-x-auto recorta también en vertical, y sin ese aire
    // el anillo de foco de las tarjetas quedaba cortado arriba y abajo.
    <ul
      aria-label="Algunos de nuestros productos"
      className="-mx-4 -my-2 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-2 scrollbar-none lg:mx-0 lg:my-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:px-0 lg:py-0"
    >
      {productos.map((p, i) => (
        // La vitrina entra después del texto, una tarjeta tras otra. La
        // primera es el LCP en escritorio: solo sube, sin fundido.
        <li
          key={p.id}
          style={turno(4 + i)}
          className={`${i === 0 ? "entrada-lcp" : "entrada"} w-40 shrink-0 snap-start lg:w-auto ${i === 0 ? "lg:col-span-2" : ""} ${i > 2 ? "lg:hidden" : ""}`}
        >
          {/* Precarga solo la primera, la ancha del mosaico (el LCP en
              escritorio); las otras dos visibles se piden sin esperar. La
              cuarta solo existe en la tira del celular, fuera de pantalla. */}
          <TarjetaVitrina
            producto={p}
            tasa={tasa}
            ancha={i === 0}
            carga={i === 0 ? "lcp" : i < 3 ? "inmediata" : undefined}
          />
        </li>
      ))}
    </ul>
  );
}

function TarjetaVitrina({
  producto,
  tasa,
  ancha,
  carga,
}: {
  producto: Producto;
  tasa: number;
  ancha: boolean;
  carga?: "lcp" | "inmediata";
}) {
  return (
    // Mismo patrón de hover sin temblor que ProductCard (ver DESIGN.md).
    <Link href={rutaProducto(producto)} className="group block h-full rounded-2xl">
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-borde bg-superficie transition duration-200 group-hover:border-acento/50 group-hover:shadow-elevada motion-safe:group-hover:-translate-y-0.5">
        {/* La misma pieza que la tarjeta del catálogo: marco de 4px y la
            bandeja de foto que pone ProductImage (ver ProductCard). */}
        <div
          className={`relative p-1 ${ancha ? "aspect-square lg:aspect-[2/1]" : "aspect-square"}`}
        >
          {/* Solo el vuelo compartido: sin pareja en la página nueva, no
              se anima (no se desvanece encima de la ficha). */}
          <ViewTransition name={nombreFoto(producto.id)} default="none" share="auto">
          <ProductImage
            src={producto.media.heroImage}
            alt={producto.name}
            carga={carga}
            sizes={ancha ? "(min-width: 1024px) 540px, 160px" : "(min-width: 1024px) 260px, 160px"}
            bandeja="rounded-xl"
            categoria={producto.categorySlug}
            className="transition duration-300 motion-safe:group-hover:scale-105"
          />
          </ViewTransition>
        </div>
        <div className="px-3 py-2.5">
          <p className="line-clamp-1 text-sm font-semibold text-texto transition group-hover:text-acento">
            {producto.name}
          </p>
          <p className="text-sm font-bold text-precio">
            {cordobas(producto.precio.actual, tasa)}
          </p>
        </div>
      </div>
    </Link>
  );
}

function Ventajas({ config }: { config: ConfigFinanciamiento }) {
  const plazoMaximo = Math.max(...config.plazos);
  const items = itemsPropuestaValor(plazoMaximo);

  return (
    <section className="border-b border-borde bg-superficie/40">
      {/* Dos columnas también en el celular: apiladas de a una ocupaban una
          pantalla entera entre el hero y las categorías. */}
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-4 gap-y-6 px-4 py-8 sm:gap-6 sm:py-10 lg:grid-cols-4">
        {items.map(({ Icono, titulo, texto }) => (
          <div key={titulo} className="revelar flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-acento/10 text-acento">
              <Icono className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-texto">{titulo}</p>
              <p className="mt-0.5 text-sm text-suave">{texto}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Categorias({
  categorias,
}: {
  categorias: { slug: string; ruta: string; nombre: string; descripcion: string; total: number }[];
}) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <h2 className="revelar text-seccion">
        Qué estás buscando
      </h2>
      {/* Dos columnas desde el celular: eran tarjetas de solo texto, una por
          fila, y ocupaban más de una pantalla. */}
      <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {categorias.map((c, i) => {
          // Cada tarjeta toma su tramo del degradado de marca según su
          // posición: recorriendo la grilla se ve el degradado entero.
          const desde = colorDeMarca(i / categorias.length);
          const hasta = colorDeMarca((i + 1) / categorias.length);
          const medio = colorDeMarca((i + 0.5) / categorias.length);
          return (
            // Mismo patrón que ProductCard: el Link detecta el hover y no se
            // mueve; la tarjeta de adentro es la que sube (sin temblor en el
            // borde de abajo).
            <Link
              key={c.slug}
              href={rutaCategoria(c)}
              className="revelar group block rounded-2xl"
            >
              {/* Sin cambio de fondo en hover: pasaba a superficie2, el mismo
                  color de la pastilla del conteo, que desaparecía. */}
              <div className="flex h-full flex-col rounded-2xl border border-borde bg-superficie p-4 transition duration-200 group-hover:border-acento/50 group-hover:shadow-elevada motion-safe:group-hover:-translate-y-0.5 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  {/* El fondo es el mismo color del ícono al 12%: el mismo
                      recurso que las ventajas (bg-acento/10), con el tono de
                      su tramo. */}
                  <span
                    className="grid h-12 w-12 place-items-center rounded-2xl transition duration-200 motion-safe:group-hover:scale-105 sm:h-14 sm:w-14"
                    style={{ backgroundColor: `color-mix(in srgb, ${medio} 12%, transparent)` }}
                  >
                    <IconoCategoria
                      slug={c.slug}
                      desde={desde}
                      hasta={hasta}
                      className="h-7 w-7 sm:h-8 sm:w-8"
                    />
                  </span>
                  <span className="shrink-0 rounded-full bg-superficie2 px-2.5 py-0.5 text-xs font-medium text-suave">
                    {c.total}
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-texto transition group-hover:text-acento sm:text-base">
                  {c.nombre}
                </h3>
                <p className="mt-1 hidden text-sm leading-relaxed text-suave sm:block">
                  {c.descripcion}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Destacados({
  productos,
  tasa,
}: {
  productos: Awaited<ReturnType<typeof getCatalogo>>["productos"];
  tasa: number;
}) {
  return (
    <section className="border-y border-borde bg-superficie/40">
      <div className="mx-auto max-w-6xl px-4 py-16">
        <div className="revelar flex items-end justify-between gap-4">
          <h2 className="text-seccion">
            Lo más pedido
          </h2>
          <Link
            href="/catalogo"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-acento transition hover:opacity-75"
          >
            Ver todo
            <IconoFlecha className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {/* Sin `carga`: esta sección quedó debajo del hero y de las
              categorías, y la foto que se precarga es la de la vitrina. */}
          {productos.map((p) => (
            <ProductCard key={p.id} producto={p} tasa={tasa} />
          ))}
        </div>
      </div>
    </section>
  );
}

function Financiamiento({ config }: { config: ConfigFinanciamiento }) {
  const plazos = [...config.plazos].sort((a, b) => a - b);
  const minUsd = config.minUsd;
  // Las categorías que de verdad van a 0%. La copy las nombra en vez de
  // prometer "sin intereses" en todo, que ya sería falso.
  const categoriasCero = CATEGORIAS.filter((c) =>
    esCategoriaSinInteres(config, c.slug),
  ).map((c) => c.nombre.toLowerCase());

  const pasos = [
    "Elegís el producto que querés",
    "Nos escribís por WhatsApp",
    `Venís a la tienda con tu tarjeta ${FINANCIAMIENTO.banco}`,
    "Te lo entregamos con factura y garantía",
  ];

  return (
    <section id="financiamiento" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <div className="revelar grid gap-10 rounded-3xl border border-precio/20 bg-precio/5 p-8 lg:grid-cols-2 lg:p-12">
        <div>
          {/* Eyebrow de los afiches, en gris: el verde queda para precios
              y para el 0%. */}
          <p className="eyebrow text-tenue">
            Financiamiento {FINANCIAMIENTO.banco}
          </p>
          <h2 className="mt-3 text-seccion">
            Llevalo hoy{" "}
            <span className="block w-fit text-marca">y pagalo en cuotas</span>
          </h2>
          <p className="mt-4 leading-relaxed text-texto">
            Pagalo en{" "}
            {plazos.map((n, i) => (
              <span key={n}>
                {i > 0 && " o "}
                <Cifra valor={n} />
              </span>
            ))}{" "}
            cuotas mensuales, sin prima y sin cargos
            escondidos.{" "}
            {categoriasCero.length > 0 && (
              <>
                En <b>{categoriasCero.join(" y ")}</b> las cuotas son a{" "}
                <b className="text-precio">0% de interés</b>.
              </>
            )}
          </p>
          <p className="mt-3 text-sm text-tenue">
            Aplica a productos desde US${minUsd}. Cada producto muestra su cuota
            exacta en la ficha; los que van a 0% llevan el sello. En los
            productos en oferta el descuento es de contado: las cuotas se
            calculan sobre el precio regular.{" "}
            Necesitás tarjeta de crédito {FINANCIAMIENTO.banco} — se aplica
            directo en el POS de la tienda, sin trámites.
          </p>
          <EnlaceWhatsApp
            href={linkWhatsApp(CONTACTO.whatsapp)}
            className="btn-primary mt-7 inline-flex items-center gap-2 px-5 py-3 text-sm"
          >
            <IconoWhatsApp className="h-4 w-4" />
            Consultar mi caso
          </EnlaceWhatsApp>
        </div>

        <ol className="space-y-4">
          {pasos.map((paso, i) => (
            <li key={paso} className="revelar flex items-start gap-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-precio/15 text-xs font-bold text-precio-sello">
                {i + 1}
              </span>
              <span className="pt-0.5 text-sm leading-relaxed text-texto">
                {paso}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * Lo que más se pregunta por WhatsApp, respondido en la página: cuotas,
 * envíos, garantía y cómo comprar. Las mismas preguntas van en el JSON-LD
 * (FAQPage) para Google y los asistentes de IA. <details> nativo: se abre sin
 * JavaScript y la respuesta está en el HTML aunque se vea cerrada.
 */
function Preguntas({ config }: { config: ConfigFinanciamiento }) {
  const preguntas = preguntasFrecuentes(config);

  return (
    <section id="preguntas" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-12">
        <div className="revelar">
          <h2 className="text-seccion">Preguntas frecuentes</h2>
          <p className="mt-4 leading-relaxed text-suave">
            ¿Te quedó otra duda? Escribinos y te respondemos.
          </p>
          <EnlaceWhatsApp
            href={linkWhatsApp(CONTACTO.whatsapp)}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-borde2 px-5 py-3 text-sm font-semibold text-texto transition hover:border-acento hover:text-acento"
          >
            <IconoWhatsApp className="h-4 w-4" />
            Preguntar por WhatsApp
          </EnlaceWhatsApp>
        </div>

        <div className="revelar divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-superficie">
          {preguntas.map((p) => (
            <details key={p.pregunta} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-texto transition hover:bg-superficie2 sm:text-base">
                {p.pregunta}
                <IconoChevron className="h-4 w-4 shrink-0 text-tenue transition group-open:rotate-180" />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-suave">{p.respuesta}</p>
            </details>
          ))}
        </div>
      </div>
      <JsonLd datos={preguntasJsonLd(preguntas)} />
    </section>
  );
}

function Ubicacion() {
  const incluye = [
    `Garantía de ${GARANTIA_MESES} meses por escrito en la factura, ${GARANTIA_COBERTURA}`,
    "Prueba del equipo antes de llevártelo",
    ENVIOS.managua,
    ENVIOS.departamentos,
  ];

  return (
    <section id="ubicacion" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="revelar">
          <h2 className="text-seccion">
            Visitanos
          </h2>
          <p className="mt-4 flex items-start gap-2 leading-relaxed text-texto">
            <IconoUbicacion className="mt-1 h-5 w-5 shrink-0 text-acento" />
            <span>
              {CONTACTO.direccion}
              <br />
              {CONTACTO.ciudad}
            </span>
          </p>
          <p className="mt-3 flex items-start gap-2 leading-relaxed text-texto">
            <IconoReloj className="mt-1 h-5 w-5 shrink-0 text-acento" />
            <span>
              {HORARIO.map((franja) => (
                <span key={franja.dias} className="block">
                  {lineaHorario(franja)}
                </span>
              ))}
            </span>
          </p>

          <ul className="mt-6 space-y-2.5">
            {incluye.map((t) => (
              <li key={t} className="flex gap-2.5 text-sm text-texto">
                <IconoCheck className="mt-0.5 h-4 w-4 shrink-0 text-acento" />
                {t}
              </li>
            ))}
          </ul>

          <div className="mt-7 flex flex-wrap gap-3">
            {/* Abre la navegación paso a paso, no la ficha del local: si alguien
                toca "Cómo llegar" es porque va en camino. */}
            <EnlaceConversion
              href={CONTACTO.comoLlegarUrl}
              gtag={CONVERSIONES.comoLlegar}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-borde2 px-5 py-3 text-sm font-semibold text-texto transition hover:border-acento hover:text-acento"
            >
              Cómo llegar
            </EnlaceConversion>
            <EnlaceWhatsApp
              href={linkWhatsApp(CONTACTO.whatsapp)}
              className="btn-primary inline-flex items-center gap-2 px-5 py-3 text-sm"
            >
              <IconoWhatsApp className="h-4 w-4" />
              {CONTACTO.whatsappVisible}
            </EnlaceWhatsApp>
            <EnlaceConversion
              href={`tel:+${CONTACTO.whatsapp}`}
              gtag={CONVERSIONES.llamada}
              className="rounded-full border border-borde2 px-5 py-3 text-sm font-semibold text-texto transition hover:border-acento hover:text-acento"
            >
              Llamar
            </EnlaceConversion>
          </div>
        </div>

        <div className="revelar overflow-hidden rounded-2xl border border-borde bg-superficie">
          {/* Mapa embebido sin clave de API. Centrado en las coordenadas
              exactas del local, no en el punto de referencia. `loading="lazy"`
              evita que pese en la carga inicial de la portada. */}
          <iframe
            title={`Ubicación de ${SITE.nombre}`}
            src={CONTACTO.mapaEmbedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="mapa-tema h-full min-h-[320px] w-full"
          />
        </div>
      </div>
    </section>
  );
}
