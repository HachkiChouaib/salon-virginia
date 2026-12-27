import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { journeys, partners, salon } from "../src/data/salon.ts";
import { ar } from "../src/i18n/ar.ts";
import { en } from "../src/i18n/en.ts";
import { es } from "../src/i18n/es.ts";
import { fr } from "../src/i18n/fr.ts";
import { sendContact } from "../src/lib/contact.ts";
import { createHair, GUIDES, hairStyles, STRANDS } from "../src/lib/three/hair.ts";

test("contenu, logos et images sont au complet dans les quatre langues", () => {
  const shape = (value: unknown): unknown =>
    value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).map(([key, v]) => [key, shape(v)]))
      : Boolean(value);
  assert.equal(fr.services.groups.flatMap(({ items }) => items).length, 14);
  for (const t of [ar, en, es]) assert.deepEqual(shape(t), shape(fr));

  assert.equal(journeys.hair.length, hairStyles.length);
  // Chaque étape 3D montre un service différent, qui existe bien dans la liste.
  for (const [steps, group] of [
    [journeys.hair, 0],
    [journeys.face, 1],
    [journeys.nails, 3],
  ] as const) {
    const names = steps.map(({ item }) => fr.services.groups[group].items[item]);
    assert.ok(names.every(Boolean));
    assert.equal(new Set(names).size, steps.length);
  }
  for (const file of [
    salon.photo,
    salon.initials.src,
    ...partners.map((p) => p.logo),
    ...Object.values(journeys).flatMap((steps) => steps.map((s) => s.still)),
  ])
    assert.ok(existsSync(`public${file}`), file);
  assert.equal(salon.phoneHref, `tel:${salon.phone.replace(/[ -]/g, "")}`);
});

test("le formulaire envoie les bons champs et signale un refus", async (t) => {
  let success = true;
  const send = t.mock.method(globalThis, "fetch", async () => Response.json({ success }));
  const fields = { name: "Amina", phone: "0600000000", email: "", message: "Bonjour" };

  await sendContact(fields);
  const [url, options] = send.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(url, "https://api.web3forms.com/submit");
  const body = JSON.parse(String(options.body));
  assert.ok(body.access_key);
  assert.equal(body.phone, fields.phone);
  assert.match(body.message, /Amina[^]*0600000000[^]*Bonjour/);
  assert.ok(!("email" in body), "pas d'adresse de réponse inventée");

  success = false;
  await assert.rejects(sendContact(fields));
});

/** Description JSON placée au début d'un fichier .glb. */
function readModel(file: string) {
  const data = readFileSync(file);
  assert.equal(data.toString("ascii", 0, 4), "glTF");
  return JSON.parse(data.toString("utf8", 20, 20 + data.readUInt32LE(12)));
}

test("les modèles 3D contiennent tout ce que les scènes utilisent", () => {
  type Node = { name: string; extras?: { nails: { width: number }[] } };
  const hand: Node[] = readModel("public/hand.glb").nodes;
  assert.ok(hand.some(({ name }) => name === "hand"));
  const nails = hand.find(({ name }) => name === "nails")?.extras?.nails ?? [];
  assert.equal(nails.length, 5);
  assert.ok(nails.every(({ width }) => width > 0));
  assert.ok(readModel("public/mannequin.glb").meshes.length > 0);
});

test("les guides des cinq coiffures sont valides et restent hors de la tête", () => {
  const { guides, strands } = createHair();
  const { points, front, back } = GUIDES;
  assert.equal(guides.length, hairStyles.length * 2 * (front + back) * points * 4);
  assert.ok(guides.every(Number.isFinite));
  for (let i = 0; i < guides.length; i += 4) {
    const [x, y, z] = [
      guides[i] / 0.79,
      (guides[i + 1] - 0.13) / 0.95,
      (guides[i + 2] + 0.08) / 0.96,
    ];
    assert.ok(Math.hypot(x, y, z) > 0.97, `guide dans le crâne au point ${i / 4}`);
  }
  assert.equal(strands.getAttribute("root").count, STRANDS);
  for (const name of ["root", "trait"])
    assert.ok(strands.getAttribute(name).array.every(Number.isFinite));
});
