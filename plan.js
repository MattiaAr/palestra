// Scheda, cibi e obiettivi di partenza.
// Si modificano qui: l'app li legge all'avvio. I dati registrati restano nel telefono e nel backup.

window.PIANO = {
  // Scheda divisa per gruppi sui macchinari, 3 sedute a settimana: A, B, C sempre in questo ordine.
  // Metodo: ogni serie a 8 ripetizioni pulite. Tutte a 8 -> la volta dopo +step kg; sotto 6 -> -step kg.
  // rest = secondi di recupero dopo ogni serie.
  // Nomi come in Lyfta, tra parentesi la descrizione in italiano.
  sedute: {
    // Scheda divisa per gruppi, ~45 minuti a seduta (pausa pranzo o giorno libero). Si alternano A, B, C.
    A: {
      nome: "A · Braccia e spalle",
      esercizi: [
        { id: "lever-shoulder", nome: "Lever Seated Shoulder Press (spalle)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 90, multi: true },
        { id: "ly-delta-machine", nome: "Delta Machine (deltoide posteriore)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 60 },
        { id: "lateral", nome: "Lateral Raise (alzate laterali)", serie: 3, repMin: 8, repMax: 8, step: 2, rest: 45 },
        { id: "ly-arm-curl", nome: "Arm Curl (bicipiti alla macchina)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 60 },
        { id: "ly-arm-extension", nome: "Arm Extension (tricipiti alla macchina)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 60 },
        { id: "ly-seated-bench-extension", nome: "Seated Bench Extension (french press con manubrio da seduto)", serie: 2, repMin: 8, repMax: 8, step: 2, rest: 45 },
        { id: "hammer-curl", nome: "Hammer Curl (bicipiti e avambracci)", serie: 2, repMin: 8, repMax: 8, step: 2, rest: 45 },
        { id: "wrist-curl", nome: "One arm Wrist Curl (avambracci)", serie: 2, repMin: 15, repMax: 20, step: 2, rest: 30 }
      ]
    },
    B: {
      nome: "B · Petto e schiena",
      esercizi: [
        { id: "lever-chest", nome: "Lever Chest Press (chest press)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 105, multi: true },
        { id: "low-row", nome: "Low Seated Row (pulley basso)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 90, multi: true },
        { id: "pectoral", nome: "Pectoral Machine (pectoral fly)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 75 },
        { id: "pulley", nome: "Pulley (lat machine)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 90, multi: true },
        { id: "ly-upper-back", nome: "Upper Back (rematore alto)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 75 },
        { id: "rev-wrist", nome: "One arm Revers Wrist Curl (avambracci)", serie: 2, repMin: 15, repMax: 20, step: 2, rest: 30 },
        { id: "ly-rotazione-avambracci", nome: "Rotazione Avambracci (rotazioni di 180° a gomiti piegati)", serie: 2, repMin: 30, repMax: 30, step: 1, rest: 30 }
      ]
    },
    C: {
      nome: "C · Gambe e richiamo braccia",
      esercizi: [
        { id: "sled-45", nome: "Sled 45° Leg Wide Press (pressa 45°)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 120, gambe: true, multi: true },
        { id: "leg-press", nome: "Lever Seated Leg Press (pressa orizzontale)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 105, gambe: true, multi: true },
        { id: "leg-curl", nome: "Lever Seated Leg Curl (femorali)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 60, gambe: true },
        { id: "leg-ext", nome: "Lever Leg Extension (quadricipiti)", serie: 2, repMin: 8, repMax: 8, step: 5, rest: 60, gambe: true },
        { id: "ly-lever-seated-calf-press", nome: "Rotary Calf Technogym (polpacci, in Lyfta Lever Seated Calf Press)", serie: 3, repMin: 8, repMax: 8, step: 5, rest: 45, gambe: true },
        { id: "reverse-curl", nome: "Reverse Curl (curl a presa prona, brachioradiale)", serie: 2, repMin: 8, repMax: 12, step: 1, rest: 45 },
        { id: "ly-internal-crunch-avambracci", nome: "Internal Crunch Avambracci (polsi dentro e fuori a braccia tese)", serie: 2, repMin: 15, repMax: 15, step: 1, rest: 30 }
      ]
    }
  },
  ordine: ["A", "B", "C"],
  // Per il wrapped: peso da cui sei partito in un certo anno. I dati personali stanno nel repo privato (aggiunte.json).
  profilo: { pesoIniziale: null, annoPesoIniziale: null },
  sedutePerSettimana: 3,   // obiettivo ideale
  seduteMinime: 2,         // minimo per tenere la streak (il judo si conta a parte)
  giorniJudo: [], // giorni fissi di un altro sport, 0 = domenica: si impostano dall'app in Altro

  // Obiettivi di partenza: l'app li corregge ogni 14 giorni in base al peso.
  obiettivi: {
    kcal: 2500,         // media settimanale
    proteine: 170,      // g
    grassi: 70,         // g
    // carboidrati = resto delle calorie
    extraAllenamento: 150,  // kcal in più nei giorni di palestra o judo
    // nei giorni di riposo l'app toglie quanto serve per tenere la media (5 giorni attivi, 2 di riposo)
    giorniAttivi: 5
  },

  // Adattamento ogni 14 giorni in base alla media del peso.
  adattamento: { giorni: 14, minKgSett: 0.3, maxKgSett: 0.7, passoKcal: 125, minKcal: 2000, maxKcal: 3200 },

  // Valori per 100 g, indicativi: correggili con le etichette dei prodotti che compri.
  cibi: [
    { id: "pollo", nome: "Petto di pollo (crudo)", kcal: 100, p: 23.3, c: 0, f: 0.8, porzione: 150 },
    { id: "manzo", nome: "Macinato di manzo 5% (crudo)", kcal: 137, p: 21, c: 0, f: 5.5, porzione: 150 },
    { id: "tonno", nome: "Tonno al naturale (sgocciolato)", kcal: 103, p: 24, c: 0, f: 0.8, porzione: 80 },
    { id: "uova", nome: "Uova intere (1 uovo = 60 g)", kcal: 128, p: 12.4, c: 0, f: 8.7, porzione: 120 },
    { id: "albume", nome: "Albume", kcal: 43, p: 10.7, c: 0.8, f: 0, porzione: 150 },
    { id: "whey", nome: "Proteine in polvere (whey)", kcal: 380, p: 78, c: 7, f: 5, porzione: 30 },
    { id: "yogurt", nome: "Yogurt greco 0%", kcal: 57, p: 10, c: 4, f: 0, porzione: 170 },
    { id: "latte", nome: "Latte parzialmente scremato", kcal: 46, p: 3.3, c: 5, f: 1.6, porzione: 200 },
    { id: "parmigiano", nome: "Parmigiano", kcal: 392, p: 33, c: 0, f: 28, porzione: 15 },
    { id: "riso", nome: "Riso (crudo)", kcal: 332, p: 6.7, c: 80.4, f: 0.4, porzione: 80 },
    { id: "pasta", nome: "Pasta di semola (cruda)", kcal: 353, p: 12, c: 72, f: 1.4, porzione: 90 },
    { id: "pane", nome: "Pane comune", kcal: 275, p: 8.5, c: 57, f: 0.5, porzione: 60 },
    { id: "avena", nome: "Fiocchi d'avena", kcal: 372, p: 13, c: 60, f: 7, porzione: 50 },
    { id: "patate", nome: "Patate (crude)", kcal: 77, p: 2, c: 17, f: 0.1, porzione: 250 },
    { id: "ceci", nome: "Ceci in scatola (sgocciolati)", kcal: 120, p: 7, c: 15, f: 2.5, porzione: 120 },
    { id: "verdure", nome: "Verdure miste", kcal: 25, p: 1.5, c: 3.5, f: 0.3, porzione: 200 },
    { id: "banana", nome: "Banana", kcal: 76, p: 1.2, c: 17, f: 0.3, porzione: 120 },
    { id: "mela", nome: "Mela", kcal: 50, p: 0.3, c: 12, f: 0.1, porzione: 150 },
    { id: "olio", nome: "Olio extravergine", kcal: 899, p: 0, c: 0, f: 99.9, porzione: 10 },
    { id: "mandorle", nome: "Mandorle", kcal: 600, p: 22, c: 5, f: 52, porzione: 20 },
    // Shaker: 1 scoop (30 g) proteine di pisello neutre + Prozis Yummy drops (0 kcal), totale circa 330 g.
    { id: "pisello", nome: "Proteine di pisello neutre (1 scoop = 30 g)", kcal: 370, p: 80, c: 2, f: 6, porzione: 30 },
    { id: "latte-scremato", nome: "Latte scremato", kcal: 34, p: 3.4, c: 5, f: 0.1, porzione: 300 },
    { id: "shaker-latte", nome: "Shaker proteine + 300 ml latte scremato (1 shaker = 330 g)", kcal: 64.5, p: 10.4, c: 4.7, f: 0.6, porzione: 330 },
    { id: "shaker-latte-250", nome: "Shaker proteine + 250 ml latte scremato + 50 ml acqua (1 shaker = 330 g)", kcal: 59.4, p: 9.8, c: 4.0, f: 0.6, porzione: 330 },
    { id: "shaker-acqua", nome: "Shaker proteine + acqua (1 shaker = 330 g)", kcal: 33.6, p: 7.3, c: 0.2, f: 0.5, porzione: 330 },
    // Ricetta: 1 kg farina 00, 500 ml latte scremato, 3 cucchiai olio, lievito, sale -> 23 tigelle da circa 60 g cotte.
    { id: "tigella", nome: "Tigella artigianale (1 tigella = 60 g)", kcal: 280, p: 9.2, c: 53.5, f: 2.9, porzione: 60 }
  ]
};
