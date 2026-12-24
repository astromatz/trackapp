// Service Worker Registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
        navigator.serviceWorker.register('./sw.js')
            .then(function() { console.log('Service Worker registriert'); })
            .catch(function(err) { console.log('Service Worker Fehler:', err); });
    });
}

// PWA Install Prompt
var deferredPrompt;
var installPrompt = document.getElementById('installPrompt');

window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault();
    deferredPrompt = e;
    if (!localStorage.getItem('installDismissed')) {
        installPrompt.classList.add('show');
    }
});

function installApp() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function(choiceResult) {
            if (choiceResult.outcome === 'accepted') {
                console.log('App installiert');
            }
            deferredPrompt = null;
            installPrompt.classList.remove('show');
        });
    }
}

function dismissInstall() {
    localStorage.setItem('installDismissed', 'true');
    installPrompt.classList.remove('show');
}

// ==========================================
// Daten-Management
// Die Schlüssel im localStorage nicht umbenennen, sonst sind die Daten weg.
// ==========================================
var measurements = JSON.parse(localStorage.getItem('measurements') || '[]');
var exercises = JSON.parse(localStorage.getItem('exercises') || '[]');
var settings = JSON.parse(localStorage.getItem('settings') || '{"geschlecht":"","groesse":"","geburtsjahr":""}');

// Hanteltraining: wiederholungen = Anzahl Einheiten (normal 1)
var EXERCISES = {
    liegestuetze: { name: 'Liegestütze', cls: 'c-l', color: '--l', chart: 'Liegestuetze' },
    kniebeugen: { name: 'Kniebeugen', cls: 'c-k', color: '--k', chart: 'Kniebeugen' },
    hanteltraining: { name: 'Hanteltraining', cls: 'c-h', color: '--h', chart: 'Hanteltraining' }
};

function $(id) { return document.getElementById(id); }

// Speichert beides oder nichts. Gibt false zurück, wenn der Speicher voll ist.
function persist() {
    var oldM = localStorage.getItem('measurements');
    try {
        localStorage.setItem('measurements', JSON.stringify(measurements));
        localStorage.setItem('exercises', JSON.stringify(exercises));
        return true;
    } catch (e) {
        try { if (oldM !== null) localStorage.setItem('measurements', oldM); } catch (e2) { /* alter Stand bleibt */ }
        return false;
    }
}

// Ändert die Daten und nimmt die Änderung zurück, wenn Speichern scheitert
function commit(newM, newE) {
    var oldM = measurements, oldE = exercises;
    measurements = newM.slice().sort(byDate);
    exercises = newE;
    if (persist()) { refreshAll(); return true; }
    measurements = oldM;
    exercises = oldE;
    refreshAll();
    toast('Speichern fehlgeschlagen. Der Speicher ist voll, es wurde nichts geändert.');
    return false;
}

function refreshAll() {
    updateCharts();
    updateDataTable();
    updateExerciseDataTable();
    updateDaySummary();
    updateWeightMeta();
}

// ==========================================
// Initialisierung
// ==========================================
document.addEventListener('DOMContentLoaded', function() {
    normalizeDates();
    $('datum').value = todayIso();
    $('trainingDatum').value = todayIso();
    $('datum').addEventListener('change', loadWeightForm);
    $('trainingDatum').addEventListener('change', updateDaySummary);
    $('gewicht-input').addEventListener('input', updateWeightMeta);

    fillSettings();

    $('sessionList').addEventListener('click', onUnitClick);
    $('exerciseTableContainer').addEventListener('click', onUnitClick);
    $('dataTableContainer').addEventListener('click', onMeasurementClick);

    // Diagramme neu zeichnen, wenn das Gerät zwischen hell und dunkel wechselt
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateCharts);

    updateLastBackupInfo();
    checkBackupReminder();
    checkLegacy();
    loadWeightForm();
    refreshAll();
});

// Der frühere CSV-Import übernahm Datumswerte ungeprüft, z. B. 01.10.2025
function normalizeDates() {
    measurements.concat(exercises).forEach(function(x) {
        var iso = parseDate(x.datum);
        if (iso && iso !== x.datum && !('gewicht' in x && measurementOn(iso))) x.datum = iso;
    });
}

// ==========================================
// Tab-Wechsel
// ==========================================
function switchTab(tabName) {
    document.querySelectorAll('.nav button').forEach(function(b) { b.classList.toggle('active', b.getAttribute('data-tab') === tabName); });
    document.querySelectorAll('.tab-content').forEach(function(c) { c.classList.toggle('active', c.id === tabName); });
    window.scrollTo(0, 0);
    if (tabName === 'gewicht') updateWeightMeta(); else refreshAll();
}

// ==========================================
// Hilfsfunktionen
// ==========================================
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}
function pad(n) { return String(n).padStart(2, '0'); }
function isoOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function todayIso() { return isoOf(new Date()); }
function addDays(iso, n) {
    var p = iso.split('-');
    return isoOf(new Date(+p[0], p[1] - 1, +p[2] + n));
}
// Datumswerte sind ISO-Texte (JJJJ-MM-TT) und lassen sich direkt vergleichen
function byDate(a, b) { return a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0; }
function newestFirst(a, b) {
    return byDate(b, a) || (new Date(b.zeitstempel || 0) - new Date(a.zeitstempel || 0));
}
function formatDate(iso) { var p = iso.split('-'); return p[2] + '.' + p[1] + '.'; }
function formatDateFull(iso) { return formatDate(iso) + iso.slice(0, 4); }
function formatTime(ts) {
    if (!ts || isNaN(new Date(ts))) return '';
    var d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function isNum(v) { return typeof v === 'number' && isFinite(v); }
// Muskel- und Fettanteil: ältere Einträge enthalten 0 für "nicht gemessen"
function hasPct(v) { return isNum(v) && v > 0; }
function round1(v) { return Math.round(v * 10) / 10; }
function de(v) { return isNum(v) ? v.toFixed(1).replace('.', ',') : '–'; }
function numDe(v) { return String(v).replace('.', ','); }
function signed(v) { v = round1(v); return (v > 0 ? '+' : v < 0 ? '−' : '±') + de(Math.abs(v)); }
function units(n) { return n + (n === 1 ? ' Einheit' : ' Einheiten'); }
function amount(typ, n) { return typ === 'hanteltraining' ? units(n) : n.toLocaleString('de-DE') + ' Wdh.'; }
function exInfo(typ) { return EXERCISES[typ] || { name: String(typ), cls: '', color: '--faint' }; }
// Farbe aus index.html (:root), dort stehen helles und dunkles Design
function cssColor(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
function esc(s) {
    return String(s).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; });
}
// Liest "82,5" und "82.5". Leer = null, unlesbar = NaN
function parseNum(s) {
    s = String(s === null || s === undefined ? '' : s).trim().replace(/\s*(kg|%)$/i, '');
    if (s === '' || s === '-' || /^(null|undefined|nan)$/i.test(s)) return null;
    return /^[+-]?\d+([.,]\d+)?$/.test(s) ? parseFloat(s.replace(',', '.')) : NaN;
}
function calcBmi(gewicht) {
    if (!settings.groesse) return 0;
    var m = settings.groesse / 100;
    return parseFloat((gewicht / (m * m)).toFixed(1));
}

var toastTimer, undoFn = null;
function toast(text, undo) {
    clearTimeout(toastTimer);
    undoFn = undo || null;
    $('toastText').textContent = text;
    $('toastUndo').classList.toggle('hidden', !undo);
    $('toast').classList.add('show');
    toastTimer = setTimeout(hideToast, undo ? 8000 : 4000);
}
function hideToast() { $('toast').classList.remove('show'); undoFn = null; }
function undoLast() { var f = undoFn; hideToast(); if (f) f(); }

