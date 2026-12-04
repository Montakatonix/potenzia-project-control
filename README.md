# Project Control

Panel único para llevar varios proyectos con colaboradores y agentes IA: en qué fase está cada uno,
qué falta, quién tiene cada tarea, qué te toca hoy, qué está bloqueado y cuánto falta para lanzar.

Interfaz en español. Next.js 15 (App Router) · TypeScript estricto · Tailwind v4 · Supabase (Postgres + Auth + RLS).

---

## 1. Cómo ejecutarlo

```bash
npm install
cp .env.example .env.local     # rellena las dos variables de Supabase
npm run dev                    # http://localhost:3000
```

Antes de entrar hay que crear el esquema. En el panel de Supabase, **SQL Editor**, pega y ejecuta:

```
supabase/migrations/20260909_0001_init.sql
supabase/migrations/20260911_0002_integridad.sql
supabase/migrations/20260911_0003_borrados.sql
```

Las tres, en ese orden. Requieren PostgreSQL 15 o superior (`ON DELETE SET NULL` con lista de
columnas). Supabase usa PostgreSQL 17. La segunda corrige integridad, verificación, primer acceso e importación;
está explicada en `docs/CORRECCIONES.md`.

O con la CLI de Supabase, desde la raíz del proyecto:

```bash
supabase db push
```

Después:

1. Abre `http://localhost:3000` → te lleva a `/acceso`.
2. **Crear cuenta** con correo y contraseña. Si tu proyecto de Supabase exige confirmación por
   correo, confirma y vuelve a entrar.
3. Al primer acceso se crean automáticamente tu espacio de trabajo, tu ficha de responsable y las
   tres plantillas iniciales (ecommerce, SaaS, web de servicios).

Otros comandos:

```bash
npm test        # 35 pruebas del núcleo de dominio
npm run typecheck
npm run build
```

## 1b. Publicarlo en una URL

Los pasos, el reparto de tareas y los costes están en `docs/DESPLIEGUE.md`. Resumen: Vercel Hobby
(0 USD) más Supabase, gratis en una organización nueva o 10 USD/mes en la organización Pro actual.

## 2. Cómo se usa

- **Panel**: tarjetas de proyecto con estado, fase actual, dos barras de progreso (construcción y
  lanzamiento), tareas verificadas sobre el total, próxima acción con responsable, bloqueo principal,
  última actividad y enlaces. Búsqueda y filtros por estado, responsable y bloqueos.
- **Proyecto**: resumen, fases (personalizables por proyecto), Kanban, lista de tareas con filtros,
  carga por responsable, historial, integraciones y configuración.
- **Tarea**: verificación firmada, dependencias, checklist, evidencias, edición y borrado.
- **Lo que me toca**: tus tareas accionables de todos los proyectos, vencidas, lo que tienes que
  revisar, lo que desbloquea a otros y qué está en espera. El mismo desplegable sirve para ver la
  agenda de cualquier colaborador o agente.
- **Plantillas**: crear proyecto desde plantilla y guardar un proyecto como plantilla.
- **Responsables**: personas y agentes. No necesitan cuenta.

## 3. Cómo se calcula el progreso

```
progreso = Σ peso(tareas completadas Y verificadas) / Σ peso(tareas del conjunto) × 100
```

- «En revisión» no cuenta. «Completada» sin verificar tampoco: se muestra en ámbar como pendiente
  de verificar.
- Marcar todo el checklist no completa la tarea. Cerrar un issue o fusionar una PR tampoco:
  mueven la tarea a revisión y quedan como evidencia.
- Se guarda quién verificó y cuándo. Trabajando en solitario puedes verificar tus propias tareas.
- Cambiar el peso de una tarea ya verificada retira la verificación, porque los criterios cambian.
- Sin tareas se muestra «Sin tareas», nunca 0 % ni 100 %.
- Construcción y lanzamiento van por separado, y hay progreso por fase. Una tienda puede tener el
  código al 100 % y el lanzamiento al 0 % porque falta proveedor, catálogo y prueba de compra.
- Altas, bajas y cambios de peso se registran en el historial como cambio de alcance.

## 4. Pruebas ejecutadas

**Núcleo de dominio — `npm test` — 39 de 39 correctas.**

