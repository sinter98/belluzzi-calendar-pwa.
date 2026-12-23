import { analizza } from './parser.js';
import { leggiFile } from './lettori.js';
import * as db from './db.js';
import { creaIcs } from './ics.js';

const $ = id => document.getElementById(id);
// crea elementi senza innerHTML: il testo dei documenti non viene mai eseguito
const el = (tag, props = {}, ...figli) => { const n = Object.assign(document.createElement(tag), props); n.append(...figli); return n; };
const locale = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ita = d => d.split('-').reverse().join('/');

let eventi = [], mese = new Date(), giornoScelto = '';
mese.setDate(1);

async function elabora(nome, testo, file) {
  if (!testo.trim()) throw new Error('Nessun testo leggibile');
  const ris = analizza(testo, locale(new Date()));
  const doc = { id: crypto.randomUUID(), nome, numero: ris.numero, oggetto: ris.oggetto, testo, file, caricato: Date.now() };
  await db.salva('documenti', doc);
  revisione(doc, ris.eventi);
  await mostraDocumenti();
}

// L'utente controlla le date trovate prima di salvarle
function revisione(doc, trovati) {
  const box = el('fieldset', {}, el('legend', { textContent: `${doc.nome}: ${trovati.length} eventi trovati` }));
  if (!trovati.length) box.append(el('p', { textContent: 'Nessuna data riconosciuta: aggiungi l’evento a mano con “+ Evento”.' }));
  const righe = trovati.map(e => {
    const scelta = el('input', { type: 'checkbox', checked: true });
    const titolo = el('input', { value: e.titolo, ariaLabel: 'Titolo' });
    const data = el('input', { type: 'date', value: e.data, ariaLabel: 'Data' });
    const fine = e.dataFine ? ` → ${ita(e.dataFine)}` : '';
    box.append(el('div', { className: 'proposta' }, scelta, el('div', {}, titolo, data,
      el('span', { textContent: `${fine} ${e.ora}${e.oraFine ? '–' + e.oraFine : ''} ${e.luogo}` }),
      el('small', { textContent: e.contesto }))));
    return { e, scelta, titolo, data };
  });
  box.append(el('button', { textContent: 'Aggiungi al calendario', onclick: async () => {
    let doppioni = 0;
    for (const r of righe.filter(r => r.scelta.checked && r.data.value)) {
      const nuovo = { ...r.e, id: crypto.randomUUID(), titolo: r.titolo.value, data: r.data.value, documento: doc.id };
      if (eventi.some(x => x.data === nuovo.data && x.ora === nuovo.ora && x.titolo === nuovo.titolo)) { doppioni++; continue; }
      await db.salva('eventi', nuovo);
      eventi.push(nuovo);
      mese = new Date(nuovo.data + 'T00:00'); mese.setDate(1);
    }
    box.remove();
    $('stato').textContent = doppioni ? `Salvato. ${doppioni} già presenti, ignorati.` : 'Eventi salvati.';
    mostraCalendario();
  } }));
  $('revisione').append(box);
}

const filtrati = () => eventi.filter(e => !$('filtro').value || !e.destinatari?.length || e.destinatari.includes($('filtro').value));
const nelGiorno = (e, g) => e.data <= g && g <= (e.dataFine || e.data);

function mostraCalendario() {
  const a = mese.getFullYear(), m = mese.getMonth();
  $('mese').textContent = mese.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const griglia = $('griglia');
  griglia.replaceChildren(...['Lu','Ma','Me','Gi','Ve','Sa','Do'].map(t => el('b', { textContent: t })));
  for (let i = 0; i < (new Date(a, m, 1).getDay() + 6) % 7; i++) griglia.append(el('span'));
  for (let g = 1; g <= new Date(a, m + 1, 0).getDate(); g++) {
    const iso = locale(new Date(a, m, g));
    const n = filtrati().filter(e => nelGiorno(e, iso)).length;
    griglia.append(el('button', {
      className: [n && 'pieno', iso === locale(new Date()) && 'oggi', iso === giornoScelto && 'scelto'].filter(Boolean).join(' '),
      onclick: () => { giornoScelto = giornoScelto === iso ? '' : iso; mostraCalendario(); },
    }, String(g), el('i', { textContent: n ? '•'.repeat(Math.min(n, 3)) : '' })));
  }
  const primo = locale(mese), ultimo = locale(new Date(a, m + 1, 0));
  const lista = filtrati()
    .filter(e => giornoScelto ? nelGiorno(e, giornoScelto) : e.data <= ultimo && (e.dataFine || e.data) >= primo)
    .sort((x, y) => (x.data + x.ora).localeCompare(y.data + y.ora));
  $('elenco').replaceChildren(...(lista.length ? lista.map(e => el('li', {}, el('button', { onclick: () => modifica(e) },
    el('b', { textContent: ita(e.data) + (e.dataFine ? ' → ' + ita(e.dataFine) : '') + (e.ora ? ' ore ' + e.ora : '') }),
    ' ' + e.titolo + (e.luogo ? ` (${e.luogo})` : '')))) : [el('li', { textContent: 'Nessun evento.' })]));
}

