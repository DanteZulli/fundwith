# fundwith

¿Cómo conviene fondear Interactive Brokers desde Argentina? Compara en vivo los
caminos posibles con las cotizaciones de [comparadolar.ar](https://comparadolar.ar)
y las tasas oficiales del BCRA, estima el costo de cada uno y muestra el que más
USD te deja.

## Caminos comparados

| Camino | Qué hace |
| --- | --- |
| `Crypto USDC → IBKR` | Comprás USDC con pesos y los depositás en IBKR (comisión del exchange + red + conversión zerohash). |
| `CCL → ACH → IBKR` | Depositás pesos en una billetera con cuenta en EE.UU. (Global66, Wallbit, GrabrFi…) a cotización CCL y enviás por ACH a IBKR. |
| `CCL → SWIFT → ACH → IBKR` | El banco argentino gira tus dólares a un banco de EE.UU. y de ahí por ACH a IBKR. |
| `Pesos → SafetyPay → IBKR` | Depósito directo vía SafetyPay (2% sobre CCL + 2 USD). |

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

```sh
just run    # astro dev en http://localhost:4321
just test   # node test.js — lógica de cálculo
just build  # genera dist/
```

Requiere Node 20+. Sin backend: es un sitio estático que llama a las APIs
desde el navegador.

## Datos

- Cotizaciones: `https://api.comparadolar.ar/{usd,usdc}` (CORS `*`, refresco ~5 min).
- Tasas oficiales: API estadísticas del BCRA (minorista y mayorista de referencia).
- Conversión a CCL y comisiones: [Wallbit · Fondear IBKR](https://wallbit.io/es/blog/fund-ibkr-from-argentina),
  [Wallbit · Precios](https://wallbit.io/es/pricing),
  [Wallbit · Depósitos desde Argentina](https://help.wallbit.io/es/articles/10004412-cuanto-cuesta-depositar-usd-en-wallbit-desde-argentina),
  [Global66 · Fondea tu broker](https://www.global66.com/ar/fondea-tu-broker/),
  [GrabrFi · Costos](https://help.grabrfi.com/es/content/lista-completa-de-costos),
  [BBVA · Tarifario](https://www.bbva.com.ar/tablas/comision.pdf) y
  [Galicia · Tarifario internacional](https://www.galicia.ar/content/dam/galicia/emails/personas/comisiones-minoristas/Tarifario_transferencias_Internacionales_personas_100426.pdf).
- Reportes de usuario de r/merval: se usan solo como referencia y están etiquetados
  como tales en las fuentes de cada tarjeta.
- Comisiones y porcentajes (USDC, ACH, SWIFT, SafetyPay) son **modelados**: se
  pueden editar en cada tarjeta y tienen tips con la fuente.

## Disclaimer

Estimaciones con valores de referencia y comisiones típicas; no es asesoramiento
ni garantía. Verificá cada comisión vigente antes de operar.
