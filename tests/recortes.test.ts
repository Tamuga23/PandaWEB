import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import recortes from "../src/lib/recortes.json";
import { recorteDe } from "../src/lib/recortes";

const MAPA = recortes as Record<string, { archivo: string; ancho: number; alto: number }>;

test("cada recorte del manifiesto existe en public/recortes", () => {
  for (const [url, r] of Object.entries(MAPA)) {
    assert.ok(url.startsWith("https://"), `clave sin https: ${url}`);
    assert.match(r.archivo, /^\/recortes\/[0-9a-f]{16}\.webp$/);
    assert.ok(existsSync(join(process.cwd(), "public", r.archivo)), `falta ${r.archivo}`);
    assert.ok(r.ancho > 0 && r.alto > 0);
  }
});

test("sin URL o sin recorte, recorteDe no devuelve nada", () => {
  assert.equal(recorteDe(undefined), undefined);
  assert.equal(recorteDe("https://i.imgur.com/no-existe.png"), undefined);
});
