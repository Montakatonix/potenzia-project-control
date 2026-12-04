# Correcciones sobre la primera entrega

Migración nueva: `supabase/migrations/20260911_0002_integridad.sql`. No se ha reconstruido nada;
0001 se mantiene y 0002 la corrige.

Cada apartado se probó **antes** de corregirlo. El registro de esa reproducción está en
`supabase/tests/02_integridad.test.sql` y `tests/import-messages.test.ts`.

---

## 1. Importación atómica e idempotente

**Qué fallaba.** El bucle de importación creaba la tarea interna con un `insert` y el registro
externo con otro. Entre los dos había una ventana: si el segundo fallaba, la tarea quedaba huérfana
y la siguiente importación volvía a crearla. La clave única de `external_items` protegía el registro
externo, no la tarea. Con dos importaciones simultáneas, ambas leían «no existe» y ambas creaban
tarea.

**Cómo se corrigió.** Toda la importación vive ahora en `import_external_items(project, provider,
items, create_tasks)`, una función de Postgres:

- una sola transacción: la tarea y su registro externo nacen juntos o no nace ninguno;
- `pg_advisory_xact_lock` por (proyecto, proveedor): dos importaciones simultáneas se ejecutan en
  serie, no en paralelo;
- `select … for update` sobre el registro existente antes de decidir si es alta o actualización;
- las repeticiones dentro del mismo lote se descartan;
- comprueba `owns_project` antes de nada, así que no se puede importar en un proyecto ajeno;
- solo crea tarea para registros realmente nuevos: si borraste la tarea de un elemento ya
  importado, reimportar no la resucita.

La acción de servidor ahora solo obtiene los datos del proveedor y llama a la función.

## 2. Verificación y alcance

**Qué fallaba.** La retirada de verificación se decidía en TypeScript y solo miraba el peso y el
estado. Cambiar los criterios de aceptación, el título o la descripción dejaba la tarea verificada
contra unos criterios que ya no existían. Los cambios de checklist y dependencias no tocaban nada.
Además, la retirada no dejaba motivo ni rastro.

**Cómo se corrigió.** Lo decide la base de datos, no la aplicación:

- `retire_verification_on_scope_change` retira la verificación cuando cambian criterios de
  aceptación, peso, título, descripción, categoría o estado, y guarda el motivo en la nueva columna
  `tasks.verification_retired_reason`;
- `log_verification_retired` deja constancia en el historial con ese motivo;
- ampliar o editar el checklist, y añadir una dependencia, también retiran la verificación;
- **marcar o desmarcar un punto del checklist no la retira**, y **quitar** una dependencia tampoco:
  ninguna de las dos amplía el alcance. Es una decisión, no un olvido.

La ficha de la tarea muestra el motivo de la última retirada.

## 3. Primer acceso

**Qué fallaba.** `requireSession` hacía select → if not found → insert. Dos peticiones simultáneas
del primer acceso (dos pestañas, un doble clic) creaban dos espacios, dos fichas propias y dos
juegos de plantillas. Peor: un error de red en el select se trataba igual que «no hay espacio», así
que un fallo transitorio provocaba un alta duplicada.

**Cómo se corrigió.**

- Índice único `uq_workspace_main_per_owner`: un solo espacio principal por usuario, garantizado por
  la base de datos.
- Función `ensure_workspace`: bloqueo por usuario, `on conflict do nothing` y relectura, todo en una
  transacción. Si no consigue el espacio o la ficha, lanza error en vez de devolver algo a medias.
- Plantillas iniciales con índice único por nombre, así que no se duplican.
- En TypeScript, un error de consulta se propaga como error; ya no se confunde con ausencia.

## 4. Integridad y permisos

**Qué fallaba.** RLS impedía ver datos ajenos, pero nada impedía referencias cruzadas dentro de lo
que sí podías tocar: una tarea con una fase de otro proyecto, un responsable o verificador de otro
espacio, actividad e integraciones apuntando a un proyecto de otro espacio, un elemento externo
vinculado a una tarea de otro proyecto, o una dependencia entre tareas de proyectos distintos.

**Cómo se corrigió.** Claves compuestas, que son declarativas y no se pueden esquivar:

| Referencia | Restricción |
| --- | --- |
| `tasks.phase_id` | `(phase_id, project_id) → phases(id, project_id)` |
| `tasks.assignee_id`, `verifier_id`, `verified_by` | `(persona, workspace_id) → people(id, workspace_id)` |
| `task_dependencies` | ambas tareas contra `(id, project_id)` |
| `activity`, `integrations` | `(project_id, workspace_id) → projects(id, workspace_id)` |
| `external_items.task_id` | `(task_id, project_id) → tasks(id, project_id)` |

