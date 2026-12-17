// Pruebas de la lógica que traduce Firestore → pantalla.
//
// Correr con:  npm test
//
// Las formas de documento usadas acá son las reales de `catalogo_publico` y las
// variantes heredadas que todavía existen en la base. No son inventadas: salen
// de PublicCatalogProduct (POS) y del normalizador de PandaLink.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { decodeDocument } from "../src/lib/firestore-decode";
import { fuenteCatalogo, leerFixture } from "../src/lib/fixture";
import {
  CONFIG_FINANCIAMIENTO_DEFAULT,
  calcularPlanes,
  esCategoriaSinInteres,
  planMasBajo,
  precioBaseCuotas,
  todosSinInteres,
} from "../src/lib/financiamiento";
import { proximaSeleccion } from "../src/components/comparar/CompararProvider";
import { itemsPropuestaValor } from "../src/components/PropuestaValor";
import { dividirFilasSpecs } from "../src/components/Specs";
import {
  beneficioDesdeSpecs,
  cordobas,
  linkWhatsApp,
  porcentajeDescuento,
  youTubeId,
} from "../src/lib/format";
import { canonizarSlug, normalizarProducto } from "../src/lib/normalize";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { elegirHero } from "../src/lib/portada";
import { IconoCategoria, colorDeMarca } from "../src/components/IconoCategoria";
import { ProductImage } from "../src/components/ProductImage";
import ErrorPagina from "../src/app/error";
import type { Producto } from "../src/lib/types";

const TASA = 36.6243;

// ---------------------------------------------------------------------------
describe("decodificador REST de Firestore", () => {
  it("saca el id del campo name", () => {
    const doc = decodeDocument({
      name: "projects/p/databases/d/documents/catalogo_publico/HY310X",
      fields: { name: { stringValue: "Proyector HY310X" } },
    });
    assert.equal(doc.id, "HY310X");
    assert.equal(doc.name, "Proyector HY310X");
  });

  it("convierte enteros que llegan como string", () => {
    // Firestore manda integerValue como string. Sin convertir, 'stock > 0'
    // compararía texto y daría resultados absurdos.
    const doc = decodeDocument({ fields: { stock: { integerValue: "5" } } });
    assert.equal(doc.stock, 5);
    assert.equal(typeof doc.stock, "number");
  });

  it("decodifica mapas y arreglos anidados", () => {
    const doc = decodeDocument({
      fields: {
        precio: {
          mapValue: {
            fields: {
              lista: { doubleValue: 250 },
              actual: { doubleValue: 199.99 },
            },
          },
        },
        bullets: {
          arrayValue: {
            values: [
              { mapValue: { fields: { text: { stringValue: "Muy brillante" } } } },
            ],
          },
        },
      },
    });
    assert.deepEqual(doc.precio, { lista: 250, actual: 199.99 });
    assert.deepEqual(doc.bullets, [{ text: "Muy brillante" }]);
  });

  it("no se cae con un documento vacío", () => {
    assert.deepEqual(decodeDocument({}), { id: "" });
  });
});

// ---------------------------------------------------------------------------
describe("canonización de categorías", () => {
  it("acepta los slugs en español del POS", () => {
    assert.equal(canonizarSlug("proyector"), "proyector");
  });

  it("traduce los slugs en inglés de PandaLink", () => {
    assert.equal(canonizarSlug("projector"), "proyector");
    assert.equal(canonizarSlug("security-cam"), "camara");
    assert.equal(canonizarSlug("speaker"), "parlante");
  });

  it("cubre dashcam, que PandaLink deja sin mapear", () => {
    assert.equal(canonizarSlug("dashcam"), "dashcam");
    assert.equal(canonizarSlug("dash-cam"), "dashcam");
  });

  it("ignora mayúsculas y espacios", () => {
    assert.equal(canonizarSlug("  Proyector "), "proyector");
  });

  it("respeta una categoría desconocida en vez de descartarla", () => {
    assert.equal(canonizarSlug("tablet"), "tablet");
  });
});

