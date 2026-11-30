# Ficha — Microsoft Edge Add-ons

**Nombre:** ChalaMedia
**Categoría:** Productividad
**Idiomas:** Español (predeterminado), English
**Paquete:** `store/paquetes/ChalaMedia_1.0.0.edge.zip`

## Descripción corta (≤132)
Radar de pestañas con audio y video: silencia, enfoca y controla velocidad, saltos y Picture-in-Picture. 100 % local.

## Descripción larga
ChalaMedia te muestra de un vistazo qué pestañas están reproduciendo audio o video y te da control directo sobre ellas, sin salir de la pestaña en la que trabajas.

- Lista de pestañas con media (título, dominio, favicon, estado).
- Enfocar con un clic, silenciar/activar individualmente o silenciar todas las demás.
- Play/Pausa, saltos de 5 s y 10 s, velocidad 0.5x–3.0x (presets 1x, 1.25x, 1.5x, 2x) y velocidad recordada por dominio.
- Picture-in-Picture.
- Atajos: Alt+Shift+P, Alt+Shift+I, Alt+Shift+M.
- Sin telemetría, sin servidores, sin dependencias. Parte de la Suite Chala.

## Justificación de permisos
| Permiso | Justificación |
|---|---|
| `tabs` | Detectar qué pestañas emiten audio, leer título/dominio/favicon, enfocar y silenciar. |
| `scripting` | Inyectar bajo demanda un script que controla el `<video>`/`<audio>` de la pestaña elegida. |
| `storage` | Guardar la preferencia de recordar velocidad y la velocidad por dominio (local). |
| Host `http(s)://*/*` | Requerido por `scripting` para actuar sobre cualquier sitio con media; solo se usa tras una acción del usuario. |

**Uso de datos:** no se recopila ni transmite ningún dato. Política: PRIVACY.md.
**Código remoto:** ninguno.
