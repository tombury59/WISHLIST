"use client";

import { useEffect, useState } from "react";
import { MEMBERS } from "../lib/members";
import { STORAGE } from "../lib/constants";
import Avatar from "./Avatar";
import Icon from "./Icon";

// Navigation latérale (grand écran) : ma liste, les cadeaux (à offrir / reçus),
// les notes, l'activité, puis toute la famille, et mon compte en bas.
// Elle se replie en une fine barre d'icônes (le contenu prend la place) ; le
// choix est retenu sur l'appareil.
export default function Sidebar({
  me,
  section,
  active,
  counts, // { membre: nb de souhaits actifs }
  giftCount, // nb de cadeaux que j'ai réservés (à offrir)
  onOpenList,
  onGo,
}) {
  const others = MEMBERS.filter((m) => m !== me);
  const onLists = section === "lists";

  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false); // pas d'animation au chargement
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORAGE.sideCollapsed) === "1");
    } catch {
      /* stockage indisponible : dépliée */
    }
    const t = setTimeout(() => setReady(true), 50);
    return () => clearTimeout(t);
  }, []);
  function toggle() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(STORAGE.sideCollapsed, c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });
  }
  // Infobulle (nom de la rubrique) quand seules les icônes sont visibles.
  const tip = (label) => (collapsed ? label : undefined);

  return (
    <>
    <aside className={"side" + (collapsed ? " is-collapsed" : "") + (ready ? " is-ready" : "")}>
      <div className="brand">
        <span className="brand-mark">
          <Icon name="gift" size={20} />
        </span>
        <span className="brand-text">
          <strong>Souhaits</strong>
          <small>La liste de la famille</small>
        </span>
        {/* Dépliée : bouton pour replier, à côté du logo. */}
        {!collapsed && (
          <button
            type="button"
            className="icon-btn icon-btn-sm side-toggle"
            onClick={toggle}
            aria-label="Replier le menu"
            title="Replier le menu"
            aria-expanded="true"
          >
            <Icon name="chevronLeft" size={17} />
          </button>
        )}
      </div>

      <nav className="side-nav" aria-label="Rubriques">
        <button
          className={"side-item" + (onLists && active === me ? " is-active" : "")}
          onClick={() => onOpenList(me)}
          title={tip("Ma liste")}
        >
          <Icon name="list" size={18} />
          <span className="side-label">Ma liste</span>
          {counts[me] > 0 && <span className="count">{counts[me]}</span>}
        </button>
        <button
          className={"side-item" + (section === "gifts" ? " is-active" : "")}
          onClick={() => onGo("gifts")}
          data-tour="nav-gifts"
          title={tip("Cadeaux")}
        >
          <Icon name="gift" size={18} />
          <span className="side-label">Cadeaux</span>
          {giftCount > 0 && <span className="count count-accent">{giftCount}</span>}
        </button>
        <button
          className={"side-item" + (section === "notes" ? " is-active" : "")}
          onClick={() => onGo("notes")}
          data-tour="nav-notes"
          title={tip("Mes notes")}
        >
          <Icon name="note" size={18} />
          <span className="side-label">Mes notes</span>
        </button>
        <button
          className={"side-item" + (section === "activity" ? " is-active" : "")}
          onClick={() => onGo("activity")}
          data-tour="nav-activity"
          title={tip("Activité")}
        >
          <Icon name="clock" size={18} />
          <span className="side-label">Activité</span>
        </button>
      </nav>

      <p className="side-title">La famille</p>
      <nav className="side-nav side-members" aria-label="Listes de la famille" data-tour="family">
        {others.map((m) => (
          <button
            key={m}
            className={"side-item" + (onLists && active === m ? " is-active" : "")}
            onClick={() => onOpenList(m)}
            title={tip(m)}
          >
            <Avatar name={m} size="sm" />
            <span className="side-label">{m}</span>
            {counts[m] > 0 && <span className="count">{counts[m]}</span>}
          </button>
        ))}
      </nav>

      <button
        className={"side-item side-account" + (section === "account" ? " is-active" : "")}
        onClick={() => onGo("account")}
        data-tour="nav-account"
        title={tip(`${me} — mon compte`)}
      >
        <Avatar name={me} size="sm" />
        <span className="side-label">
          {me}
          <small>Mon compte</small>
        </span>
      </button>
    </aside>
    {/* Repliée : languette accrochée en haut à droite de la barre d'icônes,
        pour la déplier (hors de la colonne pour ne pas être coupée par son
        défilement). */}
    {collapsed && (
      <button
        type="button"
        className="side-tab"
        onClick={toggle}
        aria-label="Déplier le menu"
        title="Déplier le menu"
        aria-expanded="false"
      >
        <Icon name="chevronRight" size={15} strokeWidth={2.2} />
      </button>
    )}
    </>
  );
}
