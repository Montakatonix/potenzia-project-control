# Project Control — Alcance, modelo de datos y fases

Documento previo a la implementación. Se escribe antes del código y se mantiene como referencia.

## 1. Problema

Un emprendedor con varios proyectos (propios y con colaboradores/agentes IA) necesita una sola pantalla
para saber qué está hecho de verdad, qué le toca a él hoy, qué está bloqueado y qué falta para lanzar.

## 2. Decisiones de alcance

Dentro de la v1:

- Autenticación real (Supabase Auth, email + contraseña) y aislamiento por espacio de trabajo.
- CRUD de proyectos, fases personalizables, tareas, responsables, checklists, evidencias, dependencias.
- Dashboard con tarjetas, búsqueda y filtros; panel de proyecto con Kanban, lista, actividad.
- Vista "Lo que me toca" con reglas transparentes (sin modelo IA).
- Progreso verificado, separado en construcción y lanzamiento, y por fase.
- Plantillas reutilizables (guardar proyecto como plantilla, crear proyecto desde plantilla).
- Importación de lectura desde GitHub y Trello con deduplicación por identificador externo.
- Modo demo aislado en su propio espacio de trabajo.

Fuera de la v1 (declarado, no simulado):

- Sincronización bidireccional con GitHub/Trello (solo lectura/importación en v1).
- Cuentas para colaboradores (son responsables registrados, sin login).
- Ejecución real de agentes IA. Un agente es un responsable registrado; su estado de conexión es
  `no_conectado` salvo que exista integración que lo confirme.
- Notificaciones, comentarios, adjuntos binarios.

## 3. Modelo de datos

```
workspaces        (id, owner_id → auth.users, name, is_demo, created_at)
people            (id, workspace_id, name, kind[yo|colaborador|agente_ia], email,
                   is_self, agent_connection_status[no_conectado|conectado], created_at)
projects          (id, workspace_id, name, description,
                   status[planificacion|desarrollo|pruebas|lanzado|pausado],
                   current_phase_id, repo_url, site_url, trello_url,
                   archived_at, last_activity_at, created_at, updated_at)
phases            (id, project_id, name, position, created_at)
tasks             (id, project_id, phase_id, title, description,
                   assignee_id → people, verifier_id → people,
                   status[pendiente|en_curso|en_revision|completada|bloqueada],
                   priority[baja|media|alta|critica], due_date,
                   weight ∈ {1,2,3,5,8}, category[construccion|lanzamiento],
                   acceptance_criteria, blocked_reason,
                   verified_at, verified_by → people, position,
                   external_url, created_at, updated_at)
task_dependencies (task_id, depends_on_task_id)            -- PK compuesta
checklist_items   (id, task_id, label, done, position)
evidence          (id, task_id, kind[nota|enlace|documento|pr], content, url, created_at)
activity          (id, workspace_id, project_id, task_id, type, summary, meta, created_at)
templates         (id, workspace_id, name, description, data jsonb, source_project_id, is_builtin)
integrations      (id, workspace_id, project_id, provider[github|trello],
                   config jsonb, status[no_conectado|conectado|error], last_synced_at)
external_items    (id, project_id, provider, external_id, external_type, external_state,
                   external_url, task_id, raw jsonb, synced_at)
                   UNIQUE (project_id, provider, external_id)   -- garantía antiduplicados
```

Los secretos (tokens de GitHub/Trello) **no** se guardan en la base de datos en v1: se leen de variables
de entorno del servidor. `integrations.config` solo guarda referencias públicas (repo, board id).

## 4. Reglas de progreso

```
progreso = Σ peso(tareas completadas Y verificadas) / Σ peso(tareas del conjunto) × 100
```

- `en_revision` no cuenta como completada.
- Checklist al 100% no completa la tarea.
- Un commit/PR/issue cerrado no verifica la tarea: queda como evidencia y marca la tarea para revisión.
- Se registra `verified_by` y `verified_at`. En uso individual, uno puede verificar sus propias tareas.
- Sin tareas en el conjunto → `null` → la interfaz muestra "Sin tareas", nunca 0 % ni 100 %.
- Construcción y lanzamiento se calculan por separado; además hay progreso por fase.
- Cambios de alcance (alta/baja de tareas o cambio de peso) se registran en `activity`.

## 5. Orden de fases de construcción

1. Inspección, alcance y modelo de datos ← este documento
2. Esquema + RLS + autenticación + CRUD
3. Dashboard, Kanban, responsables, "Lo que me toca"
4. Progreso verificado, dependencias, plantillas
5. Integraciones GitHub y Trello (lectura)
6. Pruebas e instrucciones

## 6. Diseño

Sala de control, no panel de marketing. Fondo gris papel, tinta azul-noche, una sola familia
tipográfica de sistema y tres señales de color con etiqueta de texto siempre presente
(verde = construcción, ámbar = lanzamiento, rojo = bloqueo). La barra de progreso doble
(construcción/lanzamiento) es el elemento con más peso visual de la tarjeta de proyecto.