// ---------------------------------------------------------------------------
describe("normalizador de productos", () => {
  const docCompleto = {
    id: "HY310X",
    sku: "PRY-HY310X",
    name: "Proyector HY310X",
    category: "proyector",
    categorySlug: "proyector",
    precio: { lista: 250, promo: 199, actual: 199, efectivo: 179, descEfectivoPct: 10 },
    disponible: true,
    beneficio: "Cine en casa sin gastar de más",
    bullets: [
      { text: "Segundo bullet", order: 2 },
      { text: "Primer bullet", order: 1 },
    ],
    specsProyector: { ansi: 320, resolucion: "1080p", autofoco: true },
    media: {
      heroImage: "https://i.imgur.com/abc.jpg",
      gallery: ["https://i.imgur.com/def.jpg", { url: "https://i.imgur.com/ghi.jpg", label: "A oscuras" }],
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    },
    updatedAt: 1750000000000,
  };

  it("NUNCA expone el precio de efectivo", () => {
    const p = normalizarProducto(docCompleto)!;
    const serializado = JSON.stringify(p);
    assert.ok(!serializado.includes("179"), "el precio de efectivo llegó al cliente");
    assert.ok(!serializado.includes("efectivo"));
    assert.ok(!serializado.includes("descEfectivoPct"));
  });

  it("NUNCA expone el costo interno", () => {
    const p = normalizarProducto({ ...docCompleto, cost: 120 })!;
    const serializado = JSON.stringify(p);
    assert.ok(!serializado.includes("cost"));
    assert.ok(!serializado.includes("120"));
  });

  it("mapea lista y actual del esquema del espejo", () => {
    const p = normalizarProducto(docCompleto)!;
    assert.equal(p.precio.lista, 250);
    assert.equal(p.precio.actual, 199);
  });

  it("mapea el esquema viejo de campos sueltos", () => {
    const p = normalizarProducto({
      id: "X1",
      name: "Cámara",
      price: 100,
      precioPromo: 80,
      category: "camara",
    })!;
    assert.equal(p.precio.lista, 100);
    assert.equal(p.precio.actual, 80);
    assert.equal(p.categorySlug, "camara");
  });

  it("no muestra precio tachado si el descuento no descuenta nada", () => {
    const p = normalizarProducto({
      id: "X2",
      name: "Parlante",
      precio: { lista: 100, actual: 100 },
    })!;
    assert.equal(p.precio.lista, undefined, "un tachado igual al precio confunde");
    assert.equal(p.precio.actual, 100);
  });

  it("usa description como nombre en documentos viejos", () => {
    const p = normalizarProducto({ id: "X3", description: "Smartwatch T500" })!;
    assert.equal(p.name, "Smartwatch T500");
    // Y no lo repite como descripción aparte.
    assert.equal(p.description, undefined);
  });

  it("ordena los bullets por el campo order del POS", () => {
    const p = normalizarProducto(docCompleto)!;
    assert.deepEqual(
      p.bullets.map((b) => b.texto),
      ["Primer bullet", "Segundo bullet"],
    );
  });

  it("unifica la galería: strings y objetos conviven", () => {
    const p = normalizarProducto(docCompleto)!;
    const urls = p.media.gallery!.map((g) => g.url);
    // La hero va primero y no se duplica.
    assert.equal(urls[0], "https://i.imgur.com/abc.jpg");
    assert.equal(urls.length, 3);
    assert.equal(p.media.gallery![2].label, "A oscuras");
  });

  it("descarta URLs de imagen inválidas", () => {
    const p = normalizarProducto({
      id: "X4",
      name: "Algo",
      media: { heroImage: "  ", gallery: ["no-es-una-url", "", null, { url: 42 }] },
    })!;
    assert.equal(p.media.heroImage, undefined);
    assert.deepEqual(p.media.gallery, []);
  });

  it("acepta imágenes en base64 si el POS las manda", () => {
    const p = normalizarProducto({
      id: "X5",
      name: "Algo",
      imageBase64: "data:image/png;base64,iVBORw0KGgo=",
    })!;
    assert.ok(p.media.heroImage?.startsWith("data:image/"));
  });

  it("junta las specs sueltas de la raíz con las del objeto", () => {
    const p = normalizarProducto({
      id: "X6",
      name: "Proyector viejo",
      lumens: 200,
      resolucion: "720p",
    })!;
    assert.equal(p.specs?.ansi, 200, "lumens debe caer en ansi");
    assert.equal(p.specs?.resolucion, "720p");
  });

  it("deja specs en undefined cuando no hay ninguna", () => {
    const p = normalizarProducto({ id: "X7", name: "Parlante simple" })!;
    assert.equal(p.specs, undefined);
  });

  describe("disponibilidad", () => {
    it("respeta el booleano calculado del espejo", () => {
      assert.equal(normalizarProducto({ id: "a", name: "n", disponible: false })!.disponible, false);
    });

    it("cae a stock cuando no hay booleano", () => {
      assert.equal(normalizarProducto({ id: "a", name: "n", stock: 0 })!.disponible, false);
      assert.equal(normalizarProducto({ id: "a", name: "n", stock: 3 })!.disponible, true);
    });

    it("saca del catálogo lo marcado como no publicar", () => {
      assert.equal(normalizarProducto({ id: "a", name: "n", publicar: false }), null);
    });
  });

  it("descarta documentos sin id o sin nombre", () => {
    assert.equal(normalizarProducto({ name: "Sin id" }), null);
    assert.equal(normalizarProducto({ id: "sin-nombre" }), null);
  });
});

