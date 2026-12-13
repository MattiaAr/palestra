#!/usr/bin/env python3
"""Genera uno script ExtendScript (.jsx) che costruisce in After Effects la
composizione "Wrapped" partendo dalle statistiche calcolate dall'app.

Uso: python3 genera_wrapped_ae.py stats.json wrapped_ae.jsx
stats.json e' l'output di statWrapped(anno) dell'app.
"""
import json
import sys

stats = json.load(open(sys.argv[1]))
out = sys.argv[2]

MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio",
        "agosto", "settembre", "ottobre", "novembre", "dicembre"]


def it(n):
    return str(n).replace(".", ",")


w = stats
anno = w["anno"]
tonn = round(w["volume"] / 100) / 10
auto = round(w["volume"] / 1300)
cr = w["crescita"][0] if w["crescita"] else None

# Ogni slide: colori sfondo/blob e lista di elementi.
# elemento: (tipo, testo, size, y, ritardo, extra)
slides = []
slides.append({"col": ["#0f8f68", "#06281e", "#4fd1a5", "#c6ff3d", "#1a6dff"], "el": [
    ("text", f"WRAPPED {anno}", 40, 700, 0.1, {"track": 300}),
    ("words", f"Il tuo {anno}\rin palestra", 150, 860, 0.3, {}),
    ("text", "Il tuo anno, in numeri.", 52, 1250, 1.6, {}),
]})
slides.append({"col": ["#2a52e0", "#0a1238", "#6aa8ff", "#9b5cf0", "#38e1ff"], "el": [
    ("text", "Quest'anno ti sei allenato", 58, 700, 0.1, {}),
    ("count", w["n"], 380, 1080, 0.4, {"dec": 0, "suf": ""}),
    ("text", "volte", 64, 1200, 0.9, {}),
    ("text", f"per un totale di {it(w['ore'])} ore.\rUna seduta media dura {w['durataMedia']} minuti.", 46, 1340, 1.6, {}),
]})
slides.append({"col": ["#e0442a", "#3d0a04", "#ff8a3d", "#ff2d6a", "#ffd23d"], "el": [
    ("text", "Hai spostato", 58, 700, 0.1, {}),
    ("count", tonn, 300, 1000, 0.4, {"dec": 1, "suf": " t"}),
    ("text", f"Come sollevare {auto} automobili.", 54, 1150, 1.4, {}),
    ("text", f"{w['serie']} serie · {w['ripetizioni']} ripetizioni", 42, 1260, 2.2, {"op": 75}),
]})
if w["top"]:
    el = [("text", "I tuoi esercizi preferiti", 58, 560, 0.1, {})]
    n = len(w["top"])
    for i, e in enumerate(w["top"]):
        el.append(("row", f"{i + 1}   {e['nome']}", 60 if i else 72, 720 + i * 160, 0.5 + (n - 1 - i) * 0.45,
                   {"sub": f"{e['serie']} serie"}))
    slides.append({"col": ["#7b3ae0", "#1c0838", "#c08bff", "#ff5cc8", "#5c7bff"], "el": el})
if cr:
    el = [("text", "Dove sei cresciuto di più", 58, 640, 0.1, {"dark": True}),
          ("text", cr["nome"], 84, 760, 0.5, {"dark": True, "bold": True}),
          ("count", cr["pct"], 300, 1060, 0.9, {"dec": 0, "suf": "%", "pre": "+", "dark": True}),
          ("text", f"da {it(cr['primo'])} a {it(cr['max'])} kg", 54, 1180, 1.8, {"dark": True})]
    for i, e in enumerate(w["crescita"][1:4]):
        el.append(("text", f"{e['nome']}   +{e['pct']}%", 40, 1300 + i * 64, 2.4 + i * 0.25, {"dark": True, "op": 85}))
    slides.append({"col": ["#f0b43a", "#7a4100", "#fff27a", "#ff8a3d", "#ffe3a3"], "el": el})
