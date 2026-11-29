// Reconnaissance des éléments « vivants » dans un texte libre (notes,
// commentaires) : liens et @prénoms. Tout se fait à l'affichage, dans le
// navigateur : aucune requête.
import { MEMBERS } from "./members";

export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Comparaison sans accents ni majuscules (« @be » propose Béné et Betty).
export const norm = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const NAMES = MEMBERS.map(escapeRe).join("|");

// Lien : commence par http(s):// ou www., s'arrête au premier espace ; la
// ponctuation finale (point, virgule, parenthèse…) n'en fait pas partie.
const URL_SRC = String.raw`(?:https?:\/\/|www\.)[^\s<>"]*[^\s<>".,;:!?)\]}'»]`;
// @Prénom complet, pas suivi d'une lettre ou d'un chiffre (« @Tomate » n'est pas Tom).
const MEMBER_SRC = String.raw`@(${NAMES})(?![\p{L}\p{N}])`;

// Groupe 1 = lien, 2 = prénom.
const TOKEN_RE = new RegExp(`(${URL_SRC})|${MEMBER_SRC}`, "gu");

// Mention complète juste avant le curseur (pour l'effacer d'un coup).
export const MENTION_END_RE = new RegExp(`@(?:${NAMES})$`, "u");

// Texte -> morceaux : texte brut, { url } ou { name }.
export function tokenize(text) {
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN_RE)) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(m[1] ? { url: m[1] } : { name: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// « @pré » en cours de frappe juste avant le curseur -> { start, query }.
export function typingQuery(text, caret) {
  const m = text.slice(0, caret).match(/(^|\s)@([\p{L}]{0,12})$/u);
  if (!m) return null;
  return { start: caret - m[2].length - 1, query: m[2] };
}

// Membres qui commencent par la saisie.
export function matchMembers(query) {
  const q = norm(query);
  return MEMBERS.filter((n) => norm(n).startsWith(q));
}

// Lien affichable -> adresse complète.
export const linkHref = (url) => (/^https?:\/\//i.test(url) ? url : "https://" + url);
