# ChalaMedia

**Radar de pestañas con audio y video + control directo de reproducción.** Parte de la **Suite Chala**. 100 % local, sin telemetría, **cero dependencias**.

*English: tab radar for audio/video tabs with direct playback control. Zero dependencies, fully offline.*

![logo](store/logo-300x300.png)

## Funciones

- **Radar de pestañas**: lista las pestañas con audio/video (título, dominio, favicon), enfoca con un clic, silencia/activa individualmente o silencia todas las demás. La pestaña activa y la seleccionada siguen listadas aunque su media esté en pausa o sin audio.
- **Control de `<video>` / `<audio>`**: Play/Pausa, saltos ±5 s / ±10 s, velocidad (`1x`, `1.25x`, `1.5x`, `2x` + slider `0.5x–3.0x`), recordar velocidad por dominio y **Picture-in-Picture**. Recorre Shadow Roots abiertos e iframes.
- **Atajos** (configurables en la página de atajos del navegador): `Alt+Shift+P` play/pausa · `Alt+Shift+I` PiP · `Alt+Shift+M` silenciar las demás.
- Interfaz bilingüe (ES/EN), tema Negro/Gris/Naranja/Blanco.

## Tiendas (estado al 14/12/2026)

- [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/hcloclfmbnnobcpjbdeeegembpfpghlf): publicada (`1.0.0`).
- [Mozilla Firefox Add-ons](https://addons.mozilla.org/firefox/addon/chalamedia/) (publicada, `1.0.0`).
- [Opera Add-ons](https://addons.opera.com/developer/) *(`1.0.0` enviada, en moderación)*.
- Chrome Web Store: sin enviar (cupo de la cuenta lleno).

## Cambios sin publicar

Las tiendas tienen la `1.0.0` enviada antes de esta corrección (02/12/2026); falta subir versión y reenviar. Detalle en [bug.md](bug.md).

- Play/Pausa vuelve a funcionar y muestra mensajes de error específicos.
- El radar ya no se vacía a los 2 segundos.
- Se prioriza el `<video>` visible y con audio.

## Requisitos y comandos

Node.js `>=22`. Sin `npm install`: no hay dependencias.

```bash
npm run icons   # genera src/icons/*.png y store/*.png
npm test        # suite integral (node:assert)
npm run build   # dist/build/ + ZIP en store/paquetes/
npm run clean
```

Salidas: `store/paquetes/ChalaMedia_1.0.0.{chromium,edge,firefox}.zip`. El ZIP `chromium` sirve para Chrome, Brave, Vivaldi y Opera. Guía de carga en [dist/README.md](dist/README.md).

## Permisos

| Permiso | Uso |
|---|---|
| `tabs` | Leer título, URL, `audible` y `mutedInfo`; enfocar y silenciar pestañas |
| `scripting` | Inyectar bajo demanda el controlador de media |
| `storage` | Guardar ajustes y velocidad por dominio (`storage.local`) |
| `host_permissions` http/https | Necesario para que `scripting` pueda actuar sobre las pestañas con media |

Detalle en [PRIVACY.md](PRIVACY.md).

## Estructura

```
src/        MV3 (background, config, content, popup, _locales, icons)
tools/      generate-icons.mjs · make-mv3.mjs · make-mv3.sh · make-clean.sh
tests/      verify.mjs
store/      fichas y activos para Edge, Chrome y Firefox AMO
docs/       documentación local bilingüe
```

## Suite Chala

| Extensión | Enfoque |
|---|---|
| ChalaBlock | Bloqueo de contenido |
| ChalaVPN | Privacidad de red |
| ChalaDev | Herramientas de desarrollo |
| ChalaCookiesEdit | Edición de cookies |
| ChalaReader | Lectura limpia |
| ChalaScrape | Extracción de datos |
| ChalaTabs | Gestión de pestañas |
| ChalaVoice | Voz |
| **ChalaMedia** | **Radar y control de audio/video** |

## Licencia

MIT © Joel Rafael Chala García / Coposys SRL — ver [LICENSE.txt](LICENSE.txt).
