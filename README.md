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
  <a href="https://fundwith.dantezulli.ar/"><strong>Abrir la app →</strong></a>
</p>

Compara los caminos para fondear IBKR desde Argentina con cotizaciones en vivo,
estima el costo de cada uno y muestra cuántos USD llegan. Es un sitio estático,
sin backend ni cuentas.

## Qué hace

- **Cotizaciones en vivo** de dólar Oficial, MEP, CCL, Cripto y USDC.
- **Partís de lo que tenés**: declarás monto y divisa (pesos, MEP, CCL o USDC) y
  ves el spread de convertir a cada destino.
- **Caminos comparados** con la misma moneda de salida: USD en IBKR.
- **Comisiones editables**: cada tarjeta permite ajustar el costo de tu proveedor.
- **Recuerda tu configuración** (divisa tenida, cotizaciones elegidas o a mano y
  comisiones) en el navegador, sin cuentas.
- **Comparación clara**: el ganador queda en 0% y el resto muestra cuánto pierde
  frente al mejor camino y frente al bruto sin comisiones.
- **Fuentes por camino**: links de referencia, sin valores de proveedores
  hardcodeados en el texto.

## Caminos

| Camino | Qué hace |
| --- | --- |
| `Crypto USDC → IBKR` | Convertís lo que tenés a USDC y los depositás en IBKR. |
| `CCL → ACH → IBKR` | Convertís lo que tenés a USD CCL en una cuenta en EE.UU. y enviás por ACH. |
| `CCL → SWIFT → ACH → IBKR` | El banco gira dólares a un banco de EE.UU. y de ahí por ACH a IBKR. |
| `Pesos → débito directo → IBKR` | Depósito directo en pesos (solo partiendo de pesos) con margen sobre el CCL y comisión fija. |

## Cómo se calcula

Cada camino arranca desde la divisa que declarás en **«Tengo…»** y la convierte
al destino del camino (CCL o USDC) a las cotizaciones elegidas, así que el
spread de esa conversión ya viene aplicado en el primer renglón de cada tarjeta.
Solo se muestran los destinos directos de algún camino —más tu divisa si es
MEP, para valuarla— y el débito directo únicamente desde pesos: menos
conversiones y saltos entre plataformas, menos spreads en el medio. Los caminos
se ordenan de mayor a menor USD final.

Los pills muestran la **mediana real** de las 10 cotizaciones más baratas de cada
tipo. El selector de cotizaciones de arriba arranca en la cotización más cercana
a esa mediana, redondeando hacia arriba.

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
- Textos y links externos: `src/lib/content.js`.

## Licencia

Código bajo licencia **MIT** (ver [LICENSE](LICENSE)).

## Disclaimer

Estimaciones con valores de referencia y comisiones típicas. No es asesoramiento
ni garantía: verificá cada comisión vigente antes de operar.
