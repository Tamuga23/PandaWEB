// Lista la foto principal de cada producto del catálogo público, para que
// recortar.py le saque el fondo. La corre el workflow "Fotos sin fondo"
// (.github/workflows/recortes.yml); también sirve a mano:
//
//   npx tsx scripts/recortes/listar-fotos.ts > fotos.json
//
// Lee `catalogo_publico` una sola vez (~45 lecturas de Firestore por corrida,
// nada frente a la cuota diaria) con la misma sesión anónima y el mismo
// normalizador que usa la web, así la URL es exactamente la que pinta la
// tarjeta.

import { listCollection } from "../../src/lib/firestore-rest";
import { normalizarProducto } from "../../src/lib/normalize";

async function main() {
  const docs = await listCollection("catalogo_publico");
  const fotos = docs
    .map(normalizarProducto)
    .filter((p) => p !== null)
    .filter((p) => typeof p.media.heroImage === "string" && p.media.heroImage.startsWith("https://"))
    .map((p) => ({ id: p.id, sku: p.sku, nombre: p.name, url: p.media.heroImage as string }));

  if (fotos.length === 0) {
    // Un catálogo vacío borraría todos los recortes en el paso de limpieza.
    throw new Error("El catálogo vino sin fotos: no se toca nada.");
  }

  process.stdout.write(JSON.stringify(fotos, null, 2) + "\n");
}

// Sin top-level await: tsx compila este archivo como CommonJS.
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
