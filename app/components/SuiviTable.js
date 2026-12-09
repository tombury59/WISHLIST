"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MEMBERS } from "../lib/members";
import { avatarColor } from "../lib/format";
import { STEPS, canonWho, groupRows, newRowId, samePerson } from "../hooks/useSuivi";
import Icon from "./Icon";
import ClovisArt from "./ClovisArt";

// Onglet « Suivi » des notes : un tableau perso pour suivre ses cadeaux.
// Une ligne = une personne + un cadeau, avec 4 cases : commandé, livré,
// emballé, envoyé. On peut ajouter des lignes (deux cadeaux pour une même
// personne, ou quelqu'un qui n'est pas dans l'appli) et en supprimer.
// Enregistrement avec le bouton « Enregistrer » commun aux onglets (page).
// Nom du cadeau. Affiché : passe à la ligne s'il est long, 3 lignes au
// plus, puis coupé par « … ». Touché : il se modifie en entier (la case
// grandit avec le texte) ; Entrée valide au lieu d'ajouter une ligne.
function GiftCell({ value, label, onChange }) {
  const [editing, setEditing] = useState(false);
  if (!editing) {
    return (
      <button
        type="button"
        className={"suivi-gift-text" + (value ? "" : " is-empty")}
        onClick={() => setEditing(true)}
        onFocus={() => setEditing(true)}
        aria-label={label}
        title={value || undefined}
      >
        <span className="suivi-gift-clamp">{value || "Cadeau…"}</span>
      </button>
    );
  }
  return <GiftField value={value} label={label} onChange={onChange} onDone={() => setEditing(false)} />;
}

// Prénom : affiché en petit ; touché, il se modifie dans un champ (16 px, pour
// éviter le zoom automatique de l'iPhone) qui propose la famille.
function WhoCell({ value, onChange, onDone }) {
  const [editing, setEditing] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (editing) ref.current?.focus();
  }, [editing]);
  if (!editing) {
    return (
      <button
        type="button"
        className={"suivi-who-text" + (value ? "" : " is-empty")}
        onClick={() => setEditing(true)}
        onFocus={() => setEditing(true)}
        aria-label={value ? `Personne : ${value}` : "Personne"}
        title={value || undefined}
      >
        {value || "Qui ?"}
      </button>
    );
  }
  return (
    <input
      ref={ref}
      className="suivi-who"
      list="suivi-family"
      value={value}
      maxLength={40}
      placeholder="Qui ?"
      aria-label="Personne"
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        setEditing(false);
        onDone();
      }}
    />
  );
}

function GiftField({ value, label, onChange, onDone }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
  }, [value]);
  // Ouvert en modification : curseur à la fin du texte.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  return (
    <textarea
      ref={ref}
      className="suivi-gift"
      rows={1}
      value={value}
      maxLength={120}
      placeholder="Cadeau…"
      aria-label={label}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={onDone}
    />
  );
}

export default function SuiviTable({ rows, loading, error, online, onRetry, update, onConfirm }) {
  const [focusId, setFocusId] = useState(null); // ligne ajoutée : on place le curseur dedans
  const listRef = useRef(null);

  useEffect(() => {
    if (!focusId) return;
    listRef.current?.querySelector(`[data-row="${focusId}"] .suivi-who-text`)?.focus();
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
          <div key={s.key} className="suivi-stat">
            <Icon name={s.icon} size={20} />
            <span>{s.label}</span>
            <b>
              {filled.filter((r) => r[s.key]).length}/{filled.length}
            </b>
          </div>
        ))}
      </div>

      <div className="card suivi-table" role="table" aria-label="Suivi de mes cadeaux">
        <div className="suivi-row suivi-head" role="row">
          <span role="columnheader">Personne</span>
          <span role="columnheader" className="suivi-head-gift">
            <Icon name="gift" size={15} /> Cadeau
          </span>
          {STEPS.map((s) => (
            <span key={s.key} role="columnheader" className="suivi-head-step" title={s.label}>
              <Icon name={s.icon} size={16} />
              <small>{s.label}</small>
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
          // Barre de couleur à gauche : celle du membre, ou grise pour
          // quelqu'un hors de l'appli.
          const bar = member ? avatarColor(r.who) : r.who.trim() ? "var(--border-strong)" : null;
          return (
            <div
              key={r.id}
              data-row={r.id}
              className={"suivi-row" + (grouped ? " is-grouped" : "") + (bar ? " has-bar" : "")}
              style={bar ? { "--c": bar } : undefined}
              role="row"
            >
              <label className="suivi-who-cell">
                <WhoCell
                  value={r.who}
                  onChange={(v) => setRow(r.id, { who: v })}
                  onDone={() => settleWho(r.id)}
                />
              </label>
              <GiftCell
                value={r.gift}
                label={`Cadeau pour ${r.who || "cette personne"}`}
                onChange={(v) => setRow(r.id, { gift: v })}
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
