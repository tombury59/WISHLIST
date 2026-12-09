import { NextResponse } from "next/server";
import { MEMBER_NAMES } from "../../lib/members";
import { kv } from "../../lib/kv";
import { checkPin, unauthorized } from "../_lib/auth";
import { LEGACY_NAME, LEGACY_PERIOD, MAX_PERIODS, PERIODS_KEY, isPeriodId, periodField } from "../_lib/periods";

export const dynamic = "force-dynamic";

// Périodes des notes perso d'un membre (voir _lib/periods.js).
// Coût : 1 commande pour lister ; création / renommage : 1 ; suppression : 3.

const cleanName = (n) => String(n || "").replace(/\s+/g, " ").trim().slice(0, 40);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function badMember(member) {
  return !MEMBER_NAMES.includes(member)
    ? NextResponse.json({ error: "Membre inconnu" }, { status: 400 })
    : null;
}

// GET /api/periodes?member=X -> { periods: [{ id, name, at }] }
// La toute première fois, chacun reçoit la période « Noël 2026 », qui contient
// ses notes et son suivi d'avant les périodes (rien à déplacer en base : elle
// lit les mêmes champs). Une seule fois par membre.
export async function GET(request) {
  if (!checkPin(request)) return unauthorized();
  const member = new URL(request.url).searchParams.get("member") || "";
  const bad = badMember(member);
  if (bad) return bad;

  let periods = await kv.hget(PERIODS_KEY, member);
  if (!Array.isArray(periods)) {
    periods = [{ id: LEGACY_PERIOD, name: LEGACY_NAME, at: Date.now() }];
    await kv.hset(PERIODS_KEY, { [member]: periods });
  }
  return NextResponse.json({ periods });
}

// POST /api/periodes { member, name } -> { periods, id }
export async function POST(request) {
  if (!checkPin(request)) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const bad = badMember(body.member);
  if (bad) return bad;
  const name = cleanName(body.name);
  if (!name) return NextResponse.json({ error: "Nom manquant" }, { status: 400 });
  const periods = Array.isArray(body.periods) ? body.periods : null; // liste connue de l'appli
  if (!periods || periods.length >= MAX_PERIODS) {
    return NextResponse.json({ error: "Trop de périodes" }, { status: 400 });
  }
  const id = newId();
  const next = [...sanitize(periods), { id, name, at: Date.now() }];
  await kv.hset(PERIODS_KEY, { [body.member]: next });
  return NextResponse.json({ periods: next, id });
}

// PATCH /api/periodes { member, id, name, periods } -> { periods }
export async function PATCH(request) {
  if (!checkPin(request)) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const bad = badMember(body.member);
  if (bad) return bad;
  const name = cleanName(body.name);
  if (!name || !isPeriodId(body.id) || !Array.isArray(body.periods)) {
    return NextResponse.json({ error: "Demande invalide" }, { status: 400 });
  }
  const next = sanitize(body.periods).map((p) => (p.id === body.id ? { ...p, name } : p));
  await kv.hset(PERIODS_KEY, { [body.member]: next });
  return NextResponse.json({ periods: next });
}

// DELETE /api/periodes { member, id, periods } -> { periods }
// Supprime aussi les notes et le suivi de la période.
export async function DELETE(request) {
  if (!checkPin(request)) return unauthorized();
  const body = await request.json().catch(() => ({}));
  const bad = badMember(body.member);
  if (bad) return bad;
  if (!isPeriodId(body.id) || !Array.isArray(body.periods)) {
    return NextResponse.json({ error: "Demande invalide" }, { status: 400 });
  }
  const next = sanitize(body.periods).filter((p) => p.id !== body.id);
  const field = periodField(body.member, body.id);
  await Promise.all([
    kv.hset(PERIODS_KEY, { [body.member]: next }),
    kv.hdel("notes", field),
    kv.hdel("suivi", field),
  ]);
  return NextResponse.json({ periods: next });
}

// Liste envoyée par l'appli : on ne garde que des entrées propres.
function sanitize(list) {
  return list
    .filter((p) => p && isPeriodId(p.id))
    .slice(0, MAX_PERIODS)
    .map((p) => ({ id: p.id, name: cleanName(p.name) || "Sans nom", at: Number(p.at) || Date.now() }));
}
