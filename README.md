# PandaWEB

Catálogo virtual público de **Panda Store**. Tercer consumidor del mismo espejo
de Firestore que ya alimenta al POS y a PandaLink.

- **POS** (`PandaFactoryPOS`) → fuente de verdad, donde Carlos edita productos
- **PandaLink** → asistente de venta en la tablet de la tienda
- **PandaWEB** (este repo) → cara pública para el cliente final

Ver `PLAN.md` para el plan completo, las decisiones tomadas y los riesgos.

---

## Arrancar

```bash
npm install
npm run dev          # http://localhost:3000
```

No hace falta configurar nada: la config de Firebase tiene valores por defecto
en `src/config/firebase.ts`. Si querés cambiar algo, copiá `.env.example` como
`.env.local`.

**Para trabajar en la UI, usá los datos de prueba** (`CATALOG_SOURCE=fixture`):
el catálogo sale de `src/lib/fixture-catalogo.json`, una copia del catálogo
público, y no se lee Firestore. La cuota de lecturas la comparten el dev
local, producción y el POS: el 4-oct-2026 una verificación visual con
`next dev` la agotó y dejó caído el catálogo real hasta la medianoche.

```bash
CATALOG_SOURCE=fixture npm run dev     # macOS/Linux/Git Bash
$env:CATALOG_SOURCE="fixture"; npm run dev   # PowerShell
```

**Capturas para revisar un cambio visual** (`scripts/capturar.mjs`): con el
servidor de arriba corriendo, saca capturas en anchos reales de teléfono (360
y 390px), en los dos temas, y puede pasar el mouse, hacer clic, medir el DOM o
inyectar CSS/JS para previsualizar una idea sin tocar el código (la
documentación está al principio del script). `scripts/capturas-base.json` son
16 tomas de portada, catálogo, agotados, ficha, ficha sin foto y comparador:

```bash
node scripts/capturar.mjs .capturas/antes  http://localhost:3000 scripts/capturas-base.json
# …cambiar el código…
node scripts/capturar.mjs .capturas/despues http://localhost:3000 scripts/capturas-base.json
```

Nunca contra producción ni contra un dev que lea Firestore. Usa Edge; para otro
navegador, `NAVEGADOR=<ruta del ejecutable>`. Las capturas quedan en
`.capturas/`, que no se versiona.

```bash
npm run build        # build de producción
npm run typecheck    # solo tipos
npm test             # pruebas de datos, financiamiento y SEO (sin red)
npm run lint
```

---

## Cómo llegan los datos

```
products (POS, con cost)
   │  scripts/backfill_catalogo_publico.mjs   ← se corre en el repo del POS
   ▼
catalogo_publico (sin cost)  ──lee──►  PandaWEB (servidor)  ──HTML──►  cliente
```

La lectura ocurre **en el servidor de Next**, por REST, no con el SDK de
Firebase. Eso significa: nada de Firebase en el navegador, páginas indexables, y
vista previa con foto al compartir un producto por WhatsApp.

Cada página se regenera cada 15 minutos (`revalidate = 900`), así que mil
visitas no son mil lecturas de Firestore.

**El espejo se actualiza solo cuando se corre el backfill** (el plan Spark no
permite Cloud Functions). Hasta que quede automatizado, después de cambiar
precios o stock hay que correr, en el repo del POS:

```bash
npm run backfill
```

### Dos modos de acceso

`CATALOG_ACCESS` en `.env.local`:

| Valor | Qué hace | Cuándo |
|---|---|---|
| `anon` | pide un token anónimo antes de leer | **default, y el único que funciona hoy** |
| `public` | lee sin token | **no usar**: desde oct-2026 Firestore lo rechaza con 403 y la web muestra "No pudimos cargar el catálogo" |

En oct-2026 se ajustaron las reglas desde el POS: leer exige sesión, porque
esa app maneja costos, márgenes y compras. La sesión anónima de PandaWEB
alcanza para leer el catálogo público, así que no hace falta nada más. Para
correr un build local, `npm run build` sin `CATALOG_ACCESS` (o con `anon`).

---

## Sistema de diseño

Los componentes **no usan colores sueltos** (`zinc-900`, `slate-50`). Usan tokens
semánticos definidos en `src/app/globals.css`:

| Token | Para qué |
|---|---|
| `bg-fondo` | fondo de página |
| `bg-superficie` / `bg-superficie2` | tarjetas y superficies hundidas |
| `border-borde` / `border-borde2` | bordes normales y marcados |
| `text-texto` / `text-suave` / `text-tenue` | jerarquía de texto |
| `text-acento` | acción, enlaces |
| `text-precio` / `text-agotado` / `text-promo` | semánticos |
| `bg-marca` / `text-marca` | degradado de marca (emerald → cyan → sky) |

Cambiar de tema intercambia el valor de esas variables. Nada de pares `dark:`
por elemento: el boceto de AI Studio lo hizo así y necesitó dos scripts de
parcheo para mantenerlo.

**Tema:** clase `dark` o `light` en `<html>`, puesta por un script inline que
corre antes del primer pintado (`SCRIPT_TEMA` en `components/tema/TemaProvider.tsx`)
para que no haya destello. La preferencia se guarda en `localStorage`
(`pandaweb-tema`). El oscuro es el predeterminado.

**Badge de oferta:** se enciende solo cuando el producto tiene un precio de
lista mayor al vigente, o sea cuando hay un `precioPromo` cargado en el POS.
No hay ningún booleano que mantener a mano, y el porcentaje que se muestra es
el real.

## Estructura

