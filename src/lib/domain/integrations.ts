// src/lib/domain/integrations.ts
// Normalización e importación de lectura desde GitHub y Trello.
// Regla dura: un cambio externo nunca completa ni verifica una tarea.

import type { ExternalItem, TaskStatus } from "./types";

export type Provider = "github" | "trello";

export type ExternalItemInput = {
  provider: Provider;
  external_id: string;
  external_type: string;
  external_state: string | null;
  external_url: string | null;
  title: string;
  raw: Record<string, unknown>;
};

type GithubIssueLike = {
  id: number | string;
  number?: number;
  title?: string;
  state?: string;
  html_url?: string;
  pull_request?: unknown;
};

export function normalizeGithubIssue(
  issue: GithubIssueLike,
  repoFullName: string,
): ExternalItemInput {
  const isPr = Boolean(issue.pull_request);
  return {
    provider: "github",
    external_id: `${repoFullName}#${issue.number ?? issue.id}`,
    external_type: isPr ? "pull_request" : "issue",
    external_state: issue.state ?? null,
    external_url: issue.html_url ?? null,
    title: issue.title ?? "(sin título)",
    raw: { repo: repoFullName, number: issue.number ?? null, state: issue.state ?? null },
  };
}

type TrelloCardLike = {
  id: string;
  name?: string;
  idList?: string;
  shortUrl?: string;
  url?: string;
  closed?: boolean;
};

export function normalizeTrelloCard(
  card: TrelloCardLike,
  listNames: Record<string, string>,
): ExternalItemInput {
  const listName = card.idList ? (listNames[card.idList] ?? card.idList) : null;
  return {
    provider: "trello",
    external_id: card.id,
    external_type: "card",
    external_state: listName,
    external_url: card.shortUrl ?? card.url ?? null,
    title: card.name ?? "(sin título)",
    raw: { idList: card.idList ?? null, listName, closed: Boolean(card.closed) },
  };
}

/** Mapa por defecto de listas de Trello a estados internos. Editable por proyecto. */
export const DEFAULT_TRELLO_LIST_MAP: Record<string, TaskStatus> = {
  backlog: "pendiente",
  "por hacer": "pendiente",
  "to do": "pendiente",
  "en curso": "en_curso",
  doing: "en_curso",
  "in progress": "en_curso",
  revisión: "en_revision",
  revision: "en_revision",
  review: "en_revision",
  bloqueado: "bloqueada",
  blocked: "bloqueada",
  hecho: "en_revision",
  done: "en_revision", // "Done" externo entra como revisión: nunca como completada+verificada
};

export function mapTrelloListToStatus(
  listName: string | null,
  overrides: Record<string, TaskStatus> = {},
): TaskStatus {
  if (!listName) return "pendiente";
  const key = listName.trim().toLowerCase();
  return overrides[key] ?? DEFAULT_TRELLO_LIST_MAP[key] ?? "pendiente";
}

export type Reconciliation = {
  toInsert: ExternalItemInput[];
  toUpdate: { existingId: string; input: ExternalItemInput; changedFields: string[] }[];
  unchanged: ExternalItemInput[];
  /** Repeticiones dentro del mismo lote entrante. */
  duplicatesInBatch: ExternalItemInput[];
};

/**
 * Compara lo importado con lo ya guardado usando (provider, external_id).
 * Importar dos veces el mismo lote produce cero inserciones nuevas.
 */
export function reconcileImport(
  existing: Pick<ExternalItem, "id" | "provider" | "external_id" | "external_state" | "title" | "external_url">[],
  incoming: ExternalItemInput[],
): Reconciliation {
  const key = (p: string, id: string) => `${p}::${id}`;
  const existingByKey = new Map(existing.map((e) => [key(e.provider, e.external_id), e]));
  const seen = new Set<string>();

  const result: Reconciliation = {
    toInsert: [],
    toUpdate: [],
    unchanged: [],
    duplicatesInBatch: [],
  };

  for (const item of incoming) {
    const k = key(item.provider, item.external_id);
    if (seen.has(k)) {
      result.duplicatesInBatch.push(item);
      continue;
    }
    seen.add(k);

    const found = existingByKey.get(k);
    if (!found) {
      result.toInsert.push(item);
      continue;
    }

    const changed: string[] = [];
    if (found.external_state !== item.external_state) changed.push("external_state");
    if (found.title !== item.title) changed.push("title");
    if (found.external_url !== item.external_url) changed.push("external_url");

    if (changed.length > 0) {
      result.toUpdate.push({ existingId: found.id, input: item, changedFields: changed });
    } else {
      result.unchanged.push(item);
    }
  }

  return result;
}