// ---------------------------------------------------------------------------
describe("precios y cuotas", () => {
  it("redondea el precio a la decena de córdobas", () => {
    // 199 × 36.6243 = 7288.2 → 7290
    assert.equal(cordobas(199, TASA), "C$7,290");
  });

  it("dice Consultar cuando no hay precio", () => {
    assert.equal(cordobas(undefined, TASA), "Consultar");
  });

  // El 0% dejó de ser parejo: los proyectores lo mantienen y las demás
  // categorías llevan recargo. Ver src/lib/financiamiento.ts.
  const CFG = CONFIG_FINANCIAMIENTO_DEFAULT;
  const planes = (usd: number | undefined, categoria: string) =>
    calcularPlanes(usd, TASA, { config: CFG, categoria });

  it("no ofrece cuotas por debajo del mínimo", () => {
    assert.deepEqual(planes(99, "proyector"), []);
  });

  it("ofrece cuotas justo en el mínimo", () => {
    assert.equal(planes(100, "proyector").length, 2);
  });

  it("en proyectores divide el precio entre los meses, sin recargo", () => {
    const p = planes(199, "proyector");
    assert.deepEqual(
      p.map((x) => ({ meses: x.meses, cuotaNio: x.cuotaNio })),
      [
        { meses: 3, cuotaNio: 2430 },
        { meses: 6, cuotaNio: 1215 },
      ],
    );
    assert.ok(todosSinInteres(p));
    // Sin recargo: 3 cuotas × monto ≈ precio de contado.
    assert.ok(Math.abs(p[0].cuotaNio * 3 - 199 * TASA) < 5);
  });

  it("en las demás categorías suma el recargo al total, no al precio de lista", () => {
    const p = planes(199, "smartwatch");
    assert.equal(p[0].recargoPct, 3);
    assert.equal(p[1].recargoPct, 6);
    assert.ok(!todosSinInteres(p));
    // El total a plazos supera al de contado; el precio de lista no cambió.
    assert.ok(p[0].totalNio > 199 * TASA);
    assert.ok(p[1].totalNio > p[0].totalNio);
  });

  it("el total mostrado siempre es cuota × meses", () => {
    for (const categoria of ["proyector", "smartwatch", "dashcam"]) {
      for (const x of planes(199, categoria)) {
        assert.equal(x.cuotaNio * x.meses, x.totalNio, `${categoria} a ${x.meses} meses`);
      }
    }
  });

  it("la cuota mínima es la del plazo más largo", () => {
    const min = planMasBajo(planes(199, "proyector"));
    assert.equal(min?.meses, 6);
    assert.equal(min?.cuotaNio, 1215);
    assert.equal(planMasBajo(planes(50, "proyector")), null);
  });

  // Con promoción, las cuotas van sobre el precio regular, en todas las
  // categorías (decisión de Carlos, nov-2026): la oferta es solo de contado.
  const planesOferta = (contado: number, regular: number, categoria: string) =>
    calcularPlanes(contado, TASA, { config: CFG, categoria, precioRegularUsd: regular });

  it("en oferta, las cuotas salen del precio regular y no del de oferta", () => {
    for (const categoria of ["proyector", "smartwatch", "dashcam"]) {
      assert.deepEqual(
        planesOferta(150, 199, categoria).map((x) => [x.meses, x.cuotaNio, x.totalNio]),
        planes(199, categoria).map((x) => [x.meses, x.cuotaNio, x.totalNio]),
        categoria,
      );
    }
  });

  it("en oferta, lo que se paga de más se mide contra el precio de contado", () => {
    // Plan al 0% sobre el regular: de más es el descuento que se pierde.
    const [tres] = planesOferta(150, 199, "proyector");
    assert.ok(tres.sinInteres);
    assert.ok(Math.abs(tres.sobrePrecioNio - 49 * TASA) < 5, `${tres.sobrePrecioNio}`);
    // Con recargo, el descuento y el recargo juntos.
    const [tresSw] = planesOferta(150, 199, "smartwatch");
    assert.equal(tresSw.sobrePrecioNio, tresSw.totalNio - Math.round(150 * TASA));
  });

  it("el mínimo se mide contra lo que se financia, el precio regular", () => {
    assert.equal(planes(95, "smartwatch").length, 0);
    assert.equal(planesOferta(95, 110, "smartwatch").length, 2);
  });

  it("sin oferta, o con un regular que no es mayor, no cambia nada", () => {
    const sinOferta = planes(199, "smartwatch");
    assert.deepEqual(planesOferta(199, 199, "smartwatch"), sinOferta);
    assert.deepEqual(planesOferta(199, 150, "smartwatch"), sinOferta);
    assert.deepEqual(
      calcularPlanes(199, TASA, { config: CFG, categoria: "smartwatch", precioRegularUsd: null }),
      sinOferta,
    );
    assert.equal(precioBaseCuotas(150, 199), 199);
    assert.equal(precioBaseCuotas(150, undefined), 150);
    assert.equal(precioBaseCuotas(150, Number.NaN), 150);
  });

  it("solo los proyectores se anuncian como 0% interés", () => {
    assert.equal(esCategoriaSinInteres(CFG, "proyector"), true);
    for (const c of ["smartwatch", "camara", "dashcam", "parlante", "smarthome"]) {
      assert.equal(esCategoriaSinInteres(CFG, c), false, c);
    }
  });

  it("calcula el porcentaje de descuento", () => {
    assert.equal(porcentajeDescuento(250, 199), 20);
    assert.equal(porcentajeDescuento(100, 100), null);
    assert.equal(porcentajeDescuento(undefined, 100), null);
  });

  it("arma un beneficio corto con las specs cuando el POS no cargó uno", () => {
    const resumen = beneficioDesdeSpecs([
      { valor: "1100 lúmenes ANSI" },
      { valor: "1080p Full HD" },
      { valor: "12 W, suficiente para una sala" },
    ]);
    assert.equal(resumen, "1100 lúmenes ANSI · 1080p Full HD");
  });

  it("no inventa un beneficio si no hay specs", () => {
    assert.equal(beneficioDesdeSpecs([]), undefined);
  });
});

