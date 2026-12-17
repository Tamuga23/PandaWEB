import Link from "next/link";
import { ViewTransition } from "react";
import { CATEGORIAS } from "@/config/site";
import { porcentajeDescuento } from "@/lib/format";
import { marcaDe } from "@/lib/marcas";
import { nombreFoto } from "@/lib/transiciones";
import type { Producto } from "@/lib/types";
import { PrecioTarjeta } from "./Precio";
import { ProductImage } from "./ProductImage";
import { BotonComparar } from "./comparar/BotonComparar";

const NOMBRE_CATEGORIA = Object.fromEntries(
  CATEGORIAS.map((c) => [c.slug, c.nombre]),
);

// Con marca, la línea de arriba del nombre va como en los afiches: marca ·
// categoría en singular ("MAGCUBIC · PROYECTOR").
const CATEGORIA_SINGULAR: Record<string, string> = {
  proyector: "Proyector",
  camara: "Cámara",
  dashcam: "Dashcam",
  smartwatch: "Smartwatch",
  parlante: "Parlante",
  smarthome: "Smart home",
  smarttv: "Smart TV",
};

function lineaMarca(producto: Producto): string | undefined {
  const slug = producto.categorySlug;
  const marca = marcaDe(producto.name);
  if (marca && slug) return `${marca} · ${CATEGORIA_SINGULAR[slug] ?? NOMBRE_CATEGORIA[slug] ?? slug}`;
  if (marca) return marca;
  return slug ? (NOMBRE_CATEGORIA[slug] ?? slug) : undefined;
}

export function ProductCard({
  producto,
  tasa,
  carga,
}: {
  producto: Producto;
  tasa: number;
  /** Ver ProductImage: "lcp" solo para la primera tarjeta de la página. */
  carga?: "lcp" | "inmediata";
}) {
  // El badge de oferta se enciende con el dato real: existe precio de lista
  // mayor al vigente, o sea que hay un precioPromo cargado en el POS.
  const descuento = porcentajeDescuento(producto.precio.lista, producto.precio.actual);

  return (
    // El hover lo detecta este envoltorio, que no se mueve; la tarjeta sube
    // adentro. Si subiera el mismo elemento que detecta el hover, con el
    // cursor en los 2px de abajo la tarjeta se iría de debajo del cursor,
    // bajaría, lo volvería a tocar y subiría otra vez: un temblor.
    // revelar: entra al hacer scroll (globals.css); va en el envoltorio
    // para no pisar el transform del hover de la tarjeta.
    <div className="revelar group h-full">
      <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-borde bg-superficie transition duration-200 group-hover:border-acento/50 group-hover:shadow-elevada motion-safe:group-hover:-translate-y-0.5">
        {/* Toda la tarjeta es clicable, pero un <button> (BotonComparar, más
            abajo) no puede vivir adentro de un <a> — HTML no lo permite. Este
            link "estirado" cubre la tarjeta entera por detrás (z-10, encima
            de la imagen y el badge, que no tienen z-index propio);
            BotonComparar se para más arriba todavía (z-20) para seguir
            siendo su propio elemento clicable en vez de quedar tapado.
            El outline de foco global cae afuera del link y el overflow-hidden
            de la tarjeta lo recortaba entero: sin el ring inset, una tarjeta
            enfocada con teclado se veía igual a las demás. */}
        <Link
          href={`/producto/${producto.id}`}
          aria-label={`Ver ${producto.name}`}
          className="absolute inset-0 z-10 rounded-2xl focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-acento"
        />

        {/* p-1: 4px de marco oscuro alrededor de la bandeja. Sin él, la foto
            iba de borde a borde y en oscuro la mitad de arriba de cada
            tarjeta era un cuadrado claro; con él, la tarjeta vuelve a
            contener la foto. 16px de radio de la tarjeta − 4 de marco = los
            12px (rounded-xl) de la bandeja: esquinas concéntricas. */}
        <div className="relative aspect-square p-1">
          {/* Un agotado se apaga solo en la bandeja, no en toda la tarjeta:
              el texto (el precio en text-tenue incluido) necesita su
              contraste entero, y la pastilla "Agotado" vive fuera de la
              bandeja. */}
          {/* La foto vuela a la galería de la ficha al abrirla (mismo nombre
              en Galeria). */}
          {/* Solo el vuelo compartido: sin pareja en la página nueva, no
              se anima (no se desvanece encima de la ficha). */}
          <ViewTransition name={nombreFoto(producto.id)} default="none" share="auto">
          <ProductImage
            src={producto.media.heroImage}
            alt={producto.name}
            carga={carga}
            // Las grillas son de 2 columnas hasta lg y de 3 o 4 después,
            // dentro de max-w-6xl (1152px): la tarjeta nunca pasa de ~370px.
            // Con "25vw" una pantalla de 1920px pedía fotos de 480px para
            // tarjetas de 268.
            sizes="(min-width: 1280px) 270px, (min-width: 1024px) 370px, 50vw"
            bandeja="rounded-xl"
            categoria={producto.categorySlug}
            apagada={!producto.disponible}
            className="transition duration-300 motion-safe:group-hover:scale-105"
          />
          </ViewTransition>

          {descuento != null && (
            <span className="absolute right-3 top-3 rounded-lg bg-marca px-2.5 py-1 text-micro font-black uppercase tracking-wider text-white shadow-md">
              −{descuento}% Oferta
            </span>
          )}

          {/* bg-superficie/95 y no bg-fondo/90: en claro, sobre la bandeja,
              el rosa quedaba en ~4.48:1 (justo debajo de AA). */}
          {!producto.disponible && (
            <span className="absolute left-3 top-3 rounded-full bg-superficie/95 px-2.5 py-1 text-label font-semibold text-agotado ring-1 ring-agotado/30">
              Agotado
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col p-4">
          {lineaMarca(producto) && (
            // Una sola línea: a 390, una línea en dos dejaba los nombres de
            // una misma fila a distinta altura.
            <p className="truncate text-label font-semibold uppercase tracking-[0.18em] text-tenue max-sm:tracking-[0.12em]">
              {lineaMarca(producto)}
            </p>
          )}
          <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug tracking-tight text-texto transition group-hover:text-acento">
            {producto.name}
          </h3>
          {producto.beneficio && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-suave">
              {producto.beneficio}
            </p>
          )}

          {/* Precio arriba, Comparar abajo. En la misma fila, el botón (103px
              con su etiqueta visible) le dejaba al precio ~11px en móvil: la
              cuota se partía palabra por palabra y quedaba tapada por el botón. */}
          <div className="mt-auto flex flex-col items-start gap-2 pt-3">
            <PrecioTarjeta producto={producto} tasa={tasa} />
            <BotonComparar producto={producto} tasa={tasa} />
          </div>
        </div>
      </div>
    </div>
  );
}
