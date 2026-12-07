import { buildQRData } from './qrDates';

export { buildQRData };

export const printQRCards = async ({ items, type, eventDates = [] }) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  printWindow.document.write('<!DOCTYPE html><html><head><title>Preparing Print...</title></head><body style="font-family:sans-serif;padding:24px;color:#334155;">Preparing high-resolution QR cards...</body></html>');

  const { HEADER_BANNER_BASE64 } = await import('./qrHeaderBanner');

  return new Promise((resolve) => {

    const CARDS_PER_PAGE = 21; // 7 columns x 3 rows on A3 landscape (52x80mm cards, 3mm gaps)
    const qrSize = items.length > 300 ? 160 : 190;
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
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Shruti&family=Rasa:wght@600;700;800&display=swap" rel="stylesheet">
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
      grid-auto-rows: 80mm;
      grid-gap: 3mm 3mm;
      justify-content: center;
      align-content: start;
      width: 100%;
    }
    .card-slot {
      position: relative;
      width: 52mm;
      height: 80mm;
      box-sizing: border-box;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    /* Dashed guide sits in the middle of the 3mm gap between cards. */
    .card-slot::after {
      content: '';
      position: absolute;
      inset: -1.5mm;
      border: 1px dashed #9ca3af;
      pointer-events: none;
    }
    .card {
      width: 52mm;
      height: 80mm;
      background: #FFFDF9; /* Light elegant cream background */
      border: 1.5px solid #800020; /* Dark maroon border */
      border-radius: 6px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      position: relative;
      overflow: hidden;
      box-sizing: border-box;
      box-shadow: 0 1px 3px rgba(0,0,0,0.06);
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .card-header-banner {
      width: 100%;
      background: #ffffff;
      border-bottom: 1.5px solid #800020;
      padding: 0.7mm 0.8mm 0.7mm 0.8mm;
      text-align: center;
      box-sizing: border-box;
      line-height: 0;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card-header-banner img {
      width: 100%;
      height: auto;
      max-height: 11mm;
      display: block;
      object-fit: contain;
      image-rendering: auto;
    }
    .card-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 100%;
      padding: 0.8mm 1.5mm;
    }
    .qr-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
      padding: 0.8mm;
      border-radius: 5px;
      border: 1px solid #e7dfd5;
      margin-bottom: 1mm;
      box-shadow: 0 1px 2px rgba(128, 0, 32, 0.08);
    }
    .qr-wrap img {
      width: 28mm;
      height: 28mm;
      display: block;
      image-rendering: crisp-edges;
      image-rendering: pixelated;
    }
    .person-name {
      font-size: 12.5px;
      font-weight: 800;
      color: #800020; /* Dark maroon tone */
      text-align: center;
      text-transform: uppercase;
      letter-spacing: 0.02em;
      line-height: 1.15;
      margin-bottom: 0.5mm;
      max-width: 96%;
      word-break: break-word;
    }
    .person-city {
      font-size: 9.5px;
      font-weight: 700;
      color: #1e3a8a; /* Rich deep royal navy blue complementing cream and maroon */
      text-align: center;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      line-height: 1.15;
    }
    .person-group {
      display: inline-block;
      background: #b91c1c;
      color: #ffffff;
      font-size: 7.5px;
      font-weight: 800;
      letter-spacing: 0.1em;
      padding: 0.35mm 2mm;
      border-radius: 3px;
      margin-bottom: 0.6mm;
    }
    .person-days {
      width: 100%;
      text-align: center;
      margin-top: 0.8mm;
    }
    .days-label {
      display: block;
      font-size: 6px;
      font-weight: 700;
      color: #065f46; /* Deep forest green */
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 0.4mm;
    }
    .days-chips {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.7mm;
    }
    .day-chip {
      display: inline-block;
      background: #047857; /* Rich emerald green */
      border: 0.6px solid #065f46;
      color: #ffffff;
      font-size: 7px;
      font-weight: 700;
      padding: 0.35mm 1.3mm;
      border-radius: 3px;
      letter-spacing: 0.02em;
      box-shadow: 0 0.5px 1.5px rgba(4, 120, 87, 0.2);
    }
    .day-chip b {
      font-size: 5.8px;
      color: #a7f3d0; /* Soft mint highlight */
      margin-right: 0.5mm;
    }
    .card-footer {
      width: 100%;
      flex-shrink: 0;
      background: #FAF3E0; /* Warm matching cream tone */
      border-top: 1px solid #d97706;
      padding: 1.1mm 1mm;
      text-align: center;
      line-height: 1.2;
    }
    .footer-author {
      font-size: 6.4px;
      font-weight: 700;
      color: #78350f; /* Refined contrasting warm tone */
      letter-spacing: 0.01em;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  ${pagesHtml}
  <template id="banner-src" data-src="${HEADER_BANNER_BASE64}"></template>
  <script>
    window.onload = function() {
      var banner = document.getElementById('banner-src');
      var bannerUrl = banner ? banner.getAttribute('data-src') : '';
      if (bannerUrl) { document.querySelectorAll('img.banner-img').forEach(function(img) { img.src = bannerUrl; }); }
      var imgs = Array.prototype.slice.call(document.images || []);
      var pending = imgs.filter(function(img) { return !img.complete; });
      var printed = false;
      function triggerPrint() {
        if (printed) return;
        printed = true;
        setTimeout(function() { window.print(); }, 250);
      }
      if (pending.length === 0) {
        triggerPrint();
        return;
      }
      var loaded = 0;
      pending.forEach(function(img) {
        function onDone() {
          if (++loaded >= pending.length) triggerPrint();
        }
        img.addEventListener('load', onDone);
        img.addEventListener('error', onDone);
      });
      setTimeout(triggerPrint, 5000);
    };
    window.onafterprint = function() {
      window.close();
    };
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
  });
};

const buildDaysHtml = (days, eventDates) => {
  if (!Array.isArray(days) || days.length === 0) return '';
  const chips = days.map((d) => {
    const idx = eventDates.indexOf(d);
    const label = idx >= 0 ? `D${idx + 1}` : '';
    return `<span class="day-chip">${label ? `<b>${label}</b>` : ''}${d}</span>`;
  }).join('');
  return `<div class="person-days"><span class="days-label">Allowed Days</span><div class="days-chips">${chips}</div></div>`;
};

const buildCardHtml = ({  qrImageUrl, name, city, days, group, eventDates = [] }) => {
  return `
  <div class="card-slot">
  <div class="card">
    <div class="card-header-banner">
      <img class="banner-img" src="" loading="eager" decoding="async" alt="???? ???? ???? ???????? ???? ?????? - ????" />
    </div>
    <div class="card-body">
      <div class="qr-wrap">
        <img src="${qrImageUrl}" alt="QR Code"/>
      </div>
      ${group ? `<div class="person-group">${String(group).toUpperCase()}</div>` : ''}
      <div class="person-name">${name || ''}</div>
      ${city ? `<div class="person-city">${city}</div>` : ''}
      ${buildDaysHtml(days, eventDates)}
    </div>
    <div class="card-footer">
      <div class="footer-author">Developed by Aishwary Jhaveri : +91 8160682897</div>
    </div>
  </div>
  </div>`;
};

export const buildQRImageUrl = (qrData, size = 140) => {
  const s = Math.max(90, Math.min(300, Math.round(size)));
  return `https://api.qrserver.com/v1/create-qr-code/?size=${s}x${s}&data=${encodeURIComponent(qrData)}&color=050816&bgcolor=ffffff&format=png&ecc=M`;
};
