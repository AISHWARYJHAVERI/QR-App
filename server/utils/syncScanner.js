export const SYNC_KEY = process.env.EVENT_SYNC_KEY || 'qrapp-event-sync-2026';
const SCANNER_API = (process.env.SCANNER_API_URL || 'https://qr-scan-rho-green.vercel.app').replace(/\/$/, '');

export const readScannerWindow = async () => {
  const response = await fetch(`${SCANNER_API}/api/internal/read-window`, {
    headers: { 'x-sync-key': SYNC_KEY },
    signal: AbortSignal.timeout(4000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Could not read scanner settings');
  return data;
};

export const syncScannerWindow = async ({ days, month, year, times, permissions }) => {
  const response = await fetch(`${SCANNER_API}/api/internal/sync-window`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-sync-key': SYNC_KEY,
    },
    signal: AbortSignal.timeout(4000),
    body: JSON.stringify({
      days,
      ...(month !== undefined ? { month } : {}),
      ...(year !== undefined ? { year } : {}),
      ...(times ? { times } : {}),
      ...(permissions ? { permissions } : {}),
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Scanner sync failed');
  return data;
};

// The scanner calls the master switch "scanningOpen"; this app calls it "scanEnabled".
export const readSwitches = (data) => ({
  scanEnabled: data?.scanningOpen !== false,
  timeValidationEnabled: data?.timeValidationEnabled !== false,
});

// Sends only the switches supplied, so the scanner's schedule is never touched.
// Returns the state the scanner confirms it saved.
export const syncScannerSwitches = async (switches) => {
  const response = await fetch(`${SCANNER_API}/api/internal/sync-window`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-sync-key': SYNC_KEY },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify(switches),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Scanner sync failed');
  const saved = readSwitches(data.settings);
  if (Object.entries(switches).some(([name, value]) => saved[name] !== value)) {
    throw new Error('The scanner did not apply the change');
  }
  return saved;
};
