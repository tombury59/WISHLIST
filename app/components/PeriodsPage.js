"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import ClovisArt from "./ClovisArt";

// Accueil de « Mes notes » : une grande carte par période (« Noël 2026 »,
// « Anniv Sam 2027 »…). On entre dans une période pour y écrire ses notes et
// suivre ses cadeaux. On peut en créer (juste un nom), renommer, supprimer.
export default function PeriodsPage({
  periods,
  loading,
  error,
  online,
  onRetry,
  onOpen, // (id) => void
  onCreate, // async (name) => id
  onRename, // async (id, name) => void
  onDelete, // (période) => void (la page demande confirmation)
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState("");
  const [failed, setFailed] = useState("");
  const createRef = useRef(null);
  const editRef = useRef(null);

  useEffect(() => {
    if (creating) createRef.current?.focus();
  }, [creating]);
  useEffect(() => {
    if (editId) editRef.current?.select();
  }, [editId]);

  if (!periods) {
    return loading || !error ? (
      <div className="empty-state empty-loading">
        <ClovisArt pose="fouille" width={120} className="empty-art" />
        <p className="empty-text">Clovis cherche tes périodes…</p>
      </div>
    ) : (
      <div className="empty-state">
        <ClovisArt pose="decu" width={110} className="empty-art" />
        <p className="empty-title">Notes indisponibles</p>
        <p className="empty-text">{error}</p>
        {online && (
          <button className="btn btn-soft" onClick={onRetry}>
            Réessayer
          </button>
        )}
      </div>
    );
  }

  async function submitCreate(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    setFailed("");
    try {
      const id = await onCreate(n);
      setName("");
      setCreating(false);
      onOpen(id);
    } catch {
      setFailed("Impossible de créer la période, réessaie.");
    } finally {
      setBusy(false);
    }
  }

  async function submitRename(e) {
    e?.preventDefault();
    const n = editName.trim();
    const id = editId;
    setEditId(null);
    if (!n || busy) return;
    const current = periods.find((p) => p.id === id);
    if (!current || current.name === n) return;
    setBusy(true);
    setFailed("");
    try {
      await onRename(id, n);
    } catch {
      setFailed("Impossible de renommer, réessaie.");
    } finally {
      setBusy(false);
    }
  }

  // Les plus récentes d'abord.
  const sorted = [...periods].sort((a, b) => b.at - a.at);

  return (
    <div className="periods">
      <div className="periods-grid">
        {sorted.map((p) =>
          editId === p.id ? (
            <form key={p.id} className="period-card is-editing" onSubmit={submitRename}>
              <input
                ref={editRef}
                className="period-input"
                value={editName}
                maxLength={40}
                onChange={(e) => setEditName(e.target.value)}
                onBlur={submitRename}
                onKeyDown={(e) => e.key === "Escape" && setEditId(null)}
                aria-label="Nouveau nom de la période"
              />
            </form>
          ) : (
            <div key={p.id} className="period-card">
              <button className="period-open" onClick={() => onOpen(p.id)}>
                <span className="period-name">{p.name}</span>
                <span className="period-go">
                  Ouvrir <Icon name="arrowRight" size={15} />
                </span>
              </button>
              {online && (
                <div className="period-actions">
                  <button
                    className="icon-btn icon-btn-sm"
                    onClick={() => {
                      setEditId(p.id);
                      setEditName(p.name);
                    }}
                    aria-label={`Renommer ${p.name}`}
                    title="Renommer"
                  >
                    <Icon name="edit" size={15} />
                  </button>
                  <button
                    className="icon-btn icon-btn-sm"
                    onClick={() => onDelete(p)}
                    aria-label={`Supprimer ${p.name}`}
                    title="Supprimer"
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              )}
            </div>
          )
        )}

        {/* Nouvelle période : juste un nom */}
        {online &&
          (creating ? (
            <form className="period-card period-new is-editing" onSubmit={submitCreate}>
              <input
                ref={createRef}
                className="period-input"
                value={name}
                maxLength={40}
                placeholder="Ex. Anniv Sam 2027"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setCreating(false)}
                aria-label="Nom de la nouvelle période"
              />
              <div className="period-new-actions">
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setCreating(false)}>
                  Annuler
                </button>
                <button className="btn btn-primary btn-sm" disabled={!name.trim() || busy}>
                  Créer
                </button>
              </div>
            </form>
          ) : (
            <button className="period-card period-new" onClick={() => setCreating(true)}>
              <span className="period-plus">
                <Icon name="plus" size={22} strokeWidth={2.2} />
              </span>
              <span className="period-new-label">Nouvelle période</span>
            </button>
          ))}
      </div>
      {failed && <p className="hint">{failed}</p>}
      {!online && <p className="hint">Hors ligne : création et modification des périodes indisponibles.</p>}
    </div>
  );
}
