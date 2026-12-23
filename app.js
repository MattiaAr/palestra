"use strict";
// App palestra e dieta: tutto gira nel browser, i dati stanno in localStorage
// e (se configurato) vengono copiati in un repo GitHub privato.

const P = window.PIANO;
// ?demo: dati di esempio in una chiave separata, niente backup e niente storico personale.
const DEMO = new URLSearchParams(location.search).has("demo");
const KEY = DEMO ? "palestra-demo" : "palestra-v1";
const CFG_KEY = DEMO ? "palestra-demo-cfg" : "palestra-cfg"; // token e repo: mai nel backup
if (DEMO) P.profilo = { pesoIniziale: 91, annoPesoIniziale: new Date().getFullYear() };
const PASTI = ["Colazione", "Pranzo", "Cena", "Spuntino"];

// ---------- utilità ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
const r0 = (n) => Math.round(n);
const r1 = (n) => Math.round(n * 10) / 10;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function dstr(d) { const z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
function parseD(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); }
const oggi = () => dstr(new Date());
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
function bella(s) { const d = parseD(s); return `${GIORNI[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`; }
function inizioSettimana(s) { const d = parseD(s); const g = (d.getDay() + 6) % 7; d.setDate(d.getDate() - g); return dstr(d); }

// ---------- stato ----------
function nuovoStato() {
  return {
    versione: 1,
    creato: oggi(),
    obiettivi: { kcal: P.obiettivi.kcal, proteine: P.obiettivi.proteine, grassi: P.obiettivi.grassi, ultimoAdattamento: oggi(), storia: [] },
    cibi: P.cibi.map((c) => ({ ...c })),
    pasti: {},        // data -> [{id, cibo, g, pasto}]
    allenamenti: [],  // [{id, data, seduta, esercizi: {exId: [{w, r}]}}]
    attivo: null,     // allenamento in corso
    pesi: {},         // data -> kg
    misure: [],       // [{data, vita, braccio}]
    creatina: {},     // data -> true
    sonno: [],
    note: {},         // esercizio -> nota (altezza schienale, sedile, impugnatura...)        // [{id, inizio, fine}] in millisecondi
    tipoGiorno: {},   // data -> "attivo" | "riposo" (solo se cambiato a mano)
    giorniOff: Object.fromEntries(P.giorniJudo.map((g) => [g, "Judo"])), // giorno settimana -> etichetta
    giustifiche: {},  // data -> tipo
    pause: {},        // lunedì della settimana -> true: settimana in pausa (vacanza, malattia), congela la streak
    judo: {},
    oraCreatina: "09:00",         // data -> "fatto" | "malato" | "infortunio" | "chiuso"
    aggiornato: Date.now()
  };
}
let statoNuovo = false; // true se sul telefono non c'erano dati (o erano rovinati)
let S = load();
if (S.sedute) P.sedute = S.sedute; // scheda modificata dall'app
if (S.profilo && !DEMO) P.profilo = { ...P.profilo, ...S.profilo };
// Cibi aggiunti alla lista base dopo l'installazione: arrivano una volta sola, se li cancelli non tornano.
function aggiungiCibiNuovi() {
  const visti = new Set(S.cibiBase || S.cibi.map((c) => c.id)); let nuovi = 0;
  for (const c of P.cibi) if (!visti.has(c.id) && !S.cibi.some((x) => x.id === c.id)) { S.cibi.push({ ...c }); nuovi++; }
  S.cibiBase = P.cibi.map((c) => c.id); if (nuovi) S.aggiornato = adesso(); if (nuovi || !localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(S));
  return nuovi;
}
aggiungiCibiNuovi();
let CFG = JSON.parse(localStorage.getItem(CFG_KEY) || "{}");
if (statoNuovo) dimenticaSync(); // dati di partenza: non devono vincere su quelli del backup
// Dati che arrivano da fuori (backup, file, altro dispositivo): tipi controllati prima di usarli.
// (funzioni e non const: load() le usa prima di questa riga)
function isData(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s); }
function ogg(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function pulisciStato(d) {
  if (!ogg(d) || !d.versione) throw new Error("dati non validi");
  const base = nuovoStato(), out = { ...base, ...d };
  for (const [k, v] of Object.entries(base)) {
    if (v === null) continue;
    const ok = Array.isArray(v) ? Array.isArray(out[k]) : ogg(v) ? ogg(out[k]) : typeof out[k] === typeof v;
    if (!ok) out[k] = v;
  }
  const n = (x, def = 0) => (Number.isFinite(+x) ? +x : def);
  out.cibi = out.cibi.filter((c) => ogg(c) && typeof c.id === "string" && typeof c.nome === "string")
    .map((c) => ({ ...c, kcal: n(c.kcal), p: n(c.p), c: n(c.c), f: n(c.f), porzione: n(c.porzione, 100) }));
  out.allenamenti = out.allenamenti.filter((a) => ogg(a) && typeof a.id === "string" && isData(a.data) && ogg(a.esercizi));
  for (const k of ["pesi", "creatina", "judo", "tipoGiorno", "giustifiche", "pasti", "pause"]) for (const d2 of Object.keys(out[k])) if (!isData(d2)) delete out[k][d2];
  for (const d2 of Object.keys(out.pesi)) if (!Number.isFinite(+out.pesi[d2])) delete out.pesi[d2]; else out.pesi[d2] = +out.pesi[d2];
  for (const d2 of Object.keys(out.pasti)) out.pasti[d2] = Array.isArray(out.pasti[d2]) ? out.pasti[d2].filter((x) => ogg(x) && typeof x.id === "string" && Number.isFinite(+x.g)) : [];
  for (const k of Object.keys(out.note)) if (typeof out.note[k] !== "string") delete out.note[k];
  out.sonno = out.sonno.filter((x) => ogg(x) && typeof x.id === "string" && Number.isFinite(x.inizio) && (x.fine == null || Number.isFinite(x.fine)));
  out.misure = out.misure.filter((m) => ogg(m) && isData(m.data));
  if (out.sedute != null && !ogg(out.sedute)) delete out.sedute;
  if (out.menu != null && !(ogg(out.menu) && Array.isArray(out.menu.giorni))) delete out.menu;
  if (out.attivo != null && !ogg(out.attivo)) out.attivo = null;
  if (!Number.isFinite(out.aggiornato)) out.aggiornato = 0;
  return out;
}
function load() {
  if (DEMO && !localStorage.getItem(KEY)) return statoDemo();
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.versione) return pulisciStato(s); } catch (e) { /* stato rovinato: si riparte */ }
  statoNuovo = true;
  return nuovoStato();
}
// Ora della modifica, sempre più avanti della precedente anche se l'orologio torna indietro.
function adesso() { return Math.max(Date.now(), (S.aggiornato || 0) + 1); }
function save(sync = true) {
  if (S.sedute) P.sedute = S.sedute;
  S.aggiornato = adesso();
  localStorage.setItem(KEY, JSON.stringify(S));
  if (sync) programmaBackup();
}

// ---------- allenamento ----------
const nomeSeduta = (a) => (P.sedute[a.seduta] && P.sedute[a.seduta].nome) || a.titolo || "Allenamento";
function ordinaAllenamenti() { S.allenamenti.sort((x, y) => (x.data + (x.ora || "")).localeCompare(y.data + (y.ora || ""))); }
function prossimaSeduta() {
  const ultimo = [...S.allenamenti].reverse().find((a) => P.ordine.includes(a.seduta));
  if (!ultimo) return P.ordine[0];
  const i = P.ordine.indexOf(ultimo.seduta);
  return P.ordine[(i + 1) % P.ordine.length];
}
function ultimeSerie(exId, primaDi) {
  for (let i = S.allenamenti.length - 1; i >= 0; i--) {
    const a = S.allenamenti[i];
    if (primaDi && a.id === primaDi) continue;
    const s = (a.esercizi[exId] || []).filter((x) => !x.warm);
    if (s.length) return { data: a.data, serie: s };
  }
  return null;
}
const rip = (e) => (e.repMin === e.repMax ? String(e.repMax) : `${e.repMin}-${e.repMax}`);
function suggerimento(ex) {
  const u = ultimeSerie(ex.id, S.attivo && S.attivo.id);
  if (!u) return { w: null, motivo: `Prima volta: scegli un carico con cui fai ${rip(ex)} ripetizioni pulite.` };
  // Peso di lavoro = il più alto dell'ultima volta. Le serie più leggere prima (riscaldamento o piramide) non contano.
  const w = Math.max(...u.serie.map((s) => s.w || 0));
  const top = u.serie.filter((s) => (s.w || 0) === w);
  const tutte = top.length >= ex.serie && top.every((s) => s.r >= ex.repMax);
  const crollo = top.some((s) => s.r < ex.repMin - 2);
  // Il peso lo decidi tu: l'app ripropone quello dell'ultima volta e ti dice solo quando sei pronto a salire.
  if (tutte && ex.step > 0) return { w, pronto: true, motivo: `L'ultima volta tutte le serie a ${w} kg × ${ex.repMax} pulite. Quando te la senti prova ${r1(w + ex.step)} kg.`, u };
  if (crollo && ex.step > 0 && w - ex.step > 0) return { w, motivo: `L'ultima volta a ${w} kg qualche serie è scesa sotto ${ex.repMin - 2}: valuta ${r1(w - ex.step)} kg.`, u };
  return { w, motivo: "", u };
}
// Peso da proporre per la serie i: lo stesso della serie i dell'ultima volta (piramide compresa),
// a meno che oggi tu abbia già cambiato peso: allora segue quello che stai usando.
function pesoSerie(s, fatte, i) {
  const prima = s.u ? s.u.serie : [];
  const vecchio = (k) => (prima[k] || prima[prima.length - 1] || {}).w;
  if (!fatte.length) return vecchio(i) ?? s.w;
  const ult = fatte[fatte.length - 1];
  return ult.w === vecchio(fatte.length - 1) ? vecchio(i) ?? ult.w : ult.w;
}
function sedutaSettimana(data = oggi()) {
  const ini = inizioSettimana(data);
  return S.allenamenti.filter((a) => a.data >= ini && a.data <= addDays(ini, 6)).length;
}
function avvisoGambe(seduta) {
  if (!isJudo(addDays(oggi(), -1))) return "";
  if (!P.sedute[seduta].esercizi.some((e) => e.gambe)) return "";
  return "Ieri hai fatto judo: le gambe potrebbero essere ancora stanche. Se le presse non salgono, resta sul carico della volta scorsa.";
}

// ---------- giorni off, giustificativi, streak ----------
const TIPI_GIUST = { infortunio: "Infortunio", malattia: "Malattia", vacanza: "Vacanza", lavoro: "Lavoro", altro: "Altro" };
const REGOLA_GIUST = "congela"; // settimana giustificata: "congela" | "riuscita" | "rompe"
const offDi = (data) => S.giorniOff[parseD(data).getDay()] || "";
const isJudo = (data) => /judo/i.test(offDi(data));
const STATI_JUDO = { fatto: "Ci sono andato", malato: "Stavo male", infortunio: "Infortunio", chiuso: "Palestra chiusa" };
const judoFatto = (data) => isJudo(data) && (S.judo || {})[data] === "fatto";
function allenatoIl(data) { return S.allenamenti.filter((a) => a.data === data).length; }
function settimana(ini) {
  let sedute = 0, liberi = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(ini, i);
    sedute += allenatoIl(d);
    if (!offDi(d) && !S.giustifiche[d]) liberi++;
  }
  // Streak: basta il minimo (2). I giorni giustificati abbassano la soglia partendo dal minimo.
  const obiettivo = P.seduteMinime || P.sedutePerSettimana, richieste = Math.min(obiettivo, liberi);
  const inCorso = addDays(ini, 6) >= oggi();
  let stato;
  if ((S.pause || {})[ini]) stato = "pausa"; // settimana in pausa: la streak non si rompe e non cresce, le sedute restano come bonus
  else if (sedute >= obiettivo) stato = "ok";
  else if (richieste < obiettivo && sedute >= richieste && !inCorso) stato = "giustificata";
  else if (inCorso) stato = "incorso";
  else stato = "mancata";
  return { ini, sedute, richieste, stato, inCorso, piena: sedute >= P.sedutePerSettimana };
}
function streak() {
  const primi = [S.creato, ...S.allenamenti.map((a) => a.data)].sort();
  let cur = 0, best = 0;
  for (let w = inizioSettimana(primi[0]); w <= inizioSettimana(oggi()); w = addDays(w, 7)) {
    const st = settimana(w).stato;
    if (st === "ok" || (st === "giustificata" && REGOLA_GIUST === "riuscita")) cur++;
    else if (st === "incorso" || st === "pausa" || (st === "giustificata" && REGOLA_GIUST === "congela")) { /* resta uguale */ }
    else cur = 0;
    best = Math.max(best, cur);
  }
  return { cur, best };
}
let giornoScelto = null;
function calendario() {
  const t = oggi(), ultima = inizioSettimana(t);
  const primoGiorno = [S.creato, ...S.allenamenti.map((a) => a.data)].sort()[0];
  const settimane = Math.max(8, Math.round((parseD(ultima) - parseD(inizioSettimana(primoGiorno))) / (7 * 864e5)) + 1);
  let righe = "", meseCorrente = -1;
  for (let k = 0; k < settimane; k++) {
    const ini = addDays(ultima, -7 * k), st = settimana(ini);
    const mese = parseD(addDays(ini, 6)).getMonth();
    if (mese !== meseCorrente) { meseCorrente = mese; righe += `<div class="cal-mese">${MESI[mese]} ${parseD(addDays(ini, 6)).getFullYear()}</div>`; }
    let celle = "";
    for (let i = 0; i < 7; i++) {
      const d = addDays(ini, i), cls = [];
      if (allenatoIl(d)) cls.push("gym"); else if (S.giustifiche[d]) cls.push("giust"); else if (judoFatto(d)) cls.push("judo", "fatto"); else if (isJudo(d) && S.judo[d]) cls.push("judo", "saltato"); else if (isJudo(d)) cls.push("judo"); else if (offDi(d)) cls.push("off");
      if (d > t) cls.push("fut"); if (d === t) cls.push("oggi"); if (d === giornoScelto) cls.push("sel");
      celle += `<button class="dot ${cls.join(" ")}" data-giorno="${d}" ${d > t ? "disabled" : ""} title="${bella(d)}">${S.giustifiche[d] && !allenatoIl(d) ? TIPI_GIUST[S.giustifiche[d]][0] : ""}</button>`;
    }
    const primo = inizioSettimana([S.creato, ...S.allenamenti.map((a) => a.data)].sort()[0]);
    const badge = ini < primo ? "" : st.stato === "pausa" ? "⏸" : st.piena ? "★" : { ok: "✓", giustificata: "❄", mancata: "✕", incorso: `${st.sedute}/${P.seduteMinime || P.sedutePerSettimana}` }[st.stato];
    righe += `<div class="cal-row"><span class="cal-w">${parseD(ini).getDate()}/${parseD(ini).getMonth() + 1}</span>${celle}<span class="cal-s ${st.stato}">${badge}</span></div>`;
  }
  return `<div class="cal-row head cal-head"><span class="cal-w"></span>${["L", "M", "M", "G", "V", "S", "D"].map((g) => `<span>${g}</span>`).join("")}<span class="cal-s"></span></div><div class="cal">${righe}</div>
  <div class="legend"><span><i class="dot gym"></i>palestra</span><span><i class="dot judo fatto"></i>judo fatto</span><span><i class="dot judo"></i>judo da segnare</span><span><i class="dot giust"></i>giustificato</span><span><i class="dot off"></i>off</span></div>
  <p class="muted">Tocca un giorno per vedere l'allenamento o segnare judo, palestra o un giustificativo.</p>`;
}
// Tocchi un pallino: si apre un foglio con tutto quello che si può fare per quel giorno.
function apriGiorno(d) {
  const all = S.allenamenti.filter((a) => a.data === d), g = S.giustifiche[d], j = (S.judo || {})[d];
  foglio(`
    <h2>${bella(d)}</h2>
    <div class="sub">Palestra</div>
    ${all.map((a) => `<button class="btn giorno-all" data-vedi="${a.id}"><span>🏋️ ${esc(nomeSeduta(a))}${a.ora ? ` · ${a.ora}` : ""}</span><span>Vedi recap ›</span></button>
      ${a.manuale ? `<button class="link" data-togli-man="${a.id}">togli</button>` : ""}`).join("")}
    ${all.length ? "" : `<button class="btn" data-palestra>🏋️ Sono andato in palestra</button><p class="muted">Conta come seduta per la streak. Se ti alleni con l'app, si segna da sola.</p>`}
    ${isJudo(d) ? `<div class="sub">Judo</div><div class="chips">${Object.entries(STATI_JUDO).map(([k, v]) => `<button class="chip ${j === k ? "on" : ""}" data-sj="${k}">${v}</button>`).join("")}</div>` : ""}
    <div class="sub">Settimana</div>
    ${(() => { const w = inizioSettimana(d), on = (S.pause || {})[w]; return `<button class="btn ${on ? "primary" : ""}" data-pausa="${w}">${on ? "⏸ Settimana in pausa · tocca per toglierla" : "⏸ Metti in pausa questa settimana"}</button>
      <p class="muted">Dal ${bella(w)} al ${bella(addDays(w, 6))}. Per vacanze, malattia o infortuni, decisa prima: la streak non si rompe e non cresce. Le sedute fatte restano come bonus.</p>`; })()}
    <div class="sub">Giustificativo</div>
    <div class="chips">${Object.entries(TIPI_GIUST).map(([k, v]) => `<button class="chip ${g === k ? "on" : ""}" data-sg="${k}">${v}</button>`).join("")}${g ? `<button class="chip" data-sg="">Togli</button>` : ""}</div>
    <button class="btn ghost" data-chiudi>Chiudi</button>`, (el, chiudi) => {
    const fatto = () => { save(); render(); chiudi(); setTimeout(() => apriGiorno(d), 210); };
    el.querySelectorAll("[data-vedi]").forEach((b) => (b.onclick = () => { chiudi(); recapId = b.dataset.vedi; vai("recap"); }));
    el.querySelectorAll("[data-togli-man]").forEach((b) => (b.onclick = () => { S.allenamenti = S.allenamenti.filter((a) => a.id !== b.dataset.togliMan); segnaCancellato(b.dataset.togliMan); fatto(); }));
    const p = el.querySelector("[data-palestra]");
    if (p) p.onclick = () => { if (!confirm(`Segnare ${bella(d)} come giorno di palestra?`)) return; S.allenamenti.push({ id: uid(), data: d, seduta: "libera", titolo: "Palestra", esercizi: {}, manuale: true }); ordinaAllenamenti(); fatto(); };
    el.querySelectorAll("[data-sj]").forEach((b) => (b.onclick = () => { S.judo = S.judo || {}; if (S.judo[d] === b.dataset.sj) delete S.judo[d]; else S.judo[d] = b.dataset.sj; fatto(); }));
    el.querySelectorAll("[data-pausa]").forEach((b) => (b.onclick = () => {
      const w = b.dataset.pausa; S.pause = S.pause || {};
      if (S.pause[w]) { delete S.pause[w]; segnaCancellato("pausa:" + w); } else { S.pause[w] = true; if (S.cancellati) delete S.cancellati["pausa:" + w]; }
      fatto();
    }));
    el.querySelectorAll("[data-sg]").forEach((b) => (b.onclick = () => { if (b.dataset.sg && S.giustifiche[d] !== b.dataset.sg) S.giustifiche[d] = b.dataset.sg; else delete S.giustifiche[d]; fatto(); }));
  });
}
function bindJudo() {
  document.querySelectorAll("[data-judo]").forEach((b) => (b.onclick = () => {
    S.judo = S.judo || {};
    if (S.judo[b.dataset.d] === b.dataset.judo) delete S.judo[b.dataset.d]; else S.judo[b.dataset.d] = b.dataset.judo;
    save(); render();
  }));
}
function bindCalendario() {
  bindJudo();
  document.querySelectorAll("[data-giorno]").forEach((b) => (b.onclick = () => apriGiorno(b.dataset.giorno)));
}

// ---------- creatina ----------
function streakCreatina() {
  const t = oggi();
  let d = S.creatina[t] ? t : addDays(t, -1), cur = 0;
  while (S.creatina[d]) { cur++; d = addDays(d, -1); }
  const giorni = Object.keys(S.creatina).sort();
  let best = 0, run = 0, prec = null;
  for (const g of giorni) { run = prec && addDays(prec, 1) === g ? run + 1 : 1; best = Math.max(best, run); prec = g; }
  return { cur, best };
}
function creatinaInRitardo() {
  const ora = new Date().toTimeString().slice(0, 5);
  return !S.creatina[oggi()] && ora >= (S.oraCreatina || "09:00");
}
function scaricaPromemoria() {
  const [h, m] = (S.oraCreatina || "09:00").split(":");
  const d = new Date(); const z = (n) => String(n).padStart(2, "0");
  const inizio = `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}T${z(h)}${z(m)}00`;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Palestra//IT", "BEGIN:VEVENT", `UID:creatina-${Date.now()}@palestra`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${inizio}`, "DURATION:PT5M", "RRULE:FREQ=DAILY", "SUMMARY:💊 Creatina 5 g", "DESCRIPTION:Prendila e segnala nell'app Palestra.",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Creatina 5 g", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "promemoria-creatina.ics"; a.click();
}