// ==========================================
// GEWICHT
// ==========================================
function measurementOn(datum) { return measurements.find(function(m) { return m.datum === datum; }); }

function lastBefore(field, datum) {
    var list = measurements.filter(function(m) { return m.datum < datum && isNum(m[field]) && m[field] > 0; }).sort(byDate);
    return list.length ? list[list.length - 1] : null;
}

// Zeigt die Messung des gewählten Tages, sonst das letzte Gewicht als Vorschlag
function loadWeightForm() {
    var datum = $('datum').value;
    if (!datum) return;
    var m = measurementOn(datum), prev = lastBefore('gewicht', datum);
    var g = m ? m.gewicht : prev ? prev.gewicht : null;
    $('gewicht-input').value = g === null ? '' : g % 1 ? numDe(g) : de(g);
    [['muskelanteil', 'muskelanteil'], ['fettanteil', 'fettanteil']].forEach(function(f) {
        var last = lastBefore(f[1], datum);
        $(f[0]).value = m && hasPct(m[f[1]]) ? numDe(m[f[1]]) : '';
        $(f[0]).placeholder = last ? de(last[f[1]]) : '–';
    });
    updateWeightMeta();
}

function updateWeightMeta() {
    var datum = $('datum').value || todayIso();
    var prev = lastBefore('gewicht', datum), w = parseNum($('gewicht-input').value);
    $('weightMeta').innerHTML =
        '<span>' + (measurementOn(datum) ? 'Für diesen Tag gespeichert' : prev ? 'Zuletzt <strong>' + de(prev.gewicht) + ' kg</strong>' : 'Noch keine Messung') + '</span>' +
        '<span>BMI <strong>' + (w && settings.groesse ? de(calcBmi(w)) : '–') + '</strong></span>';
}

function stepWeight(delta) {
    var w = parseNum($('gewicht-input').value) || 0;
    $('gewicht-input').value = de(Math.max(0, round1(w + delta)));
    updateWeightMeta();
}

// Prüft Formularwerte. Gibt eine Messung zurück oder zeigt den Grund.
function readMeasurement(datumId, gewichtId, muskelId, fettId) {
    var datum = $(datumId).value, g = parseNum($(gewichtId).value), m = parseNum($(muskelId).value), f = parseNum($(fettId).value);
    if (m === 0) m = null;
    if (f === 0) f = null;
    if (!datum) { toast('Bitte ein Datum wählen.'); return null; }
    if (!(g >= 20 && g <= 400)) { toast('Bitte ein Gewicht zwischen 20 und 400 kg eingeben.'); return null; }
    if ((m !== null && !(m > 0 && m < 100)) || (f !== null && !(f > 0 && f < 100))) { toast('Muskel- und Fettanteil bitte in Prozent eingeben.'); return null; }
    if (!settings.groesse) { toast('Bitte zuerst deine Körpergröße angeben.'); hideEditModal(); switchTab('einstellungen'); return null; }
    return { datum: datum, gewicht: g, muskelanteil: m, fettanteil: f, bmi: calcBmi(g) };
}

function saveMeasurement() {
    var m = readMeasurement('datum', 'gewicht-input', 'muskelanteil', 'fettanteil');
    if (!m) return;
    var before = measurements;
    if (!commit(measurements.filter(function(x) { return x.datum !== m.datum; }).concat(m), exercises)) return;
    loadWeightForm();
    toast('Messung für ' + formatDate(m.datum) + ' gespeichert', function() { commit(before, exercises); loadWeightForm(); });
}

var editingDate = null;
function editMeasurement(datum) {
    var m = measurementOn(datum);
    if (!m) return;
    editingDate = datum;
    $('editDatum').value = m.datum;
    $('editGewicht').value = numDe(m.gewicht);
    $('editMuskelanteil').value = hasPct(m.muskelanteil) ? numDe(m.muskelanteil) : '';
    $('editFettanteil').value = hasPct(m.fettanteil) ? numDe(m.fettanteil) : '';
    $('editModal').classList.add('active');
}
function hideEditModal() { $('editModal').classList.remove('active'); editingDate = null; }
function saveEditedMeasurement() {
    var m = readMeasurement('editDatum', 'editGewicht', 'editMuskelanteil', 'editFettanteil');
    if (!m) return;
    if (m.datum !== editingDate && measurementOn(m.datum)) { toast('Für dieses Datum gibt es schon eine Messung.'); return; }
    var old = editingDate;
    if (!commit(measurements.filter(function(x) { return x.datum !== old; }).concat(m), exercises)) return;
    hideEditModal();
    loadWeightForm();
    toast('Messung aktualisiert');
}
function deleteMeasurement(datum) {
    var gone = measurementOn(datum);
    if (!gone || !commit(measurements.filter(function(m) { return m.datum !== datum; }), exercises)) return;
    loadWeightForm();
    toast('Messung gelöscht', function() {
        if (!measurementOn(datum)) commit(measurements.concat(gone), exercises);
        loadWeightForm();
    });
}

// ==========================================
// TRAINING
// ==========================================
function setExerciseType(typ) {
    ['liegestuetze', 'kniebeugen'].forEach(function(t) { $('ex-' + t).classList.toggle('open', t === typ); });
}
function stepReps(typ, delta) {
    var input = $('reps-' + typ);
    input.value = Math.max(0, (parseInt(input.value, 10) || 0) + delta);
}

function saveExercise(typ) {
    var datum = $('trainingDatum').value;
    var n = typ === 'hanteltraining' ? 1 : parseNum($('reps-' + typ).value);
    if (!datum) { toast('Bitte ein Datum wählen.'); return; }
    if (!(n > 0) || n % 1) { toast('Bitte eine Wiederholungszahl eingeben.'); return; }
    var entry = { id: generateId(), datum: datum, typ: typ, wiederholungen: n, zeitstempel: new Date().toISOString() };
    if (!commit(measurements, [entry].concat(exercises))) return;
    if (typ !== 'hanteltraining') $('reps-' + typ).value = '10';
    toast(typ === 'hanteltraining' ? 'Hanteltraining eingetragen' : n + ' ' + exInfo(typ).name + ' eingetragen',
        function() { commit(measurements, exercises.filter(function(e) { return e.id !== entry.id; })); });
}

function deleteExercise(id) {
    var gone = exercises.filter(function(e) { return e.id === id; });
    hideEditExerciseModal();
    if (!gone.length || !commit(measurements, exercises.filter(function(e) { return e.id !== id; }))) return;
    toast('Einheit gelöscht', function() { commit(measurements, gone.concat(exercises)); });
}

function sumOf(list, typ) {
    return list.reduce(function(s, e) { return e.typ === typ ? s + (e.wiederholungen || 0) : s; }, 0);
}

function unitRow(e) {
    var info = exInfo(e.typ);
    return '<div class="unit ' + info.cls + '"><span class="dot"></span><time>' + formatTime(e.zeitstempel) + '</time>' +
        '<span class="t">' + esc(info.name) + '</span><strong>' + amount(e.typ, e.wiederholungen) + '</strong>' +
        '<button class="icon-btn" data-edit="' + esc(e.id) + '" aria-label="' + esc(info.name) + ' bearbeiten"><svg class="i" viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg></button></div>';
}

