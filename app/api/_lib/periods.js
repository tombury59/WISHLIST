// Périodes des notes perso (« Noël 2026 », « Anniv Sam 2027 »…). Chaque
// période a ses propres notes et son propre suivi des cadeaux.
//
// Stockage :
//   hash `periodes` : champ = membre -> [{ id, name, at }]
//   hash `notes`    : champ = « membre:période » -> { text, at }
//   hash `suivi`    : champ = « membre:période » -> { rows, at }
// La période « legacy » (les notes et le suivi d'avant les périodes) garde
// l'ancien champ = membre : rien à déplacer.
export const PERIODS_KEY = "periodes";
export const LEGACY_PERIOD = "legacy";
export const LEGACY_NAME = "Noël 2026";
export const MAX_PERIODS = 40;

const ID_RE = /^[a-z0-9-]{1,24}$/;

export const isPeriodId = (id) => typeof id === "string" && ID_RE.test(id);

// Champ du hash notes / suivi pour un membre et une période.
export function periodField(member, period) {
  return !period || period === LEGACY_PERIOD ? member : `${member}:${period}`;
}
