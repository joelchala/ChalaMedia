# dist — compilación de ChalaMedia

`dist/version` es la **única fuente de la versión** de compilación (`1.0.0`). `dist/build/` contiene las salidas descomprimidas (ignorado por git).

```bash
npm run icons   # genera iconos PNG
npm run build   # dist/build/ChalaMedia.chromium/, ChalaMedia.firefox/ y los 3 ZIP en store/paquetes/
```

## Cargar descomprimida

| Navegador | Pasos |
|---|---|
| Chrome / Brave / Vivaldi / Opera | `chrome://extensions` (o `opera://extensions`) → activar *Modo desarrollador* → *Cargar descomprimida* → `dist/build/ChalaMedia.chromium` |
| Edge | `edge://extensions` → *Modo de desarrollador* → *Cargar descomprimida* → `dist/build/ChalaMedia.chromium` |
| Firefox | `about:debugging#/runtime/this-firefox` → *Cargar complemento temporal…* → `dist/build/ChalaMedia.firefox/manifest.json` |

## Actualización manual

1. `git pull` y `npm run build`.
2. En la página de extensiones pulsa *Recargar* sobre ChalaMedia (Firefox: recarga el complemento temporal).

---

# dist — ChalaMedia build output (EN)

`dist/version` is the single build-version source. Run `npm run build`, then load `dist/build/ChalaMedia.chromium` unpacked (Firefox: `dist/build/ChalaMedia.firefox/manifest.json` as a temporary add-on). To update: pull, rebuild and click *Reload* on the extension.