| Área | Qué se comprueba |
| --- | --- |
| Progreso | En revisión no cuenta · completada sin verificar no cuenta · pondera por peso · construcción y lanzamiento separados · caso tienda 100 %/0 % · «Sin tareas» · progreso por fase · delta de alcance |
| Dependencias | Autociclo · ciclo directo · ciclo indirecto A→B→C→A · tarea que no puede empezar · completar sin verificar no libera · recuento de desbloqueos · orden topológico |
| Lo que me toca | Vencida gana a crítica sin fecha · desbloquear a otros sube posición · separación de accionables, vencidas, revisión, espera y bloqueadas · misma vista para agentes · sin accionables no recomienda nada |
| Plantillas | Estructura y dependencias conservadas · estados reiniciados · sin fechas, responsables ni verificaciones copiadas · reasignación de responsable · dependencias huérfanas descartadas · coherencia de las tres plantillas iniciales |
| Integraciones | Importar dos veces no duplica · duplicados dentro del lote · cambio externo es actualización, no alta · issue cerrado y PR fusionada van a revisión, nunca a completada · mapeo de listas de Trello |
| Mensajes de importación | Actualizar registros externos no se anuncia como cambio de tareas internas · manual y automática se distinguen · sin novedades no inventa revisiones |

**Esquema en Postgres real — 40 comprobaciones y 5 rondas de concurrencia.**

Ejecutar todo junto: `sudo -u postgres bash supabase/tests/run.sh`. El runner cuenta cada
comprobación; este es su resumen literal en la última ejecución:

```
=== 01_schema: 10 comprobaciones correctas ===
=== 02_integridad: 18 comprobaciones correctas ===
=== 04_borrados: 12 comprobaciones correctas ===
OK  intento 1..5: 3 elementos, 3 tareas, 0 huérfanas
===================== RESUMEN =====================
  01_schema: 10 comprobaciones
  02_integridad: 18 comprobaciones
  04_borrados: 12 comprobaciones
  03_concurrencia: 5 rondas con dos conexiones simultáneas
  TOTAL: 40 comprobaciones SQL + 5 rondas de concurrencia
===================================================
```

Ejecutado contra PostgreSQL 16 con un sustituto local de `auth.uid()`:

```bash
psql -v ON_ERROR_STOP=1 -d <db> \
  -f supabase/tests/00_harness.sql \
  -f supabase/migrations/20260909_0001_init.sql \
  -f supabase/tests/01_schema.test.sql
```

Resultado de `01_schema`: la restricción impide verificar sin completar · exige motivo de bloqueo · rechaza pesos
fuera de 1/2/3/5/8 · el trigger rechaza dependencias circulares y autodependencias · la clave única
evita duplicados al reimportar · el porcentaje sale 63 % con una tarea de peso 5 verificada y una de
peso 3 en revisión · **RLS**: otro usuario no ve, no modifica y no inserta en el espacio ajeno.

Resultado de `02_integridad` (18 comprobaciones, dos usuarios): se rechazan fase de otro proyecto,
responsable y verificador de otro espacio, actividad e integración cruzadas, vínculo externo a tarea
de otro proyecto y dependencia entre proyectos · la verificación se retira con motivo y queda en el
historial al cambiar criterios, checklist o dependencias, y **no** se retira al marcar un punto ·
`ensure_workspace` es idempotente y la base de datos impide un segundo espacio principal ·
importar dos veces no crea tareas duplicadas · un lote con un elemento inválido revierte entero ·
importar en un proyecto ajeno se rechaza.

Resultado de `03_concurrencia` (5 rondas, dos conexiones simultáneas importando el mismo lote):
3 elementos, 3 tareas y 0 tareas huérfanas en las 5.

Resultado de `04_borrados` (12 comprobaciones): borrar una fase, un colaborador o una tarea anula
solo el vínculo opcional y conserva `project_id` y `workspace_id` · no quedan claves simples de 0001
duplicando la acción de borrado · `tasks.workspace_id` se recalcula ante cualquier actualización y,
**con el trigger desactivado a propósito**, la clave foránea sigue rechazando el desajuste · la fase
actual debe ser del propio proyecto y borrarla solo limpia la referencia · una actividad no puede
apuntar a una tarea de otro proyecto ni traer tarea sin proyecto.

**Compilación y arranque.** `tsc --noEmit` sin errores. `next build` correcto: 10 rutas. Servidor
arrancado y comprobado: sin credenciales, `/`, `/panel`, `/mi-trabajo`, `/plantillas` y
`/responsables` redirigen a `/acceso`, que explica qué falta configurar.

