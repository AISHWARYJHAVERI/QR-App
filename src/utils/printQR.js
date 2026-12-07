import { buildQRData } from './qrDates';

export { buildQRData };

export const printQRCards = ({ items, type, eventDates = [] }) => {
  return new Promise((resolve) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) { resolve(); return; }

    const bannerUrl = (typeof window !== 'undefined' ? window.location.origin : '') + '/qr-header-banner.png';
    const CARDS_PER_PAGE = 21; // 7 columns x 3 rows on A3 landscape (52x80mm cards, 3mm gaps)
    const qrSize = items.length > 300 ? 150 : 170;
    const pages = [];
    for (let i = 0; i < items.length; i += CARDS_PER_PAGE) {
      pages.push(items.slice(i, i + CARDS_PER_PAGE));
    }

    const pagesHtml = pages.map((pageItems) => {
      const cardsHtml = pageItems.map((item) => buildCardHtml({
        bannerUrl,
        qrImageUrl: buildQRImageUrl(buildQRData(item, type), qrSize),
        name: item.name,
        city: item.city,
        days: item.days,
        group: item.group,
        eventDates
      })).join('');

      return `<div class="a3-sheet"><div class="grid-container">${cardsHtml}</div></div>`;
    }).join('\n');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Print QR - A3</title>
  <style>
    @page { size: A3 landscape; margin: 0; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #ffffff;
      font-family: 'Shruti', 'Gujarati Sangam MN', 'Noto Sans Gujarati', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .a3-sheet {
      width: 420mm;
      height: 297mm;
      padding: 25.5mm 19mm;
      page-break-after: always;
      break-after: page;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      margin: 0 auto;
    }
    .a3-sheet:last-child { page-break-after: auto; break-after: auto; }
    .grid-container {
      display: grid;
      grid-template-columns: repeat(7, 52mm);
      grid-template-rows: repeat(3, 80mm);
      gap: 3mm;
    }
    .card-slot { width: 52mm; height: 80mm; }
    .card {
      width: 52mm;
      height: 80mm;
      border-radius: 2.2mm;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      overflow: hidden;
    }
    .card-header-banner {
      width: 100%;
      background: #ffffff;
      border-bottom: 1.5px solid #800020;
      padding: 0.7mm 0.8mm;
      line-height: 0;
    }
    .card-header-banner img {
      width: 100%;
      height: auto;
      display: block;
      object-fit: contain;
    }
    .card-body {
      width: 100%;
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 1.3mm 1.5mm 0.8mm 1.5mm;
      min-height: 0;
    }
    .qr-wrap {
      background: #ffffff;
      padding: 0.5mm;
      border: 1.2px solid #e8d5a3;
      border-radius: 1.5mm;
      line-height: 0;
      margin-top: 0.5mm;
      margin-bottom: 0.8mm;
    }
    .qr-wrap img { width: 28mm; height: 28mm; display: block; }
    .person-group {
      font-size: 6.5pt;
      font-weight: 700;
      color: #475569;
      text-align: center;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      line-height: 1.15;
      margin-bottom: 0.4mm;
      padding: 0 0.5mm;
    }
    .person-name {
      font-size: 11pt;
      font-weight: 800;
      color: #0f172a;
      text-align: center;
      line-height: 1.15;
      margin-bottom: 0.6mm;
      max-width: 100%;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      word-break: break-word;
      padding: 0 0.5mm;
    }
    .person-city {
      font-size: 8pt;
      font-weight: 700;
      color: #1e293b;
      text-align: center;
      line-height: 1.1;
      margin-bottom: 1mm;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 0 0.5mm;
    }
    .day-circles {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 1.2mm;
      margin-top: auto;
      margin-bottom: 0.2mm;
    }
    .day-circle {
      width: 5mm;
      height: 5mm;
      border-radius: 50%;
      border: 0.8px solid #64748b;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 5.8pt;
      font-weight: 800;
      color: #334155;
      background: #ffffff;
      line-height: 1;
    }
    .day-circle.active { background: #16a34a; border-color: #15803d; color: #ffffff; }
    @media print {
      body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .a3-sheet { margin: 0; }
      .card { break-inside: avoid; }
    }
  </style>
</head>
<body>
  ${pagesHtml}
  <script>
    (function() {
      var imgs = Array.prototype.slice.call(document.images || []);
      var total = imgs.length;
      if (total === 0) { window.print(); return; }
      var done = 0;
      var printed = false;
      function triggerPrint() {
        if (printed) return;
        printed = true;
        setTimeout(function(){ window.print(); }, 150);
      }
      function onDone() {
        done++;
        if (done >= total) triggerPrint();
      }
      imgs.forEach(function(img) {
        if (img.complete) { onDone(); return; }
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
      });
      // Fallback: print after max wait so it never gets stuck.
      var maxWait = Math.min(30000, 2000 + total * 8);
      setTimeout(triggerPrint, maxWait);
    })();
    window.onafterprint = function() { window.close(); };
  </script>
</body>
</html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    const timer = setInterval(() => {
      if (printWindow.closed) { clearInterval(timer); resolve(); }
    }, 500);
    setTimeout(() => { clearInterval(timer); resolve(); }, 300000);
  });
};

