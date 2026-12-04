// tests/import-messages.test.ts
// Punto 5: el mensaje no puede afirmar que una tarea interna ha cambiado
// cuando lo único que ha cambiado es el registro externo.
import { test } from "node:test";
import assert from "node:assert/strict";

import { describeImport } from "../src/lib/domain/integrations";

test("una importación que solo actualiza registros externos no menciona cambios internos", () => {
  const message = describeImport({
    provider: "github",
    mode: "manual",
    created: 0,
    updated: 2,
    unchanged: 5,
    tasksCreated: 0,
    reviewSuggestions: 2,
  });

  assert.match(message, /Importación manual/);
  assert.match(message, /registros externos/i);
  // No debe decir que tareas internas han pasado a revisión.
  assert.doesNotMatch(message, /tareas? (interna )?(ha|han) pasado a revisión/i);
  assert.doesNotMatch(message, /marcan tareas para revisar/i);
  assert.match(message, /ninguna tarea interna/i);
  assert.match(message, /2 .*revis/i); // sugerencias de revisión, explicadas como tales
});

test("cuando sí se crean tareas, el mensaje lo dice con su estado inicial", () => {
  const message = describeImport({
    provider: "trello",
    mode: "manual",
    created: 3,
    updated: 0,
    unchanged: 1,
    tasksCreated: 3,
    reviewSuggestions: 1,
  });

  assert.match(message, /3 tareas internas/);
  assert.match(message, /Importación manual/);
});

test("la sincronización automática se identifica como tal y nunca verifica", () => {
  const message = describeImport({
    provider: "github",
    mode: "automatica",
    created: 0,
    updated: 1,
    unchanged: 0,
    tasksCreated: 0,
    reviewSuggestions: 1,
  });

  assert.match(message, /Sincronización automática/);
  assert.doesNotMatch(message, /verificad/i);
});

test("sin novedades el mensaje lo dice sin inventar cambios", () => {
  const message = describeImport({
    provider: "github",
    mode: "manual",
    created: 0,
    updated: 0,
    unchanged: 7,
    tasksCreated: 0,
    reviewSuggestions: 0,
  });

  assert.match(message, /sin cambios/i);
  assert.doesNotMatch(message, /revis/i);
});
