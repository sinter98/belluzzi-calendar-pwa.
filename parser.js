// Parsing delle circolari a REGOLE (espressioni regolari): nessuna AI.
const MESI = ['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
const M = `(?:${MESI.join('|')})`;
const G = `(?:1°|\\d{1,2})`;

const iso = (a, m, g) => {
  const d = new Date(Date.UTC(a, m - 1, g));
  return d.getUTCMonth() === m - 1 && d.getUTCDate() === g ? d.toISOString().slice(0, 10) : null;
};

// Se manca l'anno: prima data utile a partire da 60 giorni prima del riferimento.
function risolvi(g, m, a, rif) {
  g = parseInt(g, 10);
  m = isNaN(m) ? MESI.indexOf(String(m).toLowerCase()) + 1 : parseInt(m, 10);
  if (a) return iso(a.length === 2 ? 2000 + +a : +a, m, g);
  const limite = new Date(Date.parse(rif) - 60 * 864e5).toISOString().slice(0, 10);
  const anno = +limite.slice(0, 4);
  const d = iso(anno, m, g);
  return d && d >= limite ? d : iso(anno + 1, m, g);
}

// Unisce le righe spezzate dal PDF e divide il testo in frasi.
function frasi(testo) {
  const blocchi = [];
  let corrente = '';
  const chiudi = () => { if (corrente.trim()) blocchi.push(corrente.trim()); corrente = ''; };
  for (const riga of testo.replace(/\r/g, '').split('\n').map(r => r.replace(/\s+/g, ' ').trim())) {
    if (!riga) { chiudi(); continue; }
    if (/^([-•*–]|\d+\)|oggetto\s*:|circolare\b|prot\b)/i.test(riga)) chiudi();
    corrente += (corrente ? ' ' : '') + riga;
    if (/[.;:!?]$/.test(riga)) chiudi();
  }
  chiudi();
  // divide solo su punto seguito da maiuscola, escluse le abbreviazioni
  return blocchi.flatMap(b => b.split(/(?<!\b(?:n|prof|proff|prot|art|dott|ing|ss|sig|h|D|L|M))(?<=[.!?])\s+(?=[A-ZÀ-Ú])/));
}

