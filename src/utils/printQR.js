import { buildQRData } from './qrDates';

export { buildQRData };

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const PLACEHOLDER_GIF = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

export const printQRCards = ({ items, type, eventDates = [] }) => {
  return new Promise((resolve) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) { resolve(); return; }

    try {
      const bannerUrl = (typeof window !== 'undefined' ? window.location.origin : '') + '/qr-header-banner.png';
      const CARDS_PER_PAGE = 21; // 7 columns x 3 rows on A3 landscape (52x80mm cards, 3mm gaps)
      const qrSize = items.length > 300 ? 180 : 240;
      const pages = [];
      for (let i = 0; i < items.length; i += CARDS_PER_PAGE) {
        pages.push(items.slice(i, i + CARDS_PER_PAGE));
      }

      const pagesHtml = pages.map((pageItems, pageIndex) => {
        const cardsHtml = pageItems.map((item, idx) => {
          const absoluteIndex = pageIndex * CARDS_PER_PAGE + idx;
          const roleLabel = (item.group !== undefined && item.group !== null && String(item.group).trim() && String(item.group).trim().toLowerCase() !== 'none')
            ? item.group
            : ((item.role && String(item.role).trim() && String(item.role).toLowerCase() !== 'none') ? item.role : (item.group ?? ''));
          const isSuper = type === 'S' || String(roleLabel).trim().toLowerCase() === 'super admin';
          return buildCardHtml({
            bannerUrl,
            qrImageUrl: buildQRImageUrl(buildQRData(item, type), qrSize),
            eager: absoluteIndex < 84, // first 4 pages load immediately
            name: item.name,
            city: item.city,
            days: item.days,
            group: roleLabel,
            eventDates,
            isSuper
          });
        }).join('');

        return `<div class="a3-sheet"><div class="grid-container">${cardsHtml}</div></div>`;
      }).join('\n');

      const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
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
    .loading-bar {
      position: fixed;
      top: 0; left: 0; right: 0;
      background: #0f172a;
      color: #fff;
      font: 600 12px/1.2 Arial, sans-serif;
      padding: 6px 12px;
      z-index: 9999;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .loading-bar.hidden { display: none; }
    @media print {
      .loading-bar { display: none !important; }
    }
    .a3-sheet {
      width: 420mm;
      height: 296mm;
      padding: 25mm 19mm;
      box-sizing: border-box;
      page-break-after: always;
      break-after: page;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      margin: 0 auto;
      position: relative;
      overflow: hidden;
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
      padding: 0.65mm 0.8mm;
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
      margin-bottom: 0.9mm;
      box-shadow: 0 1px 2px rgba(128, 0, 32, 0.08);
    }
    .qr-wrap img {
      width: 27mm;
      height: 27mm;
      display: block;
      image-rendering: crisp-edges;
      image-rendering: pixelated;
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
      margin-bottom: 0.5mm;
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
    .super-admin-card {
      border-color: #b45309;
      background: linear-gradient(180deg, #fffdf8 0%, #FAF3E0 45%, #f6ead0 100%);
      box-shadow: 0 1px 4px rgba(146, 64, 14, 0.18);
    }
    .super-admin-card .card-header-banner {
      background: linear-gradient(180deg, #fffaf0 0%, #f7ecd3 100%);
      border-bottom-color: #b45309;
    }
    .super-admin-card .qr-wrap {
      border-color: #d97706;
      box-shadow: 0 1px 4px rgba(180, 83, 9, 0.2);
      padding: 1mm;
      margin-bottom: 3.2mm;
    }
    .super-admin-card .person-group.super-role {
      background: linear-gradient(135deg, #7c2d12 0%, #b45309 100%);
      color: #fff8e7;
      font-size: 10px;
      font-weight: 900;
      letter-spacing: 0.16em;
      padding: 0.9mm 3.2mm;
      border-radius: 4px;
      margin-top: 0;
      margin-bottom: 2.2mm;
      box-shadow: 0 1px 3px rgba(124, 45, 18, 0.28);
      border: 0.4px solid #fbbf24;
    }
    .super-admin-card .person-name.super-name {
      font-size: 17px;
      font-weight: 900;
      color: #7c2d12;
      letter-spacing: 0.04em;
      line-height: 1.15;
      margin-top: 0;
      margin-bottom: 0.8mm;
      max-width: 98%;
      text-shadow: 0 0.2mm 0 rgba(255,255,255,0.5);
    }
    .super-admin-card .card-footer {
      border-top-color: #b45309;
      background: linear-gradient(180deg, #f8efda 0%, #f3e6c8 100%);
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
      padding: 0.85mm 1.5mm;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .footer-label {
      position: absolute;
      left: 1.6mm;
      top: 50%;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      font-size: 5px;
      font-weight: 600;
      color: #92400e;
      line-height: 1.25;
      letter-spacing: 0.02em;
    }
    .footer-main {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 100%;
      line-height: 1.22;
    }
    .footer-name,
    .footer-phone {
      font-size: 10px;
      font-weight: 800;
      color: #800020;
      letter-spacing: 0.02em;
      white-space: nowrap;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
  </style>
</head>
<body>
  <div class="loading-bar" id="loadingBar">
    <span>Loading QR codes... <span id="loadCount">0</span> / <span id="loadTotal">0</span></span>
    <span>Print will open automatically</span>
  </div>
  ${pagesHtml}
  <script>
    (function() {
      var qrImgs = Array.prototype.slice.call(document.querySelectorAll('img.qr-img'));
      var bannerImgs = Array.prototype.slice.call(document.querySelectorAll('img.banner-img'));
      var total = qrImgs.length;
      var countEl = document.getElementById('loadCount');
      var totalEl = document.getElementById('loadTotal');
      var bar = document.getElementById('loadingBar');
      if (totalEl) totalEl.textContent = String(total);

      var qrDone = 0;
      var printed = false;
      var pendingBanners = bannerImgs.filter(function(img) { return !img.complete; });
      var bannersDone = bannerImgs.length - pendingBanners.length;

      function update() { if (countEl) countEl.textContent = String(qrDone); }
      function tryFinish() {
        if (qrDone >= total && bannersDone >= bannerImgs.length) triggerPrint();
      }
      function triggerPrint() {
        if (printed) return;
        printed = true;
        if (bar) bar.classList.add('hidden');
        setTimeout(function(){ window.print(); }, 150);
      }
      function onQrDone() {
        qrDone++;
        update();
        tryFinish();
      }
      function onBannerDone() {
        bannersDone++;
        tryFinish();
      }

      pendingBanners.forEach(function(img) {
        img.addEventListener('load', onBannerDone, { once: true });
        img.addEventListener('error', onBannerDone, { once: true });
      });

      if (total === 0) {
        tryFinish();
        setTimeout(triggerPrint, 2000);
        return;
      }

      var eagerWait = [];
      var deferred = [];
      qrImgs.forEach(function(img) {
        if (img.getAttribute('src') === img.getAttribute('data-src')) {
          if (img.complete) {
            qrDone++;
          } else {
            eagerWait.push(img);
          }
        } else {
          deferred.push(img);
        }
      });

      eagerWait.forEach(function(img) {
        img.addEventListener('load', onQrDone, { once: true });
        img.addEventListener('error', onQrDone, { once: true });
      });

      update();
      tryFinish();

      if (deferred.length > 0) {
        var BATCH = 120;
        var i = 0;
        function loadNextBatch() {
          var end = Math.min(i + BATCH, deferred.length);
          for (; i < end; i++) {
            (function(img){
              var src = img.getAttribute('data-src') || '';
              img.addEventListener('load', onQrDone, { once: true });
              img.addEventListener('error', onQrDone, { once: true });
              img.src = src;
            })(deferred[i]);
          }
          if (i < deferred.length) setTimeout(loadNextBatch, 60);
        }
        setTimeout(loadNextBatch, 50);
      }

      var remaining = Math.max(0, total - 84);
      var maxWait = Math.min(45000, 4000 + Math.ceil(remaining / 120) * 700);
      setTimeout(triggerPrint, maxWait);
    })();
    window.onafterprint = function() { window.close(); };
  </script>
</body>
</html>`;

      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
    } catch (err) {
      console.error('Failed to render print preview:', err);
      printWindow.document.open();
      printWindow.document.write('<!DOCTYPE html><html><body style="font-family:sans-serif;padding:24px;color:#b91c1c;"><h3>Unable to render QR print preview</h3><p>' + escapeHtml(err && err.message ? err.message : String(err)) + '</p></body></html>');
      printWindow.document.close();
    }

    const timer = setInterval(() => {
      if (printWindow.closed) { clearInterval(timer); resolve(); }
    }, 500);
    setTimeout(() => { clearInterval(timer); resolve(); }, 300000);
  });
};

const buildDaysHtml = (days, eventDates = []) => {
  if (!Array.isArray(days) || days.length === 0) return '';
  const ordered = [...days].sort((a, b) => {
    const ia = eventDates.indexOf(Number(a));
    const ib = eventDates.indexOf(Number(b));
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return Number(a) - Number(b);
  });
  const chips = ordered.map((d) => {
    const num = Number(d);
    const idx = eventDates.indexOf(num);
    const label = idx >= 0 ? `D${idx + 1}` : '';
    return `<span class="day-chip">${label ? `<b>${label}</b>` : ''}${escapeHtml(d)}</span>`;
  }).join('');
  return `<div class="person-days"><span class="days-label">Allowed Days</span><div class="days-chips">${chips}</div></div>`;
};

const buildCardHtml = ({ bannerUrl, qrImageUrl, eager = true, name, city, days, group, eventDates = [], isSuper = false }) => {
  const roleText = group && String(group).trim() && String(group).trim().toLowerCase() !== 'none' ? String(group).toUpperCase() : '';
  return `
  <div class="card-slot">
  <div class="card ${isSuper ? 'super-admin-card' : ''}">
    <div class="card-header-banner">
      <img class="banner-img" src="${escapeHtml(bannerUrl)}" alt="Event Banner" loading="eager" />
    </div>
    <div class="card-body">
      <div class="qr-wrap">
        <img class="qr-img" src="${eager ? qrImageUrl : PLACEHOLDER_GIF}" data-src="${qrImageUrl}" alt="QR Code"/>
      </div>
      ${roleText ? `<div class="person-group ${isSuper ? 'super-role' : ''}">${escapeHtml(roleText)}</div>` : ''}
      <div class="person-name ${isSuper ? 'super-name' : ''}">${escapeHtml(name || '')}</div>
      ${city ? `<div class="person-city">${escapeHtml(city)}</div>` : ''}
      ${buildDaysHtml(days, eventDates)}
    </div>
    <div class="card-footer">
      <div class="footer-label"><span>Developed</span><span>by</span></div>
      <div class="footer-main">
        <div class="footer-name">Aishwary Jhaveri</div>
        <div class="footer-phone">+91 8160682897</div>
      </div>
    </div>
  </div>
  </div>`;
};

export const buildQRImageUrl = (qrData, size = 220) => {
  const s = Math.max(160, Math.min(300, Math.round(Number(size) || 220)));
  return `https://api.qrserver.com/v1/create-qr-code/?size=${s}x${s}&data=${encodeURIComponent(qrData)}&color=050816&bgcolor=ffffff&format=png&ecc=M`;
};
