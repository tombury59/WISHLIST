import { NextResponse } from "next/server";
import { MEMBER_NAMES } from "../../lib/members";
import { kv } from "../../lib/kv";
import { checkPin, unauthorized } from "../_lib/auth";
import { isPeriodId, periodField } from "../_lib/periods";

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

// GET /api/suivi?member=X&period=P -> { rows | null, at }   (null : jamais enregistré)
export async function GET(request) {
  if (!checkPin(request)) return unauthorized();
  const params = new URL(request.url).searchParams;
  const member = params.get("member") || "";
  const period = params.get("period") || "";
  if (!MEMBER_NAMES.includes(member) || (period && !isPeriodId(period))) {
    return NextResponse.json({ error: "Demande invalide" }, { status: 400 });
  }
  const data = await kv.hget(SUIVI_KEY, periodField(member, period));
  return NextResponse.json({ rows: data?.rows ?? null, at: data?.at || null });
}

// PUT /api/suivi { member, period, rows } -> { at }
export async function PUT(request) {
  if (!checkPin(request)) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const member = body.member || "";
  const period = body.period || "";
  if (!MEMBER_NAMES.includes(member) || (period && !isPeriodId(period))) {
    return NextResponse.json({ error: "Demande invalide" }, { status: 400 });
  }
  const rows = clean(body.rows);
  if (!rows) {
    return NextResponse.json({ error: "Tableau invalide" }, { status: 400 });
  }
  const at = Date.now();
  await kv.hset(SUIVI_KEY, { [periodField(member, period)]: { rows, at } });
  return NextResponse.json({ at });
}