// ---------- dieta ----------
function giornoAttivo(data) {
  if (S.tipoGiorno[data]) return S.tipoGiorno[data] === "attivo";
  if (isJudo(data) && (!(S.judo || {})[data] || S.judo[data] === "fatto")) return true;
  return S.allenamenti.some((a) => a.data === data) || (S.attivo && S.attivo.data === data);
}
function obiettiviGiorno(data) {
  const o = S.obiettivi, cfg = P.obiettivi;
  const attivo = giornoAttivo(data);
  const riposo = (o.kcal * 7 - (o.kcal + cfg.extraAllenamento) * cfg.giorniAttivi) / (7 - cfg.giorniAttivi);
  const kcal = r0(attivo ? o.kcal + cfg.extraAllenamento : riposo);
  const c = Math.max(0, r0((kcal - o.proteine * 4 - o.grassi * 9) / 4));
  return { kcal, p: o.proteine, f: o.grassi, c, attivo };
}
function totaliGiorno(data) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const voce of S.pasti[data] || []) {
    const cibo = S.cibi.find((x) => x.id === voce.cibo);
    if (!cibo) continue;
    const k = voce.g / 100;
    t.kcal += cibo.kcal * k; t.p += cibo.p * k; t.c += cibo.c * k; t.f += cibo.f * k;
  }
  return t;
}

// ---------- peso e adattamento ----------
function mediaPeso(fine, giorni = 7) {
  const v = [];
  for (let i = 0; i < giorni; i++) { const p = S.pesi[addDays(fine, -i)]; if (p) v.push(p); }
  return v.length ? { media: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null;
}
function controllaAdattamento() {
  const A = P.adattamento, o = S.obiettivi, t = oggi();
  const giorni = (parseD(t) - parseD(o.ultimoAdattamento)) / 864e5;
  if (giorni < A.giorni) return null;
  const ora = mediaPeso(t), prima = mediaPeso(addDays(t, -A.giorni));
  if (!ora || !prima || ora.n < 4 || prima.n < 4) return null; // pochi dati: si riprova domani
  const perSett = (prima.media - ora.media) / (A.giorni / 7);
  let delta = 0;
  if (perSett < A.minKgSett) delta = -A.passoKcal;
  else if (perSett > A.maxKgSett) delta = A.passoKcal;
  const nuovo = Math.min(A.maxKcal, Math.max(A.minKcal, o.kcal + delta));
  const voce = { data: t, da: o.kcal, a: nuovo, kgSett: Math.round(perSett * 100) / 100 };
  o.storia.push(voce);
  o.kcal = nuovo;
  o.ultimoAdattamento = t;
  save();
  return voce;
}

// ---------- timer di recupero ----------
let timerFine = 0, timerId = null, timerDurata = 1, timerCosa = "";
function avviaTimer(sec, cosa = "") {
  timerFine = Date.now() + sec * 1000; timerDurata = sec; timerCosa = cosa;
  programmaSegnali(); chiediNotifiche();
  $("#timer-what").textContent = cosa;
  mostraTimer();
}
function mostraTimer() {
  $("#timer-label").textContent = "Recupero";
  $("#timer").hidden = false;
  clearInterval(timerId);
  timerId = setInterval(tickTimer, 250);
  tickTimer();
}
function annullaSegnali() {
  clearTimeout(notificaId);
  bipProgrammati.forEach((o) => { try { o.stop(); } catch (e) { /* già finito */ } }); bipProgrammati = [];
}
// Il bip viene programmato subito nell'orologio audio: suona in orario anche se il browser rallenta i timer.
// Va richiamata ogni volta che cambia timerFine.
function programmaSegnali() {
  annullaSegnali();
  const ms = Math.max(0, timerFine - Date.now());
  bip(ms / 1000); notificaId = setTimeout(() => notificaFineRecupero(timerCosa), ms);
}
function allungaTimer(sec) {
  if (timerFine > Date.now()) { timerFine += sec * 1000; timerDurata += sec; }
  else { timerFine = Date.now() + sec * 1000; timerDurata = sec; } // recupero già finito: riparte da adesso
  programmaSegnali(); mostraTimer();
}
function fermaTimer() { clearInterval(timerId); annullaSegnali(); timerFine = 0; $("#timer").hidden = true; }
// Notifica di sistema a fine recupero: suona e vibra come le altre notifiche (abbassa la musica).
let notificaId = null;
function chiediNotifiche() { try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) { /* non supportate */ } }
async function notificaFineRecupero(cosa) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker?.getRegistration();
    const opz = { body: cosa ? `Prossima: ${cosa}` : "Tocca a te", tag: "recupero", renotify: true, vibrate: [400, 150, 400, 150, 400], icon: "icons/icon-192.png", badge: "icons/icon-192.png" };
    if (reg) await reg.showNotification("Recupero finito 💪", opz); else new Notification("Recupero finito 💪", opz);
  } catch (e) { /* notifica non disponibile */ }
}
function tickTimer() {
  const resto = Math.max(0, Math.round((timerFine - Date.now()) / 1000));
  $("#timer-time").textContent = `${Math.floor(resto / 60)}:${String(resto % 60).padStart(2, "0")}`;
  $("#timer-ring").style.setProperty("--p", Math.min(100, (resto / timerDurata) * 100));
  if (resto <= 0) {
    clearInterval(timerId);
    $("#timer-label").textContent = "Vai!";
    if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]);
    setTimeout(() => { if (Date.now() >= timerFine) $("#timer").hidden = true; }, 4000);
  }
}
// Il browser blocca l'audio creato senza un tocco: il contesto si crea e si sblocca al primo tocco sullo schermo.
let audioCtx = null;
function sbloccaAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) { /* audio non disponibile */ }
}
document.addEventListener("pointerdown", sbloccaAudio, { passive: true });
let bipProgrammati = [];
function bip(ritardo = 0) {
  try {
    sbloccaAudio(); if (!audioCtx) return;
    const ctx = audioCtx;
    [0, 0.3, 0.6].map((t) => t + ritardo).forEach((t, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square"; o.frequency.value = i === 2 ? 1320 : 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.6, ctx.currentTime + t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + (i === 2 ? 0.45 : 0.2));
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.5); bipProgrammati.push(o);
    });
  } catch (e) { /* audio non disponibile */ }
}
$("#timer-plus").onclick = () => allungaTimer(30);
$("#timer-stop").onclick = fermaTimer;

let wakeLock = null;
async function tieniAcceso(on) {
  try {
    if (on && "wakeLock" in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request("screen");
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}

// ---------- demo ----------
function statoDemo() {
  const s = nuovoStato(), t = oggi();
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const inizio = addDays(t, -70);
  s.creato = inizio; s.obiettivi.ultimoAdattamento = addDays(t, -6);
  let turno = 0, n = 0;
  for (let d = inizio; d < t; d = addDays(d, 1)) {
    const g = parseD(d).getDay(), sett = Math.floor(n++ / 7);
    if ([1, 3, 5].includes(g) && !(sett === 4 && g === 5)) {
      const k = P.ordine[turno++ % P.ordine.length], esercizi = {};
      for (const e of P.sedute[k].esercizi) {
        const base = e.gambe ? 60 : e.step >= 2.5 ? 25 : 10, w = r1(base + Math.floor(sett / 2) * (e.step || 1));
        esercizi[e.id] = Array.from({ length: e.serie }, (_, i) => ({ w, r: Math.max(e.repMin, e.repMax - i - Math.floor(rnd() * 2)) }));
      }
      s.allenamenti.push({ id: "demo-" + d, data: d, seduta: k, esercizi, ora: "18:" + String(10 + Math.floor(rnd() * 40)), durata: 3300 + Math.floor(rnd() * 900) });
    }
    if (g === 2 || g === 4) s.judo[d] = rnd() < 0.85 ? "fatto" : "malato";
    if (rnd() < 0.9) s.creatina[d] = true;
    if (n > 30 && rnd() < 0.9) { const letto = parseD(d).getTime() - (0.5 + rnd() * 1.5) * 3600000; s.sonno.push({ id: "sd-" + d, inizio: letto, fine: letto + (6.2 + rnd() * 2.3) * 3600000 }); }
    s.pesi[d] = r1(91 - (n / 70) * 4 + (rnd() - 0.5) * 0.8);
    if (n % 14 === 1) s.misure.push({ data: d, vita: r1(96 - n / 14), braccio: r1(36 + n / 50) });
    if (n > 56) {
      const p = (cibo, g, pasto) => (s.pasti[d] = s.pasti[d] || []).push({ id: uid(), cibo, g, pasto });
      p("avena", 60, "Colazione"); p("shaker-latte", 330, "Colazione");
      p("pasta", 100, "Pranzo"); p("tonno", 80, "Pranzo"); p("olio", 10, "Pranzo");
      p("pollo", 200, "Cena"); p("patate", 250, "Cena"); p("verdure", 200, "Cena"); p("banana", 120, "Spuntino");
    }
  }
  s.cibiBase = P.cibi.map((c) => c.id);
  s.giorniOff = { 2: "Judo", 4: "Judo" };
  return s;
}

// ---------- backup su GitHub ----------
let backupTimer = null, shaRemoto = null;
function statoSync(txt, cls = "") { const el = $("#sync"); el.textContent = txt; el.className = cls; }
function programmaBackup() {
  if (DEMO || !CFG.token || !CFG.repo) return;
  statoSync("…", "wait");
  clearTimeout(backupTimer);
  backupTimer = setTimeout(() => backup().then(() => (tentativiSync = 0)).catch((e) => {
    statoSync("sync ✗", "err"); console.error(e);
    if (++tentativiSync <= 5) backupTimer = setTimeout(programmaBackup, 15000 * tentativiSync); // rete del telefono ballerina: riprova da solo
  }), 3000);
}
let tentativiSync = 0;
function ghUrl(file) { return `https://api.github.com/repos/${CFG.repo}/contents/${encodeURIComponent(file || CFG.path || "dati.json")}`; }
// Storico importato (es. Lyfta) salvato nel repo dei dati come lyfta.json: si aggiunge ai dati del telefono.
async function caricaStorico(forza = false) {
  if (!CFG.token || !CFG.repo || !navigator.onLine) return 0;
  const r = await fetch(ghUrl("lyfta.json") + "?t=" + Date.now(), { headers: ghHeaders(), cache: "no-store" });
  if (!r.ok) return 0;
  const j = await r.json();
  if (!forza && CFG.storicoSha === j.sha) return 0;
  const dati = JSON.parse(fromB64(j.content));
  const presenti = new Set(S.allenamenti.map((a) => a.id));
  const nuovi = pulisciStato({ versione: 1, allenamenti: Array.isArray(dati.allenamenti) ? dati.allenamenti : [] }).allenamenti.filter((a) => !presenti.has(a.id));
  S.allenamenti.push(...nuovi); ordinaAllenamenti();
  CFG.storicoSha = j.sha; localStorage.setItem(CFG_KEY, JSON.stringify(CFG));
  if (nuovi.length) save();
  return nuovi.length;
}
// Storico del peso (es. FatSecret) in pesi.json: aggiunge solo i giorni che il telefono non ha.
async function caricaPesi(forza = false) {
  if (!CFG.token || !CFG.repo || !navigator.onLine) return 0;
  const r = await fetch(ghUrl("pesi.json") + "?t=" + Date.now(), { headers: ghHeaders(), cache: "no-store" });
  if (!r.ok) return 0;
  const j = await r.json();
  if (!forza && CFG.pesiSha === j.sha) return 0;
  const dati = JSON.parse(fromB64(j.content));
  let n = 0;
  for (const [d, kg] of Object.entries(ogg(dati.pesi) ? dati.pesi : {})) if (S.pesi[d] == null && isData(d) && Number.isFinite(+kg)) { S.pesi[d] = +kg; n++; }
  CFG.pesiSha = j.sha; localStorage.setItem(CFG_KEY, JSON.stringify(CFG));
  if (n) save();
  return n;
}
// Correzioni una tantum (es. giorni di creatina segnati dopo) in aggiunte.json.
async function caricaAggiunte(forza = false) {
  if (!CFG.token || !CFG.repo || !navigator.onLine) return 0;
  const r = await fetch(ghUrl("aggiunte.json") + "?t=" + Date.now(), { headers: ghHeaders(), cache: "no-store" });
  if (!r.ok) return 0;
  const j = await r.json();
  if (!forza && CFG.aggiunteSha === j.sha) return 0;
  const dati = JSON.parse(fromB64(j.content));
  let n = 0;
  for (const d of Array.isArray(dati.creatina) ? dati.creatina : []) if (isData(d) && !S.creatina[d]) { S.creatina[d] = true; n++; }
  for (const c of pulisciStato({ versione: 1, cibi: Array.isArray(dati.cibi) ? dati.cibi : [] }).cibi) if (!S.cibi.some((x) => x.id === c.id)) { S.cibi.push(c); n++; }
  if (ogg(dati.profilo) && JSON.stringify(dati.profilo) !== JSON.stringify(S.profilo)) { S.profilo = dati.profilo; P.profilo = { ...P.profilo, ...S.profilo }; n++; }
  CFG.aggiunteSha = j.sha; localStorage.setItem(CFG_KEY, JSON.stringify(CFG));
  if (n) save();
  return n;
}
function ghHeaders() { return { Authorization: `Bearer ${CFG.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }; }
const toB64 = (str) => { const b = new TextEncoder().encode(str); let s = ""; b.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); };
const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
async function leggiRemoto() {
  const r = await fetch(ghUrl() + "?t=" + Date.now(), { headers: ghHeaders(), cache: "no-store" });
  if (r.status === 404) { shaRemoto = null; return null; }
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${await r.text()}`);
  const j = await r.json();
  shaRemoto = j.sha;
  return JSON.parse(fromB64(j.content));
}
// ---------- foto degli esercizi ----------
// Le foto stanno fuori dai dati (sarebbero troppo pesanti): in localStorage e nel repo come foto.json.
// FOTO = { aggiornato, foto: { esercizio: dataURL | null (cancellata) , ... }, quando: { esercizio: ms } }
const FOTO_KEY = KEY + "-foto";
let FOTO = (() => { try { const f = JSON.parse(localStorage.getItem(FOTO_KEY)); if (f && ogg(f.foto)) return { quando: {}, ...f }; } catch (e) { /* rovinato */ } return { aggiornato: 0, foto: {}, quando: {} }; })();
const fotoDi = (id) => (typeof FOTO.foto[id] === "string" && FOTO.foto[id].startsWith("data:image/") ? FOTO.foto[id] : null);
function salvaFoto(id, url) { FOTO.foto[id] = url; FOTO.quando[id] = Date.now(); FOTO.aggiornato = Date.now(); localStorage.setItem(FOTO_KEY, JSON.stringify(FOTO)); syncFoto().catch((e) => console.warn(e)); }
let shaFoto = null;
async function syncFoto() {
  if (DEMO || !CFG.token || !CFG.repo || !navigator.onLine) return;
  const r = await fetch(ghUrl("foto.json") + "?t=" + Date.now(), { headers: ghHeaders(), cache: "no-store" });
  let rem = { aggiornato: 0, foto: {}, quando: {} };
  if (r.ok) { const j = await r.json(); shaFoto = j.sha; try { const x = JSON.parse(fromB64(j.content)); if (x && ogg(x.foto)) rem = { quando: {}, ...x }; } catch (e) { /* file rovinato */ } }
  else if (r.status !== 404) return;
  if (rem.aggiornato === FOTO.aggiornato) return;
  const out = { aggiornato: Math.max(rem.aggiornato, FOTO.aggiornato), foto: {}, quando: {} };
  for (const id of new Set([...Object.keys(rem.foto), ...Object.keys(FOTO.foto)])) {
    const l = FOTO.quando[id] || 0, m = (rem.quando || {})[id] || 0, src = l >= m ? FOTO : rem;
    out.foto[id] = src.foto[id] ?? null; out.quando[id] = Math.max(l, m);
  }
  const cambiaLocale = JSON.stringify(out.foto) !== JSON.stringify(FOTO.foto), cambiaRemoto = JSON.stringify(out.foto) !== JSON.stringify(rem.foto);
  FOTO = out; localStorage.setItem(FOTO_KEY, JSON.stringify(FOTO));
  if (cambiaLocale) render();
  if (cambiaRemoto) {
    const body = { message: "Foto esercizi", content: toB64(JSON.stringify(FOTO)) }; if (shaFoto) body.sha = shaFoto;
    const p = await fetch(ghUrl("foto.json"), { method: "PUT", headers: ghHeaders(), body: JSON.stringify(body) });
    if (p.ok) shaFoto = (await p.json()).content.sha;
  }
}
// Rimpicciolisce la foto (lato lungo 480 px, JPEG) per tenerla leggera.
function riduciFoto(file) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const s = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.6)); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("foto non leggibile")); };
    img.src = url;
  });
}

