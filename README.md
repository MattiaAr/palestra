# Palestra e dieta

Web app personale per la palestra e il conteggio di calorie e macro. Gira tutta nel browser del telefono, funziona offline e si installa sulla schermata Home.

## Cosa fa

- **Allenamento:** scheda A/B alternata, 3 sedute a settimana in giorni liberi. Per ogni esercizio propone il carico con la doppia progressione (quando tutte le serie arrivano al massimo delle ripetizioni, la volta dopo sale). Dopo ogni serie parte il timer di recupero, che vibra e suona alla fine. Se il giorno prima c'era judo avvisa per le gambe.
- **Dieta:** lista dei tuoi cibi con valori per 100 g, pasti del giorno, barre di calorie e macro. Nei giorni attivi (palestra o judo) l'obiettivo è più alto, nei giorni di riposo più basso, con la stessa media settimanale.
- **Adattamento:** ogni 14 giorni confronta la media del peso con quella di due settimane prima. Se perdi meno di 0,3 kg a settimana toglie 125 kcal, se ne perdi più di 0,7 le aggiunge.
- **Progressi:** grafico del peso con media a 7 giorni, misure di vita e braccio, storico dei carichi per esercizio, spunta della creatina.
- **Backup:** a ogni modifica salva `dati.json` in un repo GitHub privato.

## Cambiare scheda, cibi o obiettivi di partenza

Sono tutti in [`plan.js`](plan.js). Scheda e regole si leggono a ogni avvio. Cibi e obiettivi vengono copiati solo al primo avvio: dopo si cambiano dall'app (Dieta > I miei cibi, Altro > Obiettivi).

## Installazione

1. Rendi pubblico questo repo e attiva GitHub Pages (Settings > Pages > Deploy from a branch > `main` / root).
2. Apri `https://<utente>.github.io/palestra/` col telefono e scegli "Aggiungi a schermata Home".
3. Crea un token: GitHub > Settings > Developer settings > Fine-grained tokens. Accesso solo al repo `palestra-dati`, permesso **Contents: Read and write**.
4. Nell'app, Altro > Backup su GitHub: scrivi `<utente>/palestra-dati` e il token, poi "Salva e fai il backup ora".

Su iPhone la vibrazione del timer non esiste nei browser: resta il suono, con la suoneria attiva.
