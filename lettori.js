// Estrazione del testo nel browser: i file NON vengono inviati a nessun server.
const CDN = 'https://cdn.jsdelivr.net/npm';

const caricaScript = src => new Promise((ok, ko) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ko(new Error('Libreria non scaricata: serve la rete al primo utilizzo')); };
  document.head.append(s);
});

async function ocr(immagine) {
  if (!window.Tesseract) await caricaScript(`${CDN}/tesseract.js@5.1.1/dist/tesseract.min.js`);
  const { data } = await window.Tesseract.recognize(immagine, 'ita');
  return data.text;
}

async function leggiPdf(file) {
  const pdfjs = await import(`${CDN}/pdfjs-dist@4.10.38/build/pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${CDN}/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs`;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let testo = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const pagina = await pdf.getPage(i);
    let riga = '', y = null, pagTesto = '';
    for (const it of (await pagina.getTextContent()).items) {
      if (y !== null && Math.abs(it.transform[5] - y) > 3) { pagTesto += riga + '\n'; riga = ''; }
      riga += it.str; y = it.transform[5];
    }
    pagTesto += riga;
    if (pagTesto.trim().length < 20) { // pagina scansionata: la trasformo in immagine
      const viewport = pagina.getViewport({ scale: 2 });
      const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
      await pagina.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      pagTesto = await ocr(canvas);
    }
    testo += pagTesto + '\n';
  }
  return testo;
}

export async function leggiFile(file) {
  const est = file.name.split('.').pop().toLowerCase();
  if (est === 'pdf') return leggiPdf(file);
  if (est === 'docx') {
    if (!window.mammoth) await caricaScript(`${CDN}/mammoth@1.8.0/mammoth.browser.min.js`);
    return (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(est)) return ocr(file);
  if (est === 'txt') return file.text();
  throw new Error('Formato non supportato (usa PDF, DOCX, PNG, JPG o TXT)');
}