// Sincronizzazione: dati.json nel repo è la copia comune di tutti i dispositivi.
// Qui si tiene l'ultima versione scambiata con GitHub (BASE_KEY = { sha, stato }): confrontandola con il telefono
// e con il repo si vede chi ha aggiunto, cambiato o cancellato che cosa, senza fidarsi degli orologi.
// Se è cambiato solo il remoto lo prendo, se è cambiato solo il locale lo carico, se sono cambiati tutti e due li unisco.
const BASE_KEY = KEY + "-base";
function leggiBase() { try { const b = JSON.parse(localStorage.getItem(BASE_KEY)); if (b && b.sha && b.stato) return b; } catch (e) { /* rovinata */ } return null; }
// CFG.syncBase = "aggiornato" dell'ultima versione scambiata: serve se la copia qui sopra manca.
function segnaSync(sha, stato) {
  try { localStorage.setItem(BASE_KEY, JSON.stringify({ sha, stato })); } catch (e) { localStorage.removeItem(BASE_KEY); }
  CFG.syncBase = stato.aggiornato; localStorage.setItem(CFG_KEY, JSON.stringify(CFG));
}
function dimenticaSync() { localStorage.removeItem(KEY + "-base"); delete CFG.syncBase; localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); }
function segnaCancellato(id) { (S.cancellati = S.cancellati || {})[id] = Date.now(); }
const perData = (p, q) => p.data.localeCompare(q.data);
const MAPPE = ["pesi", "creatina", "judo", "tipoGiorno", "giustifiche", "note", "cancellati"];
const LISTE = { allenamenti: "id", sonno: "id", cibi: "id", misure: "data" };
function riordina(out) {
  out.allenamenti.sort((x, y) => (x.data + (x.ora || "")).localeCompare(y.data + (y.ora || "")));
  out.sonno.sort((p, q) => p.inizio - q.inizio); out.misure.sort(perData);
  return pulisciStato(out);
}
// Unione a tre: base = ultima versione comune. Chi non ha toccato una voce accetta quello che ha fatto l'altro, cancellazioni comprese.
function unisci3(base, loc, rem) {
  const locVince = (loc.aggiornato || 0) >= (rem.aggiornato || 0); // solo se tutti e due hanno cambiato la stessa voce
  const testo = (v) => JSON.stringify(v, (k, x) => (ogg(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
  const scegli = (b, l, r) => {
    const tb = testo(b), tl = testo(l), tr = testo(r);
    if (tl === tr || tr === tb) return l;
    if (tl === tb) return r;
    if (l === undefined) return r; // cancellata da una parte e cambiata dall'altra: si tiene
    if (r === undefined) return l;
    return locVince ? l : r;
  };
  const mappa = (b, l, r, f = scegli) => {
    b = b || {}; l = l || {}; r = r || {}; const out = {};
    for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) { const v = f(b[k], l[k], r[k]); if (v !== undefined) out[k] = v; }
    return out;
  };
  const lista = (b, l, r, id) => { const m = (x) => Object.fromEntries((x || []).map((e) => [e[id], e])); return Object.values(mappa(m(b), m(l), m(r))); };
  const out = {};
  for (const k of new Set([...Object.keys(rem), ...Object.keys(loc)])) {
    if (MAPPE.includes(k)) out[k] = mappa(base[k], loc[k], rem[k]);
    else if (LISTE[k]) out[k] = lista(base[k], loc[k], rem[k], LISTE[k]);
    else if (k !== "pasti") { const v = scegli(base[k], loc[k], rem[k]); if (v !== undefined) out[k] = v; }
  }
  out.pasti = mappa(base.pasti, loc.pasti, rem.pasti, (b, l, r) => { const v = lista(b, l, r, "id"); return v.length ? v : undefined; });
  out.attivo = loc.attivo || null; // l'allenamento in corso resta su questo dispositivo
  return riordina(out);
}
// Senza una versione comune (telefono nuovo, o primo avvio dopo l'aggiornamento) si sommano le voci dei due.
function unisci(loc, rem, vinceRemoto = false) {
  const [vec, nuo] = !vinceRemoto && (loc.aggiornato || 0) >= (rem.aggiornato || 0) ? [rem, loc] : [loc, rem];
  const out = { ...nuovoStato(), ...vec, ...nuo };
  const canc = (out.cancellati = { ...(vec.cancellati || {}), ...(nuo.cancellati || {}) });
  const perId = (x, y, chiave = (e) => e.id, pre = "") => {
    const m = new Map();
    for (const e of [...(x || []), ...(y || [])]) m.set(chiave(e), e); // y (più nuovo) vince
    return [...m.values()].filter((e) => !canc[pre + chiave(e)]);
  };
  out.allenamenti = perId(vec.allenamenti, nuo.allenamenti);
  out.sonno = perId(vec.sonno, nuo.sonno);
  out.cibi = perId(vec.cibi, nuo.cibi, (e) => e.id, "cibo:");
  out.misure = perId(vec.misure, nuo.misure, (e) => e.data, "mis:");
  out.pasti = {};
  for (const d of new Set([...Object.keys(vec.pasti || {}), ...Object.keys(nuo.pasti || {})])) {
    const v = perId((vec.pasti || {})[d], (nuo.pasti || {})[d]); if (v.length) out.pasti[d] = v;
  }
  for (const k of ["pesi", "creatina", "judo", "tipoGiorno", "giustifiche", "note", "pause"]) out[k] = { ...(vec[k] || {}), ...(nuo[k] || {}) };
  const tolte = { ...(vec.cancellati || {}), ...(nuo.cancellati || {}) };
  for (const w of Object.keys(out.pause)) { const t = tolte["pausa:" + w]; if (t && !(nuo.pause || {})[w]) delete out.pause[w]; }
  out.attivo = loc.attivo || null;
  return riordina(out);
}
let syncInCorso = null;
function backup() { return (syncInCorso = syncInCorso || sincronizza().finally(() => (syncInCorso = null))); }
async function sincronizza(tentativo = 0) {
  if (DEMO || !CFG.token || !CFG.repo) return;
  if (!navigator.onLine) { statoSync("offline", "wait"); return; }
  const letto = await leggiRemoto(), remoto = letto && letto.versione ? pulisciStato(letto) : null, base = leggiBase();
  const sporco = S.aggiornato !== CFG.syncBase;
  const cambiato = remoto && (base ? shaRemoto !== base.sha : remoto.aggiornato !== CFG.syncBase);
  if (cambiato) {
    if (!sporco) { const attivo = S.attivo; S = remoto; if (attivo) S.attivo = attivo; }
    else {
      const dopo = Math.max(adesso(), (remoto.aggiornato || 0) + 1);
      S = base ? unisci3(base.stato, S, remoto) : unisci(S, remoto, !CFG.syncBase); // mai sincronizzato: vincono i dati del backup
      S.aggiornato = dopo;
    }
    segnaSync(shaRemoto, remoto); // da qui in poi la versione comune è questa, anche se il caricamento non riesce
    aggiungiCibiNuovi();
    if (S.sedute) P.sedute = S.sedute;
    localStorage.setItem(KEY, JSON.stringify(S)); render();
  }
  if (!remoto || S.aggiornato !== CFG.syncBase) {
    const inviato = JSON.parse(JSON.stringify(S));
    const body = { message: `Sync ${new Date().toISOString()}`, content: toB64(JSON.stringify(inviato, null, 1)) };
    if (shaRemoto) body.sha = shaRemoto;
    const r = await fetch(ghUrl(), { method: "PUT", headers: ghHeaders(), body: JSON.stringify(body) });
    if ((r.status === 409 || r.status === 422) && tentativo < 2) return sincronizza(tentativo + 1); // un altro dispositivo ha scritto nel frattempo
    if (!r.ok) throw new Error(`GitHub ${r.status}: ${await r.text()}`);
    shaRemoto = (await r.json()).content.sha;
    segnaSync(shaRemoto, inviato);
    if (S.aggiornato !== inviato.aggiornato) programmaBackup(); // modifiche fatte mentre caricava: le manda al giro dopo
  } else if (!base) segnaSync(shaRemoto, S);
  CFG.ultimoBackup = Date.now(); localStorage.setItem(CFG_KEY, JSON.stringify(CFG));
  if (S.aggiornato === CFG.syncBase) statoSync("sync ✓", "ok");
}
window.addEventListener("online", programmaBackup);
function spiegaErrore(e) {
  const m = e.message || String(e);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return m + ". La richiesta a GitHub è stata bloccata prima di arrivare: controlla la connessione e prova a disattivare l'eventuale blocco pubblicità per questo sito.";
  if (/GitHub 401/.test(m)) return "token non valido o scaduto.";
  if (/GitHub 403/.test(m)) return "il token non ha il permesso Contents in scrittura su questo repo.";
  if (/GitHub 404/.test(m)) return "repo non trovato, oppure il token non ha accesso a questo repo.";
  return m;
}

// ---------- viste ----------
// Fino alle 4 di notte i pasti si segnano sul giorno prima (spuntino dopo mezzanotte).
const giornoDieta = () => (new Date().getHours() < 4 ? addDays(oggi(), -1) : oggi());
let tab = "oggi", dataDieta = giornoDieta(), esercizioStorico = null;
const TITOLI = { wrapped: "Wrapped", oggi: "Oggi", allena: "Allenamento", dieta: "Dieta", progressi: "Progressi", impostazioni: "Altro", sonno: "Sonno", recap: "Recap", forza: "Progressi dei pesi" };
let recapId = null;
// Se l'app resta aperta a cavallo di mezzanotte la pagina mostra (e i pulsanti segnano) ancora ieri: va ridisegnata.
const chiaveGiorno = () => oggi() + "|" + giornoDieta();
let giornoMostrato = chiaveGiorno(), dietaMostrata = giornoDieta();
function controllaGiorno(subito = false) {
  if (chiaveGiorno() === giornoMostrato) return;
  const f = document.activeElement;
  if (!subito && f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && f.closest("#view")) return; // sta scrivendo: al prossimo giro
  if (dataDieta === dietaMostrata) dataDieta = giornoDieta(); // se guardava un altro giorno resta lì
  giornoMostrato = chiaveGiorno(); dietaMostrata = giornoDieta();
  render();
}
setInterval(controllaGiorno, 5000);
function vai(t) { controllaGiorno(true); tab = t; try { sessionStorage.setItem("tab", t); } catch (e) {} render(); window.scrollTo(0, 0); }
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => vai(b.dataset.tab)));

function barra(nome, val, obj, unita, cls = "") {
  const pct = obj ? Math.min(100, (val / obj) * 100) : 0;
  const over = val > obj * 1.05;
  const resto = r0(obj - val);
  return `<div class="macro ${cls} ${over ? "over" : ""}"><div class="m-top"><span class="m-name">${nome}</span><span class="m-val"><b>${r0(val)}</b><small>/${r0(obj)}${unita}</small></span></div><div class="m-bar"><i style="width:${pct}%"></i></div><div class="m-left">${resto >= 0 ? `mancano ${resto}${unita}` : `${-resto}${unita} oltre`}</div></div>`;
}
function anello(tot, ob) {
  const resto = r0(ob.kcal - tot.kcal), pct = Math.min(100, (tot.kcal / ob.kcal) * 100);
  return `<div class="hero"><div class="ring ${resto < 0 ? "over" : ""}" style="--p:${pct}"><div class="ring-in"><b>${Math.abs(resto)}</b><small>${resto >= 0 ? "kcal rimaste" : "kcal oltre"}</small></div></div>
    <div class="hero-side"><button class="pill" id="tipo">${ob.attivo ? "Giorno attivo" : "Giorno di riposo"}</button><div class="kcal-line"><b>${r0(tot.kcal)}</b> / ${ob.kcal} kcal</div></div></div>`;
}
const MACRO = (tot, ob) => barra("Proteine", tot.p, ob.p, "g", "p") + barra("Carboidrati", tot.c, ob.c, "g", "c") + barra("Grassi", tot.f, ob.f, "g", "f");

