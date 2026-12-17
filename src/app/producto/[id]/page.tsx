import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EnlaceWhatsApp } from "@/components/EnlaceWhatsApp";
import { ErrorDatos } from "@/components/ErrorDatos";
import { EventoVerFicha } from "@/components/EventoVerFicha";
import { DatosClave, MAX_DATOS_CLAVE } from "@/components/DatosClave";
import { varianteDe } from "@/components/Escenario";
import { Galeria } from "@/components/Galeria";
import { PrecioFicha } from "@/components/Precio";
import { ProductCard } from "@/components/ProductCard";
import { PropuestaValorCompacta } from "@/components/PropuestaValor";
import { TablaSpecs } from "@/components/Specs";
import { UrlCanonica } from "@/components/UrlCanonica";
import { BotonComparar } from "@/components/comparar/BotonComparar";
import { IconoCheck, IconoWhatsApp } from "@/components/iconos";
import { JsonLd } from "@/components/JsonLd";
import {
  CATEGORIAS,
  CONTACTO,
  ENVIOS,
  GARANTIA_COBERTURA,
  NOTA_PRECIO,
} from "@/config/site";
import { getCatalogo, getProducto } from "@/lib/catalog";
import { filasDeSpecs } from "@/lib/categorySpecs";
import {
  MAX_SPECS_EN_BENEFICIO,
  beneficioDesdeSpecs,
  cordobas,
  linkWhatsApp,
  mesesDeGarantia,
  porcentajeDescuento,
} from "@/lib/format";
import {
  OPEN_GRAPH_BASE,
  descripcionProducto,
  imagenesPublicas,
  marcaDe,
  migasJsonLd,
  prefijoMarca,
  productoJsonLd,
  tituloProducto,
} from "@/lib/seo";
import { rutaDeCategoria, rutaProducto, slugProducto } from "@/lib/rutas";

// Regenera la página cada 15 minutos con los datos frescos del espejo.
export const revalidate = 900;

const NOMBRE_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c) => [c.slug, c.nombre]));

/**
 * Pre-genera las fichas en el build, con su dirección actual (nombre + id
 * corto, ver lib/rutas.ts). El segmento se sigue llamando [id] porque también
 * recibe el id completo de las direcciones viejas: esas se generan bajo
 * demanda. Si Firestore no responde, devolvemos una lista vacía: las páginas
 * se generarán bajo demanda en vez de tumbar el build.
 */
