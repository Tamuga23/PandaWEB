"use client";

import { usePathname } from "next/navigation";
import {
  addTransitionType,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  ViewTransition,
} from "react";
import { flushSync } from "react-dom";
import { CATEGORIAS, CONTACTO, NOTA_PRECIO } from "@/config/site";
import { linkWhatsApp } from "@/lib/format";
import { categoriaDeRuta, rutaDeCategoria } from "@/lib/rutas";
import type { EncabezadosCatalogo } from "@/lib/seo";
import { SOLO_CATALOGO, TIPO_CATALOGO } from "@/lib/transiciones";
import type { Producto } from "@/lib/types";
import { EnlaceWhatsApp } from "./EnlaceWhatsApp";
import { IconoBuscar, IconoWhatsApp } from "./iconos";
import { ProductCard } from "./ProductCard";

type Orden = "relevancia" | "precio-asc" | "precio-desc" | "nombre";

const NOMBRE_CATEGORIA: Record<string, string> = Object.fromEntries(
  CATEGORIAS.map((c) => [c.slug, c.nombre]),
);

/**
 * La categoría que dice la dirección: `null` en /catalogo, el slug en
 * /catalogo/<ruta>, `undefined` si la dirección no es del catálogo.
 */
function categoriaDeDireccion(pathname: string): string | null | undefined {
  if (pathname === "/catalogo") return null;
  return categoriaDeRuta(pathname)?.slug;
}

/**
 * Pone en la barra la dirección de una vista del catálogo, sin navegar.
 * Conserva lo que venga después del "?" (el gclid de un anuncio), menos el
 * `cat` de las direcciones viejas, que ya redirigen a la ruta nueva.
 *
 * replaceState y no el router: el router volvía a pedir la página al
 * servidor en cada filtro, y con otra ruta la montaba de nuevo (adiós
 * animación y búsqueda). Next lo integra a su historial igual (usePathname
 * ve la dirección nueva, y "atrás" vuelve a ella).
 */
function reflejarEnDireccion(slug: string | null) {
  const params = new URLSearchParams(window.location.search);
  params.delete("cat");
  const query = params.toString();
  const destino = `${rutaDeCategoria(slug)}${query ? `?${query}` : ""}${window.location.hash}`;
  const { pathname, search, hash } = window.location;
  if (destino !== `${pathname}${search}${hash}`) window.history.replaceState(null, "", destino);
}

/** Minúsculas y sin tildes: en el celular casi nadie escribe "cámara". */
function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Encabezado, filtros y grid del catálogo.
 *
 * Los productos llegan ya renderizados desde el servidor; este componente solo
 * filtra en memoria. El catálogo es chico, así que filtrar acá es instantáneo y
 * evita crear índices compuestos en Firestore (firestore.indexes.json está
 * vacío en el POS).
 *
 * Lo usan /catalogo y cada /catalogo/<ruta>: cambiar de categoría acá no
 * navega (la grilla se reacomoda animada y no se pierde lo buscado), pero la
 * dirección, el título de la pestaña y el encabezado pasan a ser los de la
 * página de esa categoría.
 */