slides.append({"col": ["#12a57a", "#0c2a5c", "#4fd1a5", "#2a8cff", "#c6ff3d"], "el": [
    ("text", "Il tuo mese migliore", 58, 560, 0.1, {}),
    ("text", MESI[w["meseTop"]].capitalize(), 150, 720, 0.4, {"bold": True}),
    ("bars", w["perMese"], 0, 1300, 0.8, {"top": w["meseTop"], "lab": [m[0] for m in w["mesi"]]}),
    ("text", f"{w['perMese'][w['meseTop']]} allenamenti in un mese.", 54, 1480, 2.0, {}),
]})
if w["sera"]:
    slides.append({"col": ["#0d1430", "#000000", "#2a3d8f", "#5c2a8f", "#0d1430"], "stars": True, "el": [
        ("text", "Sei un animale notturno", 58, 700, 0.1, {}),
        ("count", round(w["sera"] / w["n"] * 100), 340, 1050, 0.5, {"dec": 0, "suf": "%"}),
        ("text", f"dei tuoi allenamenti è dopo le 17.\rIl tuo giorno preferito è il {w['giornoTop']}.", 48, 1200, 1.4, {}),
    ]})
if w["best"]:
    slides.append({"col": ["#ff6a1a", "#5c0a00", "#ffcf3d", "#ff2d2d", "#ff9a3d"], "el": [
        ("text", "La tua streak più lunga", 58, 700, 0.1, {}),
        ("count", w["best"], 380, 1080, 0.5, {"dec": 0, "suf": ""}),
        ("text", "settimane di fila con 3 sedute.\rIl prossimo anno si batte.", 52, 1220, 1.4, {}),
    ]})
if w.get("pesoInizio") and w.get("pesoFine"):
    d = round((w["pesoFine"] - w["pesoInizio"]) * 10) / 10
    slides.append({"col": ["#a5e030", "#1d3d00", "#c6ff3d", "#4fd1a5", "#fff27a"], "el": [
        ("text", "Sulla bilancia", 58, 700, 0.1, {"dark": True}),
        ("count", abs(d), 320, 1040, 0.5, {"dec": 1, "suf": " kg", "pre": "+" if d > 0 else "−", "dark": True}),
        ("text", f"da {it(w['pesoInizio'])} a {it(round(w['pesoFine'] * 10) / 10)} kg", 58, 1180, 1.3, {"dark": True}),
    ]})
riep = [("text", f"WRAPPED {anno}", 40, 520, 0.1, {"track": 300}), ("text", "Il riepilogo", 110, 650, 0.25, {"bold": True})]
celle = [(str(w["n"]), "allenamenti"), (it(w["ore"]), "ore"), (f"{it(tonn)} t", "sollevate"), (f"{w['best']}", "streak record")]
if w["top"]:
    celle.append((w["top"][0]["nome"], "esercizio preferito"))
if cr:
    celle.append((f"+{cr['pct']}%", cr["nome"]))
for i, (v, l) in enumerate(celle):
    riep.append(("cell", v, l, i, 0.5 + i * 0.15, {}))
slides.append({"col": ["#16181f", "#0b0c10", "#1db985", "#3a6df0", "#9b5cf0"], "confetti": True, "el": riep})


def hexc(h):
    h = h.lstrip("#")
    return [round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)]


data = {"anno": anno, "slides": [{**s, "col": [hexc(c) for c in s["col"]]} for s in slides]}
payload = json.dumps(data, ensure_ascii=True)

