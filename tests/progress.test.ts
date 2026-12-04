// tests/progress.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  computeProgress,
  computeProgressByPhase,
  computeProjectProgress,
  formatPercent,
  isVerifiedDone,
  scopeDelta,
} from "../src/lib/domain/progress";
import { makeTask, verified } from "./fixtures";

test("sin tareas devuelve null, no 0 %", () => {
  const result = computeProgress([]);
  assert.equal(result.percent, null);
  assert.equal(formatPercent(result), "Sin tareas");
});

test("solo cuentan las tareas completadas y verificadas", () => {
  const tasks = [
    verified({ weight: 5 }),
    makeTask({ weight: 5, status: "completada", verified_at: null }),
  ];
  const result = computeProgress(tasks);
  assert.equal(result.percent, 50);
  assert.equal(result.doneWeight, 5);
  assert.equal(result.awaitingVerificationWeight, 5);
});

test("en revisión no cuenta como completada", () => {
  const tasks = [makeTask({ weight: 8, status: "en_revision" }), verified({ weight: 2 })];
  assert.equal(computeProgress(tasks).percent, 20);
});

test("el porcentaje usa pesos, no número de tareas", () => {
  const tasks = [
    verified({ weight: 8 }),
    makeTask({ weight: 1 }),
    makeTask({ weight: 1 }),
  ];
  assert.equal(computeProgress(tasks).percent, 80);
});

test("construcción y lanzamiento se calculan por separado", () => {
  const tasks = [
    verified({ weight: 5, category: "construccion" }),
    verified({ weight: 3, category: "construccion" }),
    makeTask({ weight: 5, category: "lanzamiento" }),
    makeTask({ weight: 3, category: "lanzamiento", status: "en_revision" }),
  ];
  const progress = computeProjectProgress(tasks);
  assert.equal(progress.build.percent, 100);
  assert.equal(progress.launch.percent, 0);
  assert.equal(progress.overall.percent, 50);
});

test("una tienda con código hecho pero sin proveedor no está lista para lanzar", () => {
  const tasks = [
    verified({ weight: 8, category: "construccion", title: "Tienda montada" }),
    makeTask({ weight: 5, category: "lanzamiento", title: "Proveedor confirmado" }),
    makeTask({ weight: 5, category: "lanzamiento", title: "Catálogo cargado" }),
  ];
  const progress = computeProjectProgress(tasks);
  assert.equal(progress.build.percent, 100);
  assert.equal(progress.launch.percent, 0);
  assert.notEqual(progress.overall.percent, 100);
});

test("progreso por fase, incluida la bolsa sin fase", () => {
  const tasks = [
    verified({ phase_id: "f1", weight: 3 }),
    makeTask({ phase_id: "f1", weight: 1 }),
    makeTask({ phase_id: null, weight: 2 }),
  ];
  const byPhase = computeProgressByPhase(tasks, ["f1", "f2"]);
  assert.equal(byPhase["f1"].percent, 75);
  assert.equal(byPhase["f2"].percent, null);
  assert.equal(byPhase["__sin_fase__"].percent, 0);
});

test("isVerifiedDone exige ambas condiciones", () => {
  assert.equal(isVerifiedDone({ status: "completada", verified_at: "2026-01-01" }), true);
  assert.equal(isVerifiedDone({ status: "completada", verified_at: null }), false);
  assert.equal(isVerifiedDone({ status: "en_revision", verified_at: null }), false);
});

test("un cambio de alcance se puede medir para registrarlo", () => {
  const before = [verified({ weight: 5 })];
  const after = [...before, makeTask({ weight: 5 })];
  const delta = scopeDelta(before, after);
  assert.equal(delta.beforePercent, 100);
  assert.equal(delta.afterPercent, 50);
  assert.equal(delta.delta, 5);
});
