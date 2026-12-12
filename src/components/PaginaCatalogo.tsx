import type { CategoriaDef } from "@/config/site";
import { getCatalogo } from "@/lib/catalog";
import { encabezadosCatalogo, migasCategoriaJsonLd } from "@/lib/seo";
import { CatalogoCliente } from "./CatalogoCliente";
import { ErrorDatos } from "./ErrorDatos";
import { JsonLd } from "./JsonLd";

/**
 * La página del catálogo: la completa (/catalogo) o la de una categoría
 * (/catalogo/<ruta>). Es la misma grilla; cambian el encabezado, el filtro
 * de entrada y, en una categoría, las migas para Google.
 */
export async function PaginaCatalogo({ categoria }: { categoria?: CategoriaDef }) {
  let datos;
  try {
    datos = await getCatalogo();
  } catch (e) {
    return <ErrorDatos error={e} />;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <CatalogoCliente
        productos={datos.productos}
        tasa={datos.tasa}
        categoriaInicial={categoria?.slug}
        encabezados={encabezadosCatalogo(datos.productos, datos.tasa)}
      />
      {categoria && <JsonLd datos={migasCategoriaJsonLd(categoria)} />}
    </div>
  );
}