function updateDaySummary() {
    var datum = $('trainingDatum').value;
    if (!datum) return;
    var day = exercises.filter(function(e) { return e.datum === datum; }).sort(newestFirst);
    $('sum-liegestuetze').textContent = sumOf(day, 'liegestuetze');
    $('sum-kniebeugen').textContent = sumOf(day, 'kniebeugen');
    $('sum-hanteltraining').textContent = units(sumOf(day, 'hanteltraining'));
    $('dayTitle').textContent = datum === todayIso() ? 'Heute' : formatDateFull(datum);
    $('sessionList').innerHTML = day.length ? day.map(unitRow).join('') : '<div class="empty">Noch keine Einheiten an diesem Tag</div>';
}

function onUnitClick(ev) {
    var edit = ev.target.closest('[data-edit]'), day = ev.target.closest('[data-day]');
    if (edit) editExercise(edit.getAttribute('data-edit'));
    else if (day) day.nextElementSibling.classList.toggle('hidden');
}

var editingExerciseId = null;
function editExercise(id) {
    var ex = exercises.find(function(e) { return e.id === id; });
    if (!ex) return;
    editingExerciseId = id;
    $('editExDatum').value = ex.datum;
    $('editExTyp').value = ex.typ;
    $('editExReps').value = ex.wiederholungen;
    updateEditExLabel();
    $('editExerciseModal').classList.add('active');
}
function updateEditExLabel() {
    $('editExRepsLabel').textContent = $('editExTyp').value === 'hanteltraining' ? 'Einheiten' : 'Wiederholungen';
}
function hideEditExerciseModal() { $('editExerciseModal').classList.remove('active'); editingExerciseId = null; }
function saveEditedExercise() {
    var datum = $('editExDatum').value, typ = $('editExTyp').value, n = parseNum($('editExReps').value), id = editingExerciseId;
    if (!datum || !typ || !(n > 0) || n % 1) { toast('Bitte alle Felder korrekt ausfüllen.'); return; }
    if (!commit(measurements, exercises.map(function(e) {
        return e.id === id ? Object.assign({}, e, { datum: datum, typ: typ, wiederholungen: n }) : e;
    }))) return;
    hideEditExerciseModal();
    toast('Einheit aktualisiert');
}

// ==========================================
// Einstellungen
// ==========================================
var pickedSex = '';
function pickSex(sex) {
    pickedSex = sex;
    $('sexMann').classList.toggle('active', sex === 'mann');
    $('sexFrau').classList.toggle('active', sex === 'frau');
}
function fillSettings() {
    pickSex(settings.geschlecht || '');
    $('groesse').value = settings.groesse ? numDe(settings.groesse) : '';
    $('geburtsjahr').value = settings.geburtsjahr || '';
}
function applySettings(s) {
    settings = s;
    localStorage.setItem('settings', JSON.stringify(settings));
    fillSettings();
}
// Gibt das Jahr zurück, wenn das Alter zwischen 18 und 110 liegen kann, sonst ''
function validBirthYear(v) {
    var y = Number(v), age = todayIso().slice(0, 4) - y;
    return y % 1 === 0 && age >= 18 && age <= 110 ? y : '';
}
function saveSettings() {
    var groesse = parseNum($('groesse').value);
    if (!pickedSex || !(groesse >= 100 && groesse <= 250)) { toast('Bitte Geschlecht und Größe (100 bis 250 cm) angeben.'); return; }
    var jahr = $('geburtsjahr').value.trim();
    if (jahr && !validBirthYear(jahr)) { toast('Bitte das Geburtsjahr vierstellig angeben, z. B. 1975. Die Bereiche gelten ab 18 Jahren.'); return; }
    applySettings({ geschlecht: pickedSex, groesse: groesse, geburtsjahr: validBirthYear(jahr) });
    if (commit(measurements.map(function(m) { return Object.assign({}, m, { bmi: calcBmi(m.gewicht) }); }), exercises)) toast('Einstellungen gespeichert');
}

// ==========================================
// Zeitraum
// ==========================================
var currentTimeRange = 7;
var customRange = null;

function markTimeButton(btn) {
    document.querySelectorAll('.time-btn').forEach(function(b) { b.classList.toggle('active', b === btn); });
}
function setTimeRange(days) {
    currentTimeRange = days;
    customRange = null;
    markTimeButton(document.querySelector('.time-btn[data-days="' + days + '"]'));
    $('customRange').classList.remove('active');
    updateCharts();
}
function toggleCustomRange() {
    if ($('customRange').classList.toggle('active') && !$('dateFrom').value) {
        $('dateTo').value = todayIso();
        $('dateFrom').value = addDays(todayIso(), -30);
    }
}
function applyCustomRange() {
    var from = $('dateFrom').value, to = $('dateTo').value;
    if (!from || !to) { toast('Bitte beide Daten wählen.'); return; }
    if (from > to) { toast('Das Startdatum muss vor dem Enddatum liegen.'); return; }
    customRange = { start: from, end: to };
    markTimeButton($('customBtn'));
    updateCharts();
}
function getDateRange() {
    // Laufendes Jahr: 1. Januar bis heute
    if (!customRange && currentTimeRange === 'ytd') return { start: todayIso().slice(0, 4) + '-01-01', end: todayIso() };
    return customRange || { start: addDays(todayIso(), 1 - currentTimeRange), end: todayIso() };
}
function inRange(list) {
    var r = getDateRange();
    return list.filter(function(x) { return x.datum >= r.start && x.datum <= r.end; }).sort(byDate);
}

// ==========================================
// Ergebnisse
// ==========================================
var BODY = [
    { key: 'Muskel', field: 'muskelanteil', name: 'Muskelanteil', unit: ' %', range: getHealthyMuscleRange },
    { key: 'Fett', field: 'fettanteil', name: 'Fettanteil', unit: ' %', range: getHealthyFatRange },
    { key: 'BMI', field: 'bmi', name: 'BMI', unit: '', range: function() { return { min: 18.5, max: 24.9 }; } }
];

// Richtwerte je Geschlecht und Alter: [Alter bis, von, bis]. Quellen stehen in der README.
var MUSCLE_RANGES = {
    mann: [[39, 33.3, 39.3], [59, 33.1, 39.1], [Infinity, 32.9, 38.9]],
    frau: [[39, 24.3, 30.3], [59, 24.1, 30.1], [Infinity, 23.9, 29.9]]
};
var FAT_RANGES = {
    mann: [[39, 8, 19.9], [59, 11, 21.9], [Infinity, 13, 24.9]],
    frau: [[39, 21, 32.9], [59, 23, 33.9], [Infinity, 24, 35.9]]
};
// Nur das Geburtsjahr ist bekannt: Es zählt das Alter, das im Jahr der Messung erreicht wird
function rangeFor(table, datum) {
    var rows = table[settings.geschlecht];
    if (!rows || !settings.geburtsjahr) return null;
    var age = (parseDate(datum) || todayIso()).slice(0, 4) - settings.geburtsjahr;   // Altdaten können ungültige Datumswerte enthalten
    var row = rows.find(function(x) { return age <= x[0]; });
    return { min: row[1], max: row[2] };
}
function getHealthyMuscleRange(datum) { return rangeFor(MUSCLE_RANGES, datum); }
function getHealthyFatRange(datum) { return rangeFor(FAT_RANGES, datum); }

