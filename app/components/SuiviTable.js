"use client";

import { useEffect, useRef, useState } from "react";
import { MEMBERS } from "../lib/members";
import { avatarColor } from "../lib/format";
import { STEPS, canonWho, groupRows, newRowId, samePerson } from "../hooks/useSuivi";
import Avatar from "./Avatar";
import Icon from "./Icon";
import ClovisArt from "./ClovisArt";

// Onglet « Suivi » des notes : un tableau perso pour suivre ses cadeaux.
// Une ligne = une personne + un cadeau, avec 4 cases : commandé, livré,
// emballé, envoyé. On peut ajouter des lignes (deux cadeaux pour une même
// personne, ou quelqu'un qui n'est pas dans l'appli) et en supprimer.
// Enregistrement avec le bouton « Enregistrer » commun aux onglets (page).
export default function SuiviTable({ rows, loading, error, online, onRetry, update, onConfirm }) {
  const [focusId, setFocusId] = useState(null); // ligne ajoutée : on place le curseur dedans
  const listRef = useRef(null);

  useEffect(() => {
    if (!focusId) return;
    listRef.current?.querySelector(`[data-row="${focusId}"] .suivi-who`)?.focus();
    setFocusId(null);
  }, [focusId, rows]);

  if (!rows) {
    return loading || !error ? (
      <div className="empty-state empty-loading">
        <ClovisArt pose="fouille" width={120} className="empty-art" />
        <p className="empty-text">Clovis cherche ton suivi…</p>
      </div>
    ) : (
      <div className="empty-state">
        <ClovisArt pose="decu" width={110} className="empty-art" />
        <p className="empty-title">Suivi indisponible</p>
        <p className="empty-text">{error}</p>
        {online && (
          <button className="btn btn-soft" onClick={onRetry}>
            Réessayer
          </button>
        )}
      </div>
    );
  }

  const setRow = (id, patch) => update((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  // En quittant le champ « Personne » : nom remis au propre et lignes
  // regroupées par personne (pas pendant la frappe, sinon la ligne sauterait).
  function settleWho(id) {
    const next = groupRows(
      rows.map((r) => (r.id === id && canonWho(r.who) !== r.who ? { ...r, who: canonWho(r.who) } : r))
    );
    const changed = next.some((r, i) => r !== rows[i]);
    if (changed) update(() => next);
  }
  // Les étapes se suivent : cocher une étape coche aussi toutes celles d'avant
  // (« Envoyé » => commandé, livré, emballé) ; décocher une étape décoche aussi
  // celles d'après.
  const toggle = (id, key) =>
    update((rs) =>
      rs.map((r) => {
        if (r.id !== id) return r;
        const i = STEPS.findIndex((s) => s.key === key);
        const on = !r[key];
        const next = { ...r };
        STEPS.forEach((s, j) => {
          if (on && j <= i) next[s.key] = 1;
          if (!on && j >= i) delete next[s.key];
        });
        return next;
      })
    );
  function addRow(who = "") {
    const id = newRowId();
    update((rs) => [...rs, { id, who, gift: "" }]);
    setFocusId(id);
  }
  function removeRow(r) {
    const del = () => update((rs) => rs.filter((x) => x.id !== r.id));
    const used = r.gift.trim() || STEPS.some((s) => r[s.key]);
    if (!used) return del();
    const what = [r.who, r.gift].filter((t) => t.trim()).join(" · ");
    onConfirm(`Supprimer la ligne « ${what} » ?`, del, "Supprimer");
  }

  // Récapitulatif : combien de cadeaux à chaque étape (lignes avec un cadeau
  // ou au moins une case cochée).
  const filled = rows.filter((r) => r.gift.trim() || STEPS.some((s) => r[s.key]));

  return (
    <div className="suivi" ref={listRef}>
      <div className="suivi-summary">
        {STEPS.map((s) => (
          <span key={s.key} className="suivi-count">
            {s.label}{" "}
            <b>
              {filled.filter((r) => r[s.key]).length}/{filled.length}
            </b>
          </span>
        ))}
      </div>

      <div className="card suivi-table" role="table" aria-label="Suivi de mes cadeaux">
        <div className="suivi-row suivi-head" role="row">
          <span role="columnheader">Personne</span>
          <span role="columnheader">Cadeau</span>
          {STEPS.map((s) => (
            <span key={s.key} role="columnheader" className="suivi-head-step">
              {s.label}
            </span>
          ))}
          <span />
        </div>

        {rows.length === 0 && (
          <p className="suivi-empty">Aucune ligne. Ajoute une personne et le cadeau que tu lui prépares.</p>
        )}

        {rows.map((r, idx) => {
          const grouped = samePerson(rows[idx - 1], r);
          const member = MEMBERS.includes(r.who);
          return (
            <div key={r.id} data-row={r.id} className={"suivi-row" + (grouped ? " is-grouped" : "")} role="row">
              <label className={"suivi-who-cell" + (member ? " is-member" : "")} style={member ? { "--c": avatarColor(r.who) } : undefined}>
                {member ? (
                  <Avatar name={r.who} size="xs" />
                ) : (
                  <span className="suivi-who-icon" aria-hidden="true">
                    <Icon name="user" size={14} />
                  </span>
                )}
                <input
                  className="suivi-who"
                  list="suivi-family"
                  value={r.who}
                  maxLength={40}
                  placeholder="Personne"
                  aria-label="Personne"
                  onChange={(e) => setRow(r.id, { who: e.target.value })}
                  onBlur={() => settleWho(r.id)}
                />
              </label>
              <input
                className="suivi-gift"
                value={r.gift}
                maxLength={120}
                placeholder="Cadeau…"
                aria-label={`Cadeau pour ${r.who || "cette personne"}`}
                onChange={(e) => setRow(r.id, { gift: e.target.value })}
              />
              <div className="suivi-steps">
                {STEPS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="checkbox"
                    aria-checked={!!r[s.key]}
                    aria-label={`${s.label}${r.gift ? " : " + r.gift : ""}`}
                    className={"suivi-step" + (r[s.key] ? " is-on" : "")}
                    onClick={() => toggle(r.id, s.key)}
                  >
                    <span className="suivi-box" aria-hidden="true">
                      {r[s.key] ? <Icon name="check" size={14} strokeWidth={3} /> : null}
                    </span>
                    <span className="suivi-step-label">{s.label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm suivi-del"
                onClick={() => removeRow(r)}
                aria-label="Supprimer la ligne"
                title="Supprimer la ligne"
              >
                <Icon name="x" size={15} />
              </button>
            </div>
          );
        })}
      </div>

      <datalist id="suivi-family">
        {MEMBERS.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <div className="suivi-foot">
        <button className="btn btn-soft" onClick={() => addRow()}>
          <Icon name="plus" size={17} />
          Ajouter une ligne
        </button>
      </div>
    </div>
  );
}
