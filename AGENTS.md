# AGENTS.md

Guía corta para agentes que tocan este repo.

## Antes de cambiar código

1. Leé `README.md`.
2. Corré `just check`. Ese comando corre tests, gate de cobertura y build.
3. Si el cambio toca cálculos, agregá o ajustá un test en `test/calc.test.js`.

## Reglas

- **Lógica pura** en `src/lib/calc.js`. No metas DOM ahí.
- **Textos y links** en `src/lib/content.js`. Si cambia una fuente, se actualiza
  solo en ese archivo.
- **Comisiones por defecto** en `src/lib/calc.js` (`DEFAULT_PARAMS`). Son
  estimaciones editables; no las repitas en textos ni en el README.
- **Proveedores y cotizaciones** vienen de la API. No hardcodees tablas de
  proveedores ni ejemplos con valores.
- **DOM e inputs** en `src/scripts/app.js`. Los inputs aceptan coma o punto y
  conservan el cursor; no los reemplaces por `type="number"`.
- **Estilos** en `src/styles/global.css`. Los resultados negativos se muestran en
  rojo con la clase `.neg`; no cambies el signo ni el valor.
- **Deploy** automático en Cloudflare Workers al pushear a `main`. No agregues
  configuración de Pages ni un workflow de deploy.
- **Dependencias**: evitá agregar. Los iconos son SVG inline a propósito.

## Comandos

```sh
just run        # dev server
just test       # tests
just coverage   # tests + cobertura
just links      # chequeo de links externos
just check      # gate completo
just build      # build estático
just deploy     # deploy manual (normalmente no hace falta)
```
