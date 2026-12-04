// tests/templates.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import { planFromTemplate, projectToTemplateData } from "../src/lib/domain/templates";
import { BUILTIN_TEMPLATES } from "../src/lib/domain/builtin-templates";
import { makeTask, verified } from "./fixtures";
import type { ChecklistItem, Phase } from "../src/lib/domain/types";

const phases: Phase[] = [
  { id: "p2", project_id: "proj-1", name: "Lanzamiento", position: 1 },
  { id: "p1", project_id: "proj-1", name: "Construcción", position: 0 },
];

test("exportar un proyecto conserva estructura y dependencias internas", () => {
  const t1 = verified({ id: "t1", phase_id: "p1", position: 0, weight: 5 });
  const t2 = makeTask({ id: "t2", phase_id: "p2", position: 1, weight: 8 });
  const checklists: ChecklistItem[] = [
    { id: "c1", task_id: "t1", label: "Paso uno", done: true, position: 0 },
  ];
  const data = projectToTemplateData(
    phases,
    [t1, t2],
    [{ task_id: "t2", depends_on_task_id: "t1" }],
    checklists,
  );

  assert.deepEqual(data.phases.map((p) => p.name), ["Construcción", "Lanzamiento"]);
  assert.equal(data.tasks[0].checklist[0], "Paso uno");
  assert.deepEqual(data.tasks[1].dependsOn, [data.tasks[0].key]);
  assert.equal(data.tasks[0].weight, 5);
});

test("crear desde plantilla reinicia estados y no copia verificaciones ni fechas", () => {
  const t1 = verified({ id: "t1", phase_id: "p1", position: 0, due_date: "2026-01-01" });
  const t2 = makeTask({ id: "t2", phase_id: "p2", position: 1, status: "bloqueada", blocked_reason: "x" });
  const data = projectToTemplateData(phases, [t1, t2], [{ task_id: "t2", depends_on_task_id: "t1" }], []);

  const plan = planFromTemplate(data);
  for (const task of plan.tasks) {
    assert.equal(task.status, "pendiente");
    assert.equal(task.verified_at, null);
    assert.equal(task.due_date, null);
    assert.equal(task.assignee_id, null);
  }
  assert.equal(plan.dependencies.length, 1);
});

test("se pueden reasignar responsables al instanciar", () => {
  const data = BUILTIN_TEMPLATES[0].data;
  const plan = planFromTemplate(data, { t1: "person-9" });
  const first = plan.tasks.find((t) => t.key === "t1");
  assert.equal(first?.assignee_id, "person-9");
  assert.equal(plan.tasks.find((t) => t.key === "t2")?.assignee_id, null);
});

test("las dependencias que apuntan fuera de la plantilla se descartan, no se inventan", () => {
  const plan = planFromTemplate({
    version: 1,
    phases: [{ key: "f1", name: "Fase", position: 0 }],
    tasks: [
      {
        key: "t1", phaseKey: "f1", title: "A", description: "",
        weight: 3, category: "construccion", priority: "media",
        acceptance_criteria: "", checklist: [], dependsOn: ["desconocida"],
      },
    ],
  });
  assert.equal(plan.dependencies.length, 0);
  assert.deepEqual(plan.droppedDependencies, [{ taskKey: "t1", dependsOnKey: "desconocida" }]);
});

test("las plantillas iniciales son coherentes: sin dependencias rotas ni ciclos evidentes", () => {
  for (const template of BUILTIN_TEMPLATES) {
    const keys = new Set(template.data.tasks.map((t) => t.key));
    const phaseKeys = new Set(template.data.phases.map((p) => p.key));
    for (const task of template.data.tasks) {
      assert.ok(task.phaseKey === null || phaseKeys.has(task.phaseKey), `${template.name}: fase inválida`);
      for (const dep of task.dependsOn) {
        assert.ok(keys.has(dep), `${template.name}: dependencia inexistente ${dep}`);
        assert.notEqual(dep, task.key);
      }
    }
    const plan = planFromTemplate(template.data);
    assert.equal(plan.droppedDependencies.length, 0, `${template.name}: dependencias descartadas`);
    assert.ok(
      template.data.tasks.some((t) => t.category === "lanzamiento"),
      `${template.name}: falta trabajo de lanzamiento`,
    );
  }
});
