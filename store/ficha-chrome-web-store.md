# Ficha — Chrome Web Store

**Nombre:** ChalaMedia
**Categoría:** Productividad (herramientas)
**Paquete:** `store/paquetes/ChalaMedia_1.0.0.chromium.zip` (también válido para Brave, Vivaldi y Opera Add-ons)

## Resumen (≤132)
Radar de pestañas con audio y video: silencia, enfoca y controla velocidad, saltos y Picture-in-Picture. 100 % local.

## Descripción detallada
Ver `ficha-tienda.md` (mismo texto). Resumen: radar de pestañas con media, silenciado rápido, control de reproducción (Play/Pausa, ±5 s/±10 s, 0.5x–3.0x, PiP) y atajos de teclado.

## Pestaña «Prácticas de privacidad»
- **Propósito único:** Detectar pestañas con audio/video y controlar su reproducción.
- **`tabs`:** listar pestañas con audio, enfocar y silenciar.
- **`scripting` + hosts `http(s)://*/*`:** inyectar bajo demanda el controlador de media en la pestaña elegida por el usuario.
- **`storage`:** guardar ajustes y velocidad por dominio, solo en local.
- **Código remoto:** No. **Datos de usuario recopilados:** Ninguno.
- Certificar: no se venden datos, no se usan para fines ajenos, no se usan para solvencia crediticia.
- **URL de política:** https://github.com/joelchala/ChalaMedia/blob/main/PRIVACY.md
