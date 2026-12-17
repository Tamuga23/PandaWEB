import type { Metadata } from "next";
import { PaginaCatalogo } from "@/components/PaginaCatalogo";
import { TITULO_CATALOGO } from "@/lib/seo";

// Ya no lee `?cat=` (las categorías tienen su página en /catalogo/<ruta> y
// las direcciones viejas redirigen ahí, ver next.config.ts): es estática y se
// regenera con el mismo ritmo que el resto.
export const revalidate = 900;

export const metadata: Metadata = {
  title: TITULO_CATALOGO,
  description:
    "Proyectores Magcubic, dashcams 70mai, smartwatches Amazfit y Xiaomi, parlantes y smart home en Managua, Nicaragua. Cuotas con Banpro y envíos a todo el país.",
  alternates: { canonical: "/catalogo" },
};

export default function CatalogoPage() {
  return <PaginaCatalogo />;
}
