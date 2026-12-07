import { buildQRData } from './qrDates';

export { buildQRData };

export const printQRCards = async ({ items, type, eventDates = [] }) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  printWindow.document.write('<!DOCTYPE html><html><head><title>Preparing Print...</title></head><body style="font-family:sans-serif;padding:24px;color:#334155;"><h3 style="margin:0 0 8px;">Preparing QR cards...</h3><div id="p">Loading...</div></body></html>');
  printWindow.document.close();

  const { HEADER_BANNER_BASE64 } = await import('./qrHeaderBanner');

  return new Promise((resolve) => {

    const CARDS_PER_PAGE = 21; // 7 columns x 3 rows on A3 landscape (52x80mm cards, 3mm gaps)
    const qrSize = items.length > 300 ? 150 : 180; // clear for 28mm print, lighter for bulk
    const pages = [];
    for (let i = 0; i < items.length; i += CARDS_PER_PAGE) {
      pages.push(items.slice(i, i + CARDS_PER_PAGE));
    }

    const pagesHtml = pages.map((pageItems) => {
      const cardsHtml = pageItems.map((item) => buildCardHtml({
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
  <title>Print QR - A3</title>
  <style>
    @page {
      size: A3 landscape;
      margin: 0;
    }
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      background: #ffffff;
      font-family: 'Shruti', 'Gujarati Sangam MN', 'Noto Sans Gujarati', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      margin: 0;
    }
    .a3-sheet {
      width: 420mm;
      height: 297mm;
      padding: 25.5mm 19mm;
      box-sizing: border-box;
      page-break-after: always;
      break-after: page;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      margin: 0 auto;
      position: relative;
    }
    .a3-sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .grid-container {
      display: grid;
      grid-template-columns: repeat(7, 52mm);
      grid-template-rows: repeat(3, 80mm);
      gap: 3mm;
    }
    .card-slot {
      width: 52mm;
      height: 80mm;
      padding: 0;
      box-sizing: border-box;
    }
    .card {
      width: 52mm;
      height: 80mm;
      border: none;
      border-radius: 2.2mm;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 0;
      box-sizing: border-box;
      overflow: hidden;
      position: relative;
    }
    .card-header-banner {
      width: 100%;
      background: #ffffff;
      border-bottom: 1.5px solid #800020;
      padding: 0.7mm 0.8mm 0.7mm 0.8mm;
      text-align: center;
      box-sizing: border-box;
      line-height: 0;
    }
    .card-header-banner img {
      width: 100%;
      height: auto;
      display: block;
      margin: 0 auto;
      object-fit: contain;
      image-rendering: -webkit-optimize-contrast;
      image-rendering: crisp-edges;
      -webkit-backface-visibility: hidden;
      backface-visibility: hidden;
      transform: translateZ(0);
    }
    .card-body {
      width: 100%;
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 1.3mm 1.5mm 0.8mm 1.5mm;
      box-sizing: border-box;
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
    .qr-wrap img {
      width: 28mm;
      height: 28mm;
      display: block;
    }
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
      font-size: 10pt;
      font-weight: 800;
      color: #0f172a;
      text-align: center;
      line-height: 1.15;
      margin-bottom: 0.8mm;
      max-width: 100%;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      word-break: break-word;
      padding: 0 0.5mm;
    }
    .person-city {
      font-size: 7.2pt;
      font-weight: 600;
      color: #334155;
      text-align: center;
      line-height: 1.1;
      margin-bottom: 1.1mm;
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
      width: 4.8mm;
      height: 4.8mm;
      border-radius: 50%;
      border: 0.7px solid #64748b;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 5.5pt;
      font-weight: 800;
      color: #334155;
      background: #ffffff;
      line-height: 1;
    }
    .day-circle.active {
      background: #16a34a;
      border-color: #15803d;
      color: #ffffff;
    }
    @media print {
      body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .a3-sheet { margin: 0; }
      .card { break-inside: avoid; }
    }
  </style>
</head>
<body>
  ${pagesHtml}
  <template id="banner-src" data-src="${HEADER_BANNER_BASE64}"></template>
  <script>
    window.onload = function() {
      var b = document.getElementById('banner-src');
      var bannerUrl = b ? b.getAttribute('data-src') : '';
      if (bannerUrl) {
        document.querySelectorAll('img.banner-img').forEach(function(img){ img.src = bannerUrl; });
      }

      var imgs = Array.prototype.slice.call(document.querySelectorAll('img.qr-img'));
      var total = imgs.length;
      var done = 0;
      var printed = false;
      function triggerPrint() {
        if (printed) return;
        printed = true;
        window.print();
      }
      function markDone() {
        done++;
        if (done >= total) triggerPrint();
      }
      if (total === 0) { triggerPrint(); return; }

      // Load QR images in small batches to avoid 1118 simultaneous network requests.
      var BATCH = 60;
      var i = 0;
      function loadNextBatch() {
        var end = Math.min(i + BATCH, total);
        for (; i < end; i++) {
          (function(img){
            img.addEventListener('load', markDone, { once: true });
            img.addEventListener('error', markDone, { once: true });
            img.src = img.getAttribute('data-src') || '';
          })(imgs[i]);
        }
        if (i < total) setTimeout(loadNextBatch, 120);
      }
      loadNextBatch();

      // Safety fallback: print even if some images are slow.
      setTimeout(triggerPrint, Math.min(30000, 5000 + Math.ceil(total / 60) * 1200));
    };
    window.onafterprint = function() { window.close(); };
  </script>
</body>
</html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    const timer = setInterval(() => {
      if (printWindow.closed) {
        clearInterval(timer);
        resolve();
      }
    }, 500);

    setTimeout(() => {
      clearInterval(timer);
      resolve();
    }, 300000);
  });
};

const buildCardHtml = ({ qrImageUrl, name, city, days, group, eventDates = [] }) => {
  return `
  <div class="card-slot">
  <div class="card">
    <div class="card-header-banner">
      <img class="banner-img" src="" alt="???? ???? ???? ???????? ???? ?????? - ????" />
    </div>
    <div class="card-body">
      <div class="qr-wrap">
        <img class="qr-img" src="" data-src="${qrImageUrl}" alt="QR Code" width="112" height="112" />
      </div>
      ${group ? `<div class="person-group">${String(group).toUpperCase()}</div>` : ''}
      <div class="person-name">${name || ''}</div>
      <div class="person-city">${(city || '').toUpperCase()}</div>
      ${buildDayCircles(days, eventDates)}
    </div>
  </div>
  </div>`;
};

export const buildQRImageUrl = (qrData, size = 180) => {
  const s = Math.max(140, Math.min(220, Math.round(Number(size) || 180)));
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