// Halbkreis: das mittlere Drittel ist immer der gesunde Bereich
function gaugeSvg(value, r) {
    function pt(f, rad) {
        var a = Math.PI * (1 - f);
        return (70 + rad * Math.cos(a)).toFixed(1) + ' ' + (70 - rad * Math.sin(a)).toFixed(1);
    }
    function arc(a, b, color) {
        return '<path d="M' + pt(a, 56) + 'A56 56 0 0 1 ' + pt(b, 56) + '" fill="none" style="stroke:var(' + color + ')" stroke-width="13"/>';
    }
    var svg = '<svg viewBox="0 0 140 84" width="136" aria-hidden="true">';
    if (r) {
        svg += arc(0, 0.323, '--track') + arc(0.343, 0.657, '--ok') + arc(0.677, 1, '--track');
        if (value !== null) {
            var width = r.max - r.min;
            var f = Math.min(0.98, Math.max(0.02, (value - r.min + width) / (3 * width)));
            var p = pt(f, 56).split(' ');
            svg += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9.5" style="fill:var(--marker);stroke:var(--card)" stroke-width="3"/>';
        }
    } else svg += arc(0, 1, '--track');
    return svg + '<text x="70" y="70" text-anchor="middle" font-size="29">' + (value === null ? '–' : de(value)) + '</text></svg>';
}

function healthState(value, r) {
    if (!r) return { cls: '', text: (settings.geschlecht ? 'Geburtsjahr' : 'Geschlecht und Geburtsjahr') + ' in den Einstellungen angeben' };
    var v = round1(value);
    if (v < r.min) return { cls: 'off', text: '↓ ' + de(r.min - v) + ' unter dem Bereich' };
    if (v > r.max) return { cls: 'off', text: '↑ ' + de(v - r.max) + ' über dem Bereich' };
    return { cls: 'ok', text: '✓ Im gesunden Bereich' };
}

function updateBody(b) {
    var measured = measurements.filter(function(m) { return isNum(m[b.field]) && m[b.field] > 0; }).sort(byDate);
    var last = measured[measured.length - 1], r = b.range(last ? last.datum : todayIso());
    $('gauge' + b.key).innerHTML = gaugeSvg(last ? last[b.field] : null, r);
    var html = '<span class="name">' + b.name + '</span>';
    if (last) {
        var st = healthState(last[b.field], r), part = inRange(measured);
        html += '<div class="state ' + st.cls + '">' + st.text + '</div>';
        if (r) html += '<div>Gesund: ' + numDe(r.min) + ' bis ' + numDe(r.max) + b.unit + '</div>';
        html += '<div>Stand ' + formatDateFull(last.datum) + '</div>';
        if (part.length > 1) html += '<div>' + signed(part[part.length - 1][b.field] - part[0][b.field]) + b.unit + ' im Zeitraum</div>';
        html += '<div class="more"><span class="more-open">Verlauf anzeigen</span><span class="more-close">Verlauf schließen</span></div>';
    } else html += '<div>Noch kein Messwert</div>';
    $('info' + b.key).innerHTML = html;

    if ($('card' + b.key).open) {
        var pts = inRange(measured);
        lineChart('chart' + b.key, pts.map(function(m) { return formatDate(m.datum); }), pts.map(function(m) { return m[b.field]; }), b.name, cssColor('--ink'), b.unit, r);
    }
}

function updateCharts() {
    $('ytdBtn').textContent = todayIso().slice(0, 4);
    $('ytdBtn').setAttribute('aria-label', 'Laufendes Jahr ' + todayIso().slice(0, 4));
    if (!$('ergebnisse').classList.contains('active')) return;
    var data = inRange(measurements);
    var last = data[data.length - 1];
    $('weightNow').innerHTML = last ? de(last.gewicht) + ' <small>kg</small>' : '–';
    $('weightDiff').textContent = data.length > 1 ? signed(last.gewicht - data[0].gewicht) + ' kg seit ' + formatDateFull(data[0].datum) : '';
    lineChart('chartGewicht', data.map(function(m) { return formatDate(m.datum); }), data.map(function(m) { return m.gewicht; }), 'Gewicht', cssColor('--w'), ' kg', null);
    BODY.forEach(updateBody);
    Object.keys(EXERCISES).forEach(updateExerciseChart);
}

var charts = {};
function drawChart(id, empty, config) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
    var canvas = $(id), box = canvas.parentNode, note = box.querySelector('.empty');
    if (note) box.removeChild(note);
    canvas.style.display = empty ? 'none' : '';
    if (empty) {
        box.insertAdjacentHTML('beforeend', '<div class="empty">Keine Daten im gewählten Zeitraum</div>');
        return;
    }
    charts[id] = new Chart(canvas.getContext('2d'), config);
}
function axes(yOptions) {
    return {
        y: Object.assign({ grid: { color: cssColor('--line'), drawBorder: false } }, yOptions),
        x: { grid: { display: false }, ticks: { font: { size: 11 }, color: cssColor('--muted'), maxRotation: 0, autoSkip: true, maxTicksLimit: 6 } }
    };
}

function lineChart(id, labels, data, name, color, unit, band) {
    var sets = [{ data: data, borderColor: color, backgroundColor: color + '1F', borderWidth: 2.5, tension: 0.25, fill: !band, pointRadius: data.length > 31 ? 0 : 3, pointHoverRadius: 6, pointBackgroundColor: color }];
    if (band) {
        [band.min, band.max].forEach(function(v, i) {
            sets.push({ data: data.map(function() { return v; }), borderColor: cssColor('--ok'), borderWidth: 1, pointRadius: 0, pointHoverRadius: 0, fill: i ? '-1' : false, backgroundColor: cssColor('--ok') + '26' });
        });
    }
    drawChart(id, !data.length, {
        type: 'line',
        data: { labels: labels, datasets: sets },
        options: {
            responsive: true, maintainAspectRatio: false, animation: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { display: false }, tooltip: {
                displayColors: false,
                filter: function(t) { return t.datasetIndex === 0; },
                callbacks: { label: function(c) { return name + ': ' + de(c.parsed.y) + unit; } }
            } },
            scales: axes({ grace: '10%', ticks: { font: { size: 11 }, color: cssColor('--muted'), maxTicksLimit: 5, callback: function(v) { return numDe(round1(v)); } } })
        }
    });
}

// Bis 120 Tage ein Balken pro Tag, darüber einer pro Monat. Tage ohne Training bleiben leer.
function updateExerciseChart(typ) {
    var info = EXERCISES[typ], list = inRange(exercises).filter(function(e) { return e.typ === typ; });
    var r = getDateRange(), start = r.start, sums = {}, keys = [], monthly = addDays(start, 120) <= r.end;
    if (list.length && customRange && list[0].datum > start) start = list[0].datum;
    if (list.length) for (var d = start; d <= r.end; d = addDays(d, 1)) {
        var k = monthly ? d.slice(0, 7) : d;
        if (!(k in sums)) { sums[k] = 0; keys.push(k); }
    }
    list.forEach(function(e) { sums[monthly ? e.datum.slice(0, 7) : e.datum] += e.wiederholungen || 0; });
    $('total' + info.chart).textContent = amount(typ, sumOf(list, typ));
    $('sub' + info.chart).textContent = monthly ? 'pro Monat' : 'pro Tag';
    drawChart('chart' + info.chart, !list.length, {
        type: 'bar',
        data: {
            labels: keys.map(function(k) { return monthly ? k.slice(5) + '/' + k.slice(2, 4) : formatDate(k); }),
            datasets: [{ data: keys.map(function(k) { return sums[k]; }), backgroundColor: cssColor(info.color), borderRadius: 4, maxBarThickness: 28 }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, animation: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { display: false }, tooltip: { displayColors: false, callbacks: { label: function(c) { return amount(typ, c.parsed.y); } } } },
            scales: axes({ beginAtZero: true, ticks: { font: { size: 11 }, color: cssColor('--muted'), precision: 0, maxTicksLimit: 5 } })
        }
    });
}

