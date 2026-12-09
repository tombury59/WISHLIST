"use client";

import { useEffect, useRef, useState } from "react";
import { MEMBERS } from "../lib/members";
import { norm } from "../lib/richtext";
import { request } from "../lib/http";

// Tableau de suivi des cadeaux (perso). Pas d'enregistrement automatique :
// les modifications sont enregistrées avec le bouton « Enregistrer » commun aux
// onglets Notes et Suivi (1 commande en base par enregistrement).

// Les étapes, dans l'ordre (cocher une étape coche aussi celles d'avant).
export const STEPS = [
  { key: "c", label: "Commandé", icon: "cart" },
  { key: "l", label: "Livré", icon: "package" },
  { key: "e", label: "Emballé", icon: "gift" },
  { key: "s", label: "Envoyé", icon: "truck" },
];

// Nom saisi -> nom propre : « @Denis » ou « denis » deviennent « Denis ».
export function canonWho(who) {
  const w = String(who || "").replace(/^@+/, "").trim();
  return MEMBERS.find((m) => norm(m) === norm(w)) || w;
}

// Regroupe les lignes par personne : la famille (dans l'ordre habituel), puis
// les autres (dans l'ordre où ils apparaissent), puis les lignes sans nom. À
// l'intérieur d'une personne, l'ordre des lignes est conservé.
export function groupRows(rows) {
  const firstSeen = new Map();
  rows.forEach((r, i) => {
    const k = norm(r.who.trim());
    if (k && !firstSeen.has(k)) firstSeen.set(k, i);
  });
  const key = (r) => {
    const w = r.who.trim();
    if (!w) return [2, 0];
    const m = MEMBERS.indexOf(w);
    return m >= 0 ? [0, m] : [1, firstSeen.get(norm(w))];
  };
  return rows
    .map((r, i) => ({ r, i, k: key(r) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.i - b.i)
    .map((x) => x.r);
}

// Même personne (pour l'affichage groupé).
export const samePerson = (a, b) => !!a && !!b && a.who.trim() !== "" && norm(a.who.trim()) === norm(b.who.trim());

export const newRowId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Au départ : une ligne par membre de la famille (sauf soi).
function defaultRows(me) {
  return MEMBERS.filter((m) => m !== me).map((m) => ({ id: newRowId(), who: m, gift: "" }));
}

// `period` : la période ouverte (« Noël 2026 »…) ; chaque période a son suivi.
export function useSuivi(pin, me, enabled, online, period) {
  const [rows, setRows] = useState(null); // lignes affichées (avec les modifications)
  const [saved, setSaved] = useState(null); // dernières lignes enregistrées
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const periodRef = useRef(period);
  periodRef.current = period;

  // Changement de profil, de période / déconnexion : on repart de zéro.
  useEffect(() => {
    setRows(null);
    setSaved(null);
    setError("");
  }, [me, enabled, period]);

  async function load() {
    if (!me || !period) return;
    const asked = period;
    setLoading(true);
    setError("");
    try {
      const data = await request(
        `/api/suivi?member=${encodeURIComponent(me)}&period=${encodeURIComponent(period)}`,
        pin
      );
      if (periodRef.current !== asked) return; // réponse d'une autre période
      const initial = data.rows ? groupRows(data.rows) : defaultRows(me);
      setRows(initial);
      setSaved(initial);
    } catch {
      setError(online ? "Impossible de charger ton suivi pour le moment." : "Ton suivi n'est pas disponible hors ligne.");
    } finally {
      setLoading(false);
    }
  }

  const dirty = rows !== null && JSON.stringify(rows) !== JSON.stringify(saved);

  // Applique une modification (sans enregistrer).
  function update(fn) {
    setRows((cur) => fn(cur || []));
  }

  // Enregistre les lignes actuelles. Lève une erreur en cas d'échec.
  async function save() {
    if (!dirty) return;
    const current = rows;
    await request("/api/suivi", pin, {
      method: "PUT",
      body: JSON.stringify({ member: me, period, rows: current }),
    });
    setSaved(current);
  }

  // Abandonne les modifications non enregistrées.
  function discard() {
    setRows(saved);
  }

  return { rows, loading, error, dirty, load, update, save, discard };
}
