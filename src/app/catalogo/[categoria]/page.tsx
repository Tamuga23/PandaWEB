import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaginaCatalogo } from "@/components/PaginaCatalogo";
import { CATEGORIAS } from "@/config/site";
import { contarPorCategoria, getCatalogo } from "@/lib/catalog";
import type { ConfigFinanciamiento } from "@/lib/financiamiento";
import { rutaCategoria } from "@/lib/rutas";
import { OPEN_GRAPH_BASE, descripcionCategoria, tituloCategoria } from "@/lib/seo";

export const revalidate = 900;

// Solo existen las categorías de config/site.ts: cualquier otra dirección
// bajo /catalogo/ es un 404 (notFound en la página). Sin `dynamicParams =
// false`: con eso Next también da 404, pero deja un error en el log por cada
// dirección inventada.
export function generateStaticParams() {
  return CATEGORIAS.map((c) => ({ categoria: c.ruta }));
}

function categoriaDe(ruta: string) {
  return CATEGORIAS.find((c) => c.ruta === ruta);
}

/**
 * Cada categoría es la página de destino de búsquedas como "proyectores
 * Managua" (y de los grupos de anuncios): título con el lugar y el 0% solo
 * donde el POS lo tiene así.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ categoria: string }>;
}): Promise<Metadata> {
  const categoria = categoriaDe((await params).categoria);
  if (!categoria) return {};

  let config: ConfigFinanciamiento | null = null;
  let vacia = false;
  try {
    // La misma lectura en caché que usa la página: no suma lecturas.
    const { configFinanciamiento, productos } = await getCatalogo();
    config = configFinanciamiento;
    vacia = !contarPorCategoria(productos)[categoria.slug];
  } catch {
    // Sin configuración, la descripción no promete 0%.
  }

  const titulo = tituloCategoria(categoria);
  const descripcion = descripcionCategoria(categoria, config);
  const ruta = rutaCategoria(categoria);

  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: ruta },
    // Al compartir la categoría por WhatsApp, la vista previa dice cuál es.
    // Next reemplaza el openGraph del layout entero: la base y la imagen de
    // la tienda van explícitas (igual que en la ficha sin foto).
    openGraph: {
      ...OPEN_GRAPH_BASE,
      title: titulo,
      description: descripcion,
      url: ruta,
      images: ["/opengraph-image"],
    },
    // Una categoría sin productos se puede abrir (el footer las lista
    // todas), pero no tiene nada que mostrarle a Google. El sitemap tampoco
    // la incluye.
    ...(vacia && { robots: { index: false, follow: true } }),
  };
}

export default async function CategoriaPage({
  params,
}: {
  params: Promise<{ categoria: string }>;
}) {
  const categoria = categoriaDe((await params).categoria);
  if (!categoria) notFound();
  return <PaginaCatalogo categoria={categoria} />;
}
