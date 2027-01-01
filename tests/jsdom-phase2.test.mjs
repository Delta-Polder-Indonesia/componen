/**
 * Uji jsdom Phase 2 (mesin netlist).
 *
 * Menjalankan halaman simulasi/ yang asli di jsdom (semua komponen material
 * dimuat apa adanya), lalu:
 *  [0-6] skenario DOL + timer melalui komponen asli (termasuk suplai putus
 *        via meter/MCB dan TOR trip/reset),
 *  [7]   korsleting fasa-netral melalui UI (deteksi solver -> MCCB trip),
 *  [8]   engine netlist & adapter dengan stub polos (seal-in murni,
 *        rangkaian terbuka, fasa hilang, korslet R-N/R-S, batas iterasi,
 *        validasi net tak dikenal, kontrak terminal adapter).
 *
 * Cara menjalankan (jsdom hanya devDependency untuk tes):
 *   npm install
 *   npm test
 */
import { JSDOM } from 'jsdom';
import { pathToFileURL } from 'url';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pagePath = resolve(rootDir, 'simulasi/index.html');
const url = pathToFileURL(pagePath).href;

const errors = [];
const dom = await JSDOM.fromFile(pagePath, {
  url,
  resources: 'usable',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
});
const { window } = dom;
dom.virtualConsole?.on('jsdomError', (e) => errors.push('jsdomError: ' + (e.detail?.stack || e.message || e).toString().slice(0, 300)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
}

const S = window.simulasi;
check('window.simulasi tersedia (Phase 2)', !!S);
if (!S) { process.exit(1); }
const { meter, mccb, mcb3p, km, tor, motor, pbStop, pbStart, timer } = S;
const A = window.SimAdapter, NS = window.NetlistSolver;
const lampRun = window.document.getElementById('lampRun');
const lampTrip = window.document.getElementById('lampTrip');
const pill = () => window.document.getElementById('statusPill').textContent;
const tick = async () => { await sleep(150); };

console.log('\n[0] Keadaan awal');
check('motor berhenti', motor.state === 'stop', `state=${motor.state}`);
check('kontaktor OFF', km.state === 'off', `state=${km.state}`);
check('pill TIDAK ADA SUPLAI', pill().includes('TIDAK ADA SUPLAI'), pill());
check('solver konvergen', S.hasilTerakhir()?.converged === true, JSON.stringify(S.hasilTerakhir()?.iterations));

console.log('\n[1] ON-kan MCCB + MCB 3P (lewat setter diam -> observer)');
mccb.state = 'on'; mcb3p.state = 'on'; await tick();
check('suplai SIAGA', pill().includes('SIAGA'), pill());
check('motor masih berhenti', motor.state === 'stop');

console.log('\n[2] Tahan START (seal-in harus mengunci)');
pbStart.setPressed(true); await tick();
check('kontaktor ON saat START ditahan', km.state === 'on', `state=${km.state}`);
check('motor FORWARD', motor.state === 'forward', `state=${motor.state}`);
check('lamp RUN menyala', lampRun.lit === true, `lit=${lampRun.lit}`);
check('meter membaca ±5800W', meter.loadWatt === 5800, `loadWatt=${meter.loadWatt}`);
pbStart.setPressed(false); await tick();
check('motor tetap jalan setelah START dilepas (seal-in 13-14)', motor.state === 'forward' && km.state === 'on',
  `motor=${motor.state} km=${km.state}`);

console.log('\n[3] Tekan STOP');
pbStop.setPressed(true); await tick();
check('motor berhenti saat STOP ditekan', motor.state === 'stop' && km.state === 'off', `motor=${motor.state} km=${km.state}`);
pbStop.setPressed(false); await tick();
check('tetap berhenti setelah STOP dilepas (seal-in ikut putus)', motor.state === 'stop');

console.log('\n[4] Jalan lagi lalu TOR trip (beban lebih) & reset');
pbStart.setPressed(true); await tick();
pbStart.setPressed(false); await tick();
check('motor jalan lagi', motor.state === 'forward', `state=${motor.state}`);
tor.trip(); await tick();
check('TOR trip', tor.isTripped === true);
check('motor berhenti karena 95-96 putus', motor.state === 'stop' && km.state === 'off', `motor=${motor.state}`);
check('lamp TRIP menyala (97-98)', lampTrip.lit === true, `lit=${lampTrip.lit}`);
check('pill TOR TRIP', pill().includes('TOR TRIP'), pill());
tor.reset(); await tick();
check('TOR reset normal', tor.isTripped === false);
check('motor TIDAK jalan sendiri setelah reset (harus tekan START)', motor.state === 'stop', `state=${motor.state}`);

console.log('\n[5] Mode timer ON-delay (set-sec=3): tahan START, motor jalan sesudah jeda');
const chk = window.document.getElementById('ChkTimer');
chk.checked = true; chk.dispatchEvent(new window.Event('change', { bubbles: true })); await tick();
pbStart.setPressed(true); await tick();
check('motor menunggu timer (belum jalan)', motor.state === 'stop', `motor=${motor.state} timerNo=${timer.isNoClosed}`);
await sleep(3400); await tick();
check('motor jalan setelah jeda timer', motor.state === 'forward', `motor=${motor.state} timedOut=${timer.isTimedOut}`);
pbStart.setPressed(false); await tick();
check('tetap jalan setelah START dilepas (seal-in)', motor.state === 'forward', `motor=${motor.state}`);
pbStop.setPressed(true); await tick();
check('STOP menghentikan juga di mode timer', motor.state === 'stop');
pbStop.setPressed(false); await tick();
chk.checked = false; chk.dispatchEvent(new window.Event('change', { bubbles: true })); await tick();

console.log('\n[6] Suplai putus: meter OFF lalu MCB 3P OFF saat motor jalan');
pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
check('motor jalan (persiapan uji suplai)', motor.state === 'forward', `state=${motor.state} km=${km.state}`);
meter.state = 'off'; await tick();
check('motor berhenti saat meter OFF (suplai putus)', motor.state === 'stop' && km.state === 'off', `motor=${motor.state}`);
check('pill TIDAK ADA SUPLAI', pill().includes('TIDAK ADA SUPLAI'), pill());
meter.state = 'on'; await tick();
check('suplai kembali, motor tetap berhenti (seal-in putus)', motor.state === 'stop' && pill().includes('SIAGA'), `${motor.state} / ${pill()}`);
pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
check('jalan lagi', motor.state === 'forward', `state=${motor.state}`);
mcb3p.state = 'off'; await tick();
check('motor berhenti saat MCB 3P OFF', motor.state === 'stop' && km.state === 'off', `motor=${motor.state}`);
mcb3p.state = 'on'; await tick();

console.log('\n[7] Korsleting Fasa–Netral via UI: deteksi -> MCCB trip -> lepas -> pulih');
pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
check('motor jalan sebelum korslet', motor.state === 'forward', `state=${motor.state}`);
window.document.getElementById('BtnShort').click(); await tick(); await sleep(150);
check('MCCB trip karena korslet', mccb.state === 'trip', `mccb=${mccb.state}`);
check('motor berhenti saat korslet', motor.state === 'stop', `motor=${motor.state}`);
check('status Hubung singkat = ADA', window.document.getElementById('stShort').textContent.includes('ADA'),
  window.document.getElementById('stShort').textContent);
check('pill HUBUNG SINGKAT', pill().includes('HUBUNG SINGKAT'), pill());
check('hasil solver melaporkan short R–N',
  (S.hasilTerakhir()?.shorts || []).some((s) => s.potentials.includes('R') && s.potentials.includes('N')),
  JSON.stringify(S.hasilTerakhir()?.shorts));
window.document.getElementById('BtnShort').click(); await tick(); await sleep(150);
check('status Hubung singkat = TIDAK sesudah kabel dilepas', window.document.getElementById('stShort').textContent.includes('TIDAK'),
  window.document.getElementById('stShort').textContent);
check('MCCB tetap trip sampai di-ON-kan manual', mccb.state === 'trip' && pill().includes('TIDAK ADA SUPLAI'), `${mccb.state} / ${pill()}`);
mccb.state = 'on'; await tick();
check('suplai pulih sesudah MCCB di-ON-kan', pill().includes('SIAGA'), pill());
pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
check('motor bisa jalan lagi sesudah korslet dibersihkan', motor.state === 'forward', `state=${motor.state}`);

console.log('\n[8] Engine netlist & adapter (stub polos, tanpa DOM komponen)');
check('SimAdapter & NetlistSolver tersedia', !!A && !!NS);

// 8a. Adapter: kontrak terminal
check('TIMER_SOCKET: NO1 = pin 5 -> COM 9', A.TIMER_SOCKET.noPairs[0].join('-') === '5-9');
check('TIMER_SOCKET: NC2 = pin 4 -> COM 12', A.TIMER_SOCKET.ncPairs[1].join('-') === '4-12');
check('TIMER_SOCKET: koil 13(-) / 14(+)', A.TIMER_SOCKET.coilMinus === '13' && A.TIMER_SOCKET.coilPlus === '14');
check('kontaktor punya main-1..3, aux-no-13-14, aux-nc-21-22, coil',
  ['main-1', 'main-2', 'main-3', 'aux-no-13-14', 'aux-nc-21-22', 'coil'].every((id) => A.contactById(km, id)));
check('TOR atas 1L1 LOGIS (tidak ada di DOM), bawah 2T1 ada di DOM',
  !A.listDomTerminals(tor).includes('1L1') && A.listDomTerminals(tor).includes('2T1') &&
  A.listDomTerminals(tor).includes('95') && A.listDomTerminals(tor).includes('97'));
check('terminalPoint TOR 2T1 ada, 1L1 null',
  A.terminalPoint(tor, '2T1') !== null && A.terminalPoint(tor, '1L1') === null);
check('push button STOP hanya NC, START hanya NO',
  A.contactsFor(pbStop).map((c) => c.id).join() === 'nc-1-2' &&
  A.contactsFor(pbStart).map((c) => c.id).join() === 'no-3-4');
check('timer exposes timer-no-1 (5->9) & timer-nc-1 (1->9)',
  A.contactById(timer, 'timer-no-1')?.from === '5' && A.contactById(timer, 'timer-no-1')?.to === '9' &&
  A.contactById(timer, 'timer-nc-1')?.from === '1');
check('parseRating "K 50A" -> 50A kurva K; "75" -> 75',
  A.parseRating('K 50A')?.ampere === 50 && A.parseRating('K 50A')?.kurva === 'K' && A.parseRating('75')?.ampere === 75);

// 8b. Seal-in murni pada engine
{
  let startClosed = false, coilOn = false;
  const nl = NS.createNetlist({
    nets: { SRC: { potential: 'R', source: true }, N: { potential: 'N', source: true }, A: { potential: 'R' } },
    sources: ['SRC', 'N'],
    links: [
      NS.contact('SRC', 'A', () => startClosed, 'start'),
      NS.contact('SRC', 'A', () => coilOn, 'seal')
    ],
    coils: [{ id: 'c', a: 'A', b: 'N', isOn: () => coilOn, apply: (v) => { coilOn = v; } }],
    loads: [{ id: 'l', terminals: ['A', 'N'] }]
  });
  startClosed = true;
  const r1 = NS.solve(nl);
  check('seal-in: koil menarik saat START tertutup', coilOn === true && r1.loads.l.energized === true && r1.converged === true);
  startClosed = false;
  const r2 = NS.solve(nl);
  check('seal-in: koil tetap menarik sesudah START dibuka', coilOn === true && r2.loads.l.energized === true);
  coilOn = false;
  const r3 = NS.solve(nl);
  check('terbuka: START & seal terbuka -> koil/load mati, tanpa short', coilOn === false && r3.loads.l.energized === false && r3.shorts.length === 0 && r3.converged === true);
}

// 8c. Satu fasa terbuka -> load 3-fasa tidak energized (anti 2-phasing)
{
  const nl = NS.createNetlist({
    nets: {
      R: { potential: 'R', source: true }, S: { potential: 'S', source: true }, T: { potential: 'T', source: true },
      UR: { potential: 'R' }, US: { potential: 'S' }, UT: { potential: 'T' }
    },
    sources: ['R', 'S', 'T'],
    links: [NS.wire('R', 'UR', 'wR'), NS.contact('S', 'US', () => false, 'S-terbuka'), NS.wire('T', 'UT', 'wT')],
    loads: [{ id: 'motor3p', terminals: ['UR', 'US', 'UT'] }]
  });
  const r = NS.solve(nl);
  check('fasa S terbuka -> motor 3P tidak energized, bukan korslet',
    r.loads.motor3p.energized === false && r.shorts.length === 0 &&
    r.loads.motor3p.liveTerminals.join() === 'UR,UT');
}

// 8d. Korslet langsung R-N dan R-S pada engine
{
  const mk = (to) => NS.createNetlist({
    nets: { R: { potential: 'R', source: true }, S: { potential: 'S', source: true }, N: { potential: 'N', source: true } },
    sources: ['R', 'S', 'N'],
    links: [NS.wire('R', to, 'kabel-korslet')]
  });
  const rRN = NS.solve(mk('N'));
  const rRS = NS.solve(mk('S'));
  check('korslet R-N terdeteksi', rRN.shorts.length === 1 && rRN.shorts[0].potentials.join() === 'N,R' && rRN.shorts[0].links.includes('kabel-korslet'), JSON.stringify(rRN.shorts));
  check('korslet R-S terdeteksi', rRS.shorts.length === 1 && rRS.shorts[0].potentials.join() === 'R,S', JSON.stringify(rRS.shorts));
}

// 8e. Timer ON-delay dengan stub: NO menutup hanya sesudah "timeout" disimulasikan
{
  let startClosed = false, coilOn = false, timedOut = false;
  const nl = NS.createNetlist({
    nets: { SRC: { potential: 'R', source: true }, N: { potential: 'N', source: true }, A: { potential: 'R' } },
    sources: ['SRC', 'N'],
    links: [
      NS.contact('SRC', 'A', () => startClosed, 'start'),
      NS.contact('SRC', 'A', () => timedOut, 'timer-no')
    ],
    coils: [{ id: 'c', a: 'A', b: 'N', isOn: () => coilOn, apply: (v) => { coilOn = v; } }],
    loads: [{ id: 'l', terminals: ['A', 'N'] }]
  });
  // Topologi stub: START ∥ timer-NO menuju koil (timer-NO menahan sesudah timeout).
  startClosed = true;
  const viaStart = NS.solve(nl);
  check('timer stub: START tertutup menghidupkan jalur', viaStart.loads.l.energized === true && coilOn === true);
  startClosed = false; timedOut = false;
  const dropped = NS.solve(nl);
  check('timer stub: START dilepas sebelum timeout -> jalur putus', dropped.loads.l.energized === false && coilOn === false);
  timedOut = true;
  const after = NS.solve(nl);
  check('timer stub: sesudah timeout NO timer menahan koil (load hidup)', after.loads.l.energized === true && coilOn === true);
}

// 8f. Osilasi dibatasi maxIterations (converged=false, tidak hang)
{
  let on = false;
  const nl = NS.createNetlist({
    nets: { SRC: { potential: 'R', source: true }, N: { potential: 'N', source: true }, A: { potential: 'R' } },
    sources: ['SRC', 'N'],
    links: [NS.contact('SRC', 'A', () => !on, 'nc-sendiri')],
    coils: [{ id: 'c', a: 'A', b: 'N', isOn: () => on, apply: (v) => { on = v; } }]
  });
  const r = NS.solve(nl, { maxIterations: 10 });
  check('osilasi NC-koil-sendiri berhenti di batas iterasi (converged=false)', r.converged === false && r.iterations === 10, `iter=${r.iterations}`);
}

// 8g. Validasi: link ke net tak dikenal ditolak
{
  let threw = false;
  try {
    NS.createNetlist({
      nets: { A: { source: true } }, sources: ['A'],
      links: [NS.wire('A', 'NET-HANTU', 'x')]
    });
  } catch (e) { threw = /NET-HANTU/.test(e.message); }
  check('netlist menolak net tidak dikenal', threw === true);
}

console.log(`\n=== HASIL: ${pass} PASS, ${fail} FAIL ===`);
if (errors.length) { console.log('\nError halaman selama tes:'); errors.slice(0, 8).forEach((e) => console.log(' -', e)); }
window.close();
process.exit(fail ? 1 : 0);
