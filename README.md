# parologames

Tu propia web para publicar juegos HTML5: la gente los juega en el navegador o los descarga, y solo tú puedes publicarlos.

- **Portada:** la consola se enciende con el logo parolo; el botón **Entrar** (o la tecla Intro) lleva a la estantería.
- **Estantería** (`/juegos`): cada juego es un cartucho con su etiqueta, del más nuevo al más antiguo, en páginas de 24.
- **Juego** (`/juegos/<nombre>`): el juego se carga solo al pulsar **Jugar**, aislado en un origen aparte. Tiene pantalla completa y botón **Descargar**.
- **Panel privado** (`/panel` por defecto): contraseña + código de verificación (2FA). Desde ahí subes, editas, ocultas y eliminas juegos.

Más detalles en [ARCHITECTURE.md](ARCHITECTURE.md) (cómo está hecho), [docs/DEPLOY.md](docs/DEPLOY.md) (cómo ponerlo en internet), [deploy/cloudflare.md](deploy/cloudflare.md) (protección contra ataques) y [SECURITY.md](SECURITY.md) (qué protege y qué no).

## Requisitos

- Node.js 24 o superior (incluye SQLite, no hace falta instalar una base de datos).
- Para producción: un servidor con Docker y un dominio (mejor dos: uno para la web y otro para los juegos).

## Arrancarlo en tu ordenador

```bash
npm install
```

```bash
npm run setup-admin
```

Te pide una contraseña (mínimo 12 caracteres) y te enseña un código QR en texto (`otpauth://…`) y una clave. Añádela a tu app de autenticación (Google Authenticator, Aegis, 1Password…) y escribe el código de 6 dígitos para confirmar. La clave solo se muestra una vez.

```bash
npm run seed-demo
```

Opcional: crea tres juegos de ejemplo («Demo: …») para ver la web con contenido. Puedes borrarlos desde el panel.

```bash
npm start
```

- Web: http://localhost:3000
- Juegos (origen aislado): http://127.0.0.1:3001
- Panel: http://localhost:3000/panel

## Variables de entorno

Copia `.env.example` a `.env` y rellénalo. En local todo tiene valores por defecto; en producción estas son obligatorias:

| Variable | Para qué |
|---|---|
| `NODE_ENV=production` | Activa cookies seguras, HSTS y confianza en el proxy. |
| `SITE_ORIGIN` | La dirección pública de la web, p. ej. `https://parologames.com`. |
| `GAMES_ORIGIN` | La dirección desde la que se sirven los juegos. Tiene que ser otro origen, p. ej. `https://parolo-play.com`. |
| `IP_HASH_SALT` | Texto aleatorio largo para anonimizar IPs en los registros. Genéralo con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `ADMIN_PATH` | Ruta del panel. Cámbiala por algo difícil de adivinar. |
| `TRUST_PROXY` | Número de proxies delante (Caddy + Cloudflare). |
| `MAX_BUILD_MB`, `MAX_DOWNLOAD_MB`, `MAX_COVER_MB` | Límites de subida. |

La contraseña y la clave 2FA **no** van en `.env`: `npm run setup-admin` las guarda en la base de datos (la contraseña, solo como hash scrypt). Por eso la base de datos y sus copias son material sensible.

## Publicar un juego

1. Exporta tu juego para la web (Unity WebGL, Godot HTML5, Phaser, JS…) y comprímelo en un **ZIP** con `index.html` en la raíz (o dentro de una única carpeta).
2. Entra en el panel → **Subir juego**: título, frase corta, descripción, portada vertical (3:4) y el ZIP.
3. Opcional: una **descarga aparte** en ZIP (por ejemplo, la versión de escritorio). Si no la subes, la gente descarga la versión web.
4. Publicado u oculto, y si quieres destacarlo en la portada.

## Juegos alojados fuera (Unreal)

