# Calendario Circolari – Istituto Belluzzi da Vinci (prototipo)

PWA che legge circolari e mail e propone gli eventi da mettere in calendario. Nessuna AI generativa: il testo è analizzato con regole (`parser.js`).

## Avvio
    npm start        # poi apri http://localhost:8000 (non aprire index.html con doppio clic)
    npm test         # test del parser

## Pubblicazione
1. Carica il contenuto di questa cartella in un repository GitHub.
2. Su vercel.com: Add New > Project > scegli il repository > Framework "Other" > Deploy.

## Struttura
| File | Compito |
|---|---|
| `lettori.js` | testo da PDF (pdf.js), DOCX (mammoth), immagini (Tesseract OCR), TXT |
| `parser.js` | numero, oggetto, date, orari, luogo, destinatari |
| `app.js` | caricamento, revisione, calendario |
| `db.js` | archivio IndexedDB |
| `ics.js` | esportazione per Google Calendar |
| `sw.js`, `manifest.webmanifest` | PWA |

## Limiti attuali
- I dati restano nel browser di chi carica: per condividerli serve un database sul server.
- Argo e Gmail non sono collegati: i file si caricano a mano, le mail si incollano.
- Il parser riconosce i formati italiani più comuni; l'utente deve controllare gli eventi proposti.
- Le librerie di lettura si scaricano al primo uso (serve la rete).
- Non pubblicare su GitHub circolari vere con nomi di persone.