export function CatalogoCliente({
  productos,
  tasa,
  categoriaInicial,
  encabezados,
}: {
  productos: Producto[];
  tasa: number;
  categoriaInicial?: string;
  encabezados: EncabezadosCatalogo;
}) {
  const pathname = usePathname();
  const [busqueda, setBusqueda] = useState("");
  // Manda la dirección. Al volver con "atrás" a una vista que se filtró acá,
  // Next restaura la página que se cargó (por ejemplo /catalogo) con la
  // dirección que quedó en la barra (/catalogo/smartwatches): la categoría sale
  // de esa dirección, no de la página.
  const [categoria, setCategoria] = useState<string | null>(() => {
    const desdeDireccion = categoriaDeDireccion(pathname);
    return desdeDireccion !== undefined ? desdeDireccion : (categoriaInicial ?? null);
  });
  const [orden, setOrden] = useState<Orden>("relevancia");
  const refBusqueda = useRef<HTMLInputElement>(null);
  const refConteo = useRef<HTMLParagraphElement>(null);

  const encabezado = (categoria && encabezados.categorias[categoria]) || encabezados.todo;

  // El estado es la fuente de verdad del render; la dirección es un espejo,
  // para que la vista filtrada se pueda compartir y guardar en favoritos.
  // Se escribe en el mismo clic que cambia el estado (elegirCategoria,
  // verTodo), no en un efecto: así el estado y la dirección cambian juntos,
  // y dos filtros seguidos no dejan una dirección atrasada que pise al
  // segundo. Al entrar, solo se limpia el `cat` de una dirección vieja.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("cat")) {
      reflejarEnDireccion(categoriaDeDireccion(window.location.pathname) ?? null);
    }
  }, []);

  // El título de la pestaña, como el de la página de esa categoría.
  useEffect(() => {
    document.title = encabezado.titulo;
  }, [encabezado.titulo]);

  // Y al revés: si la dirección cambia por un enlace sin que la página se
  // vuelva a montar (el "Catálogo" del menú estando en /catalogo/smartwatches),
  // la vista la sigue. Se ajusta durante el render y no en un efecto, como
  // recomienda React para estado que depende de un valor anterior.
  const [direccionVista, setDireccionVista] = useState(pathname);
  if (pathname !== direccionVista) {
    setDireccionVista(pathname);
    const desdeDireccion = categoriaDeDireccion(pathname);
    if (desdeDireccion !== undefined && desdeDireccion !== categoria) {
      setCategoria(desdeDireccion);
    }
  }

  // Solo se ofrecen las categorías que tienen productos: una pestaña vacía es
  // una promesa incumplida.
  const categoriasDisponibles = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const p of productos) {
      if (p.categorySlug) conteo.set(p.categorySlug, (conteo.get(p.categorySlug) ?? 0) + 1);
    }
    return CATEGORIAS.filter((c) => conteo.has(c.slug)).map((c) => ({
      ...c,
      total: conteo.get(c.slug)!,
    }));
  }, [productos]);

  // Los agotados se muestran aparte, al final: nunca mezclados con lo disponible.
  const { disponibles, agotados } = useMemo(() => {
    const q = normalizar(busqueda.trim());
    let out = productos;

    if (categoria) out = out.filter((p) => p.categorySlug === categoria);

    if (q) {
      out = out.filter((p) => {
        // El nombre de la categoría también cuenta: "proyectores" (el texto
        // de la píldora) o "smartwatch" tienen que traer toda la categoría.
        const heno = normalizar(
          [
            p.name,
            p.sku,
            p.beneficio,
            p.description,
            p.categorySlug && NOMBRE_CATEGORIA[p.categorySlug],
          ]
            .filter(Boolean)
            .join(" "),
        );
        // Todas las palabras deben aparecer: "proyector 4k" no trae todo lo 4k.
        return q.split(/\s+/).every((palabra) => heno.includes(palabra));
      });
    }

    const comparador = (a: Producto, b: Producto) => {
      switch (orden) {
        case "precio-asc":
          return (a.precio.actual ?? Infinity) - (b.precio.actual ?? Infinity);
        case "precio-desc":
          return (b.precio.actual ?? 0) - (a.precio.actual ?? 0);
        case "nombre":
          return a.name.localeCompare(b.name, "es");
        default:
          return 0; // ya viene ordenado del servidor
      }
    };

    const disponibles = out.filter((p) => p.disponible);
    const agotados = out.filter((p) => !p.disponible);
    if (orden !== "relevancia") {
      disponibles.sort(comparador);
      agotados.sort(comparador);
    }
    return { disponibles, agotados };
  }, [productos, busqueda, categoria, orden]);

  const total = disponibles.length + agotados.length;

  // Filtrar por categoría y ordenar van dentro de una transición: así React
  // las anima con <ViewTransition> (cada tarjeta se desliza a su nuevo lugar,
  // las que salen se desvanecen). La búsqueda no: se escribe letra por letra
  // y el input tiene que responder al instante, sin animar en cada tecla.
  const animado = (cambio: () => void) =>
    startTransition(() => {
      addTransitionType(TIPO_CATALOGO);
      cambio();
    });
  const elegirCategoria = (slug: string | null) => {
    animado(() => setCategoria(slug));
    reflejarEnDireccion(slug);
  };
  const elegirOrden = (o: Orden) => animado(() => setOrden(o));

  // El botón del estado vacío desaparece apenas hay resultados y el foco
  // caería a <body>: un lector de pantalla puede perder el lugar. flushSync
  // aplica el cambio antes de mover el foco, para que lo que se lea ya sea
  // lo nuevo y no "Ningún producto coincide" ni la búsqueda vieja.
  const verTodo = () => {
    flushSync(() => setCategoria(null));
    reflejarEnDireccion(null);
    // Si lo buscado no está en ningún lado, el mismo botón sigue ahí (ahora
    // dice "Borrar búsqueda") con el foco puesto: no hay que moverlo.
    if (document.activeElement === document.body) refConteo.current?.focus();
  };
  // Al borrar, el foco va al buscador: queda listo para escribir otra cosa.
  const borrarBusqueda = () => {
    flushSync(() => setBusqueda(""));
    refBusqueda.current?.focus();
  };

  return (
    <>
      <header className="mb-8">
        <h1 className="text-titular">{encabezado.titular}</h1>
        <p className="mt-2 max-w-2xl text-suave">
          {encabezado.intro} {NOTA_PRECIO}
        </p>
      </header>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <IconoBuscar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-tenue" />
            <input
              ref={refBusqueda}
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o código…"
              aria-label="Buscar productos"
              className="w-full rounded-xl border border-borde bg-superficie py-3 pl-10 pr-4 text-sm text-texto placeholder:text-tenue focus:border-acento"
            />
          </div>

          <select
            value={orden}
            onChange={(e) => elegirOrden(e.target.value as Orden)}
            aria-label="Ordenar productos"
            className="rounded-xl border border-borde bg-superficie px-4 py-3 text-sm text-texto focus:border-acento"
          >
            <option value="relevancia">Disponibles primero</option>
            <option value="precio-asc">Menor precio</option>
            <option value="precio-desc">Mayor precio</option>
            <option value="nombre">Nombre A–Z</option>
          </select>
        </div>

        {/* -mx-1 -mt-1 p-1: el overflow-x-auto recorta también en vertical,
            y sin ese aire el anillo de foco de las píldoras se cortaba arriba. */}
        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="-mx-1 -mt-1 flex gap-2 overflow-x-auto p-1 scrollbar-none"
        >
          <Pill activo={categoria === null} onClick={() => elegirCategoria(null)}>
            Todo ({productos.length})
          </Pill>
          {categoriasDisponibles.map((c) => (
            <Pill
              key={c.slug}
              activo={categoria === c.slug}
              onClick={() => elegirCategoria(categoria === c.slug ? null : c.slug)}
            >
              {c.nombre} ({c.total})
            </Pill>
          ))}
        </div>
      </div>

      {/* role="status": quien usa lector de pantalla se entera de cuántos
          resultados quedan al buscar o filtrar. tabIndex={-1}: es adonde
          vuelve el foco después de "Buscar en todo el catálogo" o "Ver todo
          el catálogo" (ver verTodo); w-fit para que el anillo de foco abrace
          el texto y no todo el ancho. scroll-mt-36: en el celular el conteo
          puede quedar detrás del header sticky (118px de alto) y focus() no
          lo mueve porque cree que ya se ve; con el margen lo baja hasta
          dejarlo debajo del header, con el anillo a la vista. */}
      <p
        ref={refConteo}
        tabIndex={-1}
        className="mt-6 w-fit scroll-mt-36 text-sm text-tenue"
        role="status"
      >
        {total === 0
          ? "Ningún producto coincide"
          : `${total} ${total === 1 ? "producto" : "productos"}`}
      </p>

      {total === 0 ? (
        <SinResultados
          busqueda={busqueda.trim()}
          categoria={categoria ? (NOMBRE_CATEGORIA[categoria] ?? categoria) : null}
          onVerTodo={verTodo}
          onBorrarBusqueda={borrarBusqueda}
        />
      ) : (
        <>
          {disponibles.length > 0 && (
            <>
              {/* Sin este h2 el catálogo saltaba de h1 a los h3 de las
                  tarjetas; "Agotados" ya tiene el suyo visible. */}
              <h2 className="sr-only">Disponibles</h2>
              <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
                {/* La primera fila se ve al cargar, pero solo la primera
                    foto se precarga: cuatro precargas competían entre sí y
                    con la que de verdad mide el LCP. */}
                {disponibles.map((p, i) => (
                  <ViewTransition key={p.id} default={SOLO_CATALOGO}>
                    <ProductCard
                      producto={p}
                      tasa={tasa}
                      carga={i === 0 ? "lcp" : i < 4 ? "inmediata" : undefined}
                    />
                  </ViewTransition>
                ))}
              </div>
            </>
          )}

          {agotados.length > 0 && (
            <div className="mt-10">
              <h2 className="mb-4 text-sm font-semibold text-tenue">
                Agotados ({agotados.length})
              </h2>
              {/* Sin opacity en la grilla: atenuaba también el texto, y el
                  precio del agotado (ya en text-tenue) quedaba en ~2.4:1 de
                  contraste. La tarjeta atenúa solo la foto (ProductCard). */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
                {agotados.map((p) => (
                  <ViewTransition key={p.id} default={SOLO_CATALOGO}>
                    <ProductCard producto={p} tasa={tasa} />
                  </ViewTransition>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

function Pill({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  // -inset-1 (no -inset-3 como el resto): las píldoras están a solo 8px
  // una de otra (gap-2 en el contenedor) — el área ya mide ~40px, así que
  // 4px de cada lado alcanza para pasar los 44px sin que el área táctil
  // de una píldora se meta en la de al lado.
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`relative flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5 text-sm transition after:absolute after:-inset-1 after:content-[''] ${
        activo
          ? "bg-marca font-bold text-white shadow-md"
          : "border border-borde bg-superficie font-medium text-suave hover:border-borde2 hover:text-texto"
      }`}
    >
      {activo && (
        <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}

function SinResultados({
  busqueda,
  categoria,
  onVerTodo,
  onBorrarBusqueda,
}: {
  busqueda: string;
  categoria: string | null;
  onVerTodo: () => void;
  onBorrarBusqueda: () => void;
}) {
  // Con una categoría activa, lo buscado puede estar en otra (llegar desde
  // "Proyectores" de la home y buscar "amazfit"): la salida útil es soltar el
  // filtro, no solo mandar a WhatsApp diciendo que quizá no está publicado.
  const [mensaje, accion, alHacerClic]: [string, string, () => void] =
    busqueda && categoria
      ? [`No encontramos “${busqueda}” en ${categoria}.`, "Buscar en todo el catálogo", onVerTodo]
      : busqueda
        ? [`No encontramos nada para “${busqueda}”.`, "Borrar búsqueda", onBorrarBusqueda]
        : ["No hay productos en esta categoría todavía.", "Ver todo el catálogo", onVerTodo];

  return (
    <div className="mt-4 rounded-2xl border border-dashed border-borde2 px-6 py-14 text-center">
      <p className="text-texto">{mensaje}</p>
      <p className="mt-1 text-sm text-suave">
        Puede que lo tengamos sin publicar. Preguntanos y te confirmamos.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <EnlaceWhatsApp
          href={linkWhatsApp(CONTACTO.whatsapp)}
          className="btn-primary inline-flex items-center gap-2 px-5 py-3 text-sm"
        >
          <IconoWhatsApp className="h-4 w-4" />
          Consultar por WhatsApp
        </EnlaceWhatsApp>
        <button
          type="button"
          onClick={alHacerClic}
          className="inline-flex items-center rounded-full border border-borde2 px-5 py-3 text-sm font-semibold text-texto transition hover:border-acento hover:text-acento"
        >
          {accion}
        </button>
      </div>
    </div>
  );
}
