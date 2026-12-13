<p align="center">
  <img src="public/favicon.svg" width="64" height="64" alt="fundwith" />
</p>

<h1 align="center">fundwith</h1>

<p align="center">
  Comparador en vivo para fondear <strong>Interactive Brokers</strong> desde Argentina.
</p>

<p align="center">
  <a href="https://github.com/DanteZulli/fundwith/actions/workflows/ci.yml">
    <img alt="CI" src="https://github.com/DanteZulli/fundwith/actions/workflows/ci.yml/badge.svg" />
  </a>
  <img alt="Astro 5" src="https://img.shields.io/badge/Astro-5-BC52EE?logo=astro&logoColor=white" />
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" />
  <a href="LICENSE">
    <img alt="MIT" src="https://img.shields.io/github/license/DanteZulli/fundwith?label=licencia" />
  </a>
</p>

<p align="center">
  <a href="https://fundwith.dantezulli2004.workers.dev/"><strong>Ver demo →</strong></a>
</p>

**fundwith** compara los caminos posibles para fondear Interactive Brokers desde
Argentina con cotizaciones en vivo, estima el costo de cada uno y muestra cuántos
USD te quedan al llegar. Es un sitio estático: no hay backend ni cuentas.

## Qué hace

- **Cotizaciones en vivo** de dólar Oficial, MEP, CCL, Cripto y USDC.
- **Caminos comparados** con la misma moneda de salida: USD en IBKR.
- **Comisiones editables**: cada tarjeta permite ajustar el costo de tu proveedor.
- **Comparación clara**: el ganador queda en 0% y el resto muestra cuánto pierde
  frente al mejor camino y frente al bruto sin comisiones.
- **Fuentes por camino**: links de referencia, sin valores de proveedores
  hardcodeados en el texto.

## Caminos comparados

| Camino | Qué hace |
| --- | --- |
| `Crypto USDC → IBKR` | Comprás USDC con pesos y los depositás en IBKR. |
| `CCL → ACH → IBKR` | Pasás pesos a una cuenta en EE.UU. a cotización CCL y enviás por ACH. |
| `CCL → SWIFT → ACH → IBKR` | El banco gira dólares a un banco de EE.UU. y de ahí por ACH a IBKR. |
| `Pesos → débito directo → IBKR` | Depósito directo en pesos con margen sobre el CCL y comisión fija. |

## Cómo se calcula

Los caminos con cuenta en EE.UU. arrancan desde **CCL**. Si partís de dólares
locales (MEP u Oficial) y los depositás en una billetera que convierte, pagás el
spread MEP→CCL en esa conversión; el spread se muestra en las aclaraciones y se
recalcula con las cotizaciones en vivo.

Las cotizaciones se toman solo de la ruta limpia (sin `stale` ni `conditions`).
Los pills muestran la **mediana real** de las 10 cotizaciones más baratas de cada
tipo; el selector de cada tarjeta arranca en la cotización más cercana a esa
mediana, redondeando hacia arriba.

Las comisiones son **estimaciones editables**, no datos por proveedor. Cada
usuario ajusta los inputs con el costo real de su exchange, banco o billetera.
El ganador es el camino con más USD finales.

## Desarrollo

Requiere Node 20.19+.

| Comando | Qué hace |
| --- | --- |
| `just run` | Servidor local en `http://localhost:4321` |
| `just test` | Tests unitarios con `node --test` |
| `just coverage` | Tests + gate de cobertura |
| `just check` | Gate completo: cobertura + build |
| `just build` | Build estático en `dist/` (corre el gate antes) |

También podés usar npm directamente:

```sh
npm install
npm run dev
npm test
npm run coverage
npm run build
```

## Calidad

No hace falta un framework pesado. El runner nativo de Node (`node:test`) alcanza
para la lógica pura y **c8** pone el gate de cobertura, parecido a JaCoCo en Java:
si baja de 90% de líneas/funciones o 85% de ramas, el comando falla.

`npm run build` corre primero la cobertura y después Astro. Así el deploy de
Cloudflare no publica si un test o el umbral de cobertura fallan.

## Deploy

Sitio estático en **Cloudflare Workers** con Workers Builds. Cada push a `main`
se deploya solo; no hay que correr nada a mano.

La configuración del Worker vive en [`wrangler.jsonc`](wrangler.jsonc). En el
dashboard de Cloudflare, **Settings → Build**:

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`

Ese build corre tests, gate de cobertura y Astro, así que Cloudflare no publica si
algo falla. Producción: <https://fundwith.dantezulli2004.workers.dev/>.

Deploy manual, solo si hace falta: `just deploy` (corre el mismo gate antes de
deployar).

## Estructura

```text
src/lib/calc.js        # lógica pura: cotizaciones, selección y caminos
src/lib/content.js     # textos y links de fuentes (un solo lugar)
src/lib/icons.js       # iconos SVG inline (sin paquete externo)
src/scripts/app.js     # render, inputs, selector de cotizaciones y refresh
src/pages/index.astro  # página principal
src/styles/global.css  # estilos
test/calc.test.js      # tests de la aritmética
AGENTS.md              # reglas para agentes y colaboradores
```

## Datos y fuentes

- Cotizaciones: `https://api.comparadolar.ar/{usd,usdc}` (CORS `*`, refresco ~5 min).
- Tasas oficiales: API de estadísticas del BCRA (minorista y mayorista de referencia).
- Los links a documentación y proveedores viven en [`src/lib/content.js`](src/lib/content.js).
  Si un link cambia, se actualiza ahí y nada más.
- Los porcentajes y comisiones por defecto son **modelados**: se editan en cada
  tarjeta y no se mantienen por proveedor.

## Principios

Este proyecto es una app, no un documento, así que del manifiesto
[Designed to Last](https://jeffhuang.com/designed_to_last/) aplicamos lo que suma:
una sola página, fuentes del sistema, sin trackers, sin assets externos
hotlinkeados, iconos inline y salida estática. La idea es que el sitio siga
funcionando con el mínimo mantenimiento.

## Contribuir

Ver [CONTRIBUTING.md](CONTRIBUTING.md). Si encontrás un dato desactualizado, abrí
un issue con el método, el valor correcto y la fuente.

## Licencia

Código bajo licencia **MIT** (ver [LICENSE](LICENSE)).

## Disclaimer

Estimaciones con valores de referencia y comisiones típicas; no es asesoramiento
ni garantía. Verificá cada comisión vigente antes de operar.
