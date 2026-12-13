# Contribuir a fundwith

Gracias por ayudar a mantener el comparador actualizado. Lo más útil son las
correcciones de **métodos, límites y disponibilidad**.

## Reportar un problema

Abrí un [issue](https://github.com/DanteZulli/fundwith/issues) usando la plantilla
general. Incluí:

- el camino o proveedor afectado;
- el valor que muestra la app y el valor correcto;
- la fuente (página oficial, tarifario o captura);
- el monto en ARS con el que lo probaste, si aplica.

Si es un reporte de usuario y no una fuente oficial, aclaralo: en el sitio se
etiqueta como tal.

## Proponer un cambio

1. Hacé un fork y creá una rama.
2. Mantené el estilo y la estructura existente.
3. Si tocás cálculos, actualizá `test/calc.test.js`.
4. Antes de abrir el PR, corré el gate completo:

```sh
just check
```

5. En el PR explicá qué cambia, por qué y con qué fuente.

## Reglas de mantenimiento

- Los valores por defecto de comisiones son **estimaciones editables** y viven en
  `src/lib/calc.js`. No los dupliques en textos ni en el README.
- Los links y textos de la interfaz viven en `src/lib/content.js`. Si cambia una
  fuente, actualizala ahí y nada más.
- No agregues tablas de comisiones por proveedor: las cotizaciones y los nombres
  vienen de la API.
- Preferí fuentes oficiales. Si el dato sale de un reporte de usuario, indicalo.
