import { NextResponse } from "next/server";
import { MEMBER_NAMES } from "../../lib/members";
import { kv } from "../../lib/kv";
import { checkPin, unauthorized } from "../_lib/auth";

export const dynamic = "force-dynamic";

// Suivi des cadeaux (onglet « Suivi » des notes) : un tableau perso par membre,
// que lui seul affiche. Tout tient dans un seul hash KV `suivi`
// (champ = membre, valeur = { rows, at }).
// Coût : 1 commande pour lire, 1 par enregistrement (regroupés côté appli).
const SUIVI_KEY = "suivi";
const MAX_ROWS = 150;
const STEPS = ["c", "l", "e", "s"]; // commandé, livré, emballé, envoyé

// Ne garde que des lignes propres et de taille raisonnable.
function clean(rows) {
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) return null;
  const out = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") return null;
    const id = String(r.id || "").slice(0, 24);
    if (!id) return null;
    const row = {
      id,
      who: String(r.who || "").slice(0, 40),
      gift: String(r.gift || "").slice(0, 120),
    };
    for (const k of STEPS) if (r[k]) row[k] = 1;
    out.push(row);
  }
  return out;
}

// GET /api/suivi?member=X -> { rows | null, at }   (null : jamais enregistré)
export async function GET(request) {
  if (!checkPin(request)) return unauthorized();
  const member = new URL(request.url).searchParams.get("member") || "";
  if (!MEMBER_NAMES.includes(member)) {
    return NextResponse.json({ error: "Membre inconnu" }, { status: 400 });
  }
  const data = await kv.hget(SUIVI_KEY, member);
  return NextResponse.json({ rows: data?.rows ?? null, at: data?.at || null });
}

// PUT /api/suivi { member, rows } -> { at }
export async function PUT(request) {
  if (!checkPin(request)) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const member = body.member || "";
  if (!MEMBER_NAMES.includes(member)) {
    return NextResponse.json({ error: "Membre inconnu" }, { status: 400 });
  }
  const rows = clean(body.rows);
  if (!rows) {
    return NextResponse.json({ error: "Tableau invalide" }, { status: 400 });
  }
  const at = Date.now();
  await kv.hset(SUIVI_KEY, { [member]: { rows, at } });
  return NextResponse.json({ at });
}
