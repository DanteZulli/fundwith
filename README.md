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
  <img alt="Astro 7" src="https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white" />
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white" />
  <a href="LICENSE">
    <img alt="MIT" src="https://img.shields.io/github/license/DanteZulli/fundwith?label=licencia" />
  </a>
</p>

<p align="center">
  <a href="https://fundwith.dantezulli2004.workers.dev/"><strong>Abrir la app →</strong></a>
</p>

Compara los caminos para fondear IBKR desde Argentina con cotizaciones en vivo,
estima el costo de cada uno y muestra cuántos USD llegan. Es un sitio estático,
sin backend ni cuentas.

## Qué hace

- **Cotizaciones en vivo** de dólar Oficial, MEP, CCL, Cripto y USDC.
- **Caminos comparados** con la misma moneda de salida: USD en IBKR.
- **Comisiones editables**: cada tarjeta permite ajustar el costo de tu proveedor.
- **Comparación clara**: el ganador queda en 0% y el resto muestra cuánto pierde
  frente al mejor camino y frente al bruto sin comisiones.
- **Fuentes por camino**: links de referencia, sin valores de proveedores
  hardcodeados en el texto.

## Caminos

| Camino | Qué hace |
| --- | --- |
| `Crypto USDC → IBKR` | Comprás USDC con pesos y los depositás en IBKR. |
| `CCL → ACH → IBKR` | Pasás pesos a una cuenta en EE.UU. a cotización CCL y enviás por ACH. |
| `CCL → SWIFT → ACH → IBKR` | El banco gira dólares a un banco de EE.UU. y de ahí por ACH a IBKR. |
| `Pesos → débito directo → IBKR` | Depósito directo en pesos con margen sobre el CCL y comisión fija. |

## Cómo se calcula

Los caminos con cuenta en EE.UU. arrancan desde **CCL**. Si partís de dólares
locales (MEP u Oficial), la conversión a CCL paga el spread, que se muestra en
las aclaraciones.

Los pills muestran la **mediana real** de las 10 cotizaciones más baratas de cada
tipo. El selector de cada tarjeta arranca en la cotización más cercana a esa
mediana, redondeando hacia arriba.

Las comisiones son **estimaciones editables**, no datos por proveedor. Cada
usuario ajusta los inputs con el costo real de su exchange, banco o billetera.
Gana el camino con más USD finales.

## Desarrollo

Requiere Node 22.23.4+ (Astro 7). El repo fija Node 24 en `.node-version`.

```sh
npm install
npm run dev     # http://localhost:4321
npm test        # tests
npm run links   # links externos
npm run build   # tests + cobertura + build
```

Si tenés `just` instalado, `just run`, `just test`, `just links` y `just check` hacen lo mismo.

## Datos y fuentes

- Cotizaciones: `https://api.comparadolar.ar/{usd,usdc}` (refresco ~5 min).
- Tasas oficiales: API de estadísticas del BCRA.
- Textos y links externos: `src/lib/content.js`.

## Licencia

Código bajo licencia **MIT** (ver [LICENSE](LICENSE)).

## Disclaimer

Estimaciones con valores de referencia y comisiones típicas. No es asesoramiento
ni garantía: verificá cada comisión vigente antes de operar.
