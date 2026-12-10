# Contribuir a fundwith

Gracias por ayudar a mantener el comparador actualizado. Las correcciones más
útiles son las de **comisiones, límites y disponibilidad de cada proveedor**.

## Reportar un problema

Abrí un [issue](https://github.com/DanteZulli/fundwith/issues) e incluí:

- el camino o proveedor afectado;
- el valor que muestra la app y el valor correcto;
- la fuente (página oficial, tarifario o captura de la app);
- el monto en ARS con el que lo probaste, si aplica.

Si es un reporte de usuario y no una fuente oficial, aclaralo: en el sitio se
etiquetan como tales.

## Proponer un cambio

1. Hacé un fork y creá una rama.
2. Mantené el estilo y la estructura existente.
3. Si tocás cálculos, actualizá `test.js`.
4. Antes de abrir el PR, verificá:

```sh
node test.js
npm run build
```

5. En el PR explicá qué cambia, por qué y con qué fuente.

## Fuentes

Preferí siempre fuentes oficiales del proveedor. Si el dato sale de un reporte de
usuario, indicalo en el texto y en la fuente de la tarjeta. No agregues comisiones
sin una referencia verificable.
