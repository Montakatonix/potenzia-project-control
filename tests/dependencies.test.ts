// tests/dependencies.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  isActionable,
  topologicalOrder,
  unlocksCount,
  unmetDependencies,
  waitingTasks,
  wouldCreateCycle,
} from "../src/lib/domain/dependencies";
import { makeTask, verified } from "./fixtures";

test("una tarea no puede depender de sí misma", () => {
  assert.equal(wouldCreateCycle([], "a", "a"), true);
});

test("detecta ciclo directo", () => {
  const deps = [{ task_id: "a", depends_on_task_id: "b" }];
  assert.equal(wouldCreateCycle(deps, "b", "a"), true);
});

test("detecta ciclo indirecto a → b → c → a", () => {
  const deps = [
    { task_id: "a", depends_on_task_id: "b" },
    { task_id: "b", depends_on_task_id: "c" },
  ];
  assert.equal(wouldCreateCycle(deps, "c", "a"), true);
  assert.equal(wouldCreateCycle(deps, "c", "d"), false);
});

test("una dependencia sin verificar mantiene la tarea en espera", () => {
  const a = makeTask({ id: "a" });
  const b = makeTask({ id: "b" });
  const deps = [{ task_id: "b", depends_on_task_id: "a" }];
  assert.deepEqual(unmetDependencies("b", [a, b], deps), ["a"]);
  assert.equal(isActionable(b, [a, b], deps), false);
  assert.deepEqual(waitingTasks([a, b], deps).map((t) => t.id), ["b"]);
});

test("completar sin verificar no libera a la dependiente", () => {
  const a = makeTask({ id: "a", status: "completada", verified_at: null });
  const b = makeTask({ id: "b" });
  const deps = [{ task_id: "b", depends_on_task_id: "a" }];
  assert.equal(isActionable(b, [a, b], deps), false);
});

test("verificar la dependencia hace accionable a la dependiente", () => {
  const a = verified({ id: "a" });
  const b = makeTask({ id: "b" });
  const deps = [{ task_id: "b", depends_on_task_id: "a" }];
  assert.equal(isActionable(b, [a, b], deps), true);
});

test("una tarea bloqueada nunca es accionable", () => {
  const a = makeTask({ id: "a", status: "bloqueada", blocked_reason: "Falta acceso" });
  assert.equal(isActionable(a, [a], []), false);
});

test("cuenta cuántas tareas desbloquea terminar una", () => {
  const a = makeTask({ id: "a" });
  const b = makeTask({ id: "b" });
  const c = makeTask({ id: "c" });
  const d = makeTask({ id: "d" });
  const deps = [
    { task_id: "b", depends_on_task_id: "a" },
    { task_id: "c", depends_on_task_id: "a" },
    { task_id: "d", depends_on_task_id: "a" },
    { task_id: "d", depends_on_task_id: "b" },
  ];
  // d sigue esperando a b, así que a solo libera b y c
  assert.equal(unlocksCount("a", [a, b, c, d], deps), 2);
});

test("orden topológico válido y null si hay ciclo", () => {
  const a = makeTask({ id: "a" });
  const b = makeTask({ id: "b" });
  const order = topologicalOrder([a, b], [{ task_id: "b", depends_on_task_id: "a" }]);
  assert.deepEqual(order, ["a", "b"]);

  const cyclic = topologicalOrder(
    [a, b],
    [
      { task_id: "b", depends_on_task_id: "a" },
      { task_id: "a", depends_on_task_id: "b" },
    ],
  );
  assert.equal(cyclic, null);
});