// ---------------------------------------------------------------------------
describe("enlaces", () => {
  it("arma el WhatsApp con el producto y el SKU", () => {
    const link = linkWhatsApp("50583725528", { name: "Proyector HY310X", sku: "PRY-1" });
    assert.ok(link.startsWith("https://wa.me/50583725528?text="));
    const texto = decodeURIComponent(link.split("text=")[1]);
    assert.ok(texto.includes("Proyector HY310X"));
    assert.ok(texto.includes("PRY-1"));
  });

  it("funciona sin producto, para el botón general", () => {
    const link = linkWhatsApp("50583725528");
    assert.ok(link.includes("text="));
  });

  it("no pregunta '¿Está disponible?' si el producto está agotado", () => {
    const link = linkWhatsApp("50583725528", {
      name: "Proyector HY310X",
      sku: "PRY-1",
      disponible: false,
    });
    const texto = decodeURIComponent(link.split("text=")[1]);
    assert.ok(!texto.includes("¿Está disponible?"));
    assert.ok(texto.includes("Avísenme cuando llegue"));
    assert.ok(texto.includes("Proyector HY310X"));
    assert.ok(texto.includes("PRY-1"));
  });

  it("escapa caracteres especiales del nombre", () => {
    const link = linkWhatsApp("505", { name: "Proyector 4K & HDR" });
    assert.ok(!link.includes(" & "), "un & sin escapar rompe el mensaje");
  });

  it("extrae el id de YouTube en cualquier formato", () => {
    assert.equal(youTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(youTubeId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(youTubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(youTubeId("https://vimeo.com/123"), null);
    assert.equal(youTubeId(undefined), null);
  });
});

// ---------------------------------------------------------------------------
describe("selección del comparador", () => {
  const p = (id: string) => ({ id, name: id } as Producto);

  it("agrega un producto nuevo sin descartar nada, bajo el tope", () => {
    const { seleccion, descartado } = proximaSeleccion([p("a"), p("b")], p("c"), 3);
    assert.deepEqual(seleccion.map((x) => x.id), ["a", "b", "c"]);
    assert.equal(descartado, null);
  });

  it("quita el producto si ya estaba seleccionado (toggle)", () => {
    const { seleccion, descartado } = proximaSeleccion([p("a"), p("b")], p("a"), 3);
    assert.deepEqual(seleccion.map((x) => x.id), ["b"]);
    assert.equal(descartado, null);
  });

  it("al llegar al tope, descarta el más viejo y avisa cuál fue", () => {
    const { seleccion, descartado } = proximaSeleccion([p("a"), p("b"), p("c")], p("d"), 3);
    assert.deepEqual(seleccion.map((x) => x.id), ["b", "c", "d"]);
    assert.equal(descartado?.id, "a", "el descarte silencioso era justo el problema a evitar");
  });
});

// ---------------------------------------------------------------------------
describe("propuesta de valor", () => {
  it("incluye financiamiento cuando el producto está disponible", () => {
    const items = itemsPropuestaValor(6, true);
    assert.ok(items.some((i) => i.id === "financiamiento"));
    assert.equal(items.length, 4);
  });

  it("por defecto incluye financiamiento (uso general, sin producto puntual)", () => {
    const items = itemsPropuestaValor(6);
    assert.ok(items.some((i) => i.id === "financiamiento"));
  });

  it("saca financiamiento y entrega inmediata cuando el producto está agotado", () => {
    const items = itemsPropuestaValor(6, false);
    assert.ok(
      !items.some((i) => i.id === "financiamiento"),
      "prometer cuotas de algo agotado contradice el CTA de avisar cuando llegue",
    );
    assert.ok(
      !items.some((i) => i.id === "entrega"),
      "prometer entrega inmediata de algo agotado es la misma contradicción",
    );
    assert.equal(items.length, 2);
  });
});

// ---------------------------------------------------------------------------
describe("colapso de la tabla de specs", () => {
  const filas = (n: number) => Array.from({ length: n }, (_, i) => `spec-${i}`);

  it("no colapsa nada si entra dentro del umbral", () => {
    const { visibles, resto } = dividirFilasSpecs(filas(6), 6);
    assert.equal(visibles.length, 6);
    assert.equal(resto.length, 0);
  });

  it("colapsa el resto cuando supera el umbral", () => {
    const { visibles, resto } = dividirFilasSpecs(filas(12), 6);
    assert.equal(visibles.length, 6);
    assert.equal(resto.length, 6);
    assert.deepEqual(visibles, filas(6));
  });

  it("categorías densas reales (proyector 12, smartwatch 13) sí colapsan", () => {
    assert.ok(dividirFilasSpecs(filas(12)).resto.length > 0);
    assert.ok(dividirFilasSpecs(filas(13)).resto.length > 0);
  });
});

// ---------------------------------------------------------------------------
describe("datos de prueba locales (CATALOG_SOURCE=fixture)", () => {
  it("sin la variable se lee Firestore, como siempre", () => {
    assert.equal(fuenteCatalogo({}), "firestore");
    assert.equal(fuenteCatalogo({ CATALOG_SOURCE: "otra-cosa" }), "firestore");
  });

  it("en local o en un preview se usan los datos de prueba", () => {
    assert.equal(fuenteCatalogo({ CATALOG_SOURCE: "fixture" }), "fixture");
    assert.equal(
      fuenteCatalogo({ CATALOG_SOURCE: "fixture", VERCEL_ENV: "preview" }),
      "fixture",
    );
  });

  it("en producción se niega: publicaría precios de prueba", () => {
    assert.throws(
      () => fuenteCatalogo({ CATALOG_SOURCE: "fixture", VERCEL_ENV: "production" }),
      /producción/,
    );
  });

  it("el JSON no trae cost ni precio.efectivo en ningún nivel", () => {
    // Se busca en el texto crudo: así no importa a qué profundidad aparezcan.
    const crudo = readFileSync("src/lib/fixture-catalogo.json", "utf8");
    assert.doesNotMatch(crudo, /"cost"\s*:/);
    assert.doesNotMatch(crudo, /"efectivo"\s*:/);
  });

  it("las cuotas se recalculan con las reglas vigentes, no vienen copiadas", async () => {
    const { productos, tasa, configFinanciamiento } = await leerFixture();
    assert.ok(productos.length > 0);
    for (const p of productos) {
      assert.deepEqual(
        p.planes,
        calcularPlanes(p.precio.actual, tasa, {
          config: configFinanciamiento,
          categoria: p.categorySlug,
          override: p.financiamientoOverride,
          precioRegularUsd: p.precio.lista,
        }),
      );
    }
    // Al menos un proyector disponible con cuotas: si no, el JSON quedó viejo
    // o vacío y no sirve para revisar el bloque de financiamiento.
    assert.ok(
      productos.some((p) => p.categorySlug === "proyector" && p.disponible && p.planes.length > 0),
    );
  });

  it("una oferta del catálogo financia sobre su precio regular", async () => {
    const { productos, tasa, configFinanciamiento } = await leerFixture();
    const enOferta = productos.filter(
      (p) => p.disponible && p.precio.lista != null && p.planes.length > 0,
    );
    // Sin una oferta disponible con cuotas no hay con qué revisar la ficha.
    assert.ok(enOferta.length > 0, "el fixture necesita una oferta disponible con cuotas");
    for (const p of enOferta) {
      const sobreRegular = calcularPlanes(p.precio.lista, tasa, {
        config: configFinanciamiento,
        categoria: p.categorySlug,
        override: p.financiamientoOverride,
      });
      assert.deepEqual(
        p.planes.map((x) => x.cuotaNio),
        sobreRegular.map((x) => x.cuotaNio),
        p.name,
      );
    }
  });
});

// ---------------------------------------------------------------------------
describe("vitrina y categorías de la portada", () => {
  const prod = (id: string, categorySlug: string, extra: Partial<Producto> = {}): Producto => ({
    id,
    name: id,
    categorySlug,
    disponible: true,
    precio: { actual: 100 },
    bullets: [],
    media: { heroImage: `https://i.imgur.com/${id}.jpg` },
    planes: [],
    ...extra,
  });
  const ids = (ps: Producto[]) => ps.map((p) => p.id);

  it("el hero muestra una categoría distinta por producto antes de repetir", () => {
    const candidatos = [
      prod("proy-1", "proyector"),
      prod("proy-2", "proyector"),
      prod("reloj-1", "smartwatch"),
      prod("proy-3", "proyector"),
      prod("cam-1", "camara"),
    ];
    assert.deepEqual(ids(elegirHero(candidatos, 3)), ["proy-1", "reloj-1", "cam-1"]);
  });

  it("si no hay tantas categorías, completa en el orden recibido", () => {
    const candidatos = [prod("proy-1", "proyector"), prod("proy-2", "proyector"), prod("reloj-1", "smartwatch")];
    assert.deepEqual(ids(elegirHero(candidatos, 3)), ["proy-1", "reloj-1", "proy-2"]);
  });

  it("el hero nunca muestra un producto sin foto", () => {
    const candidatos = [prod("sin-foto", "proyector", { media: {} }), prod("proy-2", "proyector")];
    assert.deepEqual(ids(elegirHero(candidatos, 2)), ["proy-2"]);
  });

  it("los íconos de categoría recorren el degradado de marca de punta a punta", () => {
    // Los extremos y el medio son exactamente los tres tokens de globals.css.
    assert.equal(colorDeMarca(0), "color-mix(in srgb, var(--marca-medio) 0%, var(--marca-inicio))");
    assert.equal(colorDeMarca(0.5), "color-mix(in srgb, var(--marca-medio) 100%, var(--marca-inicio))");
    assert.equal(colorDeMarca(1), "color-mix(in srgb, var(--marca-fin) 100%, var(--marca-medio))");
    assert.equal(colorDeMarca(0.75), "color-mix(in srgb, var(--marca-fin) 50%, var(--marca-medio))");
    // Fuera de rango no inventa colores: se queda en los extremos.
    assert.equal(colorDeMarca(-1), colorDeMarca(0));
    assert.equal(colorDeMarca(2), colorDeMarca(1));
  });
});

// ---------------------------------------------------------------------------
describe("ícono de categoría", () => {
  const html = (props: Parameters<typeof IconoCategoria>[0]) =>
    renderToStaticMarkup(createElement(IconoCategoria, props));

  it("con colores (portada) se pinta con su tramo del degradado", () => {
    const svg = html({ slug: "proyector", desde: "red", hasta: "blue" });
    assert.match(svg, /<linearGradient id="degradado-categoria-proyector"/);
    assert.match(svg, /stroke="url\(#degradado-categoria-proyector\)"/);
  });

  it("sin colores (marcador sin foto) es monocromo y no deja ids", () => {
    // Se repite en la grilla de agotados: un id por ícono serían doce
    // "degradado-categoria-smartwatch" en la misma página.
    const svg = html({ slug: "smartwatch" });
    assert.doesNotMatch(svg, /<defs|\sid=|url\(#/);
    assert.match(svg, /stroke="currentColor"/);
  });

  it("un slug sin dibujo, o ninguno, dibuja la caja genérica en vez de un hueco", () => {
    const desconocido = html({ slug: "categoria-nueva" });
    assert.match(desconocido, /<rect/);
    assert.equal(desconocido, html({}));
  });
});

// ---------------------------------------------------------------------------
describe("foto de producto (bandeja)", () => {
  // Un data URI no pasa por next/image (que fuera de Next no tiene la config
  // de next.config): alcanza para cubrir la elección del fondo y el marcado.
  const FOTO = "data:image/png;base64,iVBORw0KGgo=";
  const html = (props: Partial<Parameters<typeof ProductImage>[0]>) =>
    renderToStaticMarkup(createElement(ProductImage, { alt: "Producto", ...props }));

  it("una foto de estudio va sobre la bandeja con el velo, con aire y sin divs", () => {
    const h = html({ src: FOTO });
    assert.match(h, /bandeja-foto velo-foto/);
    assert.match(h, /inset-\[5%\]/);
    // Vive dentro de <button> en las miniaturas: un div ahí no es HTML válido.
    assert.doesNotMatch(h, /<div/);
  });

  it("una foto de escena va sobre la superficie, también con el velo", () => {
    const h = html({ src: FOTO, escena: true });
    assert.match(h, /bg-superficie velo-foto/);
    assert.doesNotMatch(h, /bandeja-foto/);
  });

  it("sin foto en el POS: superficie2 con el ícono de la categoría, decorativo", () => {
    // En el comparador y en la ficha no hay `apagada`: igual tiene que ir al
    // nivel más bajo, no a una bandeja clara vacía.
    const h = html({ categoria: "smartwatch" });
    assert.match(h, /bg-superficie2/);
    assert.doesNotMatch(h, /bandeja-foto/);
    assert.match(h, /aria-hidden="true"/);
    assert.match(h, /stroke="currentColor"/);
    assert.doesNotMatch(h, /Sin foto/);
  });

  it("la foto grande de la ficha suma la leyenda", () => {
    assert.match(html({ categoria: "smartwatch", leyenda: true }), /Sin foto/);
  });

  it("el agotado apaga la foto; sin foto no lleva la capa, que taparía el ícono", () => {
    assert.match(html({ src: FOTO, apagada: true }), /bg-superficie\/30/);
    assert.doesNotMatch(html({ categoria: "camara", apagada: true }), /bg-superficie\/30/);
  });
});

// ---------------------------------------------------------------------------
describe("pantalla de error (error.tsx)", () => {
  const html = (digest?: string) =>
    renderToStaticMarkup(
      createElement(ErrorPagina, {
        error: Object.assign(new Error("detalle interno del servidor"), digest ? { digest } : {}),
        unstable_retry: () => {},
      }),
    );

  it("ofrece reintentar y WhatsApp, con el código que aparece en los logs", () => {
    const h = html("1719844883");
    assert.match(h, /Probar de nuevo/);
    assert.match(h, /href="https:\/\/wa\.me\/50583725528/);
    assert.match(h, /Código del error: 1719844883/);
  });

  it("nunca muestra el mensaje real del error, y sin código no deja la línea", () => {
    const h = html();
    assert.doesNotMatch(h, /detalle interno/);
    assert.doesNotMatch(h, /Código del error/);
  });
});

describe("suavizarFrases", () => {
  it("cambia 'el más vendido' por 'el favorito de muchos', con su mayúscula", async () => {
    const { suavizarFrases } = await import("../src/lib/normalize");
    assert.equal(
      suavizarFrases("El más vendido: mucho brillo, sonido potente y precio equilibrado."),
      "El favorito de muchos: mucho brillo, sonido potente y precio equilibrado.",
    );
    assert.equal(suavizarFrases("Es el mas vendido de la línea"), "Es el favorito de muchos de la línea");
    assert.equal(suavizarFrases("Sin cambios"), "Sin cambios");
    assert.equal(suavizarFrases(undefined), undefined);
  });
});