// ---------- sonno ----------
const oraHM = (ms) => new Date(ms).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const durata = (ms) => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`; };
// Una notte appartiene al giorno in cui ti svegli. Più sonni nello stesso giorno (pisolini) si sommano.
const oreSonno = (ms) => ms / 3600000;
const fmtOre = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
function sonnoPerGiorno() {
  const m = {};
  for (const x of S.sonno) if (x.fine) { const d = dstr(new Date(x.fine)); m[d] = (m[d] || 0) + (x.fine - x.inizio); }
  return m;
}
const obSonno = () => S.obiettivoSonno || 8;
// Card piccola in Oggi: solo i pulsanti, il resto è nel tab Sonno.
function vSonno() {
  const ult = S.sonno[S.sonno.length - 1], dorme = ult && !ult.fine;
  const notte = sonnoPerGiorno()[oggi()];
  return `<section class="card sonno">
    <div class="row between"><h3>Sonno</h3>${notte ? `<button class="link" data-go="sonno">stanotte <b>${fmtOre(oreSonno(notte))}</b> ›</button>` : `<button class="link" data-go="sonno">dettagli ›</button>`}</div>
    ${bottoniSonno(ult, dorme)}
  </section>`;
}
function bottoniSonno(ult, dorme) {
  return dorme
    ? `<p class="muted">A letto dalle ${oraHM(ult.inizio)} <button class="link" data-mod-sonno="${ult.id}">modifica</button></p><button class="btn primary" id="wakeUp">☀️ Wake up</button><button class="link" id="sonnoAnnulla">annulla</button>`
    : `${ult && ult.fine && Date.now() - ult.fine < 12 * 3600000 ? `<p class="muted">Sveglia alle ${oraHM(ult.fine)} <button class="link" data-mod-sonno="${ult.id}">modifica</button></p>` : ""}<button class="btn" id="sleep">🌙 Sleep</button>`;
}
const dtLocal = (ms) => { const d = new Date(ms); return `${dstr(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
function modificaNotte(id) {
  const x = S.sonno.find((y) => y.id === id); if (!x) return;
  foglio(`<h2>Modifica notte</h2>
    <label class="grow">A letto<input type="datetime-local" id="mnInizio" value="${dtLocal(x.inizio)}"></label>
    <label class="grow">Sveglia<input type="datetime-local" id="mnFine" value="${x.fine ? dtLocal(x.fine) : ""}"></label>
    <p class="muted" id="mnDur"></p>
    <button class="btn primary" id="mnSalva">Salva</button>
    <button class="btn danger" id="mnElimina">Elimina la notte</button>
    <button class="btn ghost" data-chiudi>Annulla</button>`, (el, chiudi) => {
    const leggi = () => [new Date($("#mnInizio", el).value).getTime(), $("#mnFine", el).value ? new Date($("#mnFine", el).value).getTime() : null];
    const dur = () => { const [i, f] = leggi(); $("#mnDur", el).textContent = f && f > i ? `Durata: ${fmtOre(oreSonno(f - i))}` : f ? "La sveglia deve essere dopo l'ora a letto." : ""; };
    $("#mnInizio", el).oninput = dur; $("#mnFine", el).oninput = dur; dur();
    $("#mnSalva", el).onclick = () => {
      const [i, f] = leggi();
      if (!Number.isFinite(i) || (f != null && (!Number.isFinite(f) || f <= i))) { alert("Controlla gli orari."); return; }
      x.inizio = i; if (f != null) x.fine = f; S.sonno.sort((p, q) => p.inizio - q.inizio); save(); chiudi(); render();
    };
    $("#mnElimina", el).onclick = () => { if (!confirm("Eliminare questa notte?")) return; S.sonno = S.sonno.filter((y) => y.id !== id); segnaCancellato(id); save(); chiudi(); render(); };
  });
}
function bindSonno() {
  const s = $("#sleep"), w = $("#wakeUp"), x = $("#sonnoAnnulla");
  if (s) s.onclick = () => { S.sonno.push({ id: uid(), inizio: Date.now() }); save(); render(); };
  if (w) w.onclick = () => { S.sonno[S.sonno.length - 1].fine = Date.now(); save(); render(); };
  if (x) x.onclick = () => { const u = S.sonno.pop(); segnaCancellato(u.id); save(); render(); };
  document.querySelectorAll("[data-mod-sonno]").forEach((b) => (b.onclick = () => modificaNotte(b.dataset.modSonno)));
}
let meseSonno = null; // "YYYY-MM" mostrato nel grafico del mese
function barreSonno(giorni, perGiorno, ob, etichetta) {
  const max = Math.max(ob + 2, ...giorni.map((d) => oreSonno(perGiorno[d] || 0)));
  return `<div class="sbar" style="--n:${giorni.length}">
    <i class="sbar-ob" style="bottom:calc(18px + (100% - 18px) * ${ob / max})"></i>
    ${giorni.map((d) => { const h = oreSonno(perGiorno[d] || 0); return `<div class="sbar-col" title="${d}: ${h ? fmtOre(h) : "—"}"><b class="${h >= ob ? "ok" : h ? "low" : ""}" style="height:${(h / max) * 100}%"></b><small>${etichetta(d)}</small></div>`; }).join("")}
  </div>`;
}
function vSonnoTab() {
  const t = oggi(), pg = sonnoPerGiorno(), ob = obSonno();
  const ult = S.sonno[S.sonno.length - 1], dorme = ult && !ult.fine;
  const giorno = pg[t] ? t : pg[addDays(t, -1)] ? addDays(t, -1) : null, h = giorno ? oreSonno(pg[giorno]) : 0;
  const pct = Math.min(100, (h / ob) * 100), manca = ob - h;
  // settimana: lunedì-domenica corrente
  const lun = inizioSettimana(t), sett = Array.from({ length: 7 }, (_, i) => addDays(lun, i));
  const fatteS = sett.filter((d) => pg[d]), mediaS = fatteS.length ? fatteS.reduce((s, d) => s + oreSonno(pg[d]), 0) / fatteS.length : 0;
  // mese
  const mm = meseSonno || t.slice(0, 7), [y, m] = mm.split("-").map(Number), nGiorni = new Date(y, m, 0).getDate();
  const mese = Array.from({ length: nGiorni }, (_, i) => `${mm}-${String(i + 1).padStart(2, "0")}`);
  const fatteM = mese.filter((d) => pg[d]), mediaM = fatteM.length ? fatteM.reduce((s, d) => s + oreSonno(pg[d]), 0) / fatteM.length : 0;
  const notti = S.sonno.filter((x) => x.fine).slice(-7).reverse();
  return `
  <section class="card"><div class="hero">
    <div class="ring sleep ${giorno && h >= ob ? "full" : ""}" style="--p:${pct}"><div class="ring-in"><b>${giorno ? fmtOre(h) : "—"}</b><small>su ${ob} h</small></div></div>
    <div class="hero-side">
      <div class="kcal-line">${giorno ? (giorno === t ? "Stanotte" : "Ieri notte") : "Nessuna notte segnata"}</div>
      ${giorno ? `<p class="muted">${manca > 0 ? `ti mancano ${fmtOre(manca)}` : `obiettivo raggiunto`}</p>` : ""}
      ${bottoniSonno(ult, dorme)}
    </div></div></section>
  <section class="card">
    <div class="row between"><h3>Questa settimana</h3><small class="muted">${fatteS.length ? `media <b>${fmtOre(mediaS)}</b>` : ""}</small></div>
    ${barreSonno(sett, pg, ob, (d) => GIORNI[parseD(d).getDay()][0].toUpperCase())}
  </section>
  <section class="card">
    <div class="row between"><button class="link" id="mesePrima">‹</button><h3>${MESI[m - 1][0].toUpperCase() + MESI[m - 1].slice(1)} ${y}</h3><button class="link" id="meseDopo" ${mm >= t.slice(0, 7) ? "disabled" : ""}>›</button></div>
    <p class="muted">${fatteM.length ? `media <b>${fmtOre(mediaM)}</b> su ${fatteM.length} notti · ${fatteM.filter((d) => oreSonno(pg[d]) >= ob).length} sopra le ${ob} h` : "Nessuna notte segnata in questo mese."}</p>
    ${barreSonno(mese, pg, ob, (d) => { const n = +d.slice(8); return n === 1 || n % 5 === 0 ? n : ""; })}
  </section>
  <section class="card">
    <h3>Aggiungi a mano</h3>
    <p class="muted">Se ti sei dimenticato, metti gli orari approssimativi. Il giorno è quello in cui ti sei svegliato.</p>
    <div class="row"><label class="grow">Sveglia il<input type="date" id="sGiorno" value="${t}" max="${t}"></label></div>
    <div class="row"><label class="grow">A letto alle<input type="time" id="sLetto" value="23:30"></label><label class="grow">Sveglia alle<input type="time" id="sSveglia" value="07:30"></label></div>
    <button class="btn" id="sAggiungi">Aggiungi notte</button>
  </section>
  <section class="card">
    <div class="row between"><h3>Ultime notti</h3><label class="row ob-sonno">Obiettivo <input id="sOb" inputmode="decimal" value="${String(ob).replace(".", ",")}"> h</label></div>
    ${notti.length ? `<ul class="plain">${notti.map((x) => `<li class="row between"><span>${bella(dstr(new Date(x.fine)))}<br><small class="muted">${oraHM(x.inizio)}–${oraHM(x.fine)}${x.manuale ? " · a mano" : ""}</small></span><span><b>${fmtOre(oreSonno(x.fine - x.inizio))}</b> <button class="link" data-mod-sonno="${x.id}">modifica</button></span></li>`).join("")}</ul>` : `<p class="muted">Ancora niente.</p>`}
  </section>`;
}
function bindSonnoTab() {
  bindSonno();
  const t = oggi(), mm = meseSonno || t.slice(0, 7);
  const sposta = (n) => { const [y, m] = mm.split("-").map(Number), d = new Date(y, m - 1 + n, 1); meseSonno = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; render(); };
  $("#mesePrima").onclick = () => sposta(-1);
  $("#meseDopo").onclick = () => sposta(1);
  $("#sAggiungi").onclick = () => {
    const g = $("#sGiorno").value, l = $("#sLetto").value, s = $("#sSveglia").value;
    if (!isData(g) || !l || !s) { alert("Metti giorno e orari."); return; }
    const fine = new Date(`${g}T${s}`).getTime();
    let inizio = new Date(`${g}T${l}`).getTime(); if (inizio >= fine) inizio -= 86400000; // a letto la sera prima
    if (fine > Date.now()) { alert("La sveglia è nel futuro."); return; }
    S.sonno.push({ id: uid(), inizio, fine, manuale: true }); S.sonno.sort((p, q) => p.inizio - q.inizio); save(); render();
  };
  $("#sOb").onchange = (e) => { const v = num(e.target.value); if (v > 3 && v < 14) { S.obiettivoSonno = v; save(); render(); } };
  document.querySelectorAll("[data-mod-sonno]").forEach((b) => (b.onclick = () => modificaNotte(b.dataset.modSonno)));
}
function vOggi() {
  const t = oggi(), ob = obiettiviGiorno(t), tot = totaliGiorno(t);
  const adatt = S.obiettivi.storia.length ? S.obiettivi.storia[S.obiettivi.storia.length - 1] : null;
  const nuovoAdatt = adatt && adatt.data === t ? adatt : null;
  const ps = prossimaSeduta(), fatte = sedutaSettimana();
  const fattoOggi = S.allenamenti.some((a) => a.data === t);
  const m7 = mediaPeso(t), m7prima = mediaPeso(addDays(t, -7));
  const diff = m7 && m7prima ? r1(m7.media - m7prima.media) : null;
  const pallini = Array.from({ length: P.sedutePerSettimana }, (_, i) => `<i class="${i < fatte ? "on" : ""}"></i>`).join("");
  const esercizi = P.sedute[ps].esercizi;
  return `
  ${nuovoAdatt ? `<p class="note">Obiettivo aggiornato: da ${nuovoAdatt.da} a ${nuovoAdatt.a} kcal (stai cambiando di ${nuovoAdatt.kgSett} kg a settimana).</p>` : ""}
  <section class="card">${anello(tot, ob)}</section>
  <section class="card">${MACRO(tot, ob)}<button class="btn" data-go="dieta">+ Aggiungi pasto</button></section>
  <section class="card quick">
    <button class="q-item q-crea ${S.creatina[t] ? "done" : creatinaInRitardo() ? "late" : ""}" id="creatina"><span class="q-ico">${S.creatina[t] ? "✓" : ""}</span><span><b>Creatina 5 g</b><small>${S.creatina[t] ? "presa oggi" : creatinaInRitardo() ? "è ora di prenderla" : "tocca quando la prendi"}</small>${streakCreatina().cur ? `<small class="streak">🔥 ${streakCreatina().cur} ${streakCreatina().cur === 1 ? "giorno" : "giorni"} di fila</small>` : ""}</span></button>
    <div class="q-item q-peso">
      <label class="q-weight"><input id="peso" inputmode="decimal" value="${S.pesi[t] != null ? String(S.pesi[t]).replace(".", ",") : ""}" placeholder="—"><small>kg stamattina</small></label>
      <div class="q-avg">${m7 ? `media 7g <b>${String(r1(m7.media)).replace(".", ",")}</b>` : ""}${diff !== null && diff !== 0 ? `<span class="${diff < 0 ? "down" : "up"}">${diff < 0 ? "▼" : "▲"} ${String(Math.abs(diff)).replace(".", ",")}</span>` : ""}</div>
    </div>
  </section>
  ${vSonno()}
  ${isJudo(t) || (isJudo(addDays(t, -1)) && !S.judo[addDays(t, -1)]) ? (() => { const d = isJudo(t) ? t : addDays(t, -1), j = S.judo[d]; return `<section class="card judo-card"><div class="row between"><h3>${d === t ? "Judo stasera" : "Judo di ieri"}</h3>${j ? `<span class="tag ${j === "fatto" ? "ok" : ""}">${STATI_JUDO[j]}</span>` : ""}</div>
    <div class="chips">${Object.entries(STATI_JUDO).map(([k, v]) => `<button class="chip ${j === k ? "on" : ""}" data-judo="${k}" data-d="${d}">${v}</button>`).join("")}</div></section>`; })() : ""}
  <section class="card next">
    <div class="next-head"><div><div class="eyebrow">${S.attivo ? "In corso" : fattoOggi ? "Fatto oggi · prossima" : "Prossima seduta"}</div><h2>${esc(P.sedute[S.attivo ? S.attivo.seduta : ps].nome)}</h2></div><div class="week">${pallini}<small>${fatte}/${P.sedutePerSettimana} settimana</small>${streak().cur ? `<small class="streak">🔥 ${streak().cur} ${streak().cur === 1 ? "settimana" : "settimane"}</small>` : ""}</div></div>
    ${!S.attivo && avvisoGambe(ps) ? `<p class="note">${avvisoGambe(ps)}</p>` : ""}
    ${S.attivo ? "" : `<ul class="exlist">${esercizi.slice(0, 3).map((e) => { const sg = suggerimento(e); return `<li>${esc(e.nome)} <span>${e.serie}×${rip(e)}${sg.w ? ` · ${sg.w} kg` : ""}</span></li>`; }).join("")}${esercizi.length > 3 ? `<li class="more">+${esercizi.length - 3} esercizi</li>` : ""}</ul>`}
    <button class="btn primary" data-go="allena">${S.attivo ? "Riprendi allenamento" : fattoOggi ? "Vedi allenamento" : "Inizia allenamento"}</button>
  </section>`;
}
function bindOggi() {
  const t = oggi();
  bindJudo();
  $("#tipo").onclick = () => { S.tipoGiorno[t] = giornoAttivo(t) ? "riposo" : "attivo"; save(); render(); };
  bindSonno();
  $("#creatina").onclick = () => { if (S.creatina[t]) delete S.creatina[t]; else S.creatina[t] = true; save(); render(); };
  const salvaPeso = () => { const v = num($("#peso").value); if (v) S.pesi[t] = v; else delete S.pesi[t]; save(); render(); };
  $("#peso").onchange = salvaPeso;
  $("#peso").onkeydown = (e) => { if (e.key === "Enter") e.target.blur(); };
}

function vAllena() {
  if (S.attivo) return vAllenaAttivo();
  const ps = prossimaSeduta();
  const storico = S.allenamenti.slice(-8).reverse();
  return `
  <section class="card">
    <h2>Prossima: ${esc(P.sedute[ps].nome)}</h2>
    ${avvisoGambe(ps) ? `<p class="note">${avvisoGambe(ps)}</p>` : ""}
    <ul class="plain">${P.sedute[ps].esercizi.map((e) => { const s = suggerimento(e); return `<li><strong>${esc(e.nome)}</strong><br><span class="muted">${e.serie} × ${rip(e)}${s.w ? ` · ${s.w} kg` : ""}</span></li>`; }).join("")}</ul>
    <button class="btn" data-start="${ps}">Inizia ${esc(P.sedute[ps].nome)}</button>
    ${P.ordine.filter((x) => x !== ps).map((x) => `<button class="btn ghost" data-start="${x}">Fai invece ${esc(P.sedute[x].nome)}</button>`).join("")}
  </section>
  <section class="card">
    <h2>La tua scheda</h2>
    ${P.ordine.map((k) => `<h3 class="sez" style="margin-top:12px">${esc(P.sedute[k].nome)}</h3><ul class="plain ex-edit">${P.sedute[k].esercizi.map((e, i) => `<li><span>${esc(e.nome)}<small>${e.serie} × ${rip(e)} · ${e.rest}s</small></span><span class="ex-btns"><button data-su="${k}:${i}" ${i ? "" : "disabled"}>↑</button><button data-giu="${k}:${i}" ${i < P.sedute[k].esercizi.length - 1 ? "" : "disabled"}>↓</button><button data-modex="${k}:${i}">✎</button></span></li>`).join("")}</ul>
      <button class="btn ghost" data-nuovoex="${k}">+ Aggiungi esercizio a ${esc(P.sedute[k].nome)}</button>`).join("")}
  </section>
  <section class="card">
    <h2>Ultimi allenamenti</h2>
    ${storico.length ? `<ul class="plain">${storico.map((a) => `<li>${bella(a.data)} · ${esc(nomeSeduta(a))} <button class="link" data-recap="${a.id}">recap</button> <button class="link" data-del-all="${a.id}">elimina</button></li>`).join("")}</ul>` : `<p class="muted">Nessuno ancora.</p>`}
  </section>`;
}
// Durata scelta all'avvio: cambia serie e recuperi, e se serve toglie i complementari dal fondo.
// multi = esercizio fondamentale (multiarticolare pesante): recupero lungo, non si toglie mai.
const DURATE = {
  45: { multi: 120, comp: 75, serie: (e) => e.serie },
  60: { multi: 150, comp: 90, serie: (e) => Math.max(e.serie, 3) },
  75: { multi: 180, comp: 90, serie: (e) => (e.multi ? 4 : 3) }
};
const stimaMinuti = (es) => Math.round(5 + es.reduce((t, e) => t + e.serie * (45 + e.rest), 0) / 60);
// aggiunti = esercizi messi a mano durante la seduta: non si tolgono e non fanno togliere gli altri.
// iniziati = esercizi con serie già registrate: non si tolgono.
function adattaSeduta(k, minuti, aggiunti = [], iniziati = []) {
  const d = DURATE[minuti]; if (!d) return P.sedute[k].esercizi;
  let es = P.sedute[k].esercizi.map((e) => ({ ...e, serie: d.serie(e), rest: e.multi ? d.multi : d.comp }));
  while (stimaMinuti(es.filter((e) => !aggiunti.includes(e.id))) > minuti + 3) {
    let i = es.length - 1; while (i >= 0 && (es[i].multi || aggiunti.includes(es[i].id) || iniziati.includes(es[i].id) || /wrist|avambracci/.test(es[i].id))) i--;
    if (i < 0) break; es.splice(i, 1);
  }
  return es;
}
const eserciziAttivi = (a) => [...(a.minuti ? adattaSeduta(a.seduta, a.minuti, a.aggiunti, Object.keys(a.esercizi).filter((id) => a.esercizi[id].length)) : P.sedute[a.seduta].esercizi), ...(a.altri || [])];
function vAllenaAttivo() {
  const a = S.attivo, sed = { ...P.sedute[a.seduta], esercizi: eserciziAttivi(a) };
  const completi = sed.esercizi.filter((e) => (a.esercizi[e.id] || []).length >= e.serie).length;
  const corrente = sed.esercizi.find((e) => (a.esercizi[e.id] || []).length < e.serie);
  return `
  <section class="card head-ex"><div><div class="eyebrow">${a.inizio ? `iniziata alle ${new Date(a.inizio).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}` : "in corso"}</div><h2>${esc(sed.nome)}</h2>${a.minuti ? `<div class="muted">${a.minuti} minuti</div>` : ""}${a.inizio ? `<div class="trascorso">⏱ <b id="trascorso">${trascorso(a.inizio)}</b></div>` : ""}</div><span class="prog">${completi}/${sed.esercizi.length}</span></section>
  ${sed.esercizi.map((e) => {
    const s = suggerimento(e), fatte = a.esercizi[e.id] || [];
    const ultima = s.u ? s.u.serie.map((x) => `${x.w}×${x.r}`).join(", ") : "";
    const totale = Math.max(e.serie + ((a.extra || {})[e.id] || 0), fatte.length);
    const sale = s.pronto;
    const fatto = fatte.length >= e.serie;
    const tag = fatto ? `<span class="tag ok">fatto</span>` : sale ? `<span class="tag up">pronto a salire</span>` : s.w ? `<span class="tag">${s.w} kg</span>` : "";
    let righe = "";
    for (let i = 0; i < totale; i++) {
      const f = fatte[i];
      righe += f
        ? `<div class="set done"><span class="n">${i + 1}</span><span class="w">${f.w} kg</span><span class="r">× ${f.r}</span><button class="ok" data-undo="${e.id}:${i}" title="annulla">✓</button></div>`
        : i === fatte.length
          ? `<div class="set cur"><span class="n">${i + 1}</span><input inputmode="decimal" id="w-${e.id}" value="${pesoSerie(s, fatte, i) ?? ""}" placeholder="kg"><input inputmode="numeric" id="r-${e.id}" placeholder="rip ${rip(e)}"><button class="go" data-set="${e.id}">✓</button></div>`
          : `<div class="set todo"><span class="n">${i + 1}</span><span class="w">${pesoSerie(s, fatte, i) ?? "—"} kg</span><span class="r">${rip(e)}</span><span></span></div>`;
    }
    return `<section class="card ex ${fatto ? "complete" : ""} ${e === corrente ? "active" : ""}">
      <div class="ex-head"><h3>${esc(e.nome)}</h3>${tag}</div>
      ${fatto || !s.motivo ? "" : `<p class="hint">${esc(s.motivo)}</p>`}
      <div class="meta">${e.serie} × ${rip(e)} · recupero ${e.rest}s${ultima ? ` · ultima: ${ultima}` : ""}</div>
      ${fotoDi(e.id) ? `<img class="foto-es" src="${fotoDi(e.id)}" alt="" data-foto="${e.id}">` : ""}
      ${S.note[e.id] ? `<p class="nota-es" data-nota="${e.id}">📝 ${esc(S.note[e.id])}</p>` : ""}
      <div class="row es-extra">${S.note[e.id] ? "" : `<button class="link" data-nota="${e.id}">📝 aggiungi nota</button>`}${fotoDi(e.id) ? "" : `<label class="link">📷 aggiungi foto<input type="file" accept="image/*" data-foto-in="${e.id}" hidden></label>`}</div>
      <div class="sets">${righe}</div>
      <button class="link" data-extra="${e.id}">+ aggiungi una serie</button>
    </section>`;
  }).join("")}
  <button class="btn" id="addEx">+ Aggiungi un esercizio</button>
  <section class="card">
    <button class="btn primary" id="fine">Termina e salva</button>
    <button class="btn danger" id="annullaAll">Annulla allenamento</button>
  </section>`;
}
function modificaNota(id, nome) {
  foglio(`<h2>Nota</h2><p class="muted">${esc(nome)}</p>
    <label class="grow">Altezza schienale, sedile, impugnatura...<textarea id="notaTxt" rows="4">${esc(S.note[id] || "")}</textarea></label>
    <button class="btn primary" id="notaSalva">Salva</button><button class="btn ghost" data-chiudi>Annulla</button>`, (el, chiudi) => {
    $("#notaSalva", el).onclick = () => { const t = $("#notaTxt", el).value.trim(); if (t) S.note[id] = t.slice(0, 500); else delete S.note[id]; save(); chiudi(); render(); };
    setTimeout(() => $("#notaTxt", el).focus(), 50);
  });
}
function bindAllena() {
  document.querySelectorAll("[data-foto-in]").forEach((inp) => (inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try { salvaFoto(inp.dataset.fotoIn, await riduciFoto(f)); render(); } catch (e) { alert("Non riesco a leggere la foto."); }
  }));
  document.querySelectorAll("[data-foto]").forEach((im) => (im.onclick = () => {
    const id = im.dataset.foto;
    foglio(`<img class="foto-big" src="${fotoDi(id)}" alt=""><label class="btn">📷 Cambia foto<input type="file" accept="image/*" id="fotoCambia" hidden></label><button class="btn danger" id="fotoTogli">Togli la foto</button><button class="btn ghost" data-chiudi>Chiudi</button>`, (el, chiudi) => {
      $("#fotoCambia", el).onchange = async (ev) => { const f = ev.target.files[0]; if (!f) return; try { salvaFoto(id, await riduciFoto(f)); chiudi(); render(); } catch (e) { alert("Non riesco a leggere la foto."); } };
      $("#fotoTogli", el).onclick = () => { salvaFoto(id, null); chiudi(); render(); };
    });
  }));
  document.querySelectorAll("[data-nota]").forEach((b) => (b.onclick = () => { const e = tuttiGliEsercizi().find((x) => x.id === b.dataset.nota) || eserciziAttivi(S.attivo || { seduta: P.ordine[0] }).find((x) => x.id === b.dataset.nota); modificaNota(b.dataset.nota, e ? e.nome : b.dataset.nota); }));
  document.querySelectorAll("[data-start]").forEach((b) => (b.onclick = () => {
    const k = b.dataset.start;
    foglio(`<h2>Quanto tempo hai?</h2><p class="muted">${esc(P.sedute[k].nome)}</p>
      ${[45, 60, 75].map((m) => { const es = adattaSeduta(k, m), tolti = P.sedute[k].esercizi.length - es.length;
        return `<button class="btn ${m === 60 ? "primary" : ""}" data-min="${m}"><b>${m} minuti</b><br><small>${es.length} esercizi · ${es.reduce((t, e) => t + e.serie, 0)} serie · circa ${stimaMinuti(es)} min${tolti ? ` · senza ${tolti} complementar${tolti === 1 ? "e" : "i"}` : ""}</small></button>`; }).join("")}
      <button class="btn ghost" data-chiudi>Annulla</button>`, (el, chiudi) => {
      el.querySelectorAll("[data-min]").forEach((x) => (x.onclick = () => {
        chiediNotifiche();
        S.attivo = { id: uid(), data: oggi(), seduta: k, minuti: +x.dataset.min, esercizi: {}, extra: {}, inizio: Date.now() };
        save(); chiudi(); tieniAcceso(true); render();
      }));
    });
  }));
  document.querySelectorAll("[data-recap]").forEach((b) => (b.onclick = () => { recapId = b.dataset.recap; vai("recap"); }));
  document.querySelectorAll("[data-del-all]").forEach((b) => (b.onclick = () => {
    if (!confirm("Eliminare questo allenamento?")) return;
    S.allenamenti = S.allenamenti.filter((a) => a.id !== b.dataset.delAll); segnaCancellato(b.dataset.delAll); save(); render();
  }));
  const copiaScheda = () => { if (!S.sedute) S.sedute = JSON.parse(JSON.stringify(P.sedute)); return S.sedute; };
  const sposta = (k, i, d) => { const l = copiaScheda()[k].esercizi; [l[i], l[i + d]] = [l[i + d], l[i]]; save(); render(); };
  document.querySelectorAll("[data-su]").forEach((b) => (b.onclick = () => { const [k, i] = b.dataset.su.split(":"); sposta(k, +i, -1); }));
  document.querySelectorAll("[data-giu]").forEach((b) => (b.onclick = () => { const [k, i] = b.dataset.giu.split(":"); sposta(k, +i, 1); }));
  document.querySelectorAll("[data-modex]").forEach((b) => (b.onclick = () => { const [k, i] = b.dataset.modex.split(":"); foglioEsercizio(+i, k, false); }));
  document.querySelectorAll("[data-nuovoex]").forEach((b) => (b.onclick = () => foglioEsercizio(null, b.dataset.nuovoex, false)));
  if (!S.attivo) return;
  const a = S.attivo, sed = { esercizi: eserciziAttivi(a) };
  $("#addEx").onclick = () => foglioEsercizio(null, a.seduta, true);
  document.querySelectorAll("[data-set]").forEach((b) => (b.onclick = () => {
    const id = b.dataset.set, ex = sed.esercizi.find((e) => e.id === id);
    const w = num($(`#w-${id}`).value) ?? 0, r = num($(`#r-${id}`).value);
    if (!r) { $(`#r-${id}`).focus(); return; }
    (a.esercizi[id] = a.esercizi[id] || []).push({ w, r });
    save(); avviaTimer(ex.rest, `Serie ${a.esercizi[id].length + 1} · ${ex.nome.split(" (")[0]}`); render();
  }));
  document.querySelectorAll("[data-undo]").forEach((b) => (b.onclick = () => {
    const [id, i] = b.dataset.undo.split(":"); if (!confirm("Annullare questa serie?")) return; a.esercizi[id].splice(+i, 1); save(); render();
  }));
  document.querySelectorAll("[data-extra]").forEach((b) => (b.onclick = () => {
    a.extra = a.extra || {}; a.extra[b.dataset.extra] = (a.extra[b.dataset.extra] || 0) + 1; save(false); render();
  }));
  $("#fine").onclick = () => {
    const vuoto = !Object.values(a.esercizi).some((s) => s.length);
    if (vuoto && !confirm("Non hai registrato nessuna serie. Salvare lo stesso?")) return;
    const ora = a.inizio ? new Date(a.inizio).toTimeString().slice(0, 5) : "";
    S.allenamenti.push({ id: a.id, data: a.data, seduta: a.seduta, esercizi: a.esercizi, ora, durata: a.inizio ? Math.round((Date.now() - a.inizio) / 1000) : 0 });
    ordinaAllenamenti();
    S.attivo = null; save(); tieniAcceso(false); fermaTimer(); recapId = a.id; vai("recap");
  };
  $("#annullaAll").onclick = () => { if (confirm("Buttare via questo allenamento?")) { S.attivo = null; save(); tieniAcceso(false); fermaTimer(); render(); } };
}

// Cibi "a pezzi": nel nome c'è "(1 tigella = 60 g)". Si inseriscono a numero invece che a grammi.
function pezzo(c) {
  const m = /\(1 ([^=()]+?) = (\d+(?:[.,]\d+)?) ?g\)/.exec((c && c.nome) || "");
  return m ? { nome: m[1].trim(), g: +m[2].replace(",", ".") } : null;
}
const plurale = (w, n) => n === 1 ? w : w.replace(/[aoe]$/, (x) => (x === "a" ? "e" : "i"));
const nomeCorto = (c) => c.nome.replace(/\s*\(1 [^)]*\)/, "");
// ---------- menù a rotazione (S.menu: {inizio, giorni:[{nome, pasti:{Pasto:[{cibo,g}]}}], extra:[{cibo,g}]}) ----------
function giornoMenu(d) {
  const m = S.menu; if (!m || !Array.isArray(m.giorni) || !m.giorni.length || !isData(m.inizio) || d < m.inizio) return null;
  const diff = Math.round((parseD(d) - parseD(m.inizio)) / 86400000), i = diff % m.giorni.length;
  return { n: i + 1, tot: m.giorni.length, g: m.giorni[i] };
}
function kcalVoci(v) { return v.reduce((t, x) => { const c = S.cibi.find((y) => y.id === x.cibo); return c ? [t[0] + c.kcal * x.g / 100, t[1] + c.p * x.g / 100] : t; }, [0, 0]); }
function vMenu(d) {
  const gm = giornoMenu(d); if (!gm) return "";
  const ob = obiettiviGiorno(d), voci = S.pasti[d] || [];
  const blocchi = PASTI.filter((p) => gm.g.pasti[p] && gm.g.pasti[p].length).map((p) => [p, gm.g.pasti[p], `${d}:${p}`]);
  if (ob.attivo && S.menu.extra && S.menu.extra.length) blocchi.push(["Extra giorno attivo", S.menu.extra, `${d}:extra`]);
  return `<section class="card menu">
    <div class="eyebrow">Menù · giorno ${gm.n} di ${gm.tot}</div><h2>${esc(gm.g.nome)}</h2>
    ${blocchi.map(([p, v, k]) => { const [kc, pr] = kcalVoci(v), fatto = voci.some((x) => x.menu === k);
      return `<div class="menu-p"><div class="row between"><b>${esc(p)}</b><span class="muted">${r0(kc)} kcal · ${r0(pr)} P</span></div>
        <p class="muted">${v.map((x) => { const c = S.cibi.find((y) => y.id === x.cibo); return c ? `${esc(nomeCorto(c))} ${x.g} g` : ""; }).filter(Boolean).join(" · ")}</p>
        ${fatto ? `<span class="tag ok">segnato</span>` : `<button class="btn small" data-menu="${esc(k)}">Segna ${p === "Extra giorno attivo" ? "l'extra" : p.toLowerCase()}</button>`}</div>`; }).join("")}
  </section>`;
}
function bindMenu(d) {
  document.querySelectorAll("[data-menu]").forEach((b) => (b.onclick = () => {
    const k = b.dataset.menu, gm = giornoMenu(d), p = k.split(":")[1];
    const v = p === "extra" ? S.menu.extra : gm.g.pasti[p], pasto = p === "extra" ? "Spuntino" : p;
    (S.pasti[d] = S.pasti[d] || []).push(...v.filter((x) => S.cibi.some((c) => c.id === x.cibo)).map((x) => ({ id: uid(), cibo: x.cibo, g: x.g, pasto, menu: k })));
    save(); render();
  }));
}
function vDieta() {
  const d = dataDieta, ob = obiettiviGiorno(d), tot = totaliGiorno(d), voci = S.pasti[d] || [];
  const cibi = [...S.cibi].sort((x, y) => x.nome.localeCompare(y.nome));
  return `
  <section class="card">
    <div class="row between"><button class="btn small ghost" id="prima">‹</button><h2>${d === oggi() ? "Oggi" : bella(d)}</h2><button class="btn small ghost" id="dopo" ${d >= addDays(oggi(), 14) ? "disabled" : ""}>›</button></div>
    ${anello(tot, ob).replace('id="tipo"', 'id="tipoD"')}
    ${MACRO(tot, ob)}
    <p class="muted center">Mancano ${r0(Math.max(0, ob.kcal - tot.kcal))} kcal e ${r0(Math.max(0, ob.p - tot.p))} g di proteine</p>
  </section>
  ${vMenu(d)}
  <section class="card">
    <h2>Aggiungi</h2>
    <label>Pasto<select id="pasto">${PASTI.map((p) => `<option ${p === pastoProbabile() ? "selected" : ""}>${p}</option>`).join("")}</select></label>
    <label>Cibo<input id="filtroCibo" placeholder="Cerca nei tuoi cibi…" autocomplete="off"><select id="cibo">${cibi.map((c) => `<option value="${c.id}" ${c.id === ciboScelto ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>
    <button class="btn ghost" id="nuovoCibo2">+ Cibo nuovo (cerca online o codice a barre)</button>
    <div class="row"><label class="grow">Quantità<input id="grammi" inputmode="decimal"></label><label>&nbsp;<select id="unita"></select></label><button class="btn small" id="aggiungi">Aggiungi</button></div>
    <p class="muted" id="anteprima"></p>
    <div class="shaker-box"><b>🥤 Shaker</b>
      <div class="row"><label class="grow">Scoop<input id="shScoop" inputmode="decimal" value="${String(S.shaker?.scoop ?? 1).replace(".", ",")}"></label><label class="grow">Latte ml<input id="shLatte" inputmode="numeric" value="${S.shaker?.latte ?? 250}"></label><button class="btn small" id="shAdd">Aggiungi</button></div>
      <p class="muted" id="shInfo"></p></div>
    <button class="btn ghost" id="copiaIeri">Copia i pasti del giorno prima</button>
  </section>
  ${PASTI.map((p) => {
    const v = voci.filter((x) => x.pasto === p); if (!v.length) return "";
    const gruppi = new Map(); // stesso cibo nello stesso pasto: una riga sola
    for (const x of v) { const g = gruppi.get(x.cibo) || { cibo: x.cibo, g: 0, ids: [] }; g.g += x.g; g.ids.push(x.id); gruppi.set(x.cibo, g); }
    return `<section class="card"><h3>${p}</h3><ul class="plain">${[...gruppi.values()].map((x) => {
      const c = S.cibi.find((y) => y.id === x.cibo) || { nome: "(cibo eliminato)", kcal: 0, p: 0 }, pz = pezzo(c);
      const n = pz ? Math.round((x.g / pz.g) * 10) / 10 : 0;
      const q = pz ? `${String(n).replace(".", ",")} ${plurale(pz.nome, n)} (${r0(x.g)} g)` : `${r0(x.g)} g`;
      return `<li class="row between"><span>${esc(pz ? nomeCorto(c) : c.nome)} · ${q}</span><span class="muted">${r0(c.kcal * x.g / 100)} kcal · ${r0(c.p * x.g / 100)} P <button class="link" data-del-voce="${x.ids.join(",")}">×</button></span></li>`;
    }).join("")}</ul></section>`;
  }).join("")}
  <section class="card">
    <details><summary>I miei cibi (${S.cibi.length})</summary>
      <p class="muted">Valori per 100 g. Copiali dall'etichetta dei prodotti che compri.</p>
      <ul class="plain">${cibi.map((c) => `<li class="row between"><span>${esc(c.nome)}<br><span class="muted">${c.kcal} kcal · P ${c.p} · C ${c.c} · G ${c.f} · porzione ${c.porzione} g</span></span><span><button class="link" data-edit-cibo="${c.id}">modifica</button></span></li>`).join("")}</ul>
      <button class="btn ghost" id="nuovoCibo">Nuovo cibo</button>
    </details>
  </section>`;
}
function pastoProbabile() { const h = new Date().getHours(); return h < 11 ? "Colazione" : h < 16 ? "Pranzo" : h < 18 ? "Spuntino" : "Cena"; }
function bindDieta() {
  const d = dataDieta;
  $("#tipoD").onclick = () => { S.tipoGiorno[d] = giornoAttivo(d) ? "riposo" : "attivo"; save(); render(); };
  $("#prima").onclick = () => { dataDieta = addDays(d, -1); render(); };
  $("#dopo").onclick = () => { dataDieta = addDays(d, 1); render(); };
  bindMenu(d);
  const grammi = () => { const q = num($("#grammi").value) || 0, c = S.cibi.find((x) => x.id === $("#cibo").value); return $("#unita").value === "pz" && c ? q * (pezzo(c) || { g: c.porzione }).g : q; };
  const preparaUnita = () => {
    const c = S.cibi.find((x) => x.id === $("#cibo").value); if (!c) return;
    const pz = pezzo(c);
    $("#unita").innerHTML = pz ? `<option value="pz">${esc(plurale(pz.nome, 2))}</option><option value="g">grammi</option>` : `<option value="g">grammi</option><option value="pz">porzioni da ${c.porzione} g</option>`;
    $("#grammi").value = pz ? 1 : c.porzione;
  };
  $("#unita").onchange = () => { const c = S.cibi.find((x) => x.id === $("#cibo").value); if (c) $("#grammi").value = $("#unita").value === "pz" ? 1 : (pezzo(c) || { g: c.porzione }).g; anteprima(); };
  const anteprima = () => {
    const c = S.cibi.find((x) => x.id === $("#cibo").value), g = grammi();
    $("#anteprima").textContent = c ? `${r0(c.kcal * g / 100)} kcal · P ${r1(c.p * g / 100)} · C ${r1(c.c * g / 100)} · G ${r1(c.f * g / 100)}` : "";
  };
  $("#cibo").onchange = () => { ciboScelto = $("#cibo").value; const c = S.cibi.find((x) => x.id === $("#cibo").value); preparaUnita(); anteprima(); };
  $("#grammi").oninput = anteprima; preparaUnita(); anteprima();
  $("#aggiungi").onclick = () => {
    const g = Math.round(grammi() * 10) / 10; if (!g) return;
    (S.pasti[d] = S.pasti[d] || []).push({ id: uid(), cibo: $("#cibo").value, g, pasto: $("#pasto").value });
    save(); render();
  };
  const shVal = () => { const sc = num($("#shScoop").value) || 0, ml = num($("#shLatte").value) || 0, pi = S.cibi.find((c) => c.id === "pisello"), la = S.cibi.find((c) => c.id === "latte-scremato");
    return { sc, ml, pi, la, k: (pi ? pi.kcal * sc * 30 / 100 : 0) + (la ? la.kcal * ml / 100 : 0), p: (pi ? pi.p * sc * 30 / 100 : 0) + (la ? la.p * ml / 100 : 0) }; };
  const shInfo = () => { const v = shVal(); $("#shInfo").textContent = `${r0(v.k)} kcal · ${r0(v.p)} g di proteine`; };
  $("#shScoop").oninput = shInfo; $("#shLatte").oninput = shInfo; shInfo();
  $("#shAdd").onclick = () => {
    const v = shVal(); if (!v.pi || !v.la) { alert("Mancano tra i cibi le proteine di pisello o il latte scremato."); return; }
    if (!v.sc && !v.ml) return;
    S.shaker = { scoop: v.sc, latte: v.ml };
    const pasto = $("#pasto").value;
    if (v.sc) (S.pasti[d] = S.pasti[d] || []).push({ id: uid(), cibo: "pisello", g: r1(v.sc * 30), pasto });
    if (v.ml) (S.pasti[d] = S.pasti[d] || []).push({ id: uid(), cibo: "latte-scremato", g: v.ml, pasto });
    save(); render();
  };
  $("#copiaIeri").onclick = () => {
    const ieri = S.pasti[addDays(d, -1)] || [];
    if (!ieri.length) { alert("Il giorno prima non c'è niente da copiare."); return; }
    S.pasti[d] = [...(S.pasti[d] || []), ...ieri.map((x) => ({ ...x, id: uid() }))]; save(); render();
  };
  document.querySelectorAll("[data-del-voce]").forEach((b) => (b.onclick = () => { const ids = b.dataset.delVoce.split(","); S.pasti[d] = S.pasti[d].filter((x) => !ids.includes(x.id)); ids.forEach(segnaCancellato); save(); render(); }));
  document.querySelectorAll("[data-edit-cibo]").forEach((b) => (b.onclick = () => modificaCibo(S.cibi.find((c) => c.id === b.dataset.editCibo))));
  $("#nuovoCibo").onclick = () => modificaCibo(null);
  $("#nuovoCibo2").onclick = () => modificaCibo(null);
  $("#filtroCibo").oninput = (e) => {
    const q = e.target.value.toLowerCase().trim(), sel = $("#cibo");
    let primo = null;
    [...sel.options].forEach((o) => { const ok = !q || o.textContent.toLowerCase().includes(q); o.hidden = !ok; if (ok && !primo) primo = o; });
    if (primo && sel.selectedOptions[0]?.hidden) { sel.value = primo.value; sel.onchange(); }
  };
}
let ciboScelto = null;
// ---------- foglio (pannello dal basso) ----------
function foglio(html, bind) {
  const el = document.createElement("div");
  el.className = "sheet-bg";
  el.innerHTML = `<div class="sheet"><div class="sheet-grip"></div>${html}</div>`;
  document.body.appendChild(el);
  const chiudi = () => { el.classList.add("out"); setTimeout(() => el.remove(), 200); };
  el.onclick = (e) => { if (e.target === el || e.target.closest("[data-chiudi]")) chiudi(); };
  bind(el, chiudi);
}
const campo = (id, label, val = "", attr = 'inputmode="decimal"') => `<label class="grow">${label}<input id="${id}" value="${esc(val ?? "")}" ${attr}></label>`;

function modificaCibo(c) {
  const haScanner = "BarcodeDetector" in window && navigator.mediaDevices;
  foglio(`
    <h2>${c ? "Modifica cibo" : "Cibo nuovo"}</h2>
    ${c ? "" : `<div class="cerca-off"><div class="row"><label class="grow">Cerca nella banca dati<input id="qOff" placeholder="es. Crocc'ole Findus" autocomplete="off"></label><button class="btn small" id="vaiOff">Cerca</button></div>
      <div class="row">${campo("codice", "o scrivi il codice a barre", "", 'inputmode="numeric" placeholder="8001234567890"')}<button class="btn small ghost" id="vaiCod">Vai</button></div>
      ${haScanner ? `<button class="btn ghost" id="scan">📷 Scansiona il codice a barre</button><video id="cam" playsinline hidden></video>` : ""}
      <div id="risOff"></div><p class="muted small">Dati da Open Food Facts: controlla che coincidano con l'etichetta.</p></div>`}
    <h3 class="sez">Valori per 100 g</h3>
    ${campo("cNome", "Nome", c?.nome, 'autocomplete="off"')}
    <div class="row">${campo("cKcal", "Kcal", c?.kcal)}${campo("cP", "Proteine", c?.p)}</div>
    <div class="row">${campo("cC", "Carboidrati", c?.c)}${campo("cF", "Grassi", c?.f)}</div>
    ${campo("cPor", "Porzione abituale (g)", c?.porzione ?? 100)}
    <button class="btn primary" id="cSalva">Salva</button>
    ${c ? `<button class="btn danger" id="cElimina">Elimina</button>` : ""}
    <button class="btn ghost" data-chiudi>Annulla</button>`, (el, chiudi) => {
    const riempi = (p) => {
      const n = p.nutriments || {}, kcal = n["energy-kcal_100g"] ?? (n["energy_100g"] ? n["energy_100g"] / 4.184 : null);
      $("#cNome", el).value = [p.product_name_it || p.product_name, p.brands && p.brands.split(",")[0]].filter(Boolean).join(" · ");
      $("#cKcal", el).value = kcal != null ? r0(kcal) : ""; $("#cP", el).value = n.proteins_100g != null ? r1(n.proteins_100g) : "";
      $("#cC", el).value = n.carbohydrates_100g != null ? r1(n.carbohydrates_100g) : ""; $("#cF", el).value = n.fat_100g != null ? r1(n.fat_100g) : "";
      if (p.serving_quantity) $("#cPor", el).value = r0(+p.serving_quantity);
      $("#cNome", el).scrollIntoView({ behavior: "smooth", block: "center" });
    };
    const CAMPI = "product_name,product_name_it,brands,nutriments,serving_quantity,code";
    const mostra = (lista) => {
      const box = $("#risOff", el);
      box.innerHTML = lista.length ? `<ul class="plain off-list">${lista.map((p, i) => `<li data-i="${i}"><b>${esc(p.product_name_it || p.product_name || "?")}</b><small>${esc(p.brands || "")} · ${p.nutriments && p.nutriments["energy-kcal_100g"] != null ? r0(p.nutriments["energy-kcal_100g"]) + " kcal/100 g" : "kcal mancanti"}</small></li>`).join("")}</ul>` : `<p class="muted">Nessun risultato. Inserisci i valori a mano dall'etichetta.</p>`;
      box.querySelectorAll("[data-i]").forEach((li) => (li.onclick = () => riempi(lista[+li.dataset.i])));
    };
    const perCodice = async (code) => {
      $("#risOff", el).innerHTML = `<p class="muted">Cerco ${esc(code)}…</p>`;
      try { const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${CAMPI}`); const j = await r.json();
        if (j.product) { mostra([j.product]); riempi(j.product); } else mostra([]); }
      catch (e) { $("#risOff", el).innerHTML = `<p class="muted">Ricerca non riuscita (serve internet).</p>`; }
    };
    if (!c) {
      const cerca = async () => {
        const q = $("#qOff", el).value.trim(); if (!q) return;
        $("#risOff", el).innerHTML = `<p class="muted">Cerco…</p>`;
        try {
          const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=12&fields=${CAMPI}`);
          const j = await r.json(); mostra((j.products || []).filter((p) => p.product_name || p.product_name_it));
        } catch (e) { $("#risOff", el).innerHTML = `<p class="muted">Ricerca non riuscita (serve internet).</p>`; }
      };
      $("#vaiOff", el).onclick = cerca; $("#qOff", el).onkeydown = (e) => { if (e.key === "Enter") cerca(); };
      $("#vaiCod", el).onclick = () => { const v = $("#codice", el).value.replace(/\D/g, ""); if (v) perCodice(v); };
      if (haScanner) $("#scan", el).onclick = async () => {
        const video = $("#cam", el);
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          video.srcObject = stream; video.hidden = false; await video.play();
          const det = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
          const stop = () => { stream.getTracks().forEach((t) => t.stop()); video.hidden = true; };
          const giro = async () => {
            if (!el.isConnected) return stop();
            const cod = await det.detect(video).catch(() => []);
            if (cod.length) { stop(); if (navigator.vibrate) navigator.vibrate(60); $("#codice", el).value = cod[0].rawValue; perCodice(cod[0].rawValue); }
            else requestAnimationFrame(giro);
          };
          giro();
        } catch (e) { alert("Non riesco ad aprire la fotocamera: " + e.message); }
      };
    }
    $("#cSalva", el).onclick = () => {
      const dati = { nome: $("#cNome", el).value.trim(), kcal: num($("#cKcal", el).value), p: num($("#cP", el).value) ?? 0, c: num($("#cC", el).value) ?? 0, f: num($("#cF", el).value) ?? 0, porzione: num($("#cPor", el).value) || 100 };
      if (!dati.nome || dati.kcal == null) { alert("Servono almeno il nome e le kcal."); return; }
      if (c) Object.assign(c, dati); else { const nuovo = { id: uid(), ...dati }; S.cibi.push(nuovo); ciboScelto = nuovo.id; }
      save(); chiudi(); render();
    };
    if (c) $("#cElimina", el).onclick = () => { if (confirm(`Eliminare "${c.nome}"?`)) { S.cibi = S.cibi.filter((x) => x.id !== c.id); segnaCancellato("cibo:" + c.id); save(); chiudi(); render(); } };
  });
}