const buildCardHtml = ({ bannerUrl, qrImageUrl, name, city, days, group, eventDates = [] }) => {
  return `
  <div class="card-slot">
  <div class="card">
    <div class="card-header-banner">
      <img src="${bannerUrl}" alt="???? ???? ???? ???????? ???? ?????? - ????" />
    </div>
    <div class="card-body">
      <div class="qr-wrap">
        <img src="${qrImageUrl}" alt="QR Code" loading="eager" width="112" height="112" />
      </div>
      ${group ? `<div class="person-group">${String(group).toUpperCase()}</div>` : ''}
      <div class="person-name">${name || ''}</div>
      <div class="person-city">${(city || '').toUpperCase()}</div>
      ${buildDayCircles(days, eventDates)}
    </div>
  </div>
  </div>`;
};

export const buildQRImageUrl = (qrData, size = 170) => {
  const s = Math.max(140, Math.min(220, Math.round(Number(size) || 170)));
  return `https://api.qrserver.com/v1/create-qr-code/?size=${s}x${s}&data=${encodeURIComponent(qrData)}&color=050816&bgcolor=ffffff&format=png&ecc=M`;
};

const buildDayCircles = (days, eventDates = []) => {
  const activeDays = new Set();
  (days || []).forEach((d) => {
    const raw = String(d).trim().toUpperCase();
    const match = raw.match(/^(?:D(?:AY)?\s*)?(\d{1,2})$/i) || raw.match(/\b(\d{1,2})\b/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n >= 1 && n <= 31) activeDays.add(`D${n}`);
      return;
    }
    if (/^DAY\s*\d+$/i.test(raw)) { activeDays.add(raw.replace(/\s+/g, '').toUpperCase()); return; }
    activeDays.add(raw);
  });

  let dateLabels = [];
  if (eventDates && eventDates.length >= 4) {
    dateLabels = eventDates.slice(0, 4).map(ed => {
      const parts = ed.date.split('-');
      return parts.length === 3 ? parseInt(parts[2], 10) : '';
    });
  } else {
    dateLabels = [17, 18, 19, 20];
  }

  let circles = '';
  for (let n = 1; n <= 4; n++) {
    const isActive = activeDays.has(`D${n}`) || activeDays.has(`DAY${n}`) || activeDays.has(String(n));
    const label = dateLabels[n - 1] !== undefined ? dateLabels[n - 1] : n;
    circles += `<div class="day-circle${isActive ? ' active' : ''}">${label}</div>`;
  }
  return `<div class="day-circles">${circles}</div>`;
};
