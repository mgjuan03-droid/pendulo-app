# Péndulo · Asistente de mensajes

App web para el equipo de recepción de Péndulo Fitness Club: una pestaña por cliente, buscador, respuestas sugeridas por IA (cortas, en burbujas, enfocadas en ventas) y los artes de precios y horarios listos para enviar. Todo se guarda en Supabase y se actualiza en tiempo real para todo el equipo.

Las recepcionistas **no necesitan cuenta de Claude**: entran con correo y contraseña que tú les creas.

## Cómo está armado

| Carpeta | Qué es |
|---|---|
| `web/` | La app (HTML, CSS y JavaScript, sin compilación). Se publica en Vercel. |
| `supabase/migrations/001_init.sql` | Tablas de clientes y mensajes, reglas de seguridad y tiempo real. |
| `supabase/functions/reply/` | Función que llama a la IA. Guarda la llave de Anthropic en el servidor, nunca en el navegador. |
| `supabase/functions/reply/prompt.ts` | **Instrucciones del asistente**: precios, horarios, tono, tácticas de venta. Aquí se edita. |

## Puesta en marcha (una sola vez, ~30 min)

### 1. Supabase
1. Crea un proyecto en https://supabase.com (región sugerida: la más cercana, p. ej. `us-east-1`).
2. **SQL Editor → New query**: pega todo `supabase/migrations/001_init.sql` y dale **Run**.
3. **Authentication → Sign In / Providers**: deja activo *Email* y **desactiva "Allow new users to sign up"**. Así solo entran las cuentas que tú crees.
4. **Authentication → Users → Add user → Create new user**: crea una cuenta por recepcionista (correo + contraseña) y marca *Auto Confirm User*.

### 2. Llave de IA (Anthropic)
1. En https://console.anthropic.com crea una cuenta de empresa, agrega un método de pago y crea una **API key**.
2. Pon un límite de gasto mensual en *Billing → Limits* para evitar sorpresas.

### 3. Función de respuestas
Necesitas la CLI de Supabase (https://supabase.com/docs/guides/cli) en tu computadora:

```bash
supabase login
supabase link --project-ref TU-PROJECT-REF
supabase secrets set ANTHROPIC_API_KEY=tu-llave
# opcional, para elegir otro modelo (más barato: claude-haiku-5-5)
supabase secrets set ANTHROPIC_MODEL=claude-sonnet-5-5
supabase functions deploy reply
```

### 4. Conectar la app
En `web/config.js` pega el **Project URL** y la **anon public key** (Supabase → Project Settings → API). La anon key es pública por diseño; la seguridad la dan las reglas del paso 1.

### 5. Publicar en Vercel
1. Sube esta carpeta a un repositorio de GitHub.
2. En https://vercel.com → **Add New → Project** → elige el repo.
3. **Root Directory: `web`**, Framework: *Other*, sin comando de build. **Deploy**.
4. (Opcional) Conecta un dominio, p. ej. `mensajes.pendulogroup.com`.

## En el teléfono
Abre la dirección de Vercel en el celular y usa **Compartir → Agregar a pantalla de inicio** (iPhone) o **⋮ → Instalar app** (Android). Queda con el ícono de Péndulo como una app.

## Cambios del día a día
- **Precios, horarios o tono**: edita `supabase/functions/reply/prompt.ts` (y `web/faq.js` para la guía) y vuelve a correr `supabase functions deploy reply`.
- **Diseño o funciones de la app**: edita `web/` y sube el cambio a GitHub; Vercel lo publica solo en ~1 minuto y todas lo ven al recargar.
- **Nuevos artes**: reemplaza `web/arte-membresias.png` o `web/arte-paquetes-horarios.png` con el mismo nombre.
- **Quitar acceso**: Supabase → Authentication → Users → elimina o bloquea al usuario.

## Costos aproximados
- Supabase y Vercel: plan gratuito alcanza para empezar.
- Anthropic: se cobra por mensaje generado (centavos de dólar por respuesta). Revisa el consumo en la consola y usa el límite de gasto.

## Notas
- Las tipografías de marca (Obviously Extended / Base Neue) son de pago; la app usa Archivo como sustituto. Si tienen las licencias web, se pueden cargar en `web/style.css`.
- El historial de cada cliente se envía a la IA (últimos 30 mensajes) para mantener el contexto de la conversación.