// esercizio: i = indice nella seduta (null = nuovo); soloOggi = durante l'allenamento
function foglioEsercizio(i, seduta, inAllenamento) {
  const e = i != null ? P.sedute[seduta].esercizi[i] : null;
  const noti = tuttiGliEsercizi().map((x) => x.nome.split(" (")[0]);
  foglio(`
    <h2>${e ? "Modifica esercizio" : "Esercizio nuovo"}</h2>
    <label class="grow">Nome<input id="eNome" list="eNoti" value="${esc(e?.nome || "")}" placeholder="es. Cable Crossover" autocomplete="off"></label>
    <datalist id="eNoti">${[...new Set(noti)].map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
    <div class="row">${campo("eSerie", "Serie", e?.serie ?? 3, 'inputmode="numeric"')}${campo("eMin", "Rip. min", e?.repMin ?? 8, 'inputmode="numeric"')}${campo("eMax", "Rip. max", e?.repMax ?? 12, 'inputmode="numeric"')}</div>
    <div class="row">${campo("eRest", "Recupero (s)", e?.rest ?? 90, 'inputmode="numeric"')}${campo("eStep", "Aumento (kg)", e?.step ?? 2.5)}</div>
    <label class="check"><input type="checkbox" id="eGambe" ${e?.gambe ? "checked" : ""}> Esercizio per le gambe</label>
    ${inAllenamento ? `<label class="check"><input type="checkbox" id="eScheda" checked> Aggiungilo anche alla ${esc(P.sedute[seduta].nome)} per le prossime volte</label>` : ""}
    <button class="btn primary" id="eSalva">Salva</button>
    ${e ? `<button class="btn danger" id="eElimina">Togli dalla scheda</button>` : ""}
    <button class="btn ghost" data-chiudi>Annulla</button>`, (el, chiudi) => {
    $("#eSalva", el).onclick = () => {
      const nome = $("#eNome", el).value.trim(); if (!nome) { alert("Scrivi il nome."); return; }
      const dati = { nome, serie: num($("#eSerie", el).value) || 3, repMin: num($("#eMin", el).value) || 8, repMax: num($("#eMax", el).value) || 12, rest: num($("#eRest", el).value) || 90, step: num($("#eStep", el).value) ?? 2.5, gambe: $("#eGambe", el).checked };
      // stesso nome di un esercizio già fatto (es. da Lyfta): riusa il suo id, così l'app ritrova i carichi
      const esistente = tuttiGliEsercizi().find((x) => chiaveNome(x.nome) === chiaveNome(nome));
      if (!S.sedute) S.sedute = JSON.parse(JSON.stringify(P.sedute));
      if (e) Object.assign(S.sedute[seduta].esercizi[i], dati);
      else {
        const nuovo = { id: esistente ? esistente.id : "ex-" + slug(nome), ...dati };
        const inScheda = S.sedute[seduta].esercizi.some((x) => x.id === nuovo.id);
        if (inAllenamento ? eserciziAttivi(S.attivo).some((x) => x.id === nuovo.id) : inScheda) { alert("Questo esercizio c'è già."); return; }
        if (!inAllenamento || $("#eScheda", el).checked) {
          if (!inScheda) S.sedute[seduta].esercizi.push(nuovo); // se c'è già era stato tolto per stare nei minuti: basta rimetterlo
          if (inAllenamento) (S.attivo.aggiunti = S.attivo.aggiunti || []).push(nuovo.id);
        }
        else (S.attivo.altri = S.attivo.altri || []).push(nuovo);
      }
      save(); chiudi(); render();
    };
    if (e) $("#eElimina", el).onclick = () => { if (!confirm(`Togliere "${e.nome}" dalla ${esc(P.sedute[seduta].nome)}? I carichi registrati restano.`)) return; if (!S.sedute) S.sedute = JSON.parse(JSON.stringify(P.sedute)); S.sedute[seduta].esercizi.splice(i, 1); save(); chiudi(); render(); };
  });
}

