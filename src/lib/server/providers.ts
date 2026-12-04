// src/lib/server/providers.ts
// Clientes de solo lectura. Los tokens viven en el servidor y nunca se envían al navegador.
// GitHub: GET /repos/{owner}/{repo}/issues  (Bearer + X-GitHub-Api-Version)
// Trello: GET /1/boards/{id}/lists y /1/boards/{id}/cards (cabecera OAuth con key y token)

import { githubToken, trelloCredentials } from "@/lib/env";
import {
  normalizeGithubIssue,
  normalizeTrelloCard,
  type ExternalItemInput,
} from "@/lib/domain/integrations";

const GITHUB_API_VERSION = "2022-11-28";
const USER_AGENT = "project-control";

export type FetchResult =
  | { ok: true; items: ExternalItemInput[]; meta: Record<string, unknown> }
  | { ok: false; error: string; missingCredentials?: boolean };

export async function fetchGithubIssues(repo: string): Promise<FetchResult> {
  const token = githubToken();
  if (!token) {
    return {
      ok: false,
      missingCredentials: true,
      error: "Falta GITHUB_TOKEN en el servidor. Sin él no se puede leer el repositorio.",
    };
  }

  const url = `https://api.github.com/repos/${repo}/issues?state=all&per_page=100`;

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
        "User-Agent": USER_AGENT,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = response.status === 404 ? "Repositorio no encontrado o sin permiso." : "";
      return { ok: false, error: `GitHub respondió ${response.status}. ${detail}`.trim() };
    }

    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload)) return { ok: false, error: "Respuesta inesperada de GitHub." };

    return {
      ok: true,
      items: payload.map((issue) => normalizeGithubIssue(issue as never, repo)),
      meta: { repo, count: payload.length },
    };
  } catch (error) {
    console.error("github_fetch_failed", { error, repo });
    return { ok: false, error: "No se pudo contactar con GitHub." };
  }
}

export async function fetchTrelloCards(boardId: string): Promise<FetchResult> {
  const credentials = trelloCredentials();
  if (!credentials) {
    return {
      ok: false,
      missingCredentials: true,
      error: "Faltan TRELLO_API_KEY y TRELLO_TOKEN en el servidor.",
    };
  }

  const authHeader = `OAuth oauth_consumer_key="${credentials.key}", oauth_token="${credentials.token}"`;
  const headers = { Accept: "application/json", Authorization: authHeader };

  try {
    const [listsResponse, cardsResponse] = await Promise.all([
      fetch(`https://api.trello.com/1/boards/${boardId}/lists`, { headers, cache: "no-store" }),
      fetch(`https://api.trello.com/1/boards/${boardId}/cards`, { headers, cache: "no-store" }),
    ]);

    if (!listsResponse.ok || !cardsResponse.ok) {
      const status = !listsResponse.ok ? listsResponse.status : cardsResponse.status;
      return {
        ok: false,
        error: `Trello respondió ${status}. Revisa el identificador del tablero y los permisos del token.`,
      };
    }

    const lists = (await listsResponse.json()) as { id: string; name: string }[];
    const cards = (await cardsResponse.json()) as unknown;
    if (!Array.isArray(cards)) return { ok: false, error: "Respuesta inesperada de Trello." };

    const listNames = Object.fromEntries(lists.map((l) => [l.id, l.name]));

    return {
      ok: true,
      items: cards.map((card) => normalizeTrelloCard(card as never, listNames)),
      meta: { boardId, lists: lists.map((l) => l.name), count: cards.length },
    };
  } catch (error) {
    console.error("trello_fetch_failed", { error, boardId });
    return { ok: false, error: "No se pudo contactar con Trello." };
  }
}
