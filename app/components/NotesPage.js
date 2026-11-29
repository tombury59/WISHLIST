"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { avatarColor, timeAgo } from "../lib/format";
import { MENTION_END_RE, linkHref, matchMembers, tokenize, typingQuery } from "../lib/richtext";
import Avatar from "./Avatar";
import Icon from "./Icon";
import ClovisArt from "./ClovisArt";

// Notes perso : une grande page que seul son auteur voit dans l'appli.
//
// Éditeur : un <textarea> au texte transparent posé sur un « miroir » qui
// affiche le même texte, mis en valeur. Les deux ont exactement la même mise en
// forme, donc le curseur tombe pile. Dans le miroir :
//   - @Prénom   : couleur de la personne, ouvre sa liste ;
//   - liens     : soulignés, ouverts dans un nouvel onglet.
//
// Pas d'enregistrement automatique : bouton « Enregistrer » (ou Ctrl/Cmd+S).

export const NOTES_MAX = 10000;

export default function NotesPage({
  me,
  notes, // { text, at } | null (pas encore chargées)
  loading,
  error,
  draft,
  onDraft,
  online,
  onSave, // async () => void
  onRetry,
  onMention, // (prénom) => void
}) {
  const areaRef = useRef(null);
  const measureRef = useRef(null);
  const caretRef = useRef(null); // position du curseur à remettre après un changement
  const [suggest, setSuggest] = useState(null); // { start, query, items, index }
  const [suggestPos, setSuggestPos] = useState(null);
  const [status, setStatus] = useState(""); // "", "saving", "saved", "error"

  const dirty = notes !== null && draft !== notes.text;

  // Remet le curseur au bon endroit après un remplacement (mention, effacement).
  useLayoutEffect(() => {
    if (caretRef.current != null && areaRef.current) {
      const c = caretRef.current;
      caretRef.current = null;
      areaRef.current.setSelectionRange(c, c);
    }
  }, [draft]);

  // Un changement après un enregistrement efface le « Enregistré ».
  useEffect(() => {
    if (dirty && status === "saved") setStatus("");
  }, [dirty, status]);

  async function save() {
    if (!dirty || !online || status === "saving") return;
    setStatus("saving");
    try {
      await onSave();
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  // Position (dans l'éditeur) d'un index du texte : mesurée sur un clone caché.
  function coordsAt(index) {
    const box = measureRef.current;
    if (!box) return { top: 0, left: 0 };
    box.textContent = draft.slice(0, index);
    const mark = document.createElement("span");
    mark.textContent = "​";
    box.appendChild(mark);
    return { top: mark.offsetTop + mark.offsetHeight, left: mark.offsetLeft };
  }

  function updateSuggest(text, caret) {
    const q = typingQuery(text, caret);
    if (!q) return setSuggest(null);
    const items = matchMembers(q.query);
    if (!items.length) return setSuggest(null);
    setSuggest((cur) => ({
      ...q,
      items,
      index: cur && cur.start === q.start ? Math.min(cur.index, items.length - 1) : 0,
    }));
  }

  // La position de la liste se calcule une fois le texte affiché.
  useLayoutEffect(() => {
    setSuggestPos(suggest ? coordsAt(suggest.start) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggest?.start, draft]);

  function pick(item) {
    if (!suggest) return;
    const area = areaRef.current;
    const caret = area ? area.selectionStart : suggest.start + suggest.query.length + 1;
    const insert = `@${item} `;
    const next = draft.slice(0, suggest.start) + insert + draft.slice(caret);
    if (next.length > NOTES_MAX) return;
    caretRef.current = suggest.start + insert.length;
    onDraft(next);
    setSuggest(null);
    area?.focus();
  }

  function onKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      save();
      return;
    }
    if (suggest) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        setSuggest((s) => ({ ...s, index: (s.index + d + s.items.length) % s.items.length }));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(suggest.items[suggest.index]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSuggest(null);
        return;
      }
    }
  }

  // Saisie. Une mention (@prénom) s'efface d'un coup : on le
  // détecte sur le changement de texte lui-même (un seul caractère retiré à la
  // fin d'une mention), et non sur la touche Retour arrière, que les claviers
  // de téléphone ne signalent pas.
  function onChange(e) {
    let next = e.target.value;
    let caret = e.target.selectionStart;
    const prev = draft;
    if (next.length === prev.length - 1 && caret === e.target.selectionEnd) {
      const i = caret; // position du caractère retiré
      if (prev.slice(0, i) + prev.slice(i + 1) === next) {
        const m = prev.slice(0, i + 1).match(MENTION_END_RE);
        if (m) {
          const start = i + 1 - m[0].length;
          next = prev.slice(0, start) + prev.slice(i + 1);
          caret = start;
          caretRef.current = start;
        }
      }
    }
    onDraft(next);
    updateSuggest(next, caret);
  }

  // Sur téléphone, pendant la saisie, on écrit dans un champ de texte normal
  // (texte visible) : le miroir coloré est masqué. Superposer les deux n'est
  // pas fiable sur iPhone (Safari décale le texte et dessine lui-même le mot
  // en cours de frappe), ce qui faussait la position du curseur. Le texte
  // coloré et cliquable revient dès que le clavier se ferme.
  // Aussi : la barre de navigation se cache et la barre « Enregistrer » ne
  // flotte plus (elles masquaient la ligne en cours au-dessus du clavier).
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
  const [typing, setTypingState] = useState(false);
  function setTyping(on) {
    if (!touch) return;
    setTypingState(on);
    document.body.classList.toggle("notes-typing", on);
  }
  useEffect(() => () => document.body.classList.remove("notes-typing"), []);

  // En saisie (téléphone), le champ prend la hauteur de son propre texte.
  useLayoutEffect(() => {
    const a = areaRef.current;
    if (!a) return;
    if (typing) {
      a.style.height = "auto";
      a.style.height = a.scrollHeight + "px";
    } else {
      a.style.height = "";
    }
  }, [typing, draft]);

  // La liste de suggestions reste entièrement dans l'éditeur (bord droit).
  const listRef = useRef(null);
  useLayoutEffect(() => {
    const l = listRef.current;
    if (!l || !suggestPos) return;
    const max = l.parentElement.clientWidth - l.offsetWidth - 8;
    l.style.left = Math.max(8, Math.min(suggestPos.left, max)) + "px";
  }, [suggestPos, suggest]);

  // ---------- Chargement / erreur ----------
  if (!notes) {
    return (
      <section className="page notes-page">
        <NotesHead me={me} />
        {loading || !error ? (
          <div className="empty-state empty-loading">
            <ClovisArt pose="fouille" width={120} className="empty-art" />
            <p className="empty-text">Clovis cherche tes notes…</p>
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
        )}
      </section>
    );
  }

  const parts = tokenize(draft);
  const near = draft.length > NOTES_MAX * 0.9;

  return (
    <section className="page notes-page">
      <NotesHead me={me} />

      <div className="card notes-card">
        <div className={"notes-editor" + (typing ? " is-typing" : "")}>
          {/* Le miroir : même texte, mis en valeur et cliquable. */}
          <div className="notes-text notes-mirror" aria-hidden="true">
            {parts.map((p, i) => {
              if (typeof p === "string") return p;
              if (p.url) {
                // Nouvel onglet : la note reste ouverte, rien n'est perdu.
                return (
                  <a
                    key={i}
                    href={linkHref(p.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={-1}
                    className="note-link"
                    title="Ouvrir le lien"
                  >
                    {p.url}
                  </a>
                );
              }
              if (p.name) {
                return (
                  <button
                    key={i}
                    type="button"
                    tabIndex={-1}
                    className="mention"
                    style={{ "--c": avatarColor(p.name) }}
                    onClick={() => onMention(p.name)}
                    title={`Ouvrir la liste de ${p.name}`}
                  >
                    @{p.name}
                  </button>
                );
              }
              return null;
            })}
            {"​"}
          </div>
          <textarea
            ref={areaRef}
            className="notes-text notes-area"
            value={draft}
            maxLength={NOTES_MAX}
            placeholder="Écris ce que tu veux : idées de cadeaux, tailles, rappels… Tape @ pour citer quelqu'un."
            spellCheck
            onChange={onChange}
            onKeyDown={onKeyDown}
            onClick={(e) => updateSuggest(draft, e.currentTarget.selectionStart)}
            onFocus={() => setTyping(true)}
            onBlur={() => {
              setTyping(false);
              setTimeout(() => setSuggest(null), 300);
            }}
            aria-label="Mes notes"
          />
          {/* Clone caché qui sert à mesurer où se trouve le « @ ». */}
          <div ref={measureRef} className="notes-text notes-measure" aria-hidden="true" />

          {suggest && suggestPos && (
            <ul
              ref={listRef}
              className="mention-list"
              role="listbox"
              style={{ top: suggestPos.top + 4, left: suggestPos.left }}
            >
              {suggest.items.map((item, i) => {
                return (
                  <li key={item}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={i === suggest.index}
                      className={"mention-option" + (i === suggest.index ? " is-on" : "")}
                      // mousedown bloqué : le champ garde le focus (le clavier
                      // du téléphone reste ouvert) ; le choix se fait au toucher
                      // complet, ce qui laisse faire défiler la liste.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pick(item)}
                    >
                      <Avatar name={item} size="xs" />
                      <span>{item}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="notes-bar">
        <span className={"notes-status" + (dirty ? " is-dirty" : "")}>
          {status === "saving"
            ? "Enregistrement…"
            : status === "error"
            ? "Échec de l'enregistrement, réessaie."
            : dirty
            ? "Modifications non enregistrées"
            : status === "saved"
            ? "Enregistré ✓"
            : notes.at
            ? `Enregistré ${timeAgo(notes.at)}`
            : "Rien d'enregistré pour l'instant"}
          {near && ` · ${draft.length} / ${NOTES_MAX}`}
        </span>
        <button
          className="btn btn-primary"
          onClick={save}
          disabled={!dirty || !online || status === "saving"}
          title={online ? "Enregistrer (Ctrl+S)" : "Enregistrement possible seulement en ligne"}
        >
          <Icon name="check" size={17} strokeWidth={2.2} />
          Enregistrer
        </button>
      </div>
      {!online && <p className="hint">Hors ligne : tu pourras enregistrer au retour du réseau.</p>}
    </section>
  );
}

function NotesHead({ me }) {
  return (
    <header className="page-head">
      <span className="page-avatar notes-icon">
        <Icon name="note" size={24} />
      </span>
      <div className="page-titles">
        <h1 className="page-title">Mes notes</h1>
        <p className="page-sub">
          <Icon name="lock" size={13} className="inline-icon" /> Rien qu'à toi, {me} : personne
          d'autre ne les voit.
        </p>
      </div>
    </header>
  );
}