function graficoPeso() {
  const t = oggi(), primo = Object.keys(S.pesi).sort()[0] || t;
  const giorni = Math.min(365, Math.max(30, Math.round((parseD(t) - parseD(primo)) / 864e5) + 1)), pts = [];
  for (let i = giorni - 1; i >= 0; i--) { const d = addDays(t, -i); const m = mediaPeso(d); pts.push({ i: giorni - 1 - i, p: S.pesi[d] ?? null, m: m ? m.media : null }); }
  const vals = pts.flatMap((x) => [x.p, x.m]).filter((x) => x !== null);
  if (pts.filter((x) => x.p !== null).length < 2) return `<p class="muted">Pesati per qualche giorno e qui compare il grafico.</p>`;
  const lo = Math.floor(Math.min(...vals) - 0.5), hi = Math.ceil(Math.max(...vals) + 0.5);
  const W = 320, H = 160, X = (i) => 28 + (i / (giorni - 1)) * (W - 34), Y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 24);
  const linea = pts.filter((x) => x.m !== null).map((x, k) => `${k ? "L" : "M"}${X(x.i).toFixed(1)},${Y(x.m).toFixed(1)}`).join("");
  const punti = pts.filter((x) => x.p !== null).map((x) => `<circle cx="${X(x.i).toFixed(1)}" cy="${Y(x.p).toFixed(1)}" r="2"/>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Andamento del peso">
    <text x="2" y="${Y(hi) + 4}">${hi}</text><text x="2" y="${Y(lo) + 4}">${lo}</text>
    <line x1="28" x2="${W - 6}" y1="${Y(hi)}" y2="${Y(hi)}" class="grid"/><line x1="28" x2="${W - 6}" y1="${Y(lo)}" y2="${Y(lo)}" class="grid"/>
    <g class="dots">${punti}</g><path d="${linea}" class="avg"/>
    <text x="28" y="${H - 2}">${bella(addDays(t, -(giorni - 1)))}</text><text x="${W - 6}" y="${H - 2}" text-anchor="end">oggi</text></svg>
    <p class="muted">Punti: pesate · linea: media 7 giorni</p>`;
}
function vProgressi() {
  const t = oggi(), ora = mediaPeso(t), prima = mediaPeso(addDays(t, -14));
  const ritmo = ora && prima && ora.n >= 3 && prima.n >= 3 ? r1(((prima.media - ora.media) / 2) * 100) / 100 : null;
  const prossimoAdatt = addDays(S.obiettivi.ultimoAdattamento, P.adattamento.giorni);
  const esercizi = tuttiGliEsercizi();
  const ex = esercizi.find((e) => e.id === esercizioStorico) || esercizi[0];
  const storia = S.allenamenti.filter((a) => a.esercizi[ex.id] && a.esercizi[ex.id].length).slice(-12).reverse();
  const misure = [...S.misure].reverse();
  const sk = streak();
  return `
  <button class="wrapped-btn" id="apriWrapped"><span>Il tuo ${annoWrapped()}</span><b>Wrapped</b></button>
  <button class="card forza-btn" data-go="forza"><span><b>💪 Progressi dei pesi</b><small>Carichi per gruppo muscolare, con il grafico</small></span><span>›</span></button>
  <section class="card">
    <div class="row between"><h2>Streak</h2><span class="streak-big">🔥 ${sk.cur}</span></div>
    <p class="muted">Settimane di fila con almeno ${P.seduteMinime || P.sedutePerSettimana} sedute di palestra (★ = settimana da ${P.sedutePerSettimana}). Record: ${sk.best}. Le settimane giustificate ${REGOLA_GIUST === "congela" ? "la congelano" : REGOLA_GIUST === "riuscita" ? "contano come riuscite" : "non la salvano"}.</p>
    ${calendario()}
  </section>
  <section class="card">
    <h2>Peso</h2>
    ${graficoPeso()}
    ${ritmo !== null ? `<p>Ritmo: <strong>${ritmo > 0 ? "−" : "+"}${Math.abs(ritmo)} kg a settimana</strong> (obiettivo tra 0,3 e 0,7 in meno)</p>` : ""}
    <p class="muted">Obiettivo attuale ${S.obiettivi.kcal} kcal di media. Prossimo controllo: ${bella(prossimoAdatt)}.</p>
    ${S.obiettivi.storia.length ? `<details><summary>Cambi di calorie</summary><ul class="plain">${S.obiettivi.storia.slice().reverse().map((s) => `<li>${bella(s.data)}: ${s.da} → ${s.a} kcal (${s.kgSett} kg/sett)</li>`).join("")}</ul></details>` : ""}
  </section>
  <section class="card">
    <h2>Misure</h2>
    <p class="muted">Ogni 2 settimane, al mattino. Vita all'altezza dell'ombelico, braccio contratto nel punto più largo.</p>
    <div class="row"><label class="grow">Vita (cm)<input id="vita" inputmode="decimal"></label><label class="grow">Braccio (cm)<input id="braccio" inputmode="decimal"></label></div>
    <button class="btn" id="salvaMisure">Salva misure di oggi</button>
    ${misure.length ? `<table><tr><th>Data</th><th>Vita</th><th>Braccio</th><th></th></tr>${misure.map((m) => `<tr><td>${bella(m.data)}</td><td>${m.vita ?? ""}</td><td>${m.braccio ?? ""}</td><td><button class="link" data-del-mis="${m.data}">×</button></td></tr>`).join("")}</table>` : ""}
    ${misure.length && parseD(t) - parseD(misure[0].data) >= 14 * 864e5 ? `<p class="note">Sono passate 2 settimane dalle ultime misure.</p>` : ""}
  </section>
  <section class="card">
    <h2>Carichi</h2>
    <select id="exSel">${esercizi.map((e) => `<option value="${e.id}" ${e.id === ex.id ? "selected" : ""}>${esc(e.nome)}</option>`).join("")}</select>
    ${storia.length ? `<table><tr><th>Data</th><th>Serie</th></tr>${storia.map((a) => `<tr><td>${bella(a.data)}</td><td>${a.esercizi[ex.id].map((s) => `${s.w}×${s.r}`).join(", ")}</td></tr>`).join("")}</table>` : `<p class="muted">Ancora nessuna serie registrata.</p>`}
  </section>
  <section class="card">
    <div class="row between"><h2>Creatina</h2><span class="streak-big">🔥 ${streakCreatina().cur}</span></div>
    <p class="muted">Giorni di fila. Record: ${streakCreatina().best}.</p>
    <p>Presa ${Array.from({ length: 7 }, (_, i) => S.creatina[addDays(t, -i)] ? 1 : 0).reduce((a, b) => a + b, 0)} giorni su 7 questa settimana.</p>
  </section>`;
}
function bindProgressi() {
  bindCalendario();
  $("#apriWrapped").onclick = () => { annoScelto = annoWrapped(); vai("wrapped"); };
  $("#exSel").onchange = (e) => { esercizioStorico = e.target.value; render(); };
  $("#salvaMisure").onclick = () => {
    const vita = num($("#vita").value), braccio = num($("#braccio").value);
    if (!vita && !braccio) return;
    S.misure = S.misure.filter((m) => m.data !== oggi());
    if (S.cancellati) delete S.cancellati["mis:" + oggi()]; // reinserita dopo averla tolta
    S.misure.push({ data: oggi(), vita, braccio }); S.misure.sort((a, b) => a.data.localeCompare(b.data));
    save(); render();
  };
  document.querySelectorAll("[data-del-mis]").forEach((b) => (b.onclick = () => { S.misure = S.misure.filter((m) => m.data !== b.dataset.delMis); segnaCancellato("mis:" + b.dataset.delMis); save(); render(); }));
}

function vImpostazioni() {
  const ult = CFG.ultimoBackup ? new Date(CFG.ultimoBackup).toLocaleString("it-IT") : "mai";
  if (DEMO) return `
  <section class="card">
    <h2>Questa è una demo</h2>
    <p class="muted">I dati sono inventati e restano solo in questo telefono. Puoi provare tutto: segnare pasti, fare un allenamento, guardare il Wrapped.</p>
    <button class="btn ghost" id="resetDemo">Ricomincia la demo da capo</button>
    <a class="btn" href="./">Usa l'app vuota, per davvero</a>
  </section>
  <section class="card"><p class="muted">Versione ${VERSIONE} · demo</p></section>`;
  return `
  <section class="card">
    <h2>Backup su GitHub</h2>
    <p class="muted">Repo privato dove salvare i dati, e un token "fine-grained" con permesso Contents in lettura e scrittura solo su quel repo. Il token resta in questo telefono e non finisce nel backup.</p>
    <label>Repo (utente/nome)<input id="repo" value="${esc(CFG.repo || "MattiaAr/palestra-dati")}" autocapitalize="off"></label>
    <label>File<input id="path" value="${esc(CFG.path || "dati.json")}" autocapitalize="off"></label>
    <label>Token<input id="token" type="password" value="${esc(CFG.token || "")}" placeholder="github_pat_..." autocapitalize="off"></label>
    <button class="btn" id="salvaCfg">Salva e fai il backup ora</button>
    <button class="btn ghost" id="ripristina">Ripristina dal backup</button>
    <p class="muted">Ultimo backup riuscito: ${ult}</p>
  </section>
  <section class="card">
    <h2>Promemoria creatina</h2>
    <p class="muted">Dopo quest'ora, se non l'hai segnata, la creatina in Oggi diventa arancione. Per avere la notifica anche ad app chiusa, aggiungi il promemoria al calendario del telefono.</p>
    <div class="row"><label class="grow">Ora<input type="time" id="oraCrea" value="${S.oraCreatina || "09:00"}"></label><button class="btn small" id="icsCrea">Aggiungi al calendario</button></div>
  </section>
  <section class="card">
    <h2>Giorni fissi senza palestra</h2>
    <p class="muted">Questi giorni non pesano sulla streak. I giorni di judo contano come giorni attivi per la dieta.</p>
    ${[1, 2, 3, 4, 5, 6, 0].map((g) => `<div class="row between off-row"><span>${GIORNI[g][0].toUpperCase() + GIORNI[g].slice(1)}</span><select data-off="${g}">${["", "Judo", "Off"].map((v) => `<option value="${v}" ${(S.giorniOff[g] || "") === v ? "selected" : ""}>${v || "—"}</option>`).join("")}</select></div>`).join("")}
  </section>
  <section class="card">
    <h2>Obiettivi</h2>
    <p class="muted">L'app li corregge da sola ogni 2 settimane. Cambiali a mano solo se serve.</p>
    <div class="row"><label class="grow">Kcal (media)<input id="okcal" inputmode="numeric" value="${S.obiettivi.kcal}"></label><label class="grow">Proteine g<input id="oprot" inputmode="numeric" value="${S.obiettivi.proteine}"></label><label class="grow">Grassi g<input id="ograssi" inputmode="numeric" value="${S.obiettivi.grassi}"></label></div>
    <button class="btn ghost" id="salvaOb">Salva obiettivi</button>
  </section>
  <section class="card">
    <h2>File</h2>
    <button class="btn ghost" id="esporta">Scarica una copia dei dati</button>
    <label class="btn ghost filebtn">Importa da file<input type="file" id="importa" accept="application/json" hidden></label>
    <button class="btn ghost" id="storico">Ricarica storico (Lyfta e peso) dal backup</button>
    <label class="btn ghost filebtn">Importa storico Lyfta (CSV)<input type="file" id="importaLyfta" hidden></label>
    ${S.allenamenti.some((a) => a.fonte === "lyfta") ? `<p class="muted">Allenamenti importati da Lyfta: ${S.allenamenti.filter((a) => a.fonte === "lyfta").length}</p>` : ""}
  </section>
  <section class="card"><p class="muted">Versione ${VERSIONE}</p></section>`;
}
function bindImpostazioni() {
  if (DEMO) { $("#resetDemo").onclick = () => { localStorage.removeItem(KEY); location.reload(); }; return; }
  $("#oraCrea").onchange = (e) => { S.oraCreatina = e.target.value || "09:00"; save(); };
  $("#icsCrea").onclick = () => { S.oraCreatina = $("#oraCrea").value || "09:00"; save(); scaricaPromemoria(); };
  document.querySelectorAll("[data-off]").forEach((sel) => (sel.onchange = () => {
    if (sel.value) S.giorniOff[sel.dataset.off] = sel.value; else delete S.giorniOff[sel.dataset.off];
    save();
  }));
  $("#salvaCfg").onclick = async () => {
    const prima = `${CFG.repo}/${CFG.path || "dati.json"}`.toLowerCase();
    CFG.repo = $("#repo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/+$/, "");
    if (!/^[\w.-]+\/[\w.-]+$/.test(CFG.repo)) { alert("Scrivi il repo come utente/nome, per esempio MattiaAr/palestra-dati"); return; }
    if (!$("#token").value.trim()) { alert("Manca il token."); return; } CFG.path = $("#path").value.trim() || "dati.json"; if (!/^[\w-]+(\/[\w-]+)*\.json$/.test(CFG.path)) { alert("Il file deve essere un nome .json, per esempio dati.json"); return; } CFG.token = $("#token").value.trim();
    if (`${CFG.repo}/${CFG.path}`.toLowerCase() !== prima) dimenticaSync(); // altro backup: si riparte da quello che contiene
    localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); shaRemoto = null;
    try {
      statoSync("…", "wait");
      await backup(); alert("Backup fatto."); render();
    } catch (e) { statoSync("sync ✗", "err"); alert("Backup non riuscito: " + spiegaErrore(e)); }
  };
  $("#ripristina").onclick = async () => {
    try {
      const remoto = await leggiRemoto();
      if (!remoto) { alert("Nel repo non c'è ancora nessun backup."); return; }
      if (!confirm(`Sostituire i dati del telefono con il backup del ${new Date(remoto.aggiornato).toLocaleString("it-IT")}?`)) return;
      S = pulisciStato(remoto); localStorage.setItem(KEY, JSON.stringify(S)); segnaSync(shaRemoto, S); render();
    } catch (e) { alert("Non riesco a leggere il backup: " + spiegaErrore(e)); }
  };
  $("#salvaOb").onclick = () => {
    const k = num($("#okcal").value), p = num($("#oprot").value), f = num($("#ograssi").value);
    if (!k || !p || !f) return;
    if (k !== S.obiettivi.kcal) S.obiettivi.storia.push({ data: oggi(), da: S.obiettivi.kcal, a: k, kgSett: "a mano" });
    Object.assign(S.obiettivi, { kcal: k, proteine: p, grassi: f, ultimoAdattamento: oggi() }); save(); alert("Salvato.");
  };
  $("#esporta").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" }));
    a.download = `palestra-${oggi()}.json`; a.click();
  };
  $("#storico").onclick = async () => {
    try { const n = await caricaStorico(true), k = await caricaPesi(true); await caricaAggiunte(true); alert(n || k ? `Aggiunti ${n} allenamenti e ${k} pesate dallo storico.` : "Lo storico è già tutto nell'app."); render(); }
    catch (e) { alert("Non riesco a leggere lo storico: " + spiegaErrore(e)); }
  };
  $("#importaLyfta").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const n = importaLyfta(await f.text()); alert(`Importati ${n.nuovi} allenamenti (${n.aggiornati} già presenti aggiornati).`); render(); }
    catch (err) { alert("Non riesco a leggere il file: " + err.message); }
  };
  $("#importa").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (!d.versione) throw new Error("file non valido"); if (confirm("Sostituire i dati del telefono con questo file?")) { S = pulisciStato(d); save(); render(); } }
    catch (err) { alert("File non valido: " + err.message); }
  };
}

