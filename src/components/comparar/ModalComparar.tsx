"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EnlaceWhatsApp } from "@/components/EnlaceWhatsApp";
import { ProductImage } from "@/components/ProductImage";
import { ORDEN_SPECS, etiquetaSpec, formatearValorSpec } from "@/components/Specs";
import { IconoCerrar, IconoFlecha, IconoWhatsApp } from "@/components/iconos";
import { CATEGORIAS, CONTACTO } from "@/config/site";
import { planMasBajo } from "@/lib/financiamiento";
import { cordobas, linkWhatsApp, porcentajeDescuento } from "@/lib/format";
import { rutaProducto } from "@/lib/rutas";
import type { Producto } from "@/lib/types";
import { useComparar } from "./CompararProvider";

const NOMBRE_CATEGORIA = Object.fromEntries(CATEGORIAS.map((c) => [c.slug, c.nombre]));

/**
 * Comparación con filas alineadas.
 *
 * El boceto mostraba dos tarjetas independientes una al lado de la otra, así
 * que las características no quedaban a la misma altura y había que buscarlas
 * con la vista. Acá cada fila es una especificación: brillo contra brillo.
 * Eso es lo que hace útil comparar dos proyectores.
 */
export function ModalComparar() {
  const { seleccion, tasa, abierto, cerrar, quitar } = useComparar();
  const dialogRef = useRef<HTMLDivElement>(null);

  // Cerrar con Escape, bloquear el scroll del fondo, y manejar el foco: al
  // abrir entra al diálogo, al cerrar vuelve a quien lo activó. Sin esto, un
  // usuario de teclado o lector de pantalla no tiene ninguna señal de que se
  // abrió un diálogo hasta tabular varias veces, y al cerrarlo el foco queda
  // donde sea que haya estado en vez de volver al control que lo abrió.
  useEffect(() => {
    if (!abierto) return;
    const disparador = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();

    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cerrar();
        return;
      }
      // Trap de foco: Tab en el último elemento vuelve al primero, y
      // Shift+Tab en el primero va al último. Sin esto, aria-modal="true"
      // le miente a la tecnología asistiva — Tab se escapa hacia contenido
      // detrás del fondo que el diálogo dice estar bloqueando.
      if (e.key !== "Tab") return;
      const dialogo = dialogRef.current;
      if (!dialogo) return;
      const enfocables = dialogo.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (enfocables.length === 0) return;
      const primero = enfocables[0];
      const ultimo = enfocables[enfocables.length - 1];
      // El foco cae en el propio diálogo al abrir (para que el lector de
      // pantalla anuncie "Comparación de productos" antes que el primer
      // botón), y ese contenedor queda fuera de `enfocables` a propósito
      // (tabIndex={-1}). Si la primera tecla que se presiona es Shift+Tab,
      // hay que tratarlo igual que si ya estuviera en `primero` — si no, se
      // escapa hacia lo que sea que esté antes del diálogo en el DOM.
      if (e.shiftKey) {
        if (document.activeElement === primero || document.activeElement === dialogo) {
          e.preventDefault();
          ultimo.focus();
        }
      } else if (document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener("keydown", alPresionar);
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", alPresionar);
      document.body.style.overflow = overflowPrevio;
      // El botón "Comparar" que abrió el modal vive en BarraComparar, que se
      // desmonta mientras el modal está abierto: al cerrar, `disparador` ya
      // no existe y el foco caía en <body>. Esta limpieza corre después del
      // commit en que la barra vuelve a montarse, así que se enfoca su botón
      // nuevo (o Limpiar, si quedó un solo producto y Comparar está
      // deshabilitado).
      const destino =
        disparador?.isConnected && disparador !== document.body
          ? disparador
          : Array.from(
              document.querySelectorAll<HTMLElement>(".barra-comparar button:not(:disabled)"),
            ).pop();
      destino?.focus();
    };
  }, [abierto, cerrar]);

  // Pista "Deslizá →": con 3 productos en un celular, la 3.ª columna asoma
  // apenas unos píxeles y nada indica que hay otro producto a la derecha.
  // Se muestra solo si la tabla de verdad se desborda y todavía no se
  // deslizó; con 2 productos a 360px entran completos y no aparece. Se mide
  // en callbacks (ResizeObserver y scroll), no en el cuerpo del efecto.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [pista, setPista] = useState(false);
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!abierto || !scroller) return;
    const medir = () =>
      setPista(scroller.scrollWidth - scroller.clientWidth > 8 && scroller.scrollLeft < 8);
    const observador = new ResizeObserver(medir);
    observador.observe(scroller);
    // La tabla también: cambia de ancho al quitar un producto, aunque la caja
    // del scroller no cambie.
    if (scroller.firstElementChild) observador.observe(scroller.firstElementChild);
    scroller.addEventListener("scroll", medir, { passive: true });
    return () => {
      observador.disconnect();
      scroller.removeEventListener("scroll", medir);
    };
  }, [abierto, seleccion.length]);

  if (!abierto || seleccion.length < 2) return null;

  // Unión de todas las specs presentes, en el orden de presentación habitual.
  // Se descartan las claves que no producen texto en NINGÚN producto (`extra`,
  // que es un mapa, o valores vacíos): una fila en blanco no aporta al comparar.
  const clavesSpec = Array.from(
    new Set(seleccion.flatMap((p) => Object.keys(p.specs ?? {}))),
  )
    .filter((clave) =>
      seleccion.some((p) => formatearValorSpec(clave, p.specs?.[clave]) !== ""),
    )
    .sort((a, b) => {
      const ia = ORDEN_SPECS.indexOf(a);
      const ib = ORDEN_SPECS.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

  // Una fila donde todos valen lo mismo no aporta nada al comparar; se marca
  // para atenuarla y que resalten las diferencias.
  const filaIgual = (obtener: (p: Producto) => string) => {
    const valores = seleccion.map(obtener);
    return valores.every((v) => v === valores[0]);
  };

  // `modal-comparar` no tiene estilos propios: globals.css lo usa para
  // mantener la reserva de las barras fijas mientras el modal está abierto.
  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="modal-comparar fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm outline-none sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Comparación de productos"
      onClick={cerrar}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-borde2 bg-superficie shadow-modal sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* div, no <header>/<footer>: fuera de main/article, Chrome los
            expone como landmarks banner/contentinfo dentro del diálogo. */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-borde px-5 py-4">
          <h2 className="text-lg font-bold">Comparación</h2>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar comparación"
            className="grid h-11 w-11 place-items-center rounded-full text-suave transition hover:bg-superficie2 hover:text-texto"
          >
            <IconoCerrar className="h-5 w-5" />
          </button>
        </div>

        <div ref={scrollerRef} className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {/* Columna de etiquetas: fija al hacer scroll horizontal. */}
                <th className="sticky left-0 top-0 z-20 w-28 bg-superficie sm:w-40">
                  <span className="sr-only">Característica</span>
                  {/* aria-hidden: es una pista visual; el lector de pantalla
                      recorre la tabla celda por celda. Siempre montada y con
                      opacidad, para que aparezca y se vaya sin saltos. */}
                  <span
                    aria-hidden="true"
                    className={`flex items-center justify-center gap-1 text-xs font-medium text-tenue transition-opacity duration-300 ${
                      pista ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    Deslizá
                    <IconoFlecha className="h-3.5 w-3.5" />
                  </span>
                </th>
                {seleccion.map((p) => {
                  const desc = porcentajeDescuento(p.precio.lista, p.precio.actual);
                  return (
                    <th
                      key={p.id}
                      // En móvil (360px), con min-w de 9rem dos productos ya
                      // no entraban: la 2.ª columna se cortaba a media palabra
                      // sin señal de scroll. Con 7rem entran dos completos; con
                      // tres el scroll sigue. Las fotos más chicas en móvil
                      // le devuelven alto a las filas (el encabezado fijo
                      // ocupaba ~45% del área visible).
                      className="sticky top-0 z-10 min-w-[7rem] border-l border-borde bg-superficie p-3 align-top sm:min-w-[11rem]"
                    >
                      {/* La bandeja de ProductImage llena la caja; el borde le
                          da contorno en claro, donde la bandeja casi blanca se
                          perdía contra el panel blanco del modal. */}
                      <div className="relative mx-auto aspect-square w-full max-w-[5rem] overflow-hidden rounded-xl border border-borde sm:max-w-[8rem]">
                        {/* alt vacío: el nombre ya está en el link de abajo. */}
                        <ProductImage
                          src={p.media.heroImage}
                          alt=""
                          sizes="140px"
                          categoria={p.categorySlug}
                        />
                        {desc != null && (
                          <span className="absolute left-1 top-1 rounded-lg bg-marca px-1.5 py-0.5 text-micro font-black text-white">
                            −{desc}%
                          </span>
                        )}
                      </div>
                      <Link
                        href={rutaProducto(p)}
                        title={p.name}
                        // Sin `block`: anulaba el display del line-clamp y un
                        // nombre largo ocupaba 4 renglones.
                        className="mt-2 line-clamp-2 text-xs font-semibold leading-snug text-texto transition hover:text-acento"
                      >
                        {p.name}
                      </Link>
                      {/* Mismo patrón que el × de BarraComparar (::after
                          invisible con after:-inset-3), pero acá el glifo es
                          texto sin caja fija: el py-1.5 es necesario para que
                          la caja de contenido llegue a ~26px ANTES del
                          ::after — sin padding, el -inset-3 solo agrega 24px
                          a los ~14px de una línea de texto, y el área de
                          toque real se queda corta de los 44px que dice
                          replicar. `relative` es necesario porque el <th> es
                          `sticky` (cuenta como posicionado) — sin eso, el
                          ::after se posicionaría contra toda la columna, no
                          contra el botón. */}
                      <button
                        type="button"
                        onClick={() => quitar(p.id)}
                        aria-label={`Quitar ${p.name} de la comparación`}
                        className="relative mt-1 py-1.5 text-label font-medium text-tenue transition after:absolute after:-inset-3 after:content-[''] hover:text-texto"
                      >
                        Quitar
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              <Fila
                etiqueta="Precio"
                productos={seleccion}
                render={(p) => (
                  <span className="text-base font-bold text-precio">
                    {cordobas(p.precio.actual, tasa)}
                  </span>
                )}
              />
              <Fila
                etiqueta="Cuota desde"
                productos={seleccion}
                atenuar={filaIgual((p) => String(planMasBajo(p.planes)?.cuotaNio))}
                render={(p) => {
                  // Ya vienen calculadas en el producto: el comparador no puede
                  // mostrar una cuota distinta a la de la ficha.
                  const c = planMasBajo(p.planes);
                  return c ? (
                    <>
                      C${c.cuotaNio.toLocaleString("es-NI")}
                      <span className="text-tenue"> / {c.meses} meses</span>
                      {/* En oferta, aunque el plan sea al 0%, va lo que cuesta
                          de más que el contado: las cuotas salen del precio
                          regular y el descuento es solo de contado. */}
                      {c.sinInteres && p.precio.lista == null ? (
                        <span className="text-precio"> · 0%</span>
                      ) : (
                        <span className="text-tenue">
                          {" "}
                          · +C${c.sobrePrecioNio.toLocaleString("es-NI")}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-tenue">Sin cuotas</span>
                  );
                }}
              />
              <Fila
                etiqueta="Disponibilidad"
                productos={seleccion}
                atenuar={filaIgual((p) => String(p.disponible))}
                render={(p) => (
                  <span className={p.disponible ? "text-precio" : "text-agotado"}>
                    {p.disponible ? "Disponible" : "Agotado"}
                  </span>
                )}
              />
              <Fila
                etiqueta="Categoría"
                productos={seleccion}
                atenuar={filaIgual((p) => p.categorySlug ?? "")}
                render={(p) =>
                  p.categorySlug
                    ? (NOMBRE_CATEGORIA[p.categorySlug] ?? p.categorySlug)
                    : "—"
                }
              />

              {clavesSpec.map((clave) => (
                <Fila
                  key={clave}
                  etiqueta={etiquetaSpec(clave)}
                  productos={seleccion}
                  atenuar={filaIgual((p) =>
                    p.specs?.[clave] !== undefined
                      ? formatearValorSpec(clave, p.specs[clave])
                      : "",
                  )}
                  render={(p) =>
                    p.specs?.[clave] !== undefined ? (
                      formatearValorSpec(clave, p.specs[clave])
                    ) : (
                      <span className="text-tenue">—</span>
                    )
                  }
                />
              ))}
            </tbody>
          </table>
        </div>

        <div className="shrink-0 border-t border-borde p-4">
          <EnlaceWhatsApp
            href={linkWhatsApp(CONTACTO.whatsapp)}
            className="btn-primary flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm"
          >
            <IconoWhatsApp className="h-5 w-5" />
            ¿Cuál me conviene? Preguntale a un asesor
          </EnlaceWhatsApp>
        </div>
      </div>
    </div>
  );
}

function Fila({
  etiqueta,
  productos,
  render,
  atenuar = false,
}: {
  etiqueta: string;
  productos: Producto[];
  render: (p: Producto) => React.ReactNode;
  atenuar?: boolean;
}) {
  return (
    <tr className="border-t border-borde">
      {/* La etiqueta no se atenúa: con valores de color propio (Disponible en
          verde) la fila se veía apagada sin motivo. Lo igual se distingue en
          las celdas. */}
      <th
        scope="row"
        className="sticky left-0 z-10 bg-superficie p-3 text-left align-top text-xs font-medium text-suave"
      >
        {etiqueta}
      </th>
      {productos.map((p) => (
        <td
          key={p.id}
          className={`border-l border-borde p-3 align-top ${
            atenuar ? "text-suave" : "text-texto"
          }`}
        >
          {render(p)}
        </td>
      ))}
    </tr>
  );
}