JSX = r'''// Wrapped %ANNO% - generato dall'app Palestra.
// In After Effects: File > Script > Esegui file script... e scegli questo file.
// Crea la cartella "Wrapped %ANNO%" con una composizione per slide e la composizione finale.
(function () {
var DATA = %DATA%;
var W = 1080, H = 1920, FPS = 30, D = 5;
var FONT = "Arial-BoldMT", FONT_NERO = "Arial-Black";

function ease(prop) {
  for (var k = 1; k <= prop.numKeys; k++) {
    var dims = [1, 2, 3];
    for (var i = 0; i < dims.length; i++) {
      try {
        var a = [], b = [];
        for (var j = 0; j < dims[i]; j++) { a.push(new KeyframeEase(0, 80)); b.push(new KeyframeEase(0, 80)); }
        prop.setTemporalEaseAtKey(k, a, b); break;
      } catch (e) {}
    }
  }
}
function testo(comp, str, size, x, y, col, nero, track) {
  var l = comp.layers.addText(str);
  var tp = l.property("ADBE Text Properties").property("ADBE Text Document");
  var doc = tp.value;
  doc.resetCharStyle();
  doc.fontSize = size; doc.fillColor = col; doc.applyFill = true; doc.applyStroke = false;
  try { doc.font = nero ? FONT_NERO : FONT; } catch (e) {}
  doc.justification = ParagraphJustification.LEFT_JUSTIFY;
  doc.tracking = track || 0;
  if (size > 120) doc.leading = size * 0.95;
  tp.setValue(doc);
  l.property("Position").setValue([x, y]);
  return l;
}
function entra(l, t, tipo) {
  var op = l.property("Opacity"), pos = l.property("Position"), sc = l.property("Scale");
  var fine = op.value;
  op.setValueAtTime(t, 0); op.setValueAtTime(t + 0.5, fine);
  if (tipo == "pop") {
    sc.setValueAtTime(t, [30, 30]); sc.setValueAtTime(t + 0.45, [108, 108]); sc.setValueAtTime(t + 0.8, [100, 100]); ease(sc);
  } else if (tipo == "slide") {
    var p = pos.value; pos.setValueAtTime(t, [p[0] - 120, p[1]]); pos.setValueAtTime(t + 0.6, p); ease(pos);
  } else {
    var p2 = pos.value; pos.setValueAtTime(t, [p2[0], p2[1] + 70]); pos.setValueAtTime(t + 0.7, p2); ease(pos);
    try { var bl = l.Effects.addProperty("ADBE Gaussian Blur 2"); bl.property(1).setValueAtTime(t, 20); bl.property(1).setValueAtTime(t + 0.6, 0); } catch (e) {}
  }
  ease(op);
}
function forma(comp, nome, tipo, size, col, round) {
  var l = comp.layers.addShape(); l.name = nome;
  var g = l.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
  var c = g.property("ADBE Vectors Group");
  if (tipo == "ellisse") c.addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue(size);
  else { var r = c.addProperty("ADBE Vector Shape - Rect"); r.property("ADBE Vector Rect Size").setValue(size); r.property("ADBE Vector Rect Roundness").setValue(round || 0); }
  c.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(col);
  return { layer: l, gruppo: g };
}
function sfondo(comp, s) {
  var bg = comp.layers.addSolid([1, 1, 1], "Sfondo", W, H, 1, D);
  var ramp = bg.Effects.addProperty("ADBE Ramp");
  ramp.property("ADBE Ramp-0001").setValue([W * 0.2, 0]);
  ramp.property("ADBE Ramp-0002").setValue(s.col[0]);
  ramp.property("ADBE Ramp-0003").setValue([W * 0.8, H]);
  ramp.property("ADBE Ramp-0004").setValue(s.col[1]);
  var blob = [[s.col[2], [150, 300], 1400], [s.col[3], [950, 1700], 1500], [s.col[4], [600, 900], 900]];
  for (var i = 0; i < blob.length; i++) {
    var f = forma(comp, "Blob " + (i + 1), "ellisse", [blob[i][2], blob[i][2]], blob[i][0]);
    f.layer.property("Position").setValue(blob[i][1]);
    f.layer.property("Opacity").setValue(55);
    f.layer.blendingMode = BlendingMode.SCREEN;
    f.layer.property("Position").expression = "wiggle(0.35, 260)";
    f.layer.property("Scale").expression = "s = 100 + 18*Math.sin(time*0.8 + " + i + "); [s, s]";
    try { f.layer.Effects.addProperty("ADBE Gaussian Blur 2").property(1).setValue(260); } catch (e) {}
  }
  bg.moveToEnd();
  var grain = comp.layers.addSolid([0.5, 0.5, 0.5], "Grana", W, H, 1, D);
  try { grain.Effects.addProperty("ADBE Fractal Noise"); grain.property("Opacity").setValue(10); grain.blendingMode = BlendingMode.OVERLAY; } catch (e) { grain.remove(); }
}
function slide(i, s, cartella) {
  var comp = app.project.items.addComp("Slide " + (i + 1), W, H, 1, D, FPS);
  comp.parentFolder = cartella;
  sfondo(comp, s);
  var X = 90;
  if (s.stars) {
    for (var k = 0; k < 50; k++) {
      var st = forma(comp, "Stella", "ellisse", [7, 7], [1, 1, 1, 1]);
      st.layer.property("Position").setValue([Math.random() * W, Math.random() * H]);
      st.layer.property("Opacity").expression = "50 + 50*Math.sin(time*3 + " + (Math.random() * 6).toFixed(2) + ")";
    }
  }
  for (var e = 0; e < s.el.length; e++) {
    var el = s.el[e], tipo = el[0], ex = el[5] || {};
    var col = ex.dark ? [0.08, 0.05, 0, 1] : [1, 1, 1, 1];
    if (tipo == "text") {
      var l = testo(comp, el[1], el[2], X, el[3], col, ex.bold, ex.track);
      if (ex.op) l.property("Opacity").setValue(ex.op);
      entra(l, el[4], "rise");
    } else if (tipo == "words") {
      var parole = el[1].split(" "), riga = 0, xx = X, yy = el[3];
      for (var p = 0; p < parole.length; p++) {
        var pz = parole[p].split("\r");
        for (var q = 0; q < pz.length; q++) {
          if (q > 0) { riga++; xx = X; yy = el[3] + riga * el[2] * 0.98; }
          if (!pz[q]) continue;
          var lw = testo(comp, pz[q], el[2], xx, yy, col, true);
          var r = lw.sourceRectAtTime(0, false); xx += r.width + el[2] * 0.28;
          var t0 = el[4] + p * 0.18, pos = lw.property("Position"), v = pos.value, rot = lw.property("Rotation");
          lw.property("Opacity").setValueAtTime(t0, 0); lw.property("Opacity").setValueAtTime(t0 + 0.4, 100);
          pos.setValueAtTime(t0, [v[0], v[1] + 90]); pos.setValueAtTime(t0 + 0.8, v); ease(pos);
          rot.setValueAtTime(t0, 8); rot.setValueAtTime(t0 + 0.8, 0); ease(rot);
        }
      }
    } else if (tipo == "count") {
      var lc = testo(comp, "0", el[2], X - 10, el[3], col, true);
      var sl = lc.Effects.addProperty("ADBE Slider Control"); sl.name = "Valore";
      sl.property(1).setValueAtTime(el[4], 0); sl.property(1).setValueAtTime(el[4] + 1.4, el[1]);
      sl.property(1).setTemporalEaseAtKey(1, [new KeyframeEase(0, 10)], [new KeyframeEase(0, 10)]);
      sl.property(1).setTemporalEaseAtKey(2, [new KeyframeEase(0, 90)], [new KeyframeEase(0, 90)]);
      lc.property("ADBE Text Properties").property("ADBE Text Document").expression =
        'v = effect("Valore")(1).value; s = v.toFixed(' + ex.dec + ').replace(".", ","); "' + (ex.pre || "") + '" + s + "' + ex.suf + '"';
      entra(lc, el[4], "pop");
    } else if (tipo == "row") {
      var box = forma(comp, "Riga", "rect", [W - 2 * X, 130], [1, 1, 1, 1], 28);
      box.layer.property("Opacity").setValue(e == 1 ? 22 : 12);
      box.layer.property("Position").setValue([W / 2, el[3] - 20]);
      entra(box.layer, el[4], "slide");
      var lr = testo(comp, el[1], el[2], X + 30, el[3], col, true); entra(lr, el[4], "slide");
      var ls = testo(comp, ex.sub, 30, W - X - 200, el[3], col, false); ls.property("Opacity").setValue(75); entra(ls, el[4] + 0.1, "slide");
    } else if (tipo == "bars") {
      var vals = el[1], max = 0; for (var b = 0; b < vals.length; b++) max = Math.max(max, vals[b]);
      var bw = (W - 2 * X) / vals.length;
      for (var b2 = 0; b2 < vals.length; b2++) {
        var h = Math.max(8, vals[b2] / Math.max(max, 1) * 420);
        var bar = forma(comp, "Mese " + (b2 + 1), "rect", [bw - 14, h], [1, 1, 1, 1], 10);
        bar.gruppo.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([0, -h / 2]);
        bar.layer.property("Position").setValue([X + bw * (b2 + 0.5), el[3]]);
        bar.layer.property("Opacity").setValue(b2 == ex.top ? 100 : 40);
        var sc = bar.layer.property("Scale"), t1 = el[4] + b2 * 0.08;
        sc.setValueAtTime(t1, [100, 0]); sc.setValueAtTime(t1 + 0.9, [100, 100]); ease(sc);
        var lb = testo(comp, ex.lab[b2], 30, X + bw * (b2 + 0.5) - 10, el[3] + 50, col, false); lb.property("Opacity").setValue(80);
      }
    } else if (tipo == "cell") {
      var idx = el[3], wide = idx == 4, cw = wide ? W - 2 * X : (W - 2 * X - 24) / 2;
      var row = idx < 4 ? Math.floor(idx / 2) : (idx == 4 ? 2 : 3), colI = idx < 4 ? idx % 2 : 0;
      var cx = X + colI * (cw + 24), cy = 800 + row * 210;
      var cell = forma(comp, "Riquadro", "rect", [cw, 180], [1, 1, 1, 1], 30);
      cell.layer.property("Opacity").setValue(10); cell.layer.property("Position").setValue([cx + cw / 2, cy + 90]);
      entra(cell.layer, el[4], "pop");
      var v1 = testo(comp, el[1], 64, cx + 30, cy + 90, col, true); entra(v1, el[4] + 0.1, "rise");
      var v2 = testo(comp, el[2], 32, cx + 30, cy + 145, col, false); v2.property("Opacity").setValue(70); entra(v2, el[4] + 0.15, "rise");
    }
  }
  if (s.confetti) {
    var colori = [[0.31, 0.82, 0.65, 1], [0.42, 0.66, 1, 1], [0.95, 0.72, 0.29, 1], [1, 0.42, 0.6, 1], [0.78, 1, 0.24, 1]];
    for (var c = 0; c < 60; c++) {
      var cf = forma(comp, "Coriandolo", "rect", [16, 28], colori[c % 5], 3);
      var x0 = Math.random() * W, t2 = 0.6 + Math.random() * 1.4, P = cf.layer.property("Position"), R = cf.layer.property("Rotation");
      P.setValueAtTime(t2, [x0, -40]); P.setValueAtTime(t2 + 2.8, [x0 + (Math.random() - 0.5) * 300, H + 60]);
      R.setValueAtTime(t2, 0); R.setValueAtTime(t2 + 2.8, (Math.random() - 0.5) * 900);
    }
  }
  return comp;
}

app.beginUndoGroup("Wrapped " + DATA.anno);
var cartella = app.project.items.addFolder("Wrapped " + DATA.anno);
var n = DATA.slides.length;
var main = app.project.items.addComp("Wrapped " + DATA.anno, W, H, 1, n * D, FPS);
main.parentFolder = cartella;
for (var i = 0; i < n; i++) {
  var c = slide(i, DATA.slides[i], cartella);
  var l = main.layers.add(c);
  l.startTime = i * D;
  var op = l.property("Opacity"), sc = l.property("Scale");
  op.setValueAtTime(i * D, 0); op.setValueAtTime(i * D + 0.35, 100);
  sc.setValueAtTime(i * D, [108, 108]); sc.setValueAtTime(i * D + 0.55, [100, 100]); ease(sc);
  try { var bl = l.Effects.addProperty("ADBE Gaussian Blur 2"); bl.property(1).setValueAtTime(i * D, 30); bl.property(1).setValueAtTime(i * D + 0.45, 0); } catch (e) {}
}
// barre di avanzamento in alto, come nelle storie
var gap = 8, bw = (W - 60 - gap * (n - 1)) / n;
for (var k = 0; k < n; k++) {
  var x = 30 + k * (bw + gap);
  var fondo = forma(main, "Barra " + (k + 1), "rect", [bw, 7], [1, 1, 1, 1], 4);
  fondo.layer.property("Opacity").setValue(35); fondo.layer.property("Position").setValue([x + bw / 2, 60]);
  var pieno = forma(main, "Avanzamento " + (k + 1), "rect", [bw, 7], [1, 1, 1, 1], 4);
  pieno.gruppo.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([bw / 2, 0]);
  pieno.layer.property("Position").setValue([x, 60]);
  pieno.layer.property("Scale").expression = "p = clamp((time - " + (k * D) + ") / " + D + ", 0, 1) * 100; [p, 100]";
}
app.endUndoGroup();
main.openInViewer();
alert("Wrapped " + DATA.anno + " pronto: " + n + " slide, " + (n * D) + " secondi.\nPer esportarlo: Composizione > Aggiungi alla coda di Media Encoder (H.264).");
})();
'''
open(out, "w", encoding="utf-8").write(JSX.replace("%DATA%", payload).replace("%ANNO%", str(anno)))
print("ok", len(slides), "slide")
