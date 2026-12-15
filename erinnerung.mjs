// Läuft täglich über GitHub Actions: meldet Eier, die in 2 Tagen rausmüssen.
import admin from "firebase-admin";

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_KEY)) });
const db = admin.firestore();

const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const de = d => d.split("-").reverse().join(".");
const heute = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
const faellig = plus(heute, 2);       // Abgabe in 2 Tagen ...
const gelegt = plus(faellig, -21);    // ... also gelegt vor 19 Tagen

let lose = 0, verpackt = 0;
for (const d of (await db.collection("eier").get()).docs) {
  const x = d.data();
  if (d.id === "_lager") {
    for (const p of Object.values(x.packs || {}))
      if (!p.wer) for (const e of p.eier) if (e.gelegt === gelegt) verpackt += e.n;
  } else if (x.gelegt === gelegt) lose += x.anzahl;
}
if (!lose && !verpackt) { console.log("Nichts fällig."); process.exit(0); }

const text = `Eier: bis ${de(faellig)} rausgeben: ${lose} lose, ${verpackt} in Schachteln.`;
const { SEVEN_KEY, SMS_NUMMER, NTFY_TOPIC } = process.env;

if (SEVEN_KEY && SMS_NUMMER) {
  const res = await fetch("https://gateway.seven.io/api/sms", {
    method: "POST",
    headers: { "X-Api-Key": SEVEN_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ to: SMS_NUMMER, text, from: "Eier" })
  });
  const antwort = await res.text();
  if (!res.ok || !antwort.includes("100")) throw new Error("SMS fehlgeschlagen: " + antwort);
  console.log("SMS gesendet.");
}
if (NTFY_TOPIC) {
  const res = await fetch("https://ntfy.sh/" + NTFY_TOPIC, { method: "POST", body: text });
  if (!res.ok) throw new Error("ntfy fehlgeschlagen");
  console.log("Push gesendet.");
}