Un juego demasiado grande para el repositorio lleva en `games-dist/catalog.json` `"external": "https://…"` en lugar de `"zip"`, con `"webMb"` (lo que se descarga al jugar) y, si hace falta, `"requires"` (una frase con lo que necesita). **Jugar** abre esa dirección en la misma pestaña, sin iframe: los juegos de Unreal necesitan una página con COOP y COEP.

## Descarga aparte (versión de escritorio)

En `games-dist/catalog.json`, un juego puede llevar `"download": "<archivo>.zip"`: ese ZIP se ofrece en el botón **Descargar versión de escritorio** en lugar del ZIP de la versión web. Con `"onlineOnly": true` no hay botón de descarga: para juegos hechos con módulos de JavaScript, que no arrancan abriendo el archivo con doble clic.

Otros campos opcionales de cada juego: `cover` (portada vertical 3:4, sin texto), `hero` (panorámica 16:9 del escaparate), `tone` (la luz que da a la web: `pitch`, `amethyst`, `sky` o `ember`), `controls` (`[{ "keys": ["W", "S"], "action": "Acelerar y frenar" }]`), `genres`, `screenshots`, `trailer` y `changelog`.

En `games-dist/proximamente.json` van los juegos en desarrollo: `title`, `tagline`, `description`, `engine`, `image`, `phase` (`idea`, `prototipo`, `desarrollo` o `pruebas`) y, si se quiere, `progress` (0 a 100).

El diseño público está en `public/css/parolo.css` (los tokens van al principio) y el panel de administración sigue en `public/css/site.css`.

Palco de Honor tiene versión para Windows (10 y 11): un `.exe` sin instalación que incrusta el juego y lo muestra con WebView2 (el motor Edge de Windows). Para regenerarla después de cambiar `games-dist/palco-de-honor.zip`:

```bash
desktop/palco-de-honor/build.sh
```

Necesita Go 1.24 o superior, Python 3 y `zip`/`unzip`. Escribe `games-dist/palco-de-honor-windows.zip`.

## Pruebas

```bash
npm test
```

Ejecuta las pruebas unitarias y de integración (autenticación, 2FA, CSRF, permisos del panel, subida y validación de ZIP, aislamiento del origen de juegos, cabeceras de seguridad, límites de peticiones, copias de seguridad).

```bash
npm run load-test -- --url http://localhost:3000
```

Prueba de carga contra tu propio servidor. Ver [docs/LOAD-TEST.md](docs/LOAD-TEST.md).

## Copias de seguridad

```bash
npm run backup
```

```bash
npm run restore -- <copia> --yes
```

Detalles, cifrado y copia fuera del servidor en [docs/DEPLOY.md](docs/DEPLOY.md).

## Cuentas y partidas guardadas

Es opcional y solo aparece si están las dos claves de Google y, en producción, también Upstash (sin él las partidas se perderían en cada reinicio).

1. **Upstash**: crea una base de datos Redis gratuita y pega su REST URL y su REST TOKEN en `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` del servicio `parologames` en Render.
2. **Google** (console.cloud.google.com → Google Auth Platform): crea un cliente de tipo «Aplicación web» con el URI de redirección autorizado `https://parologames.onrender.com/entrar/google/vuelta`, publica la aplicación y pega el ID y el secreto en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.

Solo se piden los permisos `openid profile`. Se guarda un código derivado del identificador de Google, el nombre de pila y las partidas; nunca el correo.

Para que un juego se copie a la cuenta, su entrada de `games-dist/catalog.json` dice dónde guarda la partida en el navegador:

```json
"saves": { "keys": ["mi-juego-partida"], "prefixes": ["mijuego_"], "unity": false }
```

`unity: true` copia los archivos que Unity guarda en IndexedDB. La ficha lee y escribe esas claves con una página puente del origen de juegos (`/nube/:id`, `src/services/bridge.js`); la lógica está en `public/js/cloud.js`. Si cambias el nombre de una clave dentro del juego, cámbialo también aquí.