async function mostraDocumenti() {
  const docs = (await db.tutti('documenti')).sort((a, b) => b.caricato - a.caricato);
  $('documenti').replaceChildren(...docs.map(d => el('li', {},
    el('a', { textContent: d.nome, href: URL.createObjectURL(d.file || new Blob([d.testo], { type: 'text/plain;charset=utf-8' })), download: d.nome }),
    d.numero ? ` · circ. n. ${d.numero}` : '',
    el('button', { textContent: 'Rileggi', onclick: () => revisione(d, analizza(d.testo, locale(new Date(d.caricato))).eventi) }),
    el('button', { textContent: 'Elimina', onclick: async () => {
      if (!confirm(`Eliminare ${d.nome}? Gli eventi salvati restano.`)) return;
      await db.elimina('documenti', d.id); mostraDocumenti();
    } }))));
}

function modifica(e) {
  const f = $('modulo');
  f.reset();
  for (const k of ['titolo','data','dataFine','ora','oraFine','luogo']) f.elements[k].value = e[k] || '';
  $('contesto').textContent = e.contesto || '';
  $('elimina').hidden = !e.id;
  $('dialogo').returnValue = '';
  $('dialogo').onclose = async () => {
    const azione = $('dialogo').returnValue;
    if (azione === 'elimina') { await db.elimina('eventi', e.id); eventi = eventi.filter(x => x.id !== e.id); }
    if (azione === 'salva') {
      const nuovo = { destinatari: [], ...e, ...Object.fromEntries(new FormData(f)), id: e.id || crypto.randomUUID() };
      if (nuovo.dataFine && nuovo.dataFine < nuovo.data) nuovo.dataFine = '';
      await db.salva('eventi', nuovo);
      eventi = [...eventi.filter(x => x.id !== nuovo.id), nuovo];
    }
    mostraCalendario();
  };
  $('dialogo').showModal();
}

async function carica(files) {
  for (const file of files) {
    $('stato').textContent = `Lettura di ${file.name}…`;
    try { await elabora(file.name, await leggiFile(file), file); $('stato').textContent = `${file.name}: controlla gli eventi qui sotto.`; }
    catch (err) { $('stato').textContent = `${file.name}: ${err.message}`; }
  }
}

$('file').onchange = async e => { await carica([...e.target.files]); e.target.value = ''; };
$('zona').ondragover = e => e.preventDefault();
$('zona').ondrop = e => { e.preventDefault(); carica([...e.dataTransfer.files]); };
$('analizza-mail').onclick = async () => {
  try { await elabora(`mail-${locale(new Date())}.txt`, $('mail').value); $('mail').value = ''; $('stato').textContent = 'Controlla gli eventi qui sotto.'; }
  catch (err) { $('stato').textContent = err.message; }
};
const sposta = n => { mese.setMonth(mese.getMonth() + n); giornoScelto = ''; mostraCalendario(); };
$('prec').onclick = () => sposta(-1);
$('succ').onclick = () => sposta(1);
$('filtro').onchange = mostraCalendario;
$('nuovo').onclick = () => modifica({ data: giornoScelto || locale(new Date()) });
$('esporta').onclick = () => {
  if (!filtrati().length) return void ($('stato').textContent = 'Nessun evento da esportare.');
  el('a', { href: URL.createObjectURL(new Blob([creaIcs(filtrati())], { type: 'text/calendar' })), download: 'circolari.ics' }).click();
};

eventi = await db.tutti('eventi');
mostraCalendario();
mostraDocumenti();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
