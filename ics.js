// Esportazione in formato iCalendar (importabile in Google Calendar).
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const comp = d => d.replace(/-/g, '');
const giornoDopo = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);

export function creaIcs(eventi) {
  const righe = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calendario Circolari//IT'];
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  for (const e of eventi) {
    righe.push('BEGIN:VEVENT', `UID:${e.id}@circolari`, `DTSTAMP:${stamp}`);
    if (e.ora && !e.dataFine) {
      const fine = e.oraFine || `${String(Math.min(+e.ora.slice(0, 2) + 1, 23)).padStart(2, '0')}:${e.ora.slice(3)}`;
      righe.push(`DTSTART:${comp(e.data)}T${e.ora.replace(':', '')}00`, `DTEND:${comp(e.data)}T${fine.replace(':', '')}00`);
    } else {
      righe.push(`DTSTART;VALUE=DATE:${comp(e.data)}`, `DTEND;VALUE=DATE:${comp(giornoDopo(e.dataFine || e.data))}`);
    }
    righe.push(`SUMMARY:${esc(e.titolo)}`, `LOCATION:${esc(e.luogo)}`, `DESCRIPTION:${esc(e.contesto)}`, 'END:VEVENT');
  }
  righe.push('END:VCALENDAR');
  return righe.join('\r\n');
}
