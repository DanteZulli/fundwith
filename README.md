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

¿Cómo conviene fondear Interactive Brokers desde Argentina? **fundwith** compara
en vivo los caminos posibles con las cotizaciones de
[comparadolar.ar](https://comparadolar.ar) y las tasas oficiales del BCRA, estima
el costo de cada uno y muestra cuántos USD te quedan al llegar a IBKR.

## Qué hace

- **Cotizaciones en vivo** de dólar Oficial, MEP, CCL, Cripto y USDC.
- **Caminos comparados** con la misma moneda de salida: USD en IBKR.
- **Comisiones editables**: cada tarjeta permite ajustar el costo de tu wallet,
  exchange o banco.
- **Comparación clara**: el ganador queda en 0% y el resto muestra cuánto pierde
  frente al mejor camino y frente al bruto sin comisiones.
- **Fuentes por camino**, incluyendo reportes de usuarios etiquetados como tales.
- **Sin backend**: sitio estático que consulta APIs públicas desde el navegador.

## Caminos comparados

| Camino | Qué hace |
| --- | --- |
| `Crypto USDC → IBKR` | Comprás USDC con pesos y los depositás en IBKR (comisión del exchange + red + conversión zerohash). |
| `CCL → ACH → IBKR` | Depositás pesos en una billetera con cuenta en EE.UU. (Global66, Wallbit, GrabrFi…) a cotización CCL y enviás por ACH a IBKR. |
| `CCL → SWIFT → ACH → IBKR` | El banco argentino gira tus dólares a un banco de EE.UU. y de ahí por ACH a IBKR. |
| `Pesos → SafetyPay → IBKR` | Depósito directo vía SafetyPay (2% sobre CCL + 2 USD). |

## Cómo se calcula

Los caminos con wallet o banco en EE.UU. arrancan directamente desde **CCL**, no
desde MEP. Si en cambio partís de dólares locales (MEP u Oficial) y los depositás
en una billetera que convierte y envía desde EE.UU., pagás el spread MEP→CCL en
esa conversión. Ese spread se muestra en las aclaraciones y se recalcula con las
cotizaciones en vivo.

Las cotizaciones se toman solo de la ruta limpia (sin `stale` ni `conditions`).
Los pills y los valores por defecto son la **mediana** de las 10 cotizaciones más
baratas de cada tipo; en cada tarjeta se puede elegir otra cotización o escribir
un precio a mano. El ganador es el camino con más USD finales; cada tarjeta
muestra la pérdida frente al mejor camino (0% para el ganador) y frente al bruto
sin costos, y despliega sus fuentes.

Las tarjetas muestran **comisiones base**: la cotización publicada + red/retiro/
conversión. No siempre incluyen la comisión propia del broker o exchange, así que
conviene comparar el costo total y elegir el proveedor más barato. Por ejemplo,
Global66 cobra 0% de ACH (el costo va en su cotización CCL), ARQ ~0,5%
(≈5 USD por 1.000) y Fiwind 0% (solo ~0,50 USD de red): una cotización más baja
puede terminar rindiendo menos después de las comisiones. Cada comisión es un
input editable en su tarjeta.

## Desarrollo

Requiere Node 20+.

| Comando | Qué hace |
| --- | --- |
| `just run` | Servidor local en `http://localhost:4321` |
| `just test` | Verifica la aritmética de los caminos con `node test.js` |
| `just build` | Build estático de producción en `dist/` |

También podés usar npm directamente:

```sh
npm install    # instalar dependencias
npm run dev    # servidor local con recarga
npm run build  # build de producción en dist/
node test.js   # tests de la lógica de cálculo
```

## Deploy

Sitio estático en **Cloudflare Workers Static Assets** desde `dist/`:

```sh
npm run build
npx wrangler deploy
```

La configuración vive en [`wrangler.jsonc`](wrangler.jsonc). Producción:
<https://fundwith.dantezulli2004.workers.dev/>.

## Estructura

```text
src/lib/calc.js       # lógica pura de cálculo (sin DOM)
src/scripts/app.js    # render, inputs, selector de cotizaciones y refresh
src/pages/index.astro # página principal
src/styles/global.css # estilos
test.js               # self-check de la aritmética
```

## Datos y fuentes

- Cotizaciones: `https://api.comparadolar.ar/{usd,usdc}` (CORS `*`, refresco ~5 min).
- Tasas oficiales: API de estadísticas del BCRA (minorista y mayorista de referencia).
- Conversión a CCL y comisiones: [Wallbit · Fondear IBKR](https://wallbit.io/es/blog/fund-ibkr-from-argentina),
  [Wallbit · Precios](https://wallbit.io/es/pricing),
  [Wallbit · Depósitos desde Argentina](https://help.wallbit.io/es/articles/10004412-cuanto-cuesta-depositar-usd-en-wallbit-desde-argentina),
  [Global66 · Fondea tu broker](https://www.global66.com/ar/fondea-tu-broker/),
  [GrabrFi · Costos](https://help.grabrfi.com/es/content/lista-completa-de-costos),
  [BBVA · Tarifario](https://www.bbva.com.ar/tablas/comision.pdf) y
  [Galicia · Tarifario internacional](https://www.galicia.ar/content/dam/galicia/emails/personas/comisiones-minoristas/Tarifario_transferencias_Internacionales_personas_100426.pdf).
- Reportes de usuario de r/merval: se usan solo como referencia y están
  etiquetados como tales en las fuentes de cada tarjeta.
- Comisiones y porcentajes (USDC, ACH, SWIFT, SafetyPay) son **modelados**: se
  pueden editar en cada tarjeta y tienen tips con la fuente.

## Contribuir

Ver [CONTRIBUTING.md](CONTRIBUTING.md). Si encontrás una comisión desactualizada,
abrí un issue con el proveedor, el valor correcto y la fuente.

## Licencia

Código bajo licencia **MIT** (ver [LICENSE](LICENSE)).

## Disclaimer

Estimaciones con valores de referencia y comisiones típicas; no es asesoramiento
ni garantía. Verificá cada comisión vigente antes de operar.
