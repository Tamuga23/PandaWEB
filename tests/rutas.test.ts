// Pruebas de las direcciones públicas: fichas con el nombre del producto,
// páginas de categoría y las direcciones viejas que tienen que seguir
// funcionando (están en Google, en chats de WhatsApp y en los anuncios).
//
// Correr con:  npm test

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import nextConfig from "../next.config";
import { CATEGORIAS } from "../src/config/site";
import { leerFixture } from "../src/lib/fixture";
import {
  categoriaDeRuta,
  idCorto,
  productoDeRuta,
  rutaCategoria,
  rutaDeCategoria,
  rutaProducto,
  slugProducto,
  textoParaRuta,
} from "../src/lib/rutas";

// ---------------------------------------------------------------------------
describe("texto para una dirección", () => {
  it("minúsculas, sin tildes ni símbolos, con guiones", () => {
    assert.equal(
      textoParaRuta("MagCubic Proyector Portátil HY320PRO  400 ANSI"),
      "magcubic-proyector-portatil-hy320pro-400-ansi",
    );
    assert.equal(textoParaRuta("Xiaomi Mi TV Box S, 3a Generación"), "xiaomi-mi-tv-box-s-3a-generacion");
    assert.equal(textoParaRuta("  HY300 Pro + "), "hy300-pro");
    assert.equal(textoParaRuta("¿?"), "");
  });

  it("un nombre larguísimo se corta en un guion, sin dejar una palabra a medias", () => {
    const largo = textoParaRuta(
      "TP-Link - Cámara de seguridad inalámbrica para exteriores, 1080P, visión nocturna a color",
    );
    assert.ok(largo.length <= 60, largo);
    assert.equal(largo, "tp-link-camara-de-seguridad-inalambrica-para-exteriores");
  });
});

// ---------------------------------------------------------------------------
describe("dirección de una ficha", () => {
  it("lleva el nombre y cierra con el principio del id", () => {
    const p = { id: "9b7b26de-ac11-4c4a-bdba-83b3e1ce5e66", name: "MagCubic Proyector Portatil HY450MAX 1100 ANSI" };
    assert.equal(idCorto(p.id), "9b7b26de");
    assert.equal(rutaProducto(p), "/producto/magcubic-proyector-portatil-hy450max-1100-ansi-9b7b26de");
  });

  it("los ids viejos del POS (números cortos) van enteros", () => {
    assert.equal(slugProducto({ id: "1210", name: "70mai Dash Cam A810 LITE" }), "70mai-dash-cam-a810-lite-1210");
  });

  it("sin nada legible en el nombre queda solo el id", () => {
    assert.equal(slugProducto({ id: "1501", name: "¡¡!!" }), "1501");
  });

  it("todo el catálogo de prueba: una dirección distinta por producto, que lleva a ese producto", async () => {
    const { productos } = await leerFixture();
    const slugs = productos.map(slugProducto);
    assert.equal(new Set(slugs).size, productos.length);
    // El id corto solo ya alcanza para distinguirlos.
    assert.equal(new Set(productos.map((p) => idCorto(p.id))).size, productos.length);
    for (const p of productos) {
      assert.equal(productoDeRuta(productos, slugProducto(p))?.id, p.id, p.name);
      assert.match(slugProducto(p), /^[a-z0-9]+(-[a-z0-9]+)*$/, p.name);
    }
  });
});

// ---------------------------------------------------------------------------
describe("producto de una dirección", () => {
  const productos = [
    { id: "9b7b26de-ac11-4c4a-bdba-83b3e1ce5e66", name: "MagCubic Proyector Portatil HY450MAX 1100 ANSI" },
    { id: "5d05a73d-5a39-4f94-ab1e-1cdbc4b63f74", name: "Amazfit Active Max" },
    { id: "1210", name: "70mai Dash Cam A810 LITE" },
  ];

  it("la dirección actual", () => {
    assert.equal(productoDeRuta(productos, "amazfit-active-max-5d05a73d")?.name, "Amazfit Active Max");
    assert.equal(productoDeRuta(productos, "70mai-dash-cam-a810-lite-1210")?.id, "1210");
  });

  it("el id completo de las direcciones de antes", () => {
    assert.equal(
      productoDeRuta(productos, "9b7b26de-ac11-4c4a-bdba-83b3e1ce5e66")?.name,
      "MagCubic Proyector Portatil HY450MAX 1100 ANSI",
    );
    assert.equal(productoDeRuta(productos, "1210")?.id, "1210");
  });

  it("un nombre viejo (renombrado en el POS) o en mayúsculas, con el mismo id corto", () => {
    assert.equal(productoDeRuta(productos, "amazfit-active-max-negro-5d05a73d")?.name, "Amazfit Active Max");
    assert.equal(productoDeRuta(productos, "Amazfit-Active-Max-5D05A73D")?.name, "Amazfit Active Max");
  });

  it("lo que no es de ningún producto no trae nada (y la ficha da 404)", () => {
    assert.equal(productoDeRuta(productos, "amazfit-active-max"), undefined);
    assert.equal(productoDeRuta(productos, "algo-00000000"), undefined);
    assert.equal(productoDeRuta(productos, ""), undefined);
  });

  it("dos ids que empiezan igual: decide la dirección completa", () => {
    const gemelos = [
      { id: "abcdef12-0000-4000-8000-000000000001", name: "Uno" },
      { id: "abcdef12-0000-4000-8000-000000000002", name: "Dos" },
    ];
    assert.equal(productoDeRuta(gemelos, "dos-abcdef12")?.name, "Dos");
    assert.equal(productoDeRuta(gemelos, "tres-abcdef12"), undefined);
  });
});

// ---------------------------------------------------------------------------
describe("páginas de categoría", () => {
  it("cada categoría tiene su dirección, única y limpia", () => {
    const rutas = CATEGORIAS.map((c) => c.ruta);
    assert.equal(new Set(rutas).size, rutas.length);
    for (const ruta of rutas) assert.match(ruta, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.equal(rutaCategoria(CATEGORIAS[0]), "/catalogo/proyectores");
  });

  it("del slug del POS a la página, y al revés", () => {
    assert.equal(rutaDeCategoria("camara"), "/catalogo/camaras-de-seguridad");
    // Sin categoría, o con una que la web no conoce: el catálogo completo.
    assert.equal(rutaDeCategoria(undefined), "/catalogo");
    assert.equal(rutaDeCategoria("drones"), "/catalogo");
    assert.equal(categoriaDeRuta("/catalogo/smartwatches")?.slug, "smartwatch");
    assert.equal(categoriaDeRuta("/catalogo"), undefined);
    assert.equal(categoriaDeRuta("/catalogo/drones"), undefined);
    assert.equal(categoriaDeRuta("/producto/smartwatches"), undefined);
  });

  it("las direcciones viejas (?cat=) redirigen para siempre a la página nueva", async () => {
    const reglas = await nextConfig.redirects!();
    assert.equal(reglas.length, CATEGORIAS.length);
    for (const c of CATEGORIAS) {
      const regla = reglas.find((r) => r.has?.some((h) => h.type === "query" && h.value === c.slug));
      assert.ok(regla, c.slug);
      assert.equal(regla.source, "/catalogo");
      assert.equal(regla.destination, rutaCategoria(c));
      assert.equal("permanent" in regla && regla.permanent, true);
    }
  });
});