// ==========================================
// Daten-Ansicht
// ==========================================
var dataRangeDays = 30;
var MONATE = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];

function switchDataView(view) {
    $('dataViewGewicht').classList.toggle('hidden', view !== 'gewicht');
    $('dataViewTraining').classList.toggle('hidden', view !== 'training');
    $('switchGewicht').classList.toggle('active', view === 'gewicht');
    $('switchTraining').classList.toggle('active', view === 'training');
}
function setDataRange(days) {
    dataRangeDays = days;
    document.querySelectorAll('.range-btn').forEach(function(b) {
        b.classList.toggle('active', parseInt(b.getAttribute('data-range'), 10) === days);
    });
    updateDataTable();
    updateExerciseDataTable();
}
function filterByRange(items) {
    if (!dataRangeDays) return items;
    var cutoff = addDays(todayIso(), -dataRangeDays);
    return items.filter(function(x) { return x.datum >= cutoff; });
}

// items müssen absteigend sortiert sein. Offene Monate bleiben beim Neuzeichnen offen.
function renderMonths(container, all, headHtml, rowsFn, metaFn) {
    var items = filterByRange(all);
    if (!items.length) {
        container.innerHTML = '<div class="card empty">' + (all.length ? 'Keine Einträge im gewählten Zeitraum. Unter „Alle“ stehen ' + all.length + ' ältere.' : 'Noch keine Einträge gespeichert') + '</div>';
        return;
    }
    var known = {};
    container.querySelectorAll('details').forEach(function(d) { known[d.getAttribute('data-key')] = d.open; });
    var groups = [];
    items.forEach(function(x) {
        var key = x.datum.slice(0, 7), g = groups[groups.length - 1];
        if (!g || g.key !== key) { g = { key: key, items: [] }; groups.push(g); }
        g.items.push(x);
    });
    container.innerHTML = groups.map(function(g, i) {
        var open = g.key in known ? known[g.key] : i === 0;
        return '<details class="card month" data-key="' + g.key + '"' + (open ? ' open' : '') + '><summary><span><strong>' +
            MONATE[g.key.slice(5) - 1] + ' ' + g.key.slice(0, 4) + '</strong><span class="hint">' + metaFn(g.items) + '</span></span>' +
            '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7l-7 7"/></svg></summary>' + headHtml + rowsFn(g.items) + '</details>';
    }).join('');
}

// Gemessener Wert normal, fortgeschriebener Wert grau, sonst Strich
function pctCell(value, carried) {
    if (hasPct(value)) return '<span>' + de(value) + ' %</span>';
    if (isNum(carried)) return '<span class="carried" title="Fortgeschrieben vom letzten Messwert">' + de(carried) + ' %</span>';
    return '<span>–</span>';
}

// Einträge mit ungültigem Datum (z. B. 2025-09-292) bleiben erhalten und lassen sich hier korrigieren
function updateBadDates() {
    function bad(x) { return !parseDate(x.datum); }
    function row(x, text, fn, key) {
        return '<div class="unit"><span class="t">„' + esc(x.datum) + '“, ' + esc(text) + '</span><button class="btn" style="width:auto" data-key="' + esc(key) + '" onclick="' + fn + '(this.dataset.key)">Korrigieren</button></div>';
    }
    var html = measurements.filter(bad).map(function(m) { return row(m, de(m.gewicht) + ' kg', 'editMeasurement', m.datum); }).join('') +
        exercises.filter(bad).map(function(e) { return row(e, amount(e.typ, e.wiederholungen) + ' ' + exInfo(e.typ).name, 'editExercise', e.id); }).join('');
    $('badDates').classList.toggle('hidden', !html);
    $('badDates').innerHTML = '<strong>Ungültiges Datum</strong>' + html;
}

function updateDataTable() {
    updateBadDates();
    var carried = {}, muskel = null, fett = null;
    measurements.slice().sort(byDate).forEach(function(m) {
        if (hasPct(m.muskelanteil)) muskel = m.muskelanteil;
        if (hasPct(m.fettanteil)) fett = m.fettanteil;
        carried[m.datum] = { muskel: muskel, fett: fett };
    });
    renderMonths($('dataTableContainer'), measurements.slice().sort(byDate).reverse(),
        '<div class="grid g th"><span>Tag</span><span>Gewicht</span><span>Muskel</span><span>Fett</span><span>BMI</span></div>',
        function(list) {
            return list.map(function(m) {
                var c = carried[m.datum];
                return '<button class="grid g" data-day="' + esc(m.datum) + '"><span>' + formatDate(m.datum) + '</span><strong>' + de(m.gewicht) + ' kg</strong>' +
                    pctCell(m.muskelanteil, c.muskel) + pctCell(m.fettanteil, c.fett) + '<span>' + (m.bmi ? de(m.bmi) : '–') + '</span></button>' +
                    '<div class="btn-row row-actions hidden"><button class="btn" data-edit="' + esc(m.datum) + '">Bearbeiten</button><button class="btn btn-danger" data-del="' + esc(m.datum) + '">Löschen</button></div>';
            }).join('');
        },
        function(list) {
            var avg = list.reduce(function(s, m) { return s + m.gewicht; }, 0) / list.length;
            return list.length + (list.length === 1 ? ' Eintrag' : ' Einträge') + ', Ø ' + de(avg) + ' kg';
        });
}
function onMeasurementClick(ev) {
    var t = ev.target, edit = t.closest('[data-edit]'), del = t.closest('[data-del]'), day = t.closest('[data-day]');
    if (edit) editMeasurement(edit.getAttribute('data-edit'));
    else if (del) deleteMeasurement(del.getAttribute('data-del'));
    else if (day) day.nextElementSibling.classList.toggle('hidden');
}

function updateExerciseDataTable() {
    updateBadDates();
    renderMonths($('exerciseTableContainer'), exercises.slice().sort(newestFirst),
        '<div class="grid t th"><span>Tag</span><span>Liegestütze</span><span>Kniebeugen</span><span>Hanteln</span></div>',
        function(list) {
            var days = [];
            list.forEach(function(e) {
                var d = days[days.length - 1];
                if (!d || d.datum !== e.datum) { d = { datum: e.datum, items: [] }; days.push(d); }
                d.items.push(e);
            });
            return days.map(function(d) {
                return '<button class="grid t" data-day="' + esc(d.datum) + '"><span>' + formatDate(d.datum) + '</span>' +
                    Object.keys(EXERCISES).map(function(t) { return '<strong>' + (sumOf(d.items, t) || '–') + '</strong>'; }).join('') +
                    '</button><div class="hidden">' + d.items.map(unitRow).join('') + '</div>';
            }).join('');
        },
        function(list) {
            return sumOf(list, 'liegestuetze') + ' Liegest., ' + sumOf(list, 'kniebeugen') + ' Knieb., ' + sumOf(list, 'hanteltraining') + ' Hanteln';
        });
}

// ==========================================
// Alle Daten löschen
// ==========================================
function showDeleteModal() { $('deleteModal').classList.add('active'); }
function hideDeleteModal() { $('deleteModal').classList.remove('active'); }
function confirmDeleteAllData() {
    hideDeleteModal();
    if (commit([], [])) { loadWeightForm(); toast('Alle Daten wurden gelöscht'); }
}

