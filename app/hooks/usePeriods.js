"use client";

import { useEffect, useState } from "react";
import * as notesApi from "../lib/notes-api";

// Périodes des notes perso (« Noël 2026 », « Anniv Sam 2027 »…), chacune avec
// ses notes et son suivi. 1 requête pour la liste ; créer / renommer /
// supprimer envoie la liste connue (pas de relecture en base).
export function usePeriods(pin, me, enabled, online) {
  const [periods, setPeriods] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPeriods(null);
    setError("");
  }, [me, enabled]);

  async function load() {
    if (!me) return;
    setLoading(true);
    setError("");
    try {
      const data = await notesApi.getPeriods(pin, me);
      setPeriods(data.periods || []);
    } catch {
      setError(online ? "Impossible de charger tes périodes pour le moment." : "Tes notes ne sont pas disponibles hors ligne.");
    } finally {
      setLoading(false);
    }
  }

  async function create(name) {
    const data = await notesApi.createPeriod(pin, { member: me, name, periods: periods || [] });
    setPeriods(data.periods);
    return data.id;
  }

  async function rename(id, name) {
    const data = await notesApi.renamePeriod(pin, { member: me, id, name, periods: periods || [] });
    setPeriods(data.periods);
  }

  async function remove(id) {
    const data = await notesApi.deletePeriod(pin, { member: me, id, periods: periods || [] });
    setPeriods(data.periods);
  }

  return { periods, loading, error, load, create, rename, remove };
}
