# Ficha — Mozilla Add-ons (AMO)

**Nombre:** ChalaMedia
**Slug:** chalamedia · **ID:** `chalamedia@chaladev.site`
**Categoría:** Reproductores de audio y video / Productivity
**Licencia:** MIT
**Paquete:** `store/paquetes/ChalaMedia_1.0.0.firefox.zip` (Firefox ≥ 113)

## Resumen (≤250)
Radar de pestañas con audio y video: silencia, enfoca y controla velocidad, saltos y Picture-in-Picture. 100 % local, sin telemetría.

## Descripción
Ver `ficha-tienda.md`.

## Notas para el revisor
- Sin dependencias, sin minificar ni ofuscar: el código del ZIP es idéntico a `src/` salvo `manifest.json` (añade `browser_specific_settings` y `background.scripts`).
- Reproducir: `node tools/make-mv3.mjs` (Node ≥ 22) tras `node tools/generate-icons.mjs`.
- `data_collection_permissions.required = ["none"]`: no se recopilan datos.
- Permisos: `tabs`, `scripting`, `storage` + hosts `http(s)://*/*` para inyección bajo demanda tras acción del usuario.
- `background.scripts` carga `config.js` antes de `background.js` (Firefox no admite `importScripts`).
- Picture-in-Picture puede requerir gesto del usuario en la página.