const RIGA_EMISSIONE = new RegExp(`^\\s*[A-ZÀ-Ú][a-zà-ù' ]+,\\s*(?:lì\\s*)?(\\d{1,2})(?:[\\/.\\- ]+)(\\d{1,2}|${M})(?:[\\/.\\- ]+)(\\d{4})\\s*$`, 'im');
const NORMATIVA = /(d\.?\s?lgs|d\.?p\.?r|d\.?m\.|legge|decreto|delibera|nota|prot\.?|circolare)[^,;:]{0,25}\b(del|dell['’])\s*$/i;

function trovaDate(frase, rif) {
  let resto = frase;
  const out = [];
  const usa = (re, fn) => {
    resto = resto.replace(new RegExp(re, 'gi'), (...args) => {
      const tutto = args[0], pos = args[args.length - 2];
      if (!NORMATIVA.test(frase.slice(0, pos))) out.push(...fn(...args).filter(x => x.data));
      return ' '.repeat(tutto.length);
    });
  };
  const intervallo = (g1, m1, a1, g2, m2, a2) => {
    const fine = risolvi(g2, m2, a2, rif);
    if (!fine) return [];
    let inizio = risolvi(g1, m1 || m2, a1 || fine.slice(0, 4), rif);
    if (inizio > fine) inizio = risolvi(g1, m1 || m2, String(+fine.slice(0, 4) - 1), rif);
    return [{ data: inizio, dataFine: fine }];
  };
  // "dal 12 al 16 gennaio", "dal 28 gennaio al 3 febbraio 2027"
  usa(`\\bdal(?:l['’])?\\s*(${G})(?:\\s+(${M}))?(?:\\s+(\\d{4}))?\\s+al(?:l['’])?\\s*(${G})\\s+(${M})(?:\\s+(\\d{4}))?`,
    (_, g1, m1, a1, g2, m2, a2) => intervallo(g1, m1, a1, g2, m2, a2));
  // "dal 12/01 al 16/01/2027"
  usa(`\\bdal(?:l['’])?\\s*(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\s+al(?:l['’])?\\s*(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?`,
    (_, g1, m1, a1, g2, m2, a2) => intervallo(g1, m1, a1, g2, m2, a2));
  // "12, 13 e 14 gennaio", "20 gennaio"
  usa(`(?<![\\d/.:])((?:${G}\\s*(?:,|\\be\\b)\\s*)*${G})\\s+(${M})\\b(?:\\s+(\\d{4}))?`,
    (_, giorni, m, a) => giorni.match(/\d+/g).map(g => ({ data: risolvi(g, m, a, rif) })));
  // 20/01/2027, 20.01.27, 20-01-2027
  usa(`(?<![\\d/.\\-])(\\d{1,2})([/.\\-])(\\d{1,2})\\2(\\d{4}|\\d{2})(?![\\d/])`,
    (_, g, s, m, a) => [{ data: risolvi(g, m, a, rif) }]);
  // 20/01 (senza anno solo con la barra, per non confondere gli orari)
  usa(`(?<![\\d/.\\-])(\\d{1,2})/(\\d{1,2})(?![\\d/])`,
    (_, g, m) => [{ data: risolvi(g, m, undefined, rif) }]);
  return out;
}

const ora = (h, m) => +h < 24 && +(m || 0) < 60 ? `${String(h).padStart(2, '0')}:${m || '00'}` : '';

function trovaOrari(frase) {
  const O = `(\\d{1,2})(?:[.:](\\d{2}))?`;
  let r = frase.match(new RegExp(`\\b(?:dalle|ore|h\\.?)\\s*(?:ore\\s*)?${O}\\s*(?:alle|[-–])\\s*(?:ore\\s*)?${O}`, 'i'));
  if (r) return { ora: ora(r[1], r[2]), oraFine: ora(r[3], r[4]) };
  r = frase.match(new RegExp(`(?:\\b(?:ore|h\\.)\\s*${O}|\\balle\\s+(\\d{1,2})[.:](\\d{2}))`, 'i'));
  return r ? { ora: ora(r[1] || r[3], r[2] || r[4]), oraFine: '' } : { ora: '', oraFine: '' };
}

export function destinatari(testo) {
  const d = [];
  if (/\b(docenti|insegnanti|professori|collegio)\b/i.test(testo)) d.push('docenti');
  if (/\b(studenti|studentesse|alunni|alunne|classi)\b/i.test(testo)) d.push('studenti');
  if (/\bgenitori|famiglie\b/i.test(testo)) d.push('genitori');
  if (/\bATA\b/.test(testo)) d.push('ATA');
  return d;
}

export function analizza(testo, oggi = new Date().toISOString().slice(0, 10)) {
  const emissione = testo.match(RIGA_EMISSIONE);
  const dataCircolare = emissione ? risolvi(emissione[1], emissione[2], emissione[3], oggi) : null;
  const rif = dataCircolare || oggi;
  const corpo = emissione ? testo.replace(emissione[0], '\n\n') : testo;
  const numero = testo.match(/circolare\s*(?:interna\s*)?(?:n\.?|numero|nr\.?)\s*°?\s*(\d+)/i)?.[1] || '';
  const oggetto = corpo.match(/^[ \t]*(?:[Oo]ggetto|OGGETTO|[Ss]ubject)[ \t]*:[ \t]*(.+(?:\n[a-zà-ù(].+)?)/m)?.[1].replace(/\s+/g, ' ').trim() || '';

  const eventi = [], visti = new Set();
  for (const frase of frasi(corpo)) {
    if (/^(data|date|inviato)\s*:/i.test(frase)) continue;
    const date = trovaDate(frase, rif);
    if (!date.length) continue;
    const orari = trovaOrari(frase);
    const luogo = frase.match(/\b(aula magna|aula \w+|laboratorio(?: di \w+)?|palestra|biblioteca|sala (?:docenti|insegnanti|conferenze|riunioni)|auditorium|google meet|meet)\b/i)?.[1] || '';
    const scadenza = /\b(entro|scadenza)\b/i.test(frase);
    const base = oggetto || frase.slice(0, 80);
    for (const d of date) {
      const e = {
        titolo: (scadenza ? 'Scadenza: ' : '') + base,
        data: d.data, dataFine: d.dataFine || '', ...orari, luogo,
        destinatari: destinatari(frase).length ? destinatari(frase) : destinatari(testo),
        contesto: frase,
      };
      const chiave = [e.data, e.dataFine, e.ora, scadenza].join('|');
      if (!visti.has(chiave)) { visti.add(chiave); eventi.push(e); }
    }
  }
  return { numero, oggetto, dataCircolare, eventi };
}
