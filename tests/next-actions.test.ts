// tests/next-actions.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import { buildAgenda, daysOverdue, rankTask } from "../src/lib/domain/next-actions";
import { makeTask, verified } from "./fixtures";

const TODAY = new Date("2026-03-10T09:00:00Z");
const ME = "person-me";

test("calcula días de retraso sin contar el futuro", () => {
  assert.equal(daysOverdue("2026-03-08", TODAY), 2);
  assert.equal(daysOverdue("2026-03-20", TODAY), 0);
  assert.equal(daysOverdue(null, TODAY), 0);
});

test("una tarea vencida gana a una crítica sin fecha", () => {
  const vencida = makeTask({ id: "v", assignee_id: ME, priority: "baja", due_date: "2026-03-01" });
  const critica = makeTask({ id: "c", assignee_id: ME, priority: "critica" });
  const a = rankTask(vencida, [vencida, critica], [], TODAY);
  const b = rankTask(critica, [vencida, critica], [], TODAY);
  assert.ok(a.score > b.score);
  assert.match(a.reasons[0], /Vencida hace 9/);
});

test("desbloquear trabajo de otros sube la puntuación", () => {
  const mia = makeTask({ id: "m", assignee_id: ME, priority: "media" });
  const otra = makeTask({ id: "o", assignee_id: "person-2", priority: "media" });
  const deps = [{ task_id: "o", depends_on_task_id: "m" }];
  const conDesbloqueo = rankTask(mia, [mia, otra], deps, TODAY);
  const sinDesbloqueo = rankTask(mia, [mia, otra], [], TODAY);
  assert.ok(conDesbloqueo.score > sinDesbloqueo.score);
  assert.ok(conDesbloqueo.reasons.some((r) => r.includes("Desbloquea 1 tarea")));
});

test("la agenda separa accionables, vencidas, bloqueadas y en espera", () => {
  const hecha = verified({ id: "hecha", assignee_id: ME });
  const accionable = makeTask({ id: "acc", assignee_id: ME, priority: "alta" });
  const vencida = makeTask({ id: "ven", assignee_id: ME, due_date: "2026-02-20" });
  const bloqueada = makeTask({
    id: "blo",
    assignee_id: ME,
    status: "bloqueada",
    blocked_reason: "Falta acceso al repositorio",
  });
  const enEspera = makeTask({ id: "esp", assignee_id: ME });
  const requisito = makeTask({ id: "req", assignee_id: "person-2" });
  const paraRevisar = makeTask({
    id: "rev",
    assignee_id: "person-2",
    verifier_id: ME,
    status: "en_revision",
  });

  const tasks = [hecha, accionable, vencida, bloqueada, enEspera, requisito, paraRevisar];
  const deps = [{ task_id: "esp", depends_on_task_id: "req" }];
  const agenda = buildAgenda(ME, tasks, deps, TODAY);

  const ids = agenda.actionable.map((r) => r.task.id);
  assert.deepEqual(ids, ["ven", "acc"]);
  assert.deepEqual(agenda.overdue.map((r) => r.task.id), ["ven"]);
  assert.deepEqual(agenda.blocked.map((t) => t.id), ["blo"]);
  assert.deepEqual(agenda.waiting.map((w) => w.task.id), ["esp"]);
  assert.deepEqual(agenda.toReview.map((t) => t.id), ["rev"]);
  assert.equal(agenda.next?.task.id, "ven");
  assert.ok(agenda.nextExplanation && agenda.nextExplanation.length > 0);
});

test("la misma vista funciona para cualquier responsable", () => {
  const suya = makeTask({ id: "s", assignee_id: "agente-1", priority: "critica" });
  const mia = makeTask({ id: "m", assignee_id: ME });
  const agenda = buildAgenda("agente-1", [suya, mia], [], TODAY);
  assert.deepEqual(agenda.actionable.map((r) => r.task.id), ["s"]);
});

test("sin tareas accionables no se recomienda nada", () => {
  const agenda = buildAgenda(ME, [], [], TODAY);
  assert.equal(agenda.next, null);
  assert.equal(agenda.nextExplanation, null);
});