// ---------- import Lyfta ----------
function leggiCSV(testo) {
  const righe = []; let riga = [], campo = "", virg = false;
  testo = testo.replace(/^\uFEFF/, "");
  for (let i = 0; i < testo.length; i++) {
    const c = testo[i];
    if (virg) { if (c === '"') { if (testo[i + 1] === '"') { campo += '"'; i++; } else virg = false; } else campo += c; }
    else if (c === '"') virg = true;
    else if (c === ",") { riga.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && testo[i + 1] === "\n") i++; riga.push(campo); campo = ""; if (riga.some((x) => x !== "")) righe.push(riga); riga = []; }
    else campo += c;
  }
  riga.push(campo); if (riga.some((x) => x !== "")) righe.push(riga);
  const [testa, ...resto] = righe;
  return resto.map((r) => Object.fromEntries(testa.map((h, i) => [h.trim(), (r[i] || "").trim()])));
}
const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const chiaveNome = (n) => n.split(" (")[0].trim().toLowerCase();
function tuttiGliEsercizi() {
  const lista = Object.values(P.sedute).flatMap((s) => s.esercizi.map((e) => ({ id: e.id, nome: e.nome })));
  const visti = new Set(lista.map((e) => e.id));
  for (const a of S.allenamenti) for (const id of Object.keys(a.esercizi)) if (!visti.has(id)) { visti.add(id); lista.push({ id, nome: (a.nomi && a.nomi[id]) || id }); }
  return lista;
}
function importaLyfta(testo) {
  const righe = leggiCSV(testo);
  if (!righe.length || !("Exercise" in righe[0]) || !("Date" in righe[0])) throw new Error("non sembra un export di Lyfta");
  const mappa = {};
  Object.values(P.sedute).forEach((s) => s.esercizi.forEach((e) => (mappa[chiaveNome(e.nome)] = e.id)));
  const perData = {};
  for (const r of righe) {
    const [giorno, ora] = r.Date.split(" ");
    const id = "lyfta-" + r.Date.replace(/\D/g, "");
    const a = (perData[id] = perData[id] || { id, data: giorno, ora: (ora || "").slice(0, 5), seduta: "L", titolo: r.Title || "Allenamento", fonte: "lyfta", esercizi: {}, nomi: {}, durata: 0 });
    const [h, m, sec] = (r.Duration || "0:0:0").split(":").map(Number); a.durata = (h || 0) * 3600 + (m || 0) * 60 + (sec || 0);
    const nome = r.Exercise.trim();
    const exId = mappa[nome.toLowerCase()] || "ly-" + slug(nome);
    a.nomi[exId] = nome;
    if (r.Reps === "" && r.Weight === "") continue; // cardio
    (a.esercizi[exId] = a.esercizi[exId] || []).push({ w: num(r.Weight) || 0, r: num(r.Reps) || 0, ...(r["Set Type"] === "WARMUP_SET" ? { warm: true } : {}) });
  }
  let nuovi = 0, aggiornati = 0;
  for (const a of Object.values(perData)) {
    const i = S.allenamenti.findIndex((x) => x.id === a.id);
    if (i >= 0) { S.allenamenti[i] = a; aggiornati++; } else { S.allenamenti.push(a); nuovi++; }
  }
  ordinaAllenamenti(); save();
  return { nuovi, aggiornati };
}

