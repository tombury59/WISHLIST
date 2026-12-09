"use client";

import { useEffect, useRef, useState } from "react";
import { MEMBERS } from "../lib/members";
import { request } from "../lib/http";

// Tableau de suivi des cadeaux (perso). Enregistrement automatique, regroupé :
// on attend un court instant après la dernière modification avant d'envoyer
// (1 commande en base par envoi), et on envoie ce qui reste quand l'appli
// passe en arrière-plan ou se ferme.
const SAVE_DELAY_MS = 1800;

// Les étapes, dans l'ordre (cocher une étape coche aussi celles d'avant).
export const STEPS = [
  { key: "c", label: "Commandé" },
  { key: "l", label: "Livré" },
  { key: "e", label: "Emballé" },
  { key: "s", label: "Envoyé" },
];

export const newRowId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Au départ : une ligne par membre de la famille (sauf soi).
function defaultRows(me) {
  return MEMBERS.filter((m) => m !== me).map((m) => ({ id: newRowId(), who: m, gift: "" }));
}

export function useSuivi(pin, me, enabled, online) {
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("idle"); // idle | pending | saving | saved | error
  const pendingRef = useRef(null); // { rows, pin, me } à envoyer
  const timerRef = useRef(null);
  const ctxRef = useRef({ pin, me });
  ctxRef.current = { pin, me };

  // Changement de profil / déconnexion : on envoie ce qui restait (au nom de
  // l'ancien profil), puis on repart de zéro.
  useEffect(() => {
    if (pendingRef.current) send(true);
    clearTimeout(timerRef.current);
    pendingRef.current = null;
    setRows(null);
    setError("");
    setStatus("idle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, enabled]);

  async function load() {
    if (!me) return;
    setLoading(true);
    setError("");
    try {
      const data = await request(`/api/suivi?member=${encodeURIComponent(me)}`, pin);
      setRows(data.rows ?? defaultRows(me));
      setStatus(data.at ? "saved" : "idle");
    } catch {
      setError(online ? "Impossible de charger ton suivi pour le moment." : "Ton suivi n'est pas disponible hors ligne.");
    } finally {
      setLoading(false);
    }
  }

  async function send(keepalive = false) {
    const data = pendingRef.current;
    if (!data) return;
    const { rows, pin, me } = data;
    pendingRef.current = null;
    clearTimeout(timerRef.current);
    if (!keepalive) setStatus("saving");
    try {
      await request("/api/suivi", pin, {
        method: "PUT",
        body: JSON.stringify({ member: me, rows }),
        keepalive,
      });
      if (!pendingRef.current) setStatus("saved");
    } catch {
      // Échec (hors ligne…) : on garde de quoi réessayer.
      if (!pendingRef.current) pendingRef.current = data;
      setStatus("error");
    }
  }

  // Applique une modification puis programme l'envoi.
  function update(fn) {
    setRows((cur) => {
      const next = fn(cur || []);
      pendingRef.current = { rows: next, ...ctxRef.current };
      return next;
    });
    setStatus("pending");
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => send(), SAVE_DELAY_MS);
  }

  // Envoi immédiat de ce qui reste quand l'appli se cache / se ferme, et
  // nouvel essai au retour du réseau.
  useEffect(() => {
    const flush = () => pendingRef.current && send(true);
    const onHide = () => document.visibilityState === "hidden" && flush();
    const onOnline = () => pendingRef.current && send();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { rows, loading, error, status, load, update };
}