```
src/
  config/
    site.ts             textos, WhatsApp, cuotas, categorías  ← editar acá
    firebase.ts         proyecto Firebase y modo de acceso
  lib/
    firestore-decode.ts formato REST de Firestore → JS plano
    firestore-rest.ts   auth anónima + lectura de colecciones
    normalize.ts        documento crudo → Producto público
    catalog.ts          lo que consumen las páginas
    format.ts           córdobas, cuotas, enlaces de WhatsApp
    rutas.ts            direcciones de fichas y categorías (una sola fuente)
    seo.ts              títulos, descripciones y JSON-LD
    preguntas.ts        preguntas frecuentes de la portada
    types.ts            tipos públicos (sin cost, sin efectivo)
  components/
    tema/               provider, script anti-parpadeo, botón
    comparar/           selección, barra flotante, modal comparativo
  app/
    page.tsx            portada
    catalogo/           grid con filtros y buscador
    catalogo/[categoria]/  una página por categoría (/catalogo/proyectores)
    producto/[id]/      ficha (/producto/<nombre>-<id corto>)
tests/                  pruebas de la lógica de datos
```

**Direcciones.** Las arma `src/lib/rutas.ts` y nadie más. La ficha lleva el
nombre del producto y termina con el principio de su id
(`/producto/amazfit-active-max-5d05a73d`): si el nombre cambia en el POS, la
dirección vieja sigue funcionando porque se busca por el id. Las direcciones
de antes (`/producto/<id completo>`) también abren la ficha, con el canonical
apuntando a la nueva; no se redirigen desde el servidor para no perder el
gclid de los anuncios. Las categorías viejas (`/catalogo?cat=proyector`)
redirigen con un 308 a `/catalogo/proyectores` (`next.config.ts`). La `ruta`
de cada categoría está en `config/site.ts`: cambiarla rompe los enlaces y los
anuncios que ya apuntan a ella.

**Todo el texto comercial vive en `src/config/site.ts`.** Número de WhatsApp,
plazos de financiamiento, dirección, categorías: un solo lugar.

---

## Dos reglas que no se rompen

1. **`cost` nunca sale del POS.** No está en el espejo y no debe estar nunca.
2. **`precio.efectivo` no se publica.** El descuento por pago en efectivo es la
   carta del asesor para cerrar por WhatsApp. `src/lib/normalize.ts` lo descarta
   antes de que llegue a cualquier componente, y hay pruebas que lo verifican.

---

## Antes de hacerla pública

Los bloqueantes de seguridad ya se resolvieron (2026-09-11) y el sitio está
público desde entonces. Quedan dos ítems de contenido, no bloqueantes:

- [x] **Cerrar `products` y `sales`.** Las reglas de Firestore (repo del POS)
      ahora exigen el custom claim `admin`; una sesión anónima ya no puede
      leer costos ni ventas.
- [x] **Rotar la llave de service account** que estaba en la raíz del repo del POS.
- [x] Abrir lectura pública de `catalogo_publico`, `config` y el `get()` puntual
      de `company/shared_store`. `CATALOG_ACCESS` se dejó en `anon`.
      *Actualización oct-2026:* la lectura sin sesión se volvió a cerrar desde
      el POS; con la sesión anónima la web sigue leyendo igual (ver "Dos modos
      de acceso").
- [x] Poner `EN_CONSTRUCCION = false` en `src/app/robots.ts` **y** `index: true`
      en `src/app/layout.tsx` — mergeado y verificado en producción.
- [x] `NEXT_PUBLIC_SITE_URL` con el dominio definitivo (`panda-web-nine.vercel.app`).
- [ ] Cargar fotos: hoy los productos sin imagen muestran el ícono de su categoría
      (12 agotados no tienen ninguna). Y volver a cargar con margen blanco las que
      tienen la sombra cortada contra el borde (MagCubic HY450MAX y HY450GT,
      Amazfit Active 2, ANKER SoundCore 2): con el aire nuevo de la bandeja de
      foto, el corte se ve.
- [ ] Logo real de Panda Store (el PNG que existe es de PandaLink).

---

## Deploy y rollback

- Cada PR pasa por el CI (`.github/workflows/ci.yml`: tipos, lint y pruebas) y
  Vercel arma un preview. Fusionar a `main` despliega a producción solo.
- **Si un deploy rompe producción:** en Vercel, proyecto `panda-web` →
  Deployments → el último deploy bueno → **Instant Rollback** (o "Promote to
  Production"). Es inmediato y no recompila, así que no gasta lecturas de
  Firestore. Después, revertir el commit en `main` (`git revert <sha>`) para
  que el próximo deploy no vuelva a traer el problema.
- **Logs:** Vercel → el deploy → Logs. El "Código del error" que muestra la
  pantalla de error (`src/app/error.tsx`) es el `digest` que aparece ahí.

---

## Deuda técnica conocida

- **Imágenes en Imgur.** Sus términos prohíben el uso comercial y el hotlinking;
  puede bloquear o borrar. `ProductImage` ya cae en un marcador si falla. Migrar
  a Cloudinary es reemplazar strings de URL en el POS.
- **Backfill manual.** Con plan Blaze se despliega `onProductWritten` (ya escrita
  en el POS) y el espejo se sincroniza al instante.
- **Slugs de categoría duplicados.** PandaWEB canoniza las seis categorías a
  español; PandaLink todavía traduce a inglés y deja `dashcam` sin mapear.
  Conviene unificarlo allá también.
- **Usuarios anónimos en Firebase Auth.** Cada arranque en frío del servidor
  inicia una sesión anónima nueva (`src/lib/firestore-rest.ts`) y Firebase la
  guarda como usuario. Con el caché de 15 minutos son pocos, pero se acumulan:
  conviene borrarlos de vez en cuando desde Authentication, o activar la
  limpieza automática si algún día el proyecto pasa a Identity Platform.