// ==========================================
// Export: immer alles in einer Datei, Gewicht und sämtliche Trainings
// ==========================================
function csvVal(v) { return v === null || v === undefined ? '' : v; }
function csvLine(values) {
    return values.map(function(v) {
        v = String(csvVal(v));
        return /[",;\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }).join(',') + '\n';
}
function buildCsv() {
    return csvLine(['Datum', 'Gewicht (kg)', 'Muskelanteil (%)', 'Fettanteil (%)', 'BMI', 'Typ', 'Wiederholungen', 'Zeitstempel', 'ID']) +
        measurements.map(function(m) { return csvLine([m.datum, m.gewicht, m.muskelanteil, m.fettanteil, m.bmi, '', '', '', '']); }).join('') +
        exercises.map(function(e) { return csvLine([e.datum, '', '', '', '', e.typ, e.wiederholungen, e.zeitstempel, e.id]); }).join('');
}
// Liest die fertige Datei testweise wieder ein: Jeder gespeicherte Eintrag muss darin stehen
function csvIsComplete(csv) {
    var p = parseImport(csv);
    if (!p || p.total !== measurements.length + exercises.length) return false;
    var r = mergeImport(p, false);
    return r.added === 0 && r.conflicts.length === 0;
}
function exportAll() {
    if (!measurements.length && !exercises.length) { toast('Keine Daten vorhanden.'); return; }
    var csv = buildCsv();
    if (!csvIsComplete(csv)) { toast('Export abgebrochen, die Datei wäre unvollständig. Bitte unter Einstellungen „Jetzt sichern“ nutzen.'); return; }
    var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = 'trackapp_alle_daten_' + todayIso() + '.csv';
    a.click();
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    toast('Exportiert: ' + measurements.length + ' Messungen und ' + exercises.length + ' Trainingseinheiten');
}

// ==========================================
// Import: lesen -> prüfen -> anzeigen -> erst dann speichern
// Regel: Ein Import löscht nie etwas, und jede Zeile taucht in der Zählung auf.
// ==========================================
function parseDate(s) {
    s = String(s || '').trim();
    var p = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s), y, m, d;
    if (p) { y = +p[1]; m = +p[2]; d = +p[3]; }
    else {
        p = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/.exec(s);
        if (!p) return null;
        d = +p[1]; m = +p[2]; y = +p[3] + (p[3].length === 2 ? 2000 : 0);
    }
    var t = new Date(y, m - 1, d);
    return y >= 1950 && y <= 2100 && t.getMonth() === m - 1 && t.getDate() === d ? isoOf(t) : null;
}
function parseTyp(s) {
    s = String(s || '').trim().toLowerCase();
    return /liegest/.test(s) ? 'liegestuetze' : /kniebeug/.test(s) ? 'kniebeugen' : /hantel/.test(s) ? 'hanteltraining' : null;
}
function splitCsvLine(line, sep) {
    var out = [], cur = '', quoted = false;
    for (var i = 0; i < line.length; i++) {
        var c = line[i];
        if (c === '"') { if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted; }
        else if (c === sep && !quoted) { out.push(cur.trim()); cur = ''; }
        else cur += c;
    }
    out.push(cur.trim());
    return out;
}

// raw: Felder als Text oder Zahl. Schreibt nach res.
function addMeasurement(res, raw, where) {
    res.total++;
    var datum = parseDate(raw.datum), g = parseNum(raw.gewicht);
    if (!datum) { res.errors.push({ text: where + ': Datum „' + csvVal(raw.datum) + '“ nicht lesbar (' + csvVal(raw.gewicht) + ' kg)', raw: raw, where: where, add: addMeasurement }); return; }
    if (!(g >= 20 && g <= 400)) { res.errors.push({ text: where + ': Gewicht „' + csvVal(raw.gewicht) + '“ nicht lesbar' }); return; }
    function pct(v, name) {
        var n = parseNum(v);
        if (n === null || n === 0) return null;
        if (n > 0 && n < 100) return n;
        res.notes.push(where + ': ' + name + ' „' + v + '“ nicht lesbar, Gewicht wird übernommen');
        return null;
    }
    var bmi = parseNum(raw.bmi);
    // Fehlende Muskel-/Fettwerte bleiben leer und werden nicht als Messwert erfunden
    res.measurements.push({ datum: datum, gewicht: g, muskelanteil: pct(raw.muskelanteil, 'Muskelanteil'), fettanteil: pct(raw.fettanteil, 'Fettanteil'), bmi: bmi > 0 ? bmi : 0 });
}
function addExercise(res, raw, where) {
    res.total++;
    var datum = parseDate(raw.datum), typ = parseTyp(raw.typ), n = parseNum(raw.wiederholungen);
    if (!datum) { res.errors.push({ text: where + ': Datum „' + csvVal(raw.datum) + '“ nicht lesbar (' + csvVal(raw.wiederholungen) + ' ' + csvVal(raw.typ) + ')', raw: raw, where: where, add: addExercise }); return; }
    if (!typ) { res.errors.push({ text: where + ': Übung „' + csvVal(raw.typ) + '“ unbekannt' }); return; }
    if (!(n > 0) || n % 1) { res.errors.push({ text: where + ': Wiederholungen „' + csvVal(raw.wiederholungen) + '“ nicht lesbar' }); return; }
    var ts = raw.zeitstempel && !isNaN(new Date(raw.zeitstempel)) ? String(raw.zeitstempel) : null;
    res.exercises.push({ id: raw.id ? String(raw.id) : '', datum: datum, typ: typ, wiederholungen: n, zeitstempel: ts });
}

var COLUMNS = [['id', /^id$/], ['datum', /datum|^date$|^tag$/], ['gewicht', /gewicht|weight/], ['muskelanteil', /muskel/], ['fettanteil', /fett/], ['bmi', /bmi/],
    ['typ', /^typ$|übung|uebung/], ['wiederholungen', /wiederhol|wdh|einheiten/], ['zeitstempel', /zeit/]];

function parseImport(text) {
    var res = { measurements: [], exercises: [], settings: null, errors: [], notes: [], total: 0, hasWeight: true, hasTraining: true };
    text = text.replace(/^\uFEFF/, '');
    if (/^\s*[{\[]/.test(text)) {
        var data;
        try { data = JSON.parse(text); } catch (e) { return null; }
        if (Array.isArray(data)) data = { measurements: data };
        if (!Array.isArray(data.measurements) && !Array.isArray(data.exercises)) return null;
        (data.measurements || []).forEach(function(m, i) { addMeasurement(res, m || {}, 'Messung ' + (i + 1)); });
        (data.exercises || []).forEach(function(x, i) { addExercise(res, x || {}, 'Training ' + (i + 1)); });
        if (data.settings && typeof data.settings === 'object') res.settings = data.settings;
        return res;
    }
    var lines = text.split(/\r\n|\n|\r/), first = 0;
    while (first < lines.length && !lines[first].trim()) first++;
    if (first === lines.length) return null;
    var sep = [';', '\t', ','].find(function(s) { return lines[first].indexOf(s) >= 0; });
    if (!sep) return null;
    var head = splitCsvLine(lines[first], sep), cols;
    if (parseDate(head[0])) cols = ['datum', 'gewicht', 'muskelanteil', 'fettanteil', 'bmi'];            // ohne Kopfzeile
    else if (parseDate(head[1])) cols = ['id', 'datum', 'typ', 'wiederholungen', 'zeitstempel'];
    else {
        cols = head.map(function(h) {
            var c = COLUMNS.find(function(c) { return c[1].test(h.toLowerCase()); });
            return c ? c[0] : '';
        });
        first++;
    }
    var training = cols.indexOf('typ') >= 0 && cols.indexOf('wiederholungen') >= 0;
    var weight = cols.indexOf('gewicht') >= 0;
    if (cols.indexOf('datum') < 0 || (!training && !weight)) return null;
    res.hasWeight = weight;
    res.hasTraining = training;
    for (var i = first; i < lines.length; i++) {
        if (!lines[i].replace(/[;,\t\s]/g, '')) continue;
        var parts = splitCsvLine(lines[i], sep), raw = {}, where = 'Zeile ' + (i + 1);
        if (parts.slice(cols.length).some(Boolean)) { res.total++; res.errors.push({ text: where + ': mehr Spalten als in der Kopfzeile' }); continue; }
        cols.forEach(function(c, k) { if (c && !(c in raw)) raw[c] = parts[k]; });
        // Gemeinsame Datei: Zeilen mit Übung oder Wiederholungen sind Training, alle anderen Messungen
        var isTraining = training && (!weight || raw.typ || raw.wiederholungen);
        if (isTraining) addExercise(res, raw, where);
        if (!isTraining || raw.gewicht) addMeasurement(res, raw, where);
    }
    return res;
}

// Mischt die Datei in Kopien der vorhandenen Daten.
// useFile: bei Abweichungen gelten die Werte aus der Datei, sonst die vorhandenen.
function mergeImport(parsed, useFile) {
    var m = measurements.slice(), e = exercises.slice(), out = { added: 0, same: 0, filled: 0, conflicts: [] };
    var byDatum = {}, byId = {}, content = {}, used = {};
    m.forEach(function(x, i) { byDatum[x.datum] = i; });

    parsed.measurements.forEach(function(n) {
        if (!(n.datum in byDatum)) {
            byDatum[n.datum] = m.length;
            m.push(Object.assign({}, n, settings.groesse ? { bmi: calcBmi(n.gewicht) } : {}));
            out.added++;
            return;
        }
        var i = byDatum[n.datum], old = m[i], next = Object.assign({}, old), diff = [], filled = false;
        [['gewicht', 'kg'], ['muskelanteil', '% Muskel'], ['fettanteil', '% Fett']].forEach(function(f) {
            var k = f[0];
            if (n[k] === null) return;                    // leere Felder überschreiben nichts
            if (!hasPct(old[k])) { next[k] = n[k]; filled = true; }
            else if (old[k] !== n[k]) { diff.push(numDe(old[k]) + ' → ' + numDe(n[k]) + ' ' + f[1]); if (useFile) next[k] = n[k]; }
        });
        if (next.gewicht !== old.gewicht) next.bmi = settings.groesse ? calcBmi(next.gewicht) : n.bmi;
        m[i] = next;
        if (diff.length) out.conflicts.push(formatDateFull(n.datum) + ': ' + diff.join(', '));
        else if (filled) out.filled++;
        else out.same++;
    });

    function key(x) { return x.datum + '|' + x.typ + '|' + x.wiederholungen; }
    e.forEach(function(x, i) { byId[x.id] = i; (content[key(x)] = content[key(x)] || []).push(i); });
    var existing = e.length;
    // Zuerst Einträge mit bekannter ID, damit sie nicht doppelt zugeordnet werden
    var rest = parsed.exercises.filter(function(n) {
        if (!n.id || !(n.id in byId)) return true;
        var i = byId[n.id], old = e[i];
        used[i] = true;
        if (key(old) === key(n)) { out.same++; return false; }
        out.conflicts.push(formatDateFull(old.datum) + ' ' + amount(old.typ, old.wiederholungen) + ' ' + exInfo(old.typ).name + ' → ' + formatDateFull(n.datum) + ' ' + amount(n.typ, n.wiederholungen) + ' ' + exInfo(n.typ).name);
        if (useFile) e[i] = Object.assign({}, old, { datum: n.datum, typ: n.typ, wiederholungen: n.wiederholungen });
        return false;
    });
    rest.forEach(function(n) {
        // Ohne passende ID: gleicher Inhalt und gleiche Uhrzeit gilt als vorhanden. Jeder Eintrag zählt nur einmal.
        var hit = (content[key(n)] || []).find(function(i) {
            return !used[i] && (n.zeitstempel ? e[i].zeitstempel === n.zeitstempel : !n.id);
        });
        if (hit !== undefined) { used[hit] = true; out.same++; return; }
        var twin = n.id && n.id in byId ? e[byId[n.id]] : null;
        if (twin && key(twin) === key(n) && twin.zeitstempel === n.zeitstempel) { out.same++; return; }   // steht in zwei gewählten Dateien
        // Dieselbe neue ID mit anderem Inhalt: beide behalten, die zweite bekommt eine eigene ID
        var id = n.id && !(n.id in byId) ? n.id : generateId();
        byId[id] = e.length;
        e.push(Object.assign({}, n, { id: id }));
        out.added++;
    });
    out.measurements = m;
    out.exercises = e;
    return out;
}

var pendingImport = null, pendingUseFile = false;

function decodeText(buffer) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
    catch (e) { return new TextDecoder('windows-1252').decode(buffer); }   // z. B. aus Excel
}
// Mehrere Dateien (z. B. alte Gewichts- und Trainings-CSV) werden zusammen geprüft und übernommen
function importFile(event) {
    var files = Array.prototype.slice.call(event.target.files);
    if (!files.length) return;
    Promise.all(files.map(function(f) { return new Response(f).arrayBuffer(); })).then(function(buffers) {
        var all = null;
        for (var i = 0; i < files.length; i++) {
            var p = parseImport(decodeText(buffers[i]));
            if (!p) { toast('„' + files[i].name + '“ nicht erkannt. Es wurde nichts geändert.'); return; }
            if (!all) { all = p; continue; }
            ['measurements', 'exercises', 'errors', 'notes'].forEach(function(k) { all[k] = all[k].concat(p[k]); });
            all.total += p.total;
            all.settings = all.settings || p.settings;
            all.hasWeight = all.hasWeight || p.hasWeight;
            all.hasTraining = all.hasTraining || p.hasTraining;
        }
        showImport(all);
    }).catch(function() { toast('Die Datei konnte nicht gelesen werden.'); });
    event.target.value = '';
}

function showImport(parsed) {
    if (!parsed || !parsed.total) { toast('Datei nicht erkannt. Es wurde nichts geändert.'); return; }
    pendingImport = parsed;
    pendingUseFile = false;
    renderImport();
    $('importModal').classList.add('active');
}
function listHtml(items) {
    return '<div class="list">' + items.map(function(t) { return '<div>' + esc(t) + '</div>'; }).join('') + '</div>';
}
function countRow(label, n, cls) { return '<div class="count ' + (cls || '') + '"><span>' + label + '</span><span>' + n + '</span></div>'; }

function renderImport() {
    var p = pendingImport, r = mergeImport(p, pendingUseFile), changes = r.added || r.filled || (pendingUseFile && r.conflicts.length) || takesSettings(p);
    var html = '<h2>Import prüfen</h2>' +
        countRow('Neu', r.added) + countRow('Schon vorhanden', r.same) + countRow('Fehlende Werte ergänzt', r.filled) +
        countRow('Abweichend', r.conflicts.length) + countRow('Nicht lesbar', p.errors.length) +
        countRow('Einträge in der Datei', p.total, 'sum') +
        '<p class="hint">Lesbar: ' + p.measurements.length + ' Messungen, ' + p.exercises.length + ' Trainingseinheiten</p>';
    if (!p.hasTraining) html += '<p style="margin:10px 0 0"><strong>Diese Datei enthält nur Gewichtsdaten.</strong> Liegestütze, Kniebeugen und Hanteltraining stehen in der Datei „trainingsdaten_…“. Du kannst beide Dateien zusammen auswählen.</p>';
    else if (!p.hasWeight) html += '<p style="margin:10px 0 0"><strong>Diese Datei enthält nur Trainingsdaten.</strong> Die Messungen stehen in der Datei „gewichtsdaten_…“. Du kannst beide Dateien zusammen auswählen.</p>';
    if (r.conflicts.length) {
        html += '<p style="margin:14px 0 8px"><strong>Abweichende Einträge</strong> (vorhanden → Datei). Welche Werte sollen gelten?</p>' +
            '<div class="seg"><button class="' + (pendingUseFile ? '' : 'active') + '" onclick="chooseImport(false)">Vorhandene behalten</button>' +
            '<button class="' + (pendingUseFile ? 'active' : '') + '" onclick="chooseImport(true)">Aus der Datei</button></div>' + listHtml(r.conflicts);
    }
    var fixable = p.errors.filter(function(e) { return e.add; }), lost = p.errors.filter(function(e) { return !e.add; });
    if (fixable.length) html += '<p style="margin:14px 0 8px"><strong>Datum korrigieren</strong>, sonst fehlt der Eintrag nach dem Import</p>' +
        fixable.map(function(e) {
            var i = p.errors.indexOf(e);
            return '<div class="list">' + esc(e.text) + '<div class="btn-row"><input type="date" class="date" id="fix' + i + '" aria-label="Richtiges Datum">' +
                '<button class="btn" onclick="fixImportDate(' + i + ')">Datum setzen</button></div></div>';
        }).join('');
    if (lost.length) html += '<p style="margin:14px 0 0"><strong>Nicht lesbar, wird nicht übernommen</strong></p>' + listHtml(lost.map(function(e) { return e.text; }));
    if (p.notes.length) html += '<p style="margin:14px 0 0"><strong>Hinweise</strong></p>' + listHtml(p.notes);
    html += '<div class="btn-row"><button class="btn" onclick="closeImport()">' + (changes ? 'Abbrechen' : 'Schließen') + '</button>' +
        (changes ? '<button class="btn btn-main" onclick="confirmImport()">Übernehmen</button>' : '<span class="hint">Nichts zu übernehmen</span>') + '</div>';
    $('importSheet').innerHTML = html;
}
function fixImportDate(i) {
    var e = pendingImport.errors[i], datum = $('fix' + i).value;
    if (!datum) { toast('Bitte ein Datum wählen.'); return; }
    pendingImport.errors.splice(i, 1);
    pendingImport.total--;                                 // add zählt den Eintrag erneut
    e.add(pendingImport, Object.assign({}, e.raw, { datum: datum }), e.where);
    renderImport();
}
function chooseImport(useFile) { pendingUseFile = useFile; renderImport(); }
function closeImport() { $('importModal').classList.remove('active'); pendingImport = null; }
function takesSettings(p) {
    return !!(p.settings && !settings.geschlecht && !settings.groesse && (p.settings.geschlecht || p.settings.groesse));
}

var importUndo = null;
function confirmImport() {
    var before = { m: measurements, e: exercises, s: settings }, p = pendingImport;
    if (takesSettings(p)) applySettings({ geschlecht: p.settings.geschlecht || '', groesse: Number(p.settings.groesse) || '', geburtsjahr: validBirthYear(p.settings.geburtsjahr) });
    var r = mergeImport(p, pendingUseFile);
    if (!commit(r.measurements, r.exercises)) { applySettings(before.s); closeImport(); return; }
    // Nachzählen, was wirklich im Speicher steht
    var savedM = JSON.parse(localStorage.getItem('measurements')).length, savedE = JSON.parse(localStorage.getItem('exercises')).length;
    importUndo = before;
    pendingImport = null;
    loadWeightForm();
    checkLegacy();
    $('importSheet').innerHTML = '<h2>Import abgeschlossen</h2><p>Im Speicher nachgezählt:</p>' +
        countRow('Messungen', before.m.length + ' → ' + savedM) + countRow('Trainingseinheiten', before.e.length + ' → ' + savedE) +
        '<div class="btn-row"><button class="btn" onclick="undoImport()">Rückgängig</button><button class="btn btn-main" onclick="closeImport()">Fertig</button></div>';
}
function undoImport() {
    applySettings(importUndo.s);
    if (commit(importUndo.m, importUndo.e)) toast('Import rückgängig gemacht');
    closeImport();
    loadWeightForm();
    checkLegacy();
}

// Die allererste App-Version (Oktober 2025) speicherte unter "healthData".
// Liegt dort noch etwas, das hier fehlt, bietet die App den Import an. Der alte Eintrag bleibt stehen.
function parseLegacy() {
    try { return parseImport(localStorage.getItem('healthData') || ''); } catch (e) { return null; }
}
function checkLegacy() {
    var p = parseLegacy();
    $('legacyBtn').classList.toggle('hidden', !(p && mergeImport(p, false).added));
}
function importLegacy() { showImport(parseLegacy()); }

// ==========================================
// Datensicherung (alles in einer JSON-Datei)
// ==========================================
var BACKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

function checkBackupReminder() {
    if (measurements.length === 0 && exercises.length === 0) return;
    var now = Date.now();
    var lastBackup = parseInt(localStorage.getItem('lastBackup') || '0', 10);
    var lastPrompt = parseInt(localStorage.getItem('lastBackupPrompt') || '0', 10);
    if (now - lastBackup < BACKUP_INTERVAL_MS) return;
    if (now - lastPrompt < BACKUP_INTERVAL_MS) return;
    var text = lastBackup
        ? 'Deine letzte Sicherung war am ' + new Date(lastBackup).toLocaleDateString('de-DE') + '. Möchtest du deine Daten jetzt sichern?'
        : 'Du hast noch keine Sicherung erstellt. Wenn die App gelöscht wird, sind alle Einträge verloren. Möchtest du deine Daten jetzt sichern?';
    document.getElementById('backupModalText').textContent = text;
    document.getElementById('backupModal').classList.add('active');
}

function hideBackupModal() {
    document.getElementById('backupModal').classList.remove('active');
}

function postponeBackup() {
    localStorage.setItem('lastBackupPrompt', String(Date.now()));
    hideBackupModal();
}

function updateLastBackupInfo() {
    var el = document.getElementById('lastBackupInfo');
    if (!el) return;
    var lastBackup = parseInt(localStorage.getItem('lastBackup') || '0', 10);
    el.textContent = lastBackup
        ? 'Letzte Sicherung: ' + new Date(lastBackup).toLocaleDateString('de-DE')
        : 'Noch keine Sicherung erstellt';
}

function markBackupDone() {
    localStorage.setItem('lastBackup', String(Date.now()));
    localStorage.setItem('lastBackupPrompt', String(Date.now()));
    updateLastBackupInfo();
}

function createBackup() {
    var data = {
        app: 'gesundheitstracker',
        version: 1,
        erstellt: new Date().toISOString(),
        measurements: measurements,
        exercises: exercises,
        settings: settings
    };
    var json = JSON.stringify(data, null, 2);
    var filename = 'gesundheitstracker_sicherung_' + new Date().toISOString().split('T')[0] + '.json';
    var file = null;
    try { file = new File([json], filename, { type: 'application/json' }); } catch (e) { file = null; }

    // Auf dem Handy: Teilen-Menü öffnen ("In Dateien sichern", iCloud, Drive, Mail ...)
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Gesundheitstracker Sicherung' })
            .then(markBackupDone)
            .catch(function(err) {
                if (err && err.name === 'AbortError') return; // abgebrochen: nicht als gesichert zählen
                downloadBackup(json, filename);
            });
        return;
    }
    downloadBackup(json, filename);
}

function downloadBackup(json, filename) {
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
    markBackupDone();
}
