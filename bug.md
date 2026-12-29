# Bug Report — ChalaMedia

- **Estado:** Cerrado (validado manualmente en navegador)
- **Versión afectada:** `1.0.0`
- **Fecha:** `2026-11-30` (corregido el `2026-12-02`)
- **Tipo:** Bug progresivo de control de reproducción y detección en el radar de pestañas

---

## 1. Síntomas observados

Durante las pruebas manuales en navegador real sobre un video en reproducción:

1. **Velocidad y saltos funcionan:** cambiar la velocidad (p. ej. `1.50x`) y saltar adelante/atrás (`-10`, `-5`, `+5`, `+10`) sí afecta al video correctamente.
2. **Play / Pausa falla:** el botón central muestra `▶` (como si estuviera pausado) y, al pulsarlo para pausar el video, no se detiene la reproducción y aparece el mensaje `"No se pudo completar la acción."`.
3. **Radar superior vacío:** en la sección **"Pestañas con media"** aparece `"No hay pestañas con audio o video ahora mismo."`, a pesar de existir un video controlable en la pestaña activa.

---

## 2. Causas probables (análisis sobre el código `v1.0.0`)

### A. `src/content/media-controller.js` (`L40-L43`, `L100-L101`, `L118-L119`)
- **Selección de elemento / estado `paused`:** `pickActive()` prioriza por `playing` y tamaño (`score(el)`). Si en la página hay varios `<video>` (p. ej., anuncios, vistas previas o videos ocultos) o si `el.paused` vale `true` al evaluar `toggle`, entra por `await el.play()`, lo que puede disparar `NotAllowedError` o `AbortError` sin gesto de usuario directo en la página.
- **Reproductores personalizados e `<iframe>`:** varios sitios (como YouTube o reproductores embebidos) interceptan `video.pause()`, relanzan `video.play()` de inmediato tras eventos internos o separan el botón de pausa en su UI respecto al `<video>` nativo; otros alojan el reproductor dentro de `<iframe>` externos o sandboxed donde la inyección parcial falla.
- **Captura genérica de errores:** cualquier excepción en `run()` asigna `error = (err && err.name) || 'failed'`, lo cual termina ocultando el error real en el popup.

### B. `src/popup/app.js` (`L27-L30`)
- `errKey(e)` solo mapea `'no-media'`, `'restricted'`, `'pip-unsupported'` y `'pip-gesture'`. Cualquier otro valor (`'NotAllowedError'`, `'AbortError'`, `'failed'`) cae en `'errGeneric'` (`"No se pudo completar la acción."`), sin mostrar ni registrar el detalle (`res.error` / `res.detail`).

### C. `src/background.js` (`L58`, `L92`, `L108`, `L130`)
- **Filtro del radar (`listMediaTabs()`):** actualmente filtra únicamente por `t.audible || (t.mutedInfo && t.mutedInfo.muted)`. Si el reproductor está pausado, silenciado internamente (`video.muted = true` en lugar del mute de la pestaña) o aún no emite audio detectable por el navegador, la pestaña no aparece en la lista aunque `app.js` sí tome la pestaña activa como objetivo del reproductor.
- **Inyección por frames:** aunque `ensureInjected()` y las sondas usan `allFrames: true` (`L92`, `L108`), `mediaCommand()` ejecuta la acción sobre `frameIds: [best.frameId]` (`L130`); si un frame pierde acceso, se recarga o hay frames bloqueados por CSP/sandbox, puede fallar la ejecución puntual.

---

## 3. Plan de diagnóstico y solución (próxima sesión)

1. **Depuración en navegador real:**
   - Inspeccionar en DevTools del popup y del Service Worker el valor exacto de `res.error` y `res.detail` al pulsar Play/Pausa, junto con el elemento elegido por `pickActive()` (`tagName`, `paused`, `readyState`, `currentSrc`, `frameId`).
2. **Mejoras en `src/content/media-controller.js`:**
   - Verificar criterios de `score(el)` para ignorar `<video>` ocultos (`display: none`, `visibility: hidden`, área `0`) o sin fuente activa frente al reproductor principal.
   - Soportar acciones explícitas (`play` / `pause` además de `toggle`) o manejo seguro si `el.play()` rechaza con `NotAllowedError`/`AbortError` (informando código específico en lugar de fallo genérico).
   - Evaluar respaldo en sitios con reproductores personalizados que reanudan tras `pause()`.
3. **Mejoras en `src/background.js` y `src/popup/app.js`:**
   - En el radar, considerar mostrar la pestaña activa cuando tenga media detectada (o indicar claramente por qué no figura como `audible`).
   - Mapear errores específicos (`NotAllowedError`, `AbortError`) en `src/_locales/{es,en}/messages.json` y `errKey()` para mensajes útiles al usuario.
4. **Pruebas y empaquetado:**
   - Añadir casos de regresión en `tests/verify.mjs` cubriendo errores de `play()`/`pause()`, múltiples `<video>` (uno oculto/pausado y otro activo) y mapeo de errores.
   - Ejecutar `npm test && npm run build` y validar en carga descomprimida (`dist/build/ChalaMedia.chromium`).

---

## 4. Causas raíz confirmadas y solución aplicada (`2026-12-02`)

1. **`undefined` en `args` de `chrome.scripting.executeScript`:** en `toggle` y `pip`, `value` era `undefined`, lo que provocaba error de serialización en Chromium MV3 (`Value is unserializable`), mientras que `seek` y `rate` sí funcionaban por recibir números. Corregido normalizando a `null` en `src/background.js`, junto con respaldo al frame principal si `allFrames` falla, re-sonda ante cambio de `frameId` y manejo de `tab-closed`.
2. **Radar vaciado tras 2 segundos:** `listMediaTabs()` filtraba solo por `audible || muted`, y el primer `refresh()` agregaba temporalmente la pestaña activa hasta que el siguiente sondeo la eliminaba. Corregido sondeando la pestaña activa y `targetId` en `listMediaTabs()`, manteniendo pestañas con media pausada o sin audio con insignias específicas (`statusPaused`, `statusSilent`).
3. **Selección de `<video>`/`<audio>` y errores de reproducción:** `src/content/media-controller.js` (ahora `version: 2`) filtra elementos sin fuente, prioriza elementos visibles y con audio, soporta `play`/`pause`/`toggle` (incluyendo `ended`) y mapea `NotAllowedError`, `AbortError` y `NotSupportedError`.
4. **Sincronización del popup y i18n:** `src/popup/app.js` incorpora secuencia monotónica (`mediaSeq`), guardia `state.busy`, protección al arrastrar el deslizador de velocidad, actualización de `#mute-others` y nuevas claves en `src/_locales/{es,en}/messages.json`.
5. **Regresión verificada:** `tests/verify.mjs` ampliado (`22 OK, 0 fallos`) y compilación completada (`dist/build/ChalaMedia.{chromium,firefox}` y paquetes ZIP en `store/paquetes/`).

### Checklist de validación manual (`dist/build/ChalaMedia.chromium`)
- [x] Recargar la extensión descomprimida en `chrome://extensions`.
- [x] Reproducir un video y verificar que el botón central muestra `⏸`, pausa el video al pulsarlo y vuelve a `▶` (y viceversa).
- [x] Verificar que la pestaña sigue visible en **"Pestañas con media"** al pausar o silenciar el video en el reproductor.
- [x] Probar Picture-in-Picture y atajos (`Alt+Shift+P`, `Alt+Shift+I`, `Alt+Shift+M`).
