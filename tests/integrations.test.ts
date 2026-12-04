// tests/integrations.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  externalChangeSignal,
  mapTrelloListToStatus,
  normalizeGithubIssue,
  normalizeTrelloCard,
  reconcileImport,
} from "../src/lib/domain/integrations";

const issue = { id: 1, number: 42, title: "Arreglar checkout", state: "open", html_url: "https://github.com/acme/tienda/issues/42" };
const pr = { id: 2, number: 43, title: "Refactor pagos", state: "closed", html_url: "https://github.com/acme/tienda/pull/43", pull_request: {} };

test("normaliza issues y PRs con identificador estable", () => {
  const a = normalizeGithubIssue(issue, "acme/tienda");
  assert.equal(a.external_id, "acme/tienda#42");
  assert.equal(a.external_type, "issue");

  const b = normalizeGithubIssue(pr, "acme/tienda");
  assert.equal(b.external_type, "pull_request");
});

test("importar dos veces el mismo lote no crea duplicados", () => {
  const incoming = [normalizeGithubIssue(issue, "acme/tienda"), normalizeGithubIssue(pr, "acme/tienda")];

  const first = reconcileImport([], incoming);
  assert.equal(first.toInsert.length, 2);

  const stored = first.toInsert.map((item, i) => ({
    id: `row-${i}`,
    provider: item.provider,
    external_id: item.external_id,
    external_state: item.external_state,
    title: item.title,
    external_url: item.external_url,
  }));

  const second = reconcileImport(stored, incoming);
  assert.equal(second.toInsert.length, 0);
  assert.equal(second.toUpdate.length, 0);
  assert.equal(second.unchanged.length, 2);
});

test("las repeticiones dentro del mismo lote se descartan", () => {
  const item = normalizeGithubIssue(issue, "acme/tienda");
  const result = reconcileImport([], [item, item]);
  assert.equal(result.toInsert.length, 1);
  assert.equal(result.duplicatesInBatch.length, 1);
});

test("un cambio externo se marca como actualización, no como inserción", () => {
  const stored = [{
    id: "row-1",
    provider: "github" as const,
    external_id: "acme/tienda#42",
    external_state: "open",
    title: "Arreglar checkout",
    external_url: "https://github.com/acme/tienda/issues/42",
  }];
  const incoming = [normalizeGithubIssue({ ...issue, state: "closed" }, "acme/tienda")];
  const result = reconcileImport(stored, incoming);
  assert.equal(result.toInsert.length, 0);
  assert.deepEqual(result.toUpdate[0].changedFields, ["external_state"]);
});

test("cerrar un issue o fusionar una PR lleva a revisión, nunca a completada", () => {
  const closedIssue = externalChangeSignal(normalizeGithubIssue({ ...issue, state: "closed" }, "acme/tienda"));
  assert.equal(closedIssue.suggestedStatus, "en_revision");
  assert.equal(closedIssue.needsReview, true);

  const mergedPr = externalChangeSignal(normalizeGithubIssue(pr, "acme/tienda"));
  assert.notEqual(mergedPr.suggestedStatus, "completada");
  assert.equal(mergedPr.suggestedStatus, "en_revision");
});

test("las tarjetas de Trello mapean a estados internos y 'Done' entra como revisión", () => {
  const card = normalizeTrelloCard(
    { id: "abc123", name: "Subir catálogo", idList: "list-3", shortUrl: "https://trello.com/c/abc123" },
    { "list-3": "Done" },
  );
  assert.equal(card.external_state, "Done");
  assert.equal(mapTrelloListToStatus("Done"), "en_revision");
  assert.equal(mapTrelloListToStatus("En curso"), "en_curso");
  assert.equal(mapTrelloListToStatus("Lista desconocida"), "pendiente");
  assert.equal(mapTrelloListToStatus("Lista desconocida", { "lista desconocida": "bloqueada" }), "bloqueada");
  assert.equal(externalChangeSignal(card).suggestedStatus, "en_revision");
});
