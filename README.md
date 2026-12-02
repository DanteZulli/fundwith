# fundwith

¿Cómo conviene fondear Interactive Brokers desde Argentina? Compara en vivo los
caminos posibles con las cotizaciones de [comparadolar.ar](https://comparadolar.ar)
y las tasas oficiales del BCRA, estima el costo de cada uno y muestra el que más
USD te deja.

## Caminos comparados

| Camino | Qué hace |
| --- | --- |
| `Crypto USDC → IBKR` | Comprás USDC con pesos y los depositás en IBKR (red + conversión zerohash). |
| `MEP → ACH → IBKR` | Comprás MEP, los movés a una billetera con cuenta en EE.UU. (Wallbit, GrabrFi, Global66…) y ACH a IBKR. |
| `MEP → SWIFT → banco EE.UU. → IBKR` | El banco gira tus MEP a un banco de EE.UU. y de ahí por ACH. |
| `Pesos → SafetyPay → IBKR` | Depósito directo vía SafetyPay (2% sobre CCL + 2 USD). |

Las cotizaciones se toman solo de la ruta limpia (sin `stale` ni `conditions`).
El ganador es el camino con más USD finales; cada tarjeta muestra la pérdida
respecto del teórico (sin costos) y despliega sus fuentes.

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
- Comisiones y porcentajes (haircut, ACH, SWIFT, SafetyPay) son **modelados**: se
  pueden editar en cada tarjeta y tienen tips con la fuente.

## Disclaimer

Estimaciones con valores de referencia y comisiones típicas; no es asesoramiento
ni garantía. Verificá cada comisión vigente antes de operar.