Para que esto fuera posible, `tasks` lleva ahora `workspace_id` y `task_dependencies` lleva
`project_id`, ambos rellenados por trigger a partir del proyecto: ninguna ruta de inserción puede
mentir sobre ellos.

## 5. Mensajes de importación

**Qué fallaba.** El mensaje decía que «N cambios externos marcan tareas para revisar» aunque no se
hubiera tocado ninguna tarea interna. Confundía actualizar un registro externo con mover una tarea.

**Cómo se corrigió.** Función pura `describeImport`, con pruebas propias:

- distingue «Importación manual» de «Sincronización automática»;
- si no se creó ninguna tarea, dice literalmente que ninguna tarea interna se ha creado ni ha
  cambiado de estado, y sitúa el aviso en el registro externo;
- si se crearon tareas, dice cuántas y en qué estado nacieron;
- sin novedades, lo dice sin inventar revisiones pendientes.

La pestaña Integraciones se reescribió en la misma línea, con una fila nueva en la tabla de
propiedad de campos: **el estado de las tareas que ya existen no lo cambia nadie automáticamente**.

---

# Segunda ronda: migración 0003

`supabase/migrations/20260911_0003_borrados.sql`. Pruebas nuevas en
`supabase/tests/04_borrados.test.sql` (12 comprobaciones), escritas antes de corregir.

## 6. Borrados con claves compuestas (fallo latente, no visible todavía)

**Qué fallaba.** Las claves compuestas de 0002 se declararon con `ON DELETE SET NULL` a secas.
PostgreSQL anula entonces **todas** las columnas de la clave, no solo el vínculo opcional. La
sentencia real que generaba era:

```
UPDATE ONLY tasks SET phase_id = NULL, project_id = NULL WHERE ...
UPDATE ONLY tasks SET assignee_id = NULL, workspace_id = NULL WHERE ...
```

Es decir: borrar una fase intentaba dejar la tarea sin proyecto, y borrar a un colaborador intentaba
dejarla sin espacio de trabajo. Ambas cosas violan `NOT NULL`, así que el borrado habría fallado.

Con 0001+0002 las pruebas pasaban igualmente, y esa es la parte peligrosa: las claves **simples**
heredadas de 0001 (`tasks_phase_id_fkey`, `tasks_assignee_id_fkey`, …) actuaban primero, dejaban el
vínculo a null y la clave compuesta ya no encontraba fila que tocar. El esquema dependía del orden
de ejecución de dos restricciones redundantes. Al retirar las simples, el fallo aparecía:

```
ERROR: null value in column "workspace_id" of relation "tasks" violates not-null constraint
```

**Cómo se corrigió.** Se retiran las claves simples redundantes de 0001 y las compuestas se
redeclaran con lista de columnas, disponible desde PostgreSQL 15:

```sql
on delete set null (phase_id)
on delete set null (assignee_id)
on delete set null (verifier_id)
on delete set null (verified_by)
on delete set null (task_id)        -- external_items y activity
on delete set null (current_phase_id)
```

Ahora borrar una fase, un colaborador o una tarea anula solo el vínculo opcional; `project_id` y
`workspace_id` sobreviven intactos. Comprobado en las pruebas 1.1 a 1.4.

## 7. `tasks.workspace_id` garantizado, no solo sincronizado

**Qué fallaba.** El trigger era `before insert or update of project_id`. Un `update tasks set
workspace_id = …` sin tocar `project_id` no lo disparaba, así que la columna podía quedar apuntando
a otro espacio.

**Cómo se corrigió.** Dos capas:

- el trigger pasa a `before insert or update` y recalcula el espacio desde el proyecto siempre;
- clave foránea `(project_id, workspace_id) → projects(id, workspace_id)`, que lo garantiza aunque
  el trigger se desactive.

La prueba negativa 2.4 desactiva el trigger a propósito y comprueba que la clave foránea sigue
rechazando el desajuste.

## 8. Fase actual y actividad

- `projects.current_phase_id` tiene ahora clave `(current_phase_id, id) → phases(id, project_id)`:
  la fase actual solo puede ser una fase del propio proyecto. Borrarla deja la referencia a null sin
  tocar el proyecto (pruebas 3.1 y 3.2).
- `activity.task_id` tiene clave `(task_id, project_id) → tasks(id, project_id)`, más un `CHECK` que
  impide registrar una actividad con tarea y sin proyecto: con `MATCH SIMPLE`, una columna nula deja
  la clave sin efecto, y ese hueco había que cerrarlo aparte (pruebas 3.3 y 3.4).

## 9. Recuento de pruebas SQL

El resumen anterior decía «26 comprobaciones» y describía «10 + 18», que además suman 28. Las dos
cifras estaban mal. El runner cuenta ahora cada comprobación y publica el total, para que el número
no dependa de nadie sumándolo a mano.