// ---------- wrapped ----------
function annoWrapped() { const d = new Date(); return d.getMonth() === 0 && d.getDate() < 15 ? d.getFullYear() - 1 : d.getFullYear(); }
function statWrapped(anno) {
  const all = S.allenamenti.filter((a) => a.data.startsWith(String(anno)));
  const nomi = Object.fromEntries(tuttiGliEsercizi().map((e) => [e.id, e.nome.split(" (")[0]]));
  let volume = 0, serie = 0, ripetizioni = 0, sec = 0, sera = 0;
  const perEs = {}, perMese = Array(12).fill(0);
  for (const a of all) {
    sec += a.durata || 0; perMese[parseD(a.data).getMonth()]++;
    if (a.ora && a.ora >= "17:00") sera++;
    for (const [id, ss] of Object.entries(a.esercizi)) {
      const vere = ss.filter((x) => !x.warm);
      const e = (perEs[id] = perEs[id] || { id, nome: nomi[id] || id, serie: 0, primo: null, max: 0, volte: 0 });
      if (vere.length) e.volte++;
      for (const x of vere) {
        volume += x.w * x.r; serie++; ripetizioni += x.r; e.serie++;
        if (e.primo === null && x.w > 0) e.primo = x.w;
        e.max = Math.max(e.max, x.w);
      }
    }
  }
  const lista = Object.values(perEs).filter((e) => e.serie);
  const top = [...lista].sort((x, y) => y.serie - x.serie).slice(0, 5);
  const crescita = lista.filter((e) => e.volte >= 3 && e.primo > 0 && e.max > e.primo).map((e) => ({ ...e, pct: Math.round((e.max / e.primo - 1) * 100) })).sort((x, y) => y.pct - x.pct);
  const mesi = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
  const meseTop = perMese.indexOf(Math.max(...perMese));
  // streak migliore nell'anno
  let cur = 0, best = 0;
  for (let w = inizioSettimana(`${anno}-01-01`); w <= inizioSettimana(`${anno}-12-31`) && w <= oggi(); w = addDays(w, 7)) {
    const st = settimana(w).stato;
    if (st === "ok") cur++; else if (st === "mancata") cur = 0; best = Math.max(best, cur);
  }
  const pesiAnno = Object.entries(S.pesi).filter(([d]) => d.startsWith(String(anno))).sort();
  const pesoFine = pesiAnno.length ? (mediaPeso(pesiAnno[pesiAnno.length - 1][0]) || {}).media : null;
  const pesoInizio = P.profilo && P.profilo.annoPesoIniziale === anno ? P.profilo.pesoIniziale : pesiAnno.length ? pesiAnno[0][1] : null;
  const giorniSett = Array(7).fill(0); all.forEach((a) => giorniSett[parseD(a.data).getDay()]++);
  const settimaneSet = new Set(all.map((a) => inizioSettimana(a.data)));
  let settimaneOk = 0; settimaneSet.forEach((wk) => { if (settimana(wk).sedute >= P.sedutePerSettimana) settimaneOk++; });
  const tutti = [...lista].sort((x, y) => y.serie - x.serie);
  const conDurata = all.filter((a) => a.durata);
  return { tutti, settimaneOk, settimaneAttive: settimaneSet.size, giornoTop: GIORNI[giorniSett.indexOf(Math.max(...giorniSett))],
    durataMedia: conDurata.length ? Math.round(conDurata.reduce((x, a) => x + a.durata, 0) / conDurata.length / 60) : 0,
    anno, n: all.length, ore: Math.round(sec / 360) / 10, volume: Math.round(volume), serie, ripetizioni, top, crescita, perMese, mesi, meseTop, sera, best,
    pesoInizio, pesoFine, creatina: Object.keys(S.creatina).filter((d) => d.startsWith(String(anno))).length,
    judo: Object.keys(S.judo || {}).filter((d) => d.startsWith(String(anno)) && S.judo[d] === "fatto").length,
    giorniDieta: Object.keys(S.pasti).filter((d) => d.startsWith(String(anno)) && S.pasti[d].length).length };
}
function apriWrapped(anno) {
  const w = statWrapped(anno);
  const it = (n) => String(n).replace(".", ",");
  const tonn = Math.round(w.volume / 100) / 10, auto = Math.round(w.volume / 1300);
  // rv: elemento che entra con ritardo; cnt: numero che conta da 0
  // rv: elemento che entra con ritardo, da dietro una maschera (stile motion graphics)
  const rv = (html, d, cls = "") => `<div class="rv ${cls}" style="--d:${d}s"><div class="rv-in">${html}</div></div>`;
  const cnt = (n, dec = 0) => `<span class="cnt" data-n="${n}" data-dec="${dec}">0</span>`;
  const blobs = `<div class="blobs"><i></i><i></i><i></i></div><div class="deco"><i class="ring r1"></i><i class="ring r2"></i><i class="stripes"></i><i class="dots"></i></div><div class="grain"></div>`;
  const linea = (d) => `<div class="acc-line" style="--d:${d}s"></div>`;
  const slide = (cls, html) => `<div class="sl ${cls}">${blobs}<div class="sl-in">${html}</div></div>`;
  const slides = [];
  slides.push(slide("s1", `${rv(`<small>Wrapped ${anno}</small>`, 0.1)}
    <h1 class="title">${["Il", "tuo", String(anno), "in", "palestra"].map((p, i) => `<span class="word" style="--d:${0.3 + i * 0.18}s">${p}</span>`).join(" ")}</h1>
    ${rv(`<p>Tocca a destra per andare avanti.<br>Tieni premuto per fermare.</p>`, 1.5)}`));
  if (!w.n) slides.push(slide("s2", rv(`<h2>Nessun allenamento registrato nel ${anno}.</h2>`, 0.2)));
  else {
    slides.push(slide("s2", `${rv(`<p>Quest'anno ti sei allenato</p>`, 0.1)}${linea(0.3)}${rv(`<div class="big">${cnt(w.n)}</div>`, 0.4, "pop")}${rv(`<p>volte</p>`, 0.9)}
      ${rv(`<p class="sub2">per un totale di <b>${cnt(w.ore, 1)} ore</b> in palestra.<br>Una seduta media dura <b>${w.durataMedia} minuti</b>.</p>`, 1.6)}`));
    slides.push(slide("s3", `${rv(`<p>Hai spostato</p>`, 0.1)}${linea(0.3)}${rv(`<div class="big">${cnt(tonn, 1)}<span class="u">t</span></div>`, 0.4, "pop")}
      ${rv(`<p>Come sollevare <b>${auto} automobili</b>.</p>`, 1.4)}
      <div class="cars">${Array.from({ length: Math.min(auto, 60) }, (_, i) => `<i style="--d:${1.8 + i * 0.03}s">🚗</i>`).join("")}</div>
      ${rv(`<p class="sub2">${w.serie} serie · ${w.ripetizioni} ripetizioni</p>`, 3)}`));
    if (w.top.length) slides.push(slide("s4", `${rv(`<p>I tuoi esercizi preferiti</p>`, 0.1)}
      <ol>${w.top.map((e, i) => `<li class="rv slide-in" style="--d:${0.5 + (w.top.length - 1 - i) * 0.45}s"><span>${i + 1}</span><div>${esc(e.nome)}<em>${e.serie} serie</em></div></li>`).join("")}</ol>`));
    if (w.crescita.length) { const c = w.crescita[0]; slides.push(slide("s5", `${rv(`<p>Dove sei cresciuto di più</p>`, 0.1)}${rv(`<h2>${esc(c.nome)}</h2>`, 0.5)}
      ${rv(`<div class="big">+${cnt(c.pct)}<span class="u">%</span></div>`, 0.9, "pop")}${rv(`<p>da <b>${it(c.primo)}</b> a <b>${it(c.max)} kg</b></p>`, 1.8)}
      ${w.crescita.slice(1, 4).map((e, i) => rv(`<div class="mini">${esc(e.nome)} <b>+${e.pct}%</b></div>`, 2.4 + i * 0.25)).join("")}`)); }
    const maxM = Math.max(...w.perMese, 1);
    slides.push(slide("s6", `${rv(`<p>Il tuo mese migliore</p>`, 0.1)}${linea(0.3)}${rv(`<h2 class="cap">${MESI[w.meseTop]}</h2>`, 0.4, "pop")}
      <div class="months">${w.perMese.map((v, i) => `<div class="m ${i === w.meseTop ? "on" : ""}"><i style="--h:${(v / maxM) * 100}%;--d:${0.8 + i * 0.08}s"></i><span>${w.mesi[i][0]}</span></div>`).join("")}</div>
      ${rv(`<p><b>${w.perMese[w.meseTop]}</b> allenamenti in un mese.</p>`, 2)}`));
    if (w.sera) slides.push(slide("s7", `<div class="stars">${Array.from({ length: 40 }, () => `<i style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;--d:${Math.random() * 3}s"></i>`).join("")}</div>
      ${rv(`<p>Sei un animale notturno</p>`, 0.1)}${rv(`<div class="big">${cnt(Math.round((w.sera / w.n) * 100))}<span class="u">%</span></div>`, 0.5, "pop")}
      ${rv(`<p>dei tuoi allenamenti è dopo le 17.<br>Il tuo giorno preferito è il <b>${w.giornoTop}</b>.</p>`, 1.4)}`));
    if (w.best) slides.push(slide("s8", `${rv(`<p>La tua streak più lunga</p>`, 0.1)}${linea(0.3)}${rv(`<div class="flame">🔥</div>`, 0.4, "pop")}
      ${rv(`<div class="big">${cnt(w.best)}</div>`, 0.8)}${rv(`<p>settimane di fila con almeno ${P.seduteMinime || P.sedutePerSettimana} sedute.<br>Il prossimo anno si batte.</p>`, 1.5)}`));
  }
  if (w.pesoInizio && w.pesoFine) { const d = r1(w.pesoFine - w.pesoInizio); slides.push(slide("s9", `${rv(`<p>Sulla bilancia</p>`, 0.1)}${linea(0.3)}
    ${rv(`<div class="big">${d > 0 ? "+" : "−"}${cnt(Math.abs(d), 1)}<span class="u">kg</span></div>`, 0.5, "pop")}
    ${rv(`<div class="scale"><b>${it(w.pesoInizio)}</b><i></i><b>${it(r1(w.pesoFine))}</b></div>`, 1.3)}`)); }
  const card = (html, i, cls = "") => `<div class="rv pop ${cls}" style="--d:${0.5 + i * 0.15}s">${html}</div>`;
  slides.push(slide("s10", `${rv(`<small>Wrapped ${anno}</small>`, 0.1)}${rv(`<h2>Il riepilogo</h2>`, 0.25)}<div class="grid">
    ${card(`<b>${w.n}</b><span>allenamenti</span>`, 0)}${card(`<b>${it(w.ore)}</b><span>ore</span>`, 1)}
    ${card(`<b>${it(tonn)} t</b><span>sollevate</span>`, 2)}${card(`<b>🔥 ${w.best}</b><span>streak record</span>`, 3)}
    ${w.top[0] ? card(`<b>${esc(w.top[0].nome)}</b><span>esercizio preferito</span>`, 4, "wide") : ""}
    ${w.crescita[0] ? card(`<b>+${w.crescita[0].pct}%</b><span>${esc(w.crescita[0].nome)}</span>`, 5) : ""}
    ${w.pesoInizio && w.pesoFine ? card(`<b>${it(r1(w.pesoFine - w.pesoInizio))} kg</b><span>peso</span>`, 6) : ""}
  </div>${rv(`<p class="fine">Tocca per chiudere</p>`, 1.8)}<div class="confetti">${Array.from({ length: 36 }, (_, i) => `<i style="left:${Math.random() * 100}%;--d:${0.6 + Math.random() * 1.2}s;--r:${Math.random() * 720 - 360}deg;--c:${["#4fd1a5", "#6aa8ff", "#f2b84b", "#ff6b9a", "#c6ff3d"][i % 5]}"></i>`).join("")}</div>`));

  const DUR = 7000;
  const el = document.createElement("div");
  el.id = "wrapped";
  el.innerHTML = `<div class="bars">${slides.map(() => "<i><b></b></i>").join("")}</div><button class="close" aria-label="Chiudi">✕</button>${slides.join("")}`;
  document.body.appendChild(el);
  let i = 0, timer = null, partito = 0, resto = DUR, premuto = 0, fermo = false;
  const conta = (sl) => sl.querySelectorAll(".cnt").forEach((c) => {
    const fine = +c.dataset.n, dec = +c.dataset.dec, ritardo = (parseFloat(c.closest(".rv")?.style.getPropertyValue("--d")) || 0) * 1000, durata = 1400;
    c.textContent = "0";
    setTimeout(() => {
      const t0 = performance.now();
      const passo = (t) => {
        const k = Math.min(1, (t - t0) / durata), e = 1 - Math.pow(2, -10 * k);
        c.textContent = (k >= 1 ? fine : fine * e).toFixed(dec).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, dec ? "" : ".");
        if (k < 1 && el.isConnected) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    }, ritardo);
  });
  const avvia = (ms) => { clearTimeout(timer); partito = Date.now(); resto = ms; timer = setTimeout(() => vai(i + 1), ms); };
  const vai = (n) => {
    if (n >= slides.length) return chiudi();
    const prima = i; i = Math.max(0, n);
    const origini = [["85%", "12%"], ["10%", "90%"], ["50%", "50%"], ["90%", "85%"], ["15%", "15%"]];
    el.querySelectorAll(".sl").forEach((s, k) => {
      s.classList.toggle("on", k === i); s.classList.toggle("prev", k === prima && k !== i);
      if (k === i) { s.style.setProperty("--ox", origini[k % 5][0]); s.style.setProperty("--oy", origini[k % 5][1]); }
    });
    el.querySelectorAll(".bars i").forEach((b, k) => (b.className = k < i ? "done" : k === i ? "now" : ""));
    el.classList.remove("paused");
    conta(el.querySelectorAll(".sl")[i]);
    if (navigator.vibrate) navigator.vibrate(8);
    avvia(DUR);
  };
  const chiudi = () => { clearTimeout(timer); el.classList.add("out"); setTimeout(() => el.remove(), 300); };
  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".close")) return;
    premuto = Date.now();
    setTimeout(() => { if (premuto && Date.now() - premuto >= 250) { fermo = true; clearTimeout(timer); resto -= Date.now() - partito; el.classList.add("paused"); } }, 260);
  });
  el.addEventListener("pointerup", (e) => {
    if (e.target.closest(".close")) return chiudi();
    const tenuto = fermo; premuto = 0; fermo = false;
    if (tenuto) { el.classList.remove("paused"); avvia(Math.max(300, resto)); return; }
    vai(e.clientX < window.innerWidth / 3 ? i - 1 : i + 1);
  });
  vai(0);
}

let annoScelto = null;
function anniConDati() {
  const anni = new Set(S.allenamenti.map((a) => +a.data.slice(0, 4)));
  anni.add(annoWrapped());
  return [...anni].sort((a, b) => b - a);
}
function vWrapped() {
  const anno = annoScelto || annoWrapped(), w = statWrapped(anno);
  const it = (n) => String(n).replace(".", ",");
  const maxM = Math.max(...w.perMese, 1);
  const inCorso = anno === new Date().getFullYear() && new Date().getMonth() < 11;
  return `
  <div class="chips anni">${anniConDati().map((a) => `<button class="chip ${a === anno ? "on" : ""}" data-anno="${a}">${a}</button>`).join("")}</div>
  <section class="card w-hero"><small>Wrapped</small><h2>Il tuo ${anno}</h2>${inCorso ? `<p>Anno in corso: i numeri crescono fino a dicembre.</p>` : ""}<button class="btn" id="storia" ${w.n ? "" : "disabled"}>▶ Guarda la storia</button></section>
  ${!w.n ? `<section class="card"><p class="muted">Nessun allenamento registrato nel ${anno}.</p></section>` : `
  <section class="card"><h3 class="sez">In numeri</h3><div class="stat-grid">
    <div><b>${w.n}</b><span>allenamenti</span></div><div><b>${it(w.ore)}</b><span>ore in palestra</span></div>
    <div><b>${it(Math.round(w.volume / 100) / 10)} t</b><span>sollevate</span></div><div><b>${w.serie}</b><span>serie</span></div>
    <div><b>${w.ripetizioni}</b><span>ripetizioni</span></div><div><b>${w.durataMedia} min</b><span>durata media</span></div>
  </div></section>
  <section class="card"><h3 class="sez">Allenamenti per mese</h3>
    <div class="months small">${w.perMese.map((v, i) => `<div class="m ${i === w.meseTop ? "on" : ""}"><em>${v || ""}</em><i style="height:${(v / maxM) * 100}%"></i><span>${w.mesi[i][0]}</span></div>`).join("")}</div>
    <p class="muted">Mese migliore: ${MESI[w.meseTop]} con ${w.perMese[w.meseTop]} allenamenti.</p></section>
  <section class="card"><h3 class="sez">Costanza</h3><ul class="plain kv">
    <li><span>Streak più lunga</span><b>🔥 ${w.best} settimane</b></li>
    <li><span>Settimane da ${P.sedutePerSettimana} sedute</span><b>${w.settimaneOk}</b></li>
    <li><span>Settimane con almeno un allenamento</span><b>${w.settimaneAttive}</b></li>
    <li><span>Giorno preferito</span><b>${w.giornoTop}</b></li>
    <li><span>Allenamenti dopo le 17</span><b>${Math.round((w.sera / w.n) * 100)}%</b></li>
  </ul></section>
  <section class="card"><h3 class="sez">Esercizi</h3><table><tr><th>Esercizio</th><th>Serie</th><th>Max</th></tr>
    ${w.tutti.slice(0, 12).map((e) => `<tr><td>${esc(e.nome)}</td><td>${e.serie}</td><td>${e.max ? it(e.max) + " kg" : "—"}</td></tr>`).join("")}</table>
    ${w.tutti.length > 12 ? `<p class="muted">e altri ${w.tutti.length - 12} esercizi.</p>` : ""}</section>
  ${w.crescita.length ? `<section class="card"><h3 class="sez">Progressi sui carichi</h3><ul class="plain kv">
    ${w.crescita.slice(0, 10).map((e) => `<li><span>${esc(e.nome)}<small>${it(e.primo)} → ${it(e.max)} kg</small></span><b class="pos">+${e.pct}%</b></li>`).join("")}</ul></section>` : ""}
  `}
  <section class="card"><h3 class="sez">Corpo e dieta</h3><ul class="plain kv">
    ${w.pesoInizio && w.pesoFine ? `<li><span>Peso</span><b>${it(w.pesoInizio)} → ${it(r1(w.pesoFine))} kg</b></li>` : `<li><span>Peso</span><b class="muted">pesati per vederlo qui</b></li>`}
    <li><span>Allenamenti di judo segnati</span><b>${w.judo}</b></li>
    <li><span>Giorni di creatina</span><b>${w.creatina}</b></li>
    <li><span>Giorni con la dieta segnata</span><b>${w.giorniDieta}</b></li>
  </ul></section>`;
}
function bindWrapped() {
  document.querySelectorAll("[data-anno]").forEach((b) => (b.onclick = () => { annoScelto = +b.dataset.anno; render(); }));
  const st = $("#storia"); if (st) st.onclick = () => apriWrapped(annoScelto || annoWrapped());
}

// ---------- recap di fine allenamento ----------
// Muscoli lavorati per esercizio: p = primari (rosso), s = secondari (blu).
const MUSCOLI_ES = {
  "lever-shoulder": ["spalle-ant spalle-lat", "tricipiti trapezio"], "ly-seated-shoulder-press": ["spalle-ant spalle-lat", "tricipiti trapezio"], "ly-press": ["spalle-ant spalle-lat", "tricipiti trapezio"],
  "ly-delta-machine": ["spalle-post", "trapezio"], lateral: ["spalle-lat", "spalle-ant trapezio"],
  "ly-arm-curl": ["bicipiti", "avambracci"], "ly-biceps-curl": ["bicipiti", "avambracci"], "ly-alternate-biceps-curl": ["bicipiti", "avambracci"],
  "ly-concentration-curl": ["bicipiti", "avambracci"], "ly-dumbbell-incline-curl": ["bicipiti", "avambracci"], "ly-lever-preacher-curl": ["bicipiti", "avambracci"],
  "ly-dumbbell-standing-one-arm-curl-over-incline-bench": ["bicipiti", "avambracci"],
  "hammer-curl": ["bicipiti avambracci", ""], "reverse-curl": ["avambracci", "bicipiti"],
  "ly-arm-extension": ["tricipiti", ""], "ly-seated-bench-extension": ["tricipiti", ""], pushdown: ["tricipiti", ""], "ly-cable-pushdown": ["tricipiti", ""],
  "ly-dumbbell-one-arm-french-press-on-exercise-ball": ["tricipiti", ""],
  "wrist-curl": ["avambracci", ""], "rev-wrist": ["avambracci", ""], "ly-rotazione-avambracci": ["avambracci", ""], "ly-internal-crunch-avambracci": ["avambracci", ""],
  "lever-chest": ["petto", "spalle-ant tricipiti"], "ly-machine-inner-chest-press": ["petto", "spalle-ant tricipiti"], "ly-push-up": ["petto", "spalle-ant tricipiti addominali"],
  pectoral: ["petto", "spalle-ant"], "ly-cable-standing-up-straight-crossovers": ["petto", "spalle-ant"],
  "low-row": ["dorsali", "bicipiti spalle-post trapezio"], "ly-straight-back-seated-row": ["dorsali", "bicipiti spalle-post trapezio"], "ly-low-pull": ["dorsali", "bicipiti spalle-post"],
  pulley: ["dorsali", "bicipiti spalle-post"], "ly-upper-back": ["trapezio spalle-post", "dorsali bicipiti"], "ly-high-pull": ["trapezio spalle-post", "dorsali bicipiti"],
  "sled-45": ["quadricipiti glutei", "femorali adduttori"], "leg-press": ["quadricipiti glutei", "femorali adduttori"], "ly-lever-horizontal-leg-press": ["quadricipiti glutei", "femorali adduttori"],
  "ly-dumbbell-bulgarian-split-squat": ["quadricipiti glutei", "femorali adduttori"],
  "leg-curl": ["femorali", "polpacci"], "leg-ext": ["quadricipiti", ""], "ly-lever-seated-calf-press": ["polpacci", ""],
  "ly-abductors": ["glutei", ""], "ly-abductor-culo": ["glutei", ""],
  "ly-crunch-floor": ["addominali", "obliqui"], "ly-lever-seated-crunch": ["addominali", "obliqui"], "ly-lever-seated-full-crunch": ["addominali", "obliqui"],
  "ly-rotatory-torso": ["obliqui", "addominali"]
};
// Esercizi nuovi o importati: si indovina dal nome.
const MUSCOLI_NOME = [
  [/calf|polpacc/i, "polpacci", ""], [/leg curl|femoral/i, "femorali", "polpacci"], [/leg ext|quadric/i, "quadricipiti", ""],
  [/squat|leg press|pressa|affond|lunge/i, "quadricipiti glutei", "femorali adduttori"], [/abduct|glute|hip thrust/i, "glutei", ""], [/adduct/i, "adduttori", ""],
  [/wrist|avambracc|polso/i, "avambracci", ""], [/hammer/i, "bicipiti avambracci", ""], [/curl|bicip/i, "bicipiti", "avambracci"],
  [/pushdown|extension|french|tricip|dip/i, "tricipiti", ""], [/lateral|alzat/i, "spalle-lat", "spalle-ant trapezio"],
  [/rear|delta|posterior/i, "spalle-post", "trapezio"], [/shoulder|military|spalle/i, "spalle-ant spalle-lat", "tricipiti trapezio"],
  [/chest|bench|pector|petto|fly|crossover|push.?up/i, "petto", "spalle-ant tricipiti"], [/shrug|upper back|trapez|high pull/i, "trapezio spalle-post", "dorsali"],
  [/row|pull|lat|rematore|dorsal|trazion/i, "dorsali", "bicipiti spalle-post"], [/crunch|abdom|plank/i, "addominali", "obliqui"], [/torso|obliq|twist/i, "obliqui", "addominali"],
  [/back ext|hyperext|lombar|deadlift|stacco/i, "lombari femorali", "glutei"]
];
function muscoliDi(id, nome) {
  const m = MUSCOLI_ES[id] || (MUSCOLI_NOME.find(([re]) => re.test(nome || "")) || []).slice(1);
  return { p: (m[0] || "").split(" ").filter(Boolean), s: (m[1] || "").split(" ").filter(Boolean) };
}
const NOMI_MUSCOLI = {
  petto: "Petto", "spalle-ant": "Spalle (anteriori)", "spalle-lat": "Spalle (laterali)", "spalle-post": "Spalle (posteriori)", bicipiti: "Bicipiti", tricipiti: "Tricipiti",
  avambracci: "Avambracci", addominali: "Addominali", obliqui: "Obliqui", dorsali: "Dorsali", trapezio: "Trapezio", lombari: "Lombari",
  glutei: "Glutei", quadricipiti: "Quadricipiti", femorali: "Femorali", adduttori: "Adduttori", polpacci: "Polpacci"
};
// Sagoma davanti e dietro: ogni forma porta il muscolo in data-m.
function sagoma(dietro, col) {
  const f = (m, el) => el.replace(/^<(\w+)/, `<$1 class="mu ${col(m)}"`);
  const coppia = (m, x, y, rx, ry) => f(m, `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`) + f(m, `<ellipse cx="${100 - x}" cy="${y}" rx="${rx}" ry="${ry}"/>`);
  const base = `<g class="corpo"><circle cx="50" cy="15" r="10"/><rect x="45" y="23" width="10" height="9" rx="3"/>
    <path d="M30 34 Q50 28 70 34 L73 60 Q68 82 66 96 L34 96 Q32 82 27 60 Z"/>
    <path d="M29 36 Q20 40 19 62 L15 102 L21 103 L28 66 Z"/><path d="M71 36 Q80 40 81 62 L85 102 L79 103 L72 66 Z"/>
    <path d="M34 94 L66 94 L65 112 L58 178 L52 178 L50 116 L48 178 L42 178 L35 112 Z"/></g>`;
  const fr = !dietro
    ? coppia("spalle-ant", 32, 40, 5.5, 6) + coppia("spalle-lat", 27, 43, 3, 6) + coppia("petto", 42, 47, 8, 6.5) + coppia("bicipiti", 24.5, 59, 3.6, 9)
      + coppia("avambracci", 19.5, 82, 3.2, 12) + f("addominali", `<rect x="44" y="56" width="12" height="34" rx="4"/>`) + coppia("obliqui", 38, 74, 3.5, 11)
      + coppia("quadricipiti", 42, 125, 6.5, 20) + coppia("adduttori", 48, 112, 2, 9) + coppia("polpacci", 43.5, 160, 3.2, 12)
    : f("trapezio", `<path d="M42 28 L58 28 L66 36 L56 50 L44 50 L34 36 Z"/>`) + coppia("spalle-post", 31, 41, 5.5, 6) + coppia("spalle-lat", 27, 43, 3, 6)
      + coppia("dorsali", 40, 62, 7.5, 14) + coppia("tricipiti", 24.5, 58, 3.6, 9) + coppia("avambracci", 19.5, 82, 3.2, 12)
      + f("lombari", `<rect x="45" y="74" width="10" height="18" rx="4"/>`) + coppia("glutei", 43, 103, 7.5, 8.5)
      + coppia("femorali", 42.5, 130, 6, 17) + coppia("polpacci", 43.5, 160, 4.5, 12);
  return `<svg viewBox="0 0 100 184" class="sagoma" role="img" aria-label="${dietro ? "dietro" : "davanti"}">${base}${fr}</svg>`;
}
function vRecap() {
  const a = S.allenamenti.find((x) => x.id === recapId) || S.allenamenti[S.allenamenti.length - 1];
  if (!a) return `<section class="card"><p class="muted">Nessun allenamento da mostrare.</p></section>`;
  const nomi = Object.fromEntries(tuttiGliEsercizi().map((e) => [e.id, e.nome]));
  Object.assign(nomi, a.nomi || {});
  const fatti = Object.entries(a.esercizi).map(([id, s]) => [id, (s || []).filter((x) => !x.warm)]).filter(([, s]) => s.length);
  const prim = new Set(), sec = new Set();
  for (const [id] of fatti) { const m = muscoliDi(id, nomi[id] || id); m.p.forEach((x) => prim.add(x)); m.s.forEach((x) => sec.add(x)); }
  prim.forEach((x) => sec.delete(x));
  const col = (m) => (prim.has(m) ? "pri" : sec.has(m) ? "sec" : "");
  const serie = fatti.reduce((t, [, s]) => t + s.length, 0);
  const volume = fatti.reduce((t, [, s]) => t + s.reduce((u, x) => u + (x.w || 0) * (x.r || 0), 0), 0);
  const durata = a.durata ? Math.round(a.durata / 60) + " min" : "";
  const lista = (set) => [...set].map((m) => NOMI_MUSCOLI[m] || m).join(", ");
  return `
  <section class="card recap">
    <p class="eyebrow">${bella(a.data)}${a.ora ? " · " + a.ora : ""}</p>
    <h2>${esc(nomeSeduta(a))}</h2>
    <div class="recap-num"><div><strong>${fatti.length}</strong><span>esercizi</span></div><div><strong>${serie}</strong><span>serie</span></div>
      <div><strong>${Math.round(volume).toLocaleString("it-IT")}</strong><span>kg sollevati</span></div>${durata ? `<div><strong>${durata}</strong><span>durata</span></div>` : ""}</div>
    <div class="sagome">${sagoma(false, col)}${sagoma(true, col)}</div>
    <p class="legenda"><span class="pal pri"></span>Primari${prim.size ? ": " + esc(lista(prim)) : ""}</p>
    ${sec.size ? `<p class="legenda"><span class="pal sec"></span>Secondari: ${esc(lista(sec))}</p>` : ""}
  </section>
  <section class="card">
    <h2>Esercizi</h2>
    <ul class="plain recap-es">${fatti.map(([id, s]) => `<li><strong>${esc((nomi[id] || id).split(" (")[0])}</strong>
      <span class="chips">${s.map((x) => `<span class="chip">${x.w ? r1(x.w) + " kg × " : ""}${x.r}</span>`).join("")}</span></li>`).join("") || `<li class="muted">Nessuna serie registrata.</li>`}</ul>
  </section>
  <button class="btn primary" data-go="oggi">Chiudi</button>`;
}
function bindRecap() {}

// ---------- progressi dei pesi per gruppo muscolare ----------
const GRUPPI = [
  ["Petto", ["petto"]], ["Schiena", ["dorsali", "trapezio", "lombari"]], ["Spalle", ["spalle-ant", "spalle-lat", "spalle-post"]],
  ["Braccia", ["bicipiti", "tricipiti"]], ["Avambracci", ["avambracci"]], ["Gambe", ["quadricipiti", "femorali", "glutei", "adduttori", "polpacci"]], ["Addome", ["addominali", "obliqui"]]
];
let gruppoForza = null;
function gruppoDi(id, nome) { const m = muscoliDi(id, nome).p[0]; const g = GRUPPI.find(([, ms]) => ms.includes(m)); return g ? g[0] : "Altro"; }
// Peso massimo di ogni seduta (senza riscaldamento), in ordine di data.
function storiaPesi(id) {
  return S.allenamenti.map((a) => ({ d: a.data, s: (a.esercizi[id] || []).filter((x) => !x.warm && x.w) })).filter((x) => x.s.length)
    .map((x) => { const v = Math.max(...x.s.map((s) => s.w)); return { d: x.d, v, r: Math.max(...x.s.filter((s) => s.w === v).map((s) => s.r || 0)) }; });
}
function graficoCarico(pts) {
  const W = 320, H = 130, t0 = parseD(pts[0].d), t1 = parseD(pts[pts.length - 1].d), span = Math.max(1, t1 - t0);
  const vals = pts.map((p) => p.v), lo0 = Math.min(...vals), hi0 = Math.max(...vals), pad = Math.max(2, (hi0 - lo0) * 0.15);
  const lo = Math.max(0, Math.floor(lo0 - pad)), hi = Math.ceil(hi0 + pad);
  const X = (d) => 30 + ((parseD(d) - t0) / span) * (W - 40), Y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 26);
  const linea = pts.map((p, k) => `${k ? "L" : "M"}${X(p.d).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Andamento del carico">
    <text x="2" y="${Y(hi) + 4}">${hi}</text><text x="2" y="${Y(lo) + 4}">${lo}</text>
    <line x1="30" x2="${W - 6}" y1="${Y(hi)}" y2="${Y(hi)}" class="grid"/><line x1="30" x2="${W - 6}" y1="${Y(lo)}" y2="${Y(lo)}" class="grid"/>
    <path d="${linea}" class="avg"/><g class="pt">${pts.map((p) => `<circle cx="${X(p.d).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3"/>`).join("")}</g>
    <text x="30" y="${H - 2}">${bella(pts[0].d)}</text><text x="${W - 6}" y="${H - 2}" text-anchor="end">${bella(pts[pts.length - 1].d)}</text></svg>`;
}
function vForza() {
  const per = {};
  for (const e of tuttiGliEsercizi()) {
    const pts = storiaPesi(e.id); if (!pts.length) continue;
    (per[gruppoDi(e.id, e.nome)] = per[gruppoDi(e.id, e.nome)] || []).push({ e, pts });
  }
  const nomi = [...GRUPPI.map(([g]) => g), "Altro"].filter((g) => per[g]);
  if (!nomi.length) return `<section class="card"><p class="muted">Registra qualche allenamento e qui vedi come salgono i carichi.</p></section><button class="btn ghost" data-go="progressi">‹ Progressi</button>`;
  const g = nomi.includes(gruppoForza) ? gruppoForza : nomi[0];
  const lista = per[g].sort((a, b) => b.pts[b.pts.length - 1].d.localeCompare(a.pts[a.pts.length - 1].d));
  return `
  <button class="btn ghost" data-go="progressi" style="margin-top:0">‹ Progressi</button>
  <div class="chips gruppi">${nomi.map((n) => `<button class="chip ${n === g ? "on" : ""}" data-gruppo="${esc(n)}">${esc(n)}</button>`).join("")}</div>
  ${lista.map(({ e, pts }) => {
    const ult = pts[pts.length - 1], diff = r1(ult.v - pts[0].v);
    return `<section class="card">
      <div class="row between"><h3>${esc(e.nome.split(" (")[0])}</h3><span class="streak-big" style="font-size:18px">${r1(ult.v)} kg</span></div>
      <p class="muted">${pts.length > 1 ? `${diff > 0 ? "+" : diff < 0 ? "−" : "±"}${Math.abs(diff)} kg dal ${bella(pts[0].d)} · ${pts.length} sedute` : `una seduta, il ${bella(ult.d)}`} · ultima ${r1(ult.v)} × ${ult.r}</p>
      ${pts.length > 1 ? graficoCarico(pts) : ""}
    </section>`;
  }).join("")}`;
}
function bindForza() { document.querySelectorAll("[data-gruppo]").forEach((b) => (b.onclick = () => { gruppoForza = b.dataset.gruppo; render(); })); }

const VISTE = {
  oggi: [vOggi, bindOggi], allena: [vAllena, bindAllena], dieta: [vDieta, bindDieta],
  progressi: [vProgressi, bindProgressi], wrapped: [vWrapped, bindWrapped], impostazioni: [vImpostazioni, bindImpostazioni], sonno: [vSonnoTab, bindSonnoTab], recap: [vRecap, bindRecap], forza: [vForza, bindForza]
};
const VERSIONE = "1.32.0";
// Tempo passato dall'inizio dell'allenamento, aggiornato ogni secondo.
function trascorso(inizio) {
  const s = Math.max(0, Math.floor((Date.now() - inizio) / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0");
}
setInterval(() => { const el = document.getElementById("trascorso"); if (el && S.attivo && S.attivo.inizio) el.textContent = trascorso(S.attivo.inizio); }, 1000);
function render() {
  $("#title").textContent = TITOLI[tab];
  const d = new Date(); $("#eyebrow").textContent = `${GIORNI[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()]}`;
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === (tab === "wrapped" || tab === "forza" ? "progressi" : tab === "recap" ? "allena" : tab)));
  if (!VISTE[tab]) tab = "oggi";
  const [v, b] = VISTE[tab];
  $("#view").innerHTML = v();
  document.querySelectorAll("[data-go]").forEach((x) => (x.onclick = () => vai(x.dataset.go)));
  b();
}

// ---------- avvio ----------
async function avvio() {
  if (CFG.token && CFG.repo && S.allenamenti.length === 0 && Object.keys(S.pesi).length === 0) {
    // telefono nuovo o dati cancellati: provo a recuperare il backup
    try { const remoto = await leggiRemoto(); if (remoto && remoto.versione) { S = pulisciStato(remoto); localStorage.setItem(KEY, JSON.stringify(S)); segnaSync(shaRemoto, S); aggiungiCibiNuovi(); } } catch (e) { console.warn(e); }
  }
  controllaAdattamento();
  // Ricaricando la pagina resti dove eri; all'apertura dell'app, se c'è un allenamento in corso, vai lì.
  const prima = (() => { try { return sessionStorage.getItem("tab"); } catch (e) { return null; } })();
  if (prima && VISTE[prima] && prima !== "recap") tab = prima; else if (S.attivo) tab = "allena";
  if (S.attivo) tieniAcceso(true);
  render();
  try { const a = await caricaStorico(), b = await caricaPesi(), c = await caricaAggiunte(); if (a || b || c) render(); } catch (e) { console.warn(e); }
  if (!DEMO) syncFoto().catch((e) => console.warn(e));
  if (DEMO) statoSync("demo", "wait"); else if (CFG.token && CFG.repo) backup().catch((e) => statoSync("sync ✗", "err") || console.warn(e));
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { if (S.attivo) tieniAcceso(true); controllaAdattamento(); controllaGiorno(true); if (!DEMO && CFG.token && CFG.repo) backup().catch((e) => statoSync("sync ✗", "err") || console.warn(e)); } });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
avvio();