**No comprobado, y por qué.** Registro, login, alta de proyecto y tareas, asignación, cambio de
estado, verificación y persistencia tras recargar **no se han ejecutado contra Supabase real**. Las
pruebas de lógica y las comprobaciones con `curl` no sustituyen a eso y no deben leerse como tal.

El bloqueo es concreto:

1. No hay ningún proyecto de Supabase destinado a Project Control. Los seis existentes son de otros
   productos; aplicarles estas 12 tablas sería modificar bases de datos en uso.
2. Aunque hubiera base de datos, el registro y el inicio de sesión pasan por Supabase Auth desde el
   navegador. Eso exige un servidor de la aplicación con las claves puestas y una sesión real: no se
   puede ejercitar desde aquí.

Qué desbloquea cada opción: crear un proyecto nuevo de Supabase para esto (o autorizar uno
existente) permite aplicar migraciones y comprobar el esquema; ejecutar `npm run dev` con las claves
permite la prueba de uso completa.

## 5. Integraciones

De lectura, tal como pediste para la v1.

- **GitHub**: `GET /repos/{owner}/{repo}/issues` con `Authorization: Bearer`, `Accept:
  application/vnd.github+json` y `X-GitHub-Api-Version`. Importa issues y pull requests.
- **Trello**: `GET /1/boards/{id}/lists` y `/cards`, autenticación por cabecera OAuth para no poner
  la clave y el token en la URL. Mapea listas a estados internos; una lista «Done» entra como
  «En revisión».

Ambas deduplican por `(project_id, provider, external_id)`, con restricción única en la base de
datos además de la comprobación en código. Reimportar actualiza el estado externo y no toca ningún
campo interno. La tabla de la pestaña Integraciones documenta qué campo controla cada sistema.

**Estado actual: no conectado.** Los tokens no están puestos. Sin `GITHUB_TOKEN` o sin
`TRELLO_API_KEY` + `TRELLO_TOKEN` en el servidor, la pestaña muestra «No conectado» y explica qué
falta. Para verificar la conexión real: añade las variables a `.env.local`, reinicia, abre un
proyecto → Integraciones, escribe `usuario/repositorio` o el identificador del tablero e importa.
La sincronización bidireccional queda fuera de la v1 a propósito, por los conflictos de edición
simultánea.

## 6. Seguridad

- RLS activada en las 12 tablas; todo se filtra por espacio de trabajo hasta `auth.uid()`.
- Los secretos viven solo en el servidor. Ninguna variable de integración usa `NEXT_PUBLIC_`.
- Todas las entradas de formulario se validan con Zod antes de tocar la base de datos.
- Las operaciones destructivas piden confirmación; borrar un proyecto exige escribir su nombre.

## 6b. Qué está probado y dónde

| Capa | Dónde se ha probado | Estado |
| --- | --- | --- |
| Cálculos, dependencias, plantillas, mensajes | Node, en este entorno | Probado localmente |
| Esquema, restricciones, RLS, borrados, importación transaccional | PostgreSQL 16 local | Probado localmente |
| Concurrencia de importación | Dos conexiones simultáneas, PostgreSQL 16 local | Probado localmente |
| Migraciones sobre PostgreSQL 17 de Supabase | — | **No probado** |
| Registro, login, sesión, persistencia tras recargar | — | **No probado** |
| Uso real de la interfaz contra una instancia | — | **No probado** |

Nada de la mitad inferior de esta tabla puede darse por bueno todavía. La aplicación no está
terminada: está construida y probada en local.

## 7. Qué queda pendiente

1. **Configuración tuya**: ejecutar la migración en tu Supabase y rellenar `.env.local`. Sin esto la
   aplicación no tiene dónde guardar nada.
2. **Credenciales de integraciones** si quieres GitHub o Trello.
3. **Modo demo** con datos ficticios en un espacio aparte: el esquema ya lo contempla
   (`workspaces.is_demo`), pero la pantalla no está construida.
4. **Sincronización bidireccional** con GitHub y Trello.
5. **Cuentas para colaboradores**: hoy son responsables registrados sin login.
6. **Reordenar fases y tareas** arrastrando: el campo `position` existe, la interfaz de arrastre no.
7. **Pruebas de extremo a extremo** (Playwright) contra una instancia real.