export async function generateStaticParams() {
  try {
    const { productos } = await getCatalogo();
    return productos.map((p) => ({ id: slugProducto(p) }));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;

  try {
    const datos = await getProducto(id);
    if (!datos) return { title: "Producto no encontrado" };

    const { producto, tasa } = datos;
    const titulo = tituloProducto(producto);
    const descripcion = descripcionProducto(producto, tasa);
    const [foto] = imagenesPublicas(producto.media);
    // Siempre la dirección actual, aunque se haya entrado por una vieja (el
    // id completo, o el nombre de antes de un cambio en el POS): Google junta
    // todas en esta.
    const ruta = rutaProducto(producto);

    return {
      title: titulo,
      description: descripcion,
      alternates: { canonical: ruta },
      // Next reemplaza el openGraph del layout entero: por eso la base
      // (sitio, idioma) y, sin foto, la imagen de la tienda van explícitas.
      openGraph: {
        ...OPEN_GRAPH_BASE,
        title: titulo,
        description: descripcion,
        url: ruta,
        // La vista previa con foto es lo que hace que compartir el enlace por
        // WhatsApp funcione como herramienta de venta. Los data URI heredados
        // del POS no sirven como vista previa.
        images: foto ? [{ url: foto, alt: producto.name }] : ["/opengraph-image"],
      },
    };
  } catch {
    return { title: "Producto" };
  }
}

export default async function ProductoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let datos;
  try {
    datos = await getProducto(id);
  } catch (e) {
    return <ErrorDatos error={e} />;
  }
  if (!datos) notFound();

  const { producto, tasa, relacionados, configFinanciamiento } = datos;
  const plazoMaximo = Math.max(...configFinanciamiento.plazos);
  const wa = linkWhatsApp(CONTACTO.whatsapp, producto);
  const categoria = producto.categorySlug
    ? (NOMBRE_CATEGORIA[producto.categorySlug] ?? producto.categorySlug)
    : null;
  // Filas realmente visibles de la ficha técnica (ordenadas y etiquetadas según
  // la categoría). Se calculan acá para decidir si la sección existe.
  const filasSpecs = filasDeSpecs(producto.categorySlug, producto.specs);
  // Datos clave del afiche (la grilla 2x2 con ícono): las primeras filas de
  // la ficha técnica, que categorySpecs ya ordena por lo que más vende. Con
  // menos de dos filas no hay grilla.
  const datosClave = filasSpecs.length >= 2 ? filasSpecs.slice(0, MAX_DATOS_CLAVE) : [];
  // Sin grilla ni beneficio del POS, la frase bajo el título se arma con las
  // specs, como antes. Con grilla no: repetiría los mismos datos.
  const beneficioEsDeSpecs = !producto.beneficio && datosClave.length === 0 && filasSpecs.length > 0;
  const clavesEnBeneficio = beneficioEsDeSpecs
    ? filasSpecs.slice(0, MAX_SPECS_EN_BENEFICIO).map((f) => f.key)
    : [];
  const beneficioMostrado =
    producto.beneficio ?? (beneficioEsDeSpecs ? beneficioDesdeSpecs(filasSpecs) : undefined);
  // Lo que ya está arriba (grilla o frase) no se repite en la tabla: el mismo
  // dato dos veces lee como ficha técnica generada.
  const clavesArriba = [...clavesEnBeneficio, ...datosClave.map((f) => f.key)];
  const filasParaTabla = filasSpecs.filter((f) => !clavesArriba.includes(f.key));
  const variante = varianteDe(producto.id);
  const marca = marcaDe(producto.name);
  // "Amazfit Active Max": la marca va chica encima del modelo, dentro del
  // h1, en vez de repetirse en el eyebrow (la categoría ya está en las
  // migas). Así el modelo, que es lo que se busca, pierde una palabra larga.
  const partesNombre = prefijoMarca(producto.name);
  const descuentoPct = porcentajeDescuento(producto.precio.lista, producto.precio.actual);

  return (
    // El espacio para la barra fija de compra lo reserva el body
    // (globals.css, --reserva-barras): acá dejaba el hueco antes del footer
    // y la barra seguía tapando el final de la página. overflow-x-clip
    // recorta el dial del escenario, que se sale de la galería a propósito
    // (clip y no hidden: no rompe el sticky de .galeria-ficha).
    <div className="mx-auto max-w-6xl overflow-x-clip px-4 py-8">
      <nav aria-label="Ruta de navegación" className="mb-6 flex items-center gap-1.5 text-sm text-tenue">
        <Link href="/catalogo" className="transition hover:text-acento">
          Catálogo
        </Link>
        {categoria && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              href={rutaDeCategoria(producto.categorySlug)}
              className="transition hover:text-acento"
            >
              {categoria}
            </Link>
          </>
        )}
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        <div className="galeria-ficha">
          {/* El escenario de los afiches detrás de la foto principal: brillo
              y dial en verde o azul según el producto, como alterna el feed. */}
          <Galeria
            id={producto.id}
            media={producto.media}
            nombre={producto.name}
            descuentoPct={descuentoPct}
            categoria={producto.categorySlug}
            variante={variante}
          />
        </div>

        <div>
          {/* El código va en la fila de estado y no debajo del h1: ahí
              costaba una línea entera y, con el nombre largo, "Lo quiero"
              quedaba debajo del pliegue a 1366x768. */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Disponibilidad disponible={producto.disponible} />
            {producto.campania && (
              <span className="rounded-full bg-promo/15 px-3 py-1 text-xs font-semibold text-promo">
                {producto.campania}
              </span>
            )}
            {producto.sku && (
              <span className="text-xs text-tenue">Código {producto.sku}</span>
            )}
          </div>

          {/* Cabecera de afiche: la marca chica y el modelo enorme. Si el
              nombre arranca con la marca, va dentro del h1 (su texto sigue
              siendo el nombre completo, para Google y lectores de pantalla);
              si no, eyebrow MARCA · CATEGORÍA arriba. El nombre nunca va en
              degradado (en las piezas tampoco): el remate es para titulares,
              no para productos. */}
          {!partesNombre && (marca || categoria) && (
            <p className="eyebrow mt-4 text-tenue">
              {[marca, categoria].filter(Boolean).join(" · ")}
            </p>
          )}
          <h1 className={`${partesNombre ? "mt-4" : "mt-2"} text-balance text-titular`}>
            {partesNombre ? (
              <>
                <span className="eyebrow mb-2 block text-tenue">{partesNombre.prefijo}</span>{" "}
                {partesNombre.resto}
              </>
            ) : (
              producto.name
            )}
          </h1>

          {beneficioMostrado && (
            <p className="mt-4 text-lg leading-relaxed text-texto">
              {beneficioMostrado}
            </p>
          )}

          <DatosClave filas={datosClave} variante={variante} />

          {/* El CTA de escritorio va entre el precio y el detalle de cuotas:
              después del recuadro, a 1440x900 "Lo quiero" quedaba debajo del
              pliegue. En móvil se usa la barra fija de abajo. */}
          <div className="mt-6">
            <PrecioFicha
              producto={producto}
              tasa={tasa}
              accion={
                <div className="mt-5 hidden flex-wrap gap-3 lg:flex">
                  <CtaWhatsApp href={wa} disponible={producto.disponible} />
                  <BotonComparar producto={producto} tasa={tasa} variante="completo" />
                </div>
              }
            />
          </div>

          {/* En móvil el CTA vive en la barra fija, así que el comparar va acá. */}
          <div className="mt-7 lg:hidden">
            <BotonComparar producto={producto} tasa={tasa} variante="completo" />
          </div>

          <PropuestaValorCompacta
            plazoMaximo={plazoMaximo}
            disponible={producto.disponible}
          />

          {/* Lo mismo que lee Google en la oferta (warranty en lib/seo.ts),
              y cómo se paga según adónde va. */}
          <p className="mt-4 text-xs leading-relaxed text-tenue">
            {NOTA_PRECIO} Incluye factura y garantía de{" "}
            {mesesDeGarantia(producto.specs)} meses {GARANTIA_COBERTURA}.{" "}
            {ENVIOS.managua}. {ENVIOS.departamentos}.
          </p>

          {producto.bullets.length > 0 && (
            <section className="mt-8">
              <h2 className="text-2xl font-bold tracking-tight text-texto">
                Por qué te sirve
              </h2>
              <ul className="mt-3 space-y-2.5">
                {producto.bullets.map((b, i) => (
                  <li key={i} className="flex gap-2.5 text-base leading-relaxed text-texto">
                    <IconoCheck className="mt-1 h-4 w-4 shrink-0 text-precio" />
                    <span>
                      {b.etiqueta && (
                        <span className="mr-1.5 font-semibold uppercase tracking-wide text-suave">
                          {b.etiqueta}:
                        </span>
                      )}
                      {b.texto}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {producto.description && (
            <section className="mt-8">
              <h2 className="text-2xl font-bold tracking-tight text-texto">
                Descripción
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-texto">
                {producto.description}
              </p>
            </section>
          )}

          {/* `specs` puede existir pero no dejar ninguna fila visible (todo
              vacío, booleanos en false, o las únicas filas ya usadas en el
              resumen de beneficio de arriba). Se pregunta por las filas
              reales para no mostrar un título sobre una tabla en blanco. */}
          {filasParaTabla.length > 0 && (
            <section className="mt-8">
              <h2 className="text-2xl font-bold tracking-tight text-texto">
                Especificaciones
              </h2>
              <div className="mt-3">
                <TablaSpecs
                  specs={producto.specs ?? {}}
                  categorySlug={producto.categorySlug}
                  omitirClaves={clavesArriba}
                />
              </div>
            </section>
          )}
        </div>
      </div>

      {relacionados.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-bold tracking-tight">
            También te puede servir
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {relacionados.map((p) => (
              <ProductCard key={p.id} producto={p} tasa={tasa} />
            ))}
          </div>
        </section>
      )}

      {/* Barra fija en móvil: el botón de compra nunca queda fuera de pantalla. */}
      <div className="barra-producto fixed inset-x-0 bottom-0 z-30 border-t border-borde bg-fondo/95 p-3 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-tenue">{producto.name}</p>
            {/* Mismo criterio que PrecioFicha: en agotado, el precio no
                puede llevar el mismo tratamiento que "esto se puede
                comprar ahora" — esta barra sigue el pulgar todo el scroll
                en móvil, así que la contradicción se ve todo el tiempo. */}
            <p
              className={`font-bold ${
                producto.disponible ? "text-lg text-precio" : "text-sm text-tenue"
              }`}
            >
              {cordobas(producto.precio.actual, tasa)}
            </p>
          </div>
          <CtaWhatsApp href={wa} disponible={producto.disponible} compacto />
        </div>
      </div>

      {/* Producto con su oferta (precio y disponibilidad en el resultado de
          Google) y las mismas migas que se ven arriba. */}
      <JsonLd datos={productoJsonLd(producto, tasa, beneficioMostrado ?? beneficioDesdeSpecs(filasSpecs))} />
      <JsonLd datos={migasJsonLd(producto)} />
      <EventoVerFicha sku={producto.sku} />
      <UrlCanonica ruta={rutaProducto(producto)} />
    </div>
  );
}

function Disponibilidad({ disponible }: { disponible: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
        disponible
          ? "bg-precio/10 text-precio-sello"
          : "bg-agotado/10 text-agotado"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${disponible ? "bg-precio" : "bg-agotado"}`}
        aria-hidden="true"
      />
      {disponible ? "Disponible" : "Agotado"}
    </span>
  );
}

function CtaWhatsApp({
  href,
  disponible,
  compacto = false,
}: {
  href: string;
  disponible: boolean;
  compacto?: boolean;
}) {
  return (
    <EnlaceWhatsApp
      href={href}
      className={`btn-primary flex items-center justify-center gap-2 ${
        // En escritorio comparte fila con "Comparar": flex-1 toma el espacio
        // que sobra. Con w-full + shrink-0 se quedaba con el 100% de la fila
        // y empujaba "Comparar" fuera de la columna (scroll horizontal en
        // toda la ficha). whitespace-nowrap + el flex-wrap de la fila hacen
        // que, si "Avisarme cuando llegue" y "Quitar de comparación" no caben
        // juntos (~1024px), "Comparar" baje a su propia línea en vez de partir
        // el CTA en dos renglones. shrink-0 solo hace falta en la barra móvil.
        compacto
          ? "shrink-0 px-5 py-3 text-sm"
          : "flex-1 whitespace-nowrap px-6 py-4 text-base"
      }`}
    >
      <IconoWhatsApp className="h-5 w-5" />
      {disponible ? "Lo quiero" : "Avisarme cuando llegue"}
    </EnlaceWhatsApp>
  );
}
