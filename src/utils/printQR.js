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
      const qrSize = items.length > 300 ? 150 : 180;
      const pages = [];
      for (let i = 0; i < items.length; i += CARDS_PER_PAGE) {
        pages.push(items.slice(i, i + CARDS_PER_PAGE));
      }

      const pagesHtml = pages.map((pageItems, pageIndex) => {
        const cardsHtml = pageItems.map((item, idx) => {
          const absoluteIndex = pageIndex * CARDS_PER_PAGE + idx;
          return buildCardHtml({
            bannerUrl,
            qrImageUrl: buildQRImageUrl(buildQRData(item, type), qrSize),
            eager: absoluteIndex < 84, // first 4 pages load immediately
            name: item.name,
            city: item.city,
            days: item.days,
            group: item.group,
            eventDates
          });
        }).join('');

        return `<div class="a3-sheet">
          <div class="sheet-inner">
            <div class="grid-container">${cardsHtml}</div>
            <div class="sheet-footer">Developed by <span class="footer-name">Aishwary Jhaveri</span> &nbsp;|&nbsp; <span class="footer-phone">+91 8160682897</span></div>
          </div>
        </div>`;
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
    .loading-bar {
      position: fixed;
      top: 0; left: 0; right: 0;
      background: #0f172a;
      color: #fff;
      font: 600 12px/1.2 Arial, sans-serif;
      padding: 6px 10px;
      z-index: 9999;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .loading-bar.hidden { display: none; }
    @media print { .loading-bar { display: none !important; } }
    .a3-sheet {
      width: 420mm;
      height: 297mm;
      padding: 20mm 19mm 8mm 19mm;
      page-break-after: always;
      break-after: page;
      display: flex;
      justify-content: center;
      align-items: flex-start;
      margin: 0 auto;
    }
    .a3-sheet:last-child { page-break-after: auto; break-after: auto; }
    .sheet-inner { display: flex; flex-direction: column; align-items: center; }
    .grid-container {
      display: grid;
      grid-template-columns: repeat(7, 52mm);
      grid-template-rows: repeat(3, 80mm);
      gap: 3mm;
    }
    .sheet-footer {
      margin-top: 2.5mm;
      font-size: 9.5pt;
      font-weight: 700;
      color: #1e293b;
      text-align: center;
      letter-spacing: 0.2px;
    }
    .sheet-footer .footer-name {
      font-size: 12pt;
      font-weight: 900;
      color: #0f172a;
    }
    .sheet-footer .footer-phone {
      font-size: 12pt;
      font-weight: 900;
      color: #0f172a;
      letter-spacing: 0.4px;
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
      width: 29.2mm;
      height: 29.2mm;
      display: flex;
      align-items: center;
      justify-content: center;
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
      font-size: 11.5pt;
      font-weight: 900;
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
      font-size: 8.2pt;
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

      // Fallback: never stuck. Print whatever is loaded.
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

const buildCardHtml = ({ bannerUrl, qrImageUrl, eager = true, name, city, days, group, eventDates = [] }) => {
  return `
  <div class="card-slot">
  <div class="card">
    <div class="card-header-banner">
      <img class="banner-img" src="${escapeHtml(bannerUrl)}" alt="શ્રી પાટણ વિશા શ્રીમાળી સોની જ્ઞાતિ, પાટણ" loading="eager" />
    </div>
    <div class="card-body">
      <div class="qr-wrap">
        <img class="qr-img" src="${eager ? qrImageUrl : PLACEHOLDER_GIF}" data-src="${qrImageUrl}" alt="QR Code" width="112" height="112" />
      </div>
      ${group ? `<div class="person-group">${escapeHtml(String(group).toUpperCase())}</div>` : ''}
      <div class="person-name">${escapeHtml(name || '')}</div>
      <div class="person-city">${escapeHtml((city || '').toUpperCase())}</div>
      ${buildDayCircles(days, eventDates)}
    </div>
  </div>
  </div>`;
};

export const buildQRImageUrl = (qrData, size = 180) => {
  const s = Math.max(140, Math.min(240, Math.round(Number(size) || 180)));
  return `https://api.qrserver.com/v1/create-qr-code/?size=${s}x${s}&data=${encodeURIComponent(qrData)}&color=050816&bgcolor=ffffff&format=png&ecc=M`;
};

const buildDayCircles = (days, eventDates = []) => {
  const dateLabels = (Array.isArray(eventDates) && eventDates.length >= 4)
    ? eventDates.slice(0, 4).map((ed, idx) => {
        if (typeof ed === 'number' && !Number.isNaN(ed)) return ed;
        if (typeof ed === 'string' && /^\d{1,2}$/.test(ed.trim())) return parseInt(ed.trim(), 10);
        if (ed && typeof ed === 'object' && ed.date) {
          const parts = String(ed.date).split('-');
          if (parts.length === 3) return parseInt(parts[2], 10);
        }
        return [17, 18, 19, 20][idx];
      })
    : [17, 18, 19, 20];

  const rawTokens = new Set();
  const rawNums = new Set();
  (days || []).forEach((d) => {
    const raw = String(d).trim().toUpperCase();
    rawTokens.add(raw);
    const match = raw.match(/^(?:D(?:AY)?\s*)?(\d{1,2})$/i);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n >= 1 && n <= 31) rawNums.add(n);
    }
  });

  const labelSet = new Set(dateLabels.map(Number));
  const hasCalendarMatch = Array.from(rawNums).some(n => labelSet.has(n));

  let circles = '';
  for (let n = 1; n <= 4; n++) {
    const label = dateLabels[n - 1] !== undefined ? dateLabels[n - 1] : n;
    const isActive =
      rawNums.has(Number(label)) ||
      rawTokens.has(`D${n}`) ||
      rawTokens.has(`DAY${n}`) ||
      (!hasCalendarMatch && rawNums.has(n));
    circles += `<div class="day-circle${isActive ? ' active' : ''}">${label}</div>`;
  }
  return `<div class="day-circles">${circles}</div>`;
};