export type ExternalSignal = {
  /** Qué sugiere el cambio externo. Nunca 'completada'. */
  suggestedStatus: TaskStatus | null;
  needsReview: boolean;
  note: string;
};

/**
 * Traduce un cambio externo en una señal para la persona, no en una transición automática.
 * Un issue cerrado o una PR fusionada mueven la tarea a revisión, jamás a completada+verificada.
 */
export function externalChangeSignal(item: ExternalItemInput): ExternalSignal {
  if (item.provider === "github") {
    const state = (item.external_state ?? "").toLowerCase();
    if (state === "closed" && item.external_type === "pull_request") {
      return {
        suggestedStatus: "en_revision",
        needsReview: true,
        note: "PR cerrada o fusionada en GitHub. Verifica los criterios antes de completar.",
      };
    }
    if (state === "closed") {
      return {
        suggestedStatus: "en_revision",
        needsReview: true,
        note: "Issue cerrado en GitHub. Verifica los criterios antes de completar.",
      };
    }
    return { suggestedStatus: null, needsReview: false, note: "Abierto en GitHub." };
  }

  const status = mapTrelloListToStatus(item.external_state);
  return {
    suggestedStatus: status === "pendiente" ? null : status,
    needsReview: status === "en_revision",
    note: `Tarjeta en la lista "${item.external_state ?? "sin lista"}".`,
  };
}

export type ImportOutcome = {
  provider: Provider;
  /** Manual: la ha pedido una persona. Automática: la ha lanzado una sincronización programada. */
  mode: "manual" | "automatica";
  created: number;
  updated: number;
  unchanged: number;
  tasksCreated: number;
  reviewSuggestions: number;
};

const PROVIDER_LABEL: Record<Provider, string> = {
  github: "GitHub",
  trello: "Trello",
};

/**
 * Redacta el resultado sin atribuir a las tareas internas cambios que no han ocurrido.
 * Si solo se han actualizado registros externos, el mensaje lo dice así y nada más.
 */
export function describeImport(outcome: ImportOutcome): string {
  const encabezado =
    outcome.mode === "manual"
      ? `Importación manual de ${PROVIDER_LABEL[outcome.provider]}`
      : `Sincronización automática de ${PROVIDER_LABEL[outcome.provider]}`;

  const total = outcome.created + outcome.updated + outcome.unchanged;
  if (total === 0) {
    return `${encabezado}: no ha llegado ningún elemento.`;
  }

  if (outcome.created === 0 && outcome.updated === 0) {
    return `${encabezado}: ${outcome.unchanged} registros externos sin cambios. No hay nada nuevo que atender.`;
  }

  const partes: string[] = [];
  if (outcome.created > 0) partes.push(`${outcome.created} registros externos nuevos`);
  if (outcome.updated > 0) partes.push(`${outcome.updated} registros externos actualizados`);
  if (outcome.unchanged > 0) partes.push(`${outcome.unchanged} sin cambios`);

  let mensaje = `${encabezado}: ${partes.join(", ")}.`;

  if (outcome.tasksCreated > 0) {
    mensaje += ` Se han creado ${outcome.tasksCreated} tareas internas`;
    mensaje +=
      outcome.reviewSuggestions > 0
        ? `, ${outcome.reviewSuggestions} de ellas en estado "En revisión" por venir ya cerradas en el origen.`
        : ` en estado "Pendiente".`;
  } else {
    mensaje += " Ninguna tarea interna se ha creado ni ha cambiado de estado.";
  }

  if (outcome.reviewSuggestions > 0 && outcome.tasksCreated === 0) {
    mensaje +=
      ` ${outcome.reviewSuggestions} registros externos han llegado cerrados: conviene que los revises, ` +
      `pero el cambio se ha quedado en el registro externo.`;
  }

  return mensaje;
}
