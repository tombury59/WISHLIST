// Notes perso (une page par membre et par période). Le PIN famille autorise
// chaque appel.
import { request } from "./http";

export function getNotes(pin, member, period) {
  return request(`/api/notes?member=${encodeURIComponent(member)}&period=${encodeURIComponent(period)}`, pin);
}

export function saveNotes(pin, { member, period, text }) {
  return request("/api/notes", pin, {
    method: "PUT",
    body: JSON.stringify({ member, period, text }),
  });
}

// Périodes (« Noël 2026 »…). On envoie la liste connue pour éviter une
// lecture en base à chaque modification.
export function getPeriods(pin, member) {
  return request(`/api/periodes?member=${encodeURIComponent(member)}`, pin);
}
export function createPeriod(pin, { member, name, periods }) {
  return request("/api/periodes", pin, { method: "POST", body: JSON.stringify({ member, name, periods }) });
}
export function renamePeriod(pin, { member, id, name, periods }) {
  return request("/api/periodes", pin, { method: "PATCH", body: JSON.stringify({ member, id, name, periods }) });
}
export function deletePeriod(pin, { member, id, periods }) {
  return request("/api/periodes", pin, { method: "DELETE", body: JSON.stringify({ member, id, periods }) });
}
