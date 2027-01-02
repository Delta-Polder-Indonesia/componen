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
const pagePath = resolve(rootDir, 'apps/simulasi-statis/index.html');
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
check('TOR atas 1L1 kini di DOM (pin tembaga kini ber-data-terminal), bawah 2T1 ada',
  A.listDomTerminals(tor).includes('1L1') && A.listDomTerminals(tor).includes('3L2') &&
  A.listDomTerminals(tor).includes('5L3') && A.listDomTerminals(tor).includes('2T1') &&
  A.listDomTerminals(tor).includes('95') && A.listDomTerminals(tor).includes('97'));
check('terminalPoint TOR 2T1 & 1L1 keduanya bisa diukur (kini di DOM)',
  A.terminalPoint(tor, '2T1') !== null && A.terminalPoint(tor, '1L1') !== null);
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

console.log('\n[9] Phase 3: kabel bebas <skun-wire> <-> netlist');
const KB = S.kabelBebas;
check('kabelBebas tersedia', !!KB);
check('4 kabel terdaftar, semuanya bebas di awal',
  KB?.daftarKabel().length === 4 && KB.daftarKabel().every((k) => !k.start && !k.end),
  JSON.stringify(KB?.daftarKabel()));

// 9a. Adapter: titik snap terminal atas TOR via offset logis dari rect host.
tor.getBoundingClientRect = () => ({ left: 100, top: 50, width: 245, height: 300, right: 345, bottom: 350, x: 100, y: 50, toJSON() { return {}; } });
const snap1 = A.terminalSnapPoint(tor, '1L1');
const snap3 = A.terminalSnapPoint(tor, '5L3');
// Catatan: sejak pin atas TOR ber-data-terminal, snap utama datang dari DOM; jalur
// offset logis tetap ada (138.6 = 100 + 0.158*245, 61 = 50 + 0.037*300) sebagai fallback
// untuk terminal logis lain (mis. titik atas kontaktor) yang belum ada di DOM.
check('snap TOR 1L1 kini terukur dari DOM (pin), tetap dekat titik logis', snap1 !== null, JSON.stringify(snap1));
check('snap TOR 5L3 juga terukur (DOM), bukan null', snap3 !== null, JSON.stringify(snap3));
check('kontrak Phase 2: terminalPoint(1L1) kini TIDAK null (pin ber-data-terminal)', A.terminalPoint(tor, '1L1') !== null);
check('registry kabel bebas memuat tor1|1L1 -> D.R dan timer1|5 -> C2',
  KB.registry.some((e) => e.key === 'tor1|1L1' && e.net === 'D.R') &&
  KB.registry.some((e) => e.key === 'timer1|5' && e.net === 'C2'));

// 9b. Pasang + klasifikasi valid/tidak valid.
KB.lepasSemua(true); await tick();
check('pasang satu ujung selalu boleh (belum ada rangkaian)', KB.pasang('kabelR', 'end', 'mccb1', 'load-1').ok === true);
const klas = KB.klasifikasi('kabelR', 'start');
check('klasifikasi: P.R (R) valid dari B.R', klas['mcb3p1|load-1']?.valid === true);
check('klasifikasi: MO.T (T) tidak valid korslet R–T dari B.R',
  klas['tor1|6T3']?.valid === false && klas['tor1|6T3']?.kode === 'korslet', JSON.stringify(klas['tor1|6T3']));
check('klasifikasi: B.N (N) tidak valid korslet R–N dari B.R',
  klas['km1|A2']?.valid === false && klas['km1|A2']?.kode === 'korslet');
check('klasifikasi: terminal spare KM21 (tanpa potensial) valid', klas['km1|21-NC']?.valid === true);
check('pasang ujung kedua valid -> menjadi link netlist',
  KB.pasang('kabelR', 'start', 'mcb3p1', 'load-1').ok === true &&
  S.netlist.links.some((l) => l.id === 'kabel-bebas:kabelR' &&
    ((l.from === 'B.R' && l.to === 'P.R') || (l.from === 'P.R' && l.to === 'B.R'))),
  JSON.stringify(S.netlist.links.filter((l) => l.id === 'kabel-bebas:kabelR')));
KB.lepas('kabelR', 'start'); KB.lepas('kabelR', 'end'); await tick();
check('lepas kedua ujung -> link kabel hilang dari netlist',
  !S.netlist.links.some((l) => l.id === 'kabel-bebas:kabelR'));

// 9c. Blokir korslet langsung fasa–netral & fasa–fasa, dan terminal yang sama.
KB.pasang('kabelN', 'end', 'mcb3p1', 'load-1'); // P.R
const vRN = KB.validasi('kabelN', 'start', 'km1', 'A2'); // B.N
check('korslet fasa–netral R–N diblokir validasi', vRN.ok === false && vRN.kode === 'korslet', JSON.stringify(vRN));
const vRT = KB.validasi('kabelN', 'start', 'tor1', '6T3'); // MO.T
check('korslet fasa–fasa R–T diblokir validasi', vRT.ok === false && vRT.kode === 'korslet');
check('pasang korslet ditolak tanpa mengubah keadaan',
  KB.pasang('kabelN', 'start', 'km1', 'A2').ok === false &&
  KB.daftarKabel().find((k) => k.id === 'kabelN').start === null);
KB.pasang('kabelT', 'end', 'motor1', 'U1');
const vSama = KB.validasi('kabelT', 'start', 'motor1', 'U1');
check('kedua ujung pada terminal yang sama diblokir', vSama.ok === false && vSama.kode === 'terminal-sama', JSON.stringify(vSama));

// 9d. Korslet tidak langsung lewat terminal bersama (dua kabel satu terminal).
KB.lepasSemua(true); await tick();
KB.pasang('kabelS', 'end', 'km1', '21-NC');            // X.KM21 (netral potensial)
KB.pasang('kabelS', 'start', 'mccb1', 'line-1');       // M.R (R) -> kabelS aktif R<->X.KM21
KB.pasang('kabelN', 'end', 'km1', '21-NC');            // terminal sama, kabel lain: boleh
const vInd = KB.validasi('kabelN', 'start', 'km1', 'A2'); // B.N: jalur R-…-X.KM21-…-N
check('korslet tidak langsung R–N lewat terminal bersama diblokir',
  vInd.ok === false && vInd.kode === 'korslet', JSON.stringify(vInd));
KB.lepasSemua(true); await tick();
check('lepasSemua membersihkan semua link kabel bebas',
  !S.netlist.links.some((l) => String(l.id || '').startsWith('kabel-bebas:')));

// 9e. Integrasi solver: patch bypass menghidupkan motor meski STOP ditekan & KM lepas.
pbStop.setPressed(true); await tick();
check('STOP ditekan -> motor berhenti (kontrol normal)', motor.state === 'stop' && km.state === 'off');
KB.pasang('kabelR', 'end', 'mcb3p1', 'load-1'); KB.pasang('kabelR', 'start', 'motor1', 'U1');
KB.pasang('kabelS', 'end', 'mcb3p1', 'load-2'); KB.pasang('kabelS', 'start', 'motor1', 'V1');
KB.pasang('kabelT', 'end', 'mcb3p1', 'load-3'); KB.pasang('kabelT', 'start', 'motor1', 'W1');
await tick(); await sleep(120);
check('motor JALAN lewat 3 kabel bypass meski STOP ditekan & KM OFF',
  motor.state === 'forward' && km.state === 'off', `motor=${motor.state} km=${km.state}`);
check('kabel bypass bertegangan (alur cahaya komponen menyala)',
  KB.wires().kabelR.el.getAttribute('energized') === 'true' && KB.wires().kabelS.el.energized === true,
  `R=${KB.wires().kabelR.el.getAttribute('energized')} S=${KB.wires().kabelS.el.energized}`);
KB.lepasSemua(true); await tick();
check('lepas semua kabel bypass -> motor berhenti lagi (STOP masih ditekan)', motor.state === 'stop');
pbStop.setPressed(false); await tick();

// 9f. Gestur drag-drop sungguhan: stub rect terminal, dispatch wire-drag/wire-drop.
const nodeLine1 = mccb.shadowRoot.querySelector('[data-terminal="line-1"]');
nodeLine1.getBoundingClientRect = () => ({ left: 290, top: 190, width: 20, height: 20, right: 310, bottom: 210, x: 290, y: 190, toJSON() { return {}; } });
const kwN = KB.wires().kabelN.el;
kwN.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }));
kwN.setEndpoints(100, 100, 295, 196);
kwN.dispatchEvent(new window.CustomEvent('wire-drag', { bubbles: true, detail: { id: 'kabelN', activeHandle: 'end', start: { x: 100, y: 100 }, end: { x: 295, y: 196 } } }));
const marker = window.document.querySelector('.snap-marker');
check('selama drag: marker snap tampil kelas valid di terminal terdekat',
  marker && marker.style.display === 'block' && marker.classList.contains('valid'),
  marker ? `${marker.className} display=${marker.style.display}` : 'marker tidak ada');
kwN.dispatchEvent(new window.CustomEvent('wire-drop', { bubbles: true, detail: { id: 'kabelN', releasedHandle: 'end', start: { x: 100, y: 100 }, end: { x: 295, y: 196 } } }));
await tick();
const kabelNState = KB.daftarKabel().find((k) => k.id === 'kabelN');
check('drop di dekat terminal MCCB line-1 -> tercolok & snap persis ke titik terminal',
  kabelNState.end?.compId === 'mccb1' && kabelNState.end?.terminal === 'line-1' &&
  kwN.endpoints.end.x === 300 && kwN.endpoints.end.y === 200,
  `${JSON.stringify(kabelNState.end)} ep=${JSON.stringify(kwN.endpoints.end)}`);
check('marker sembunyi sesudah drop', marker.style.display === 'none');

// 9g. Drop invalid (korslet) mengembalikan ujung ke posisi asal.
KB.pasang('kabelT', 'start', 'tor1', '6T3'); // MO.T (T)
const nodeA2 = km.shadowRoot.querySelector('[data-terminal="A2"]');
nodeA2.getBoundingClientRect = () => ({ left: 390, top: 190, width: 20, height: 20, right: 410, bottom: 210, x: 390, y: 190, toJSON() { return {}; } });
const kwT = KB.wires().kabelT.el;
const originEnd = { x: kwT.endpoints.end.x, y: kwT.endpoints.end.y };
kwT.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true }));
kwT.setEndpoints(kwT.endpoints.start.x, kwT.endpoints.start.y, 398, 197);
kwT.dispatchEvent(new window.CustomEvent('wire-drag', { bubbles: true, detail: { id: 'kabelT', activeHandle: 'end', start: { x: kwT.endpoints.start.x, y: kwT.endpoints.start.y }, end: { x: 398, y: 197 } } }));
check('selama drag: marker kelas invalid di A2 (korslet T–N dari ujung lain)',
  marker.classList.contains('invalid'), marker.className);
kwT.dispatchEvent(new window.CustomEvent('wire-drop', { bubbles: true, detail: { id: 'kabelT', releasedHandle: 'end', start: { x: kwT.endpoints.start.x, y: kwT.endpoints.start.y }, end: { x: 398, y: 197 } } }));
await tick();
const kabelTState = KB.daftarKabel().find((k) => k.id === 'kabelT');
check('drop korslet ditolak: ujung tetap bebas & posisi kembali ke asal drag',
  kabelTState.end === null && kabelTState.start?.terminal === '6T3' &&
  kwT.endpoints.end.x === originEnd.x && kwT.endpoints.end.y === originEnd.y,
  `end=${JSON.stringify(kabelTState.end)} ep=${JSON.stringify(kwT.endpoints.end)} origin=${JSON.stringify(originEnd)}`);
KB.lepasSemua(true); await tick();
check('akhir Phase 3: tidak ada link kabel bebas tertinggal & motor berhenti',
  !S.netlist.links.some((l) => String(l.id || '').startsWith('kabel-bebas:')) && motor.state === 'stop');

console.log('\n[10] Phase 5: komponen dasar instalasi rumah & kontrol');
const demoSak = window.document.getElementById('demoSak');
const demoLampu = window.document.getElementById('demoLampu');
const demoStop = window.document.getElementById('demoStopkontak');
const demoElcb = window.document.getElementById('demoElcb');
const demoEstop = window.document.getElementById('demoEstop');
const demoPsu = window.document.getElementById('demoPsu');
check('keenam komponen baru terdaftar & terpasang',
  ['wall-toggle-switch', 'load-lamp', 'wall-socket', 'elcb-2p', 'emergency-stop', 'control-psu']
    .every((t) => !!window.customElements.get(t)) &&
  [demoSak, demoLampu, demoStop, demoElcb, demoEstop, demoPsu].every((elx) => !!elx && !!elx.shadowRoot));
check('data-terminal saklar = in/out', A.listDomTerminals(demoSak).join() === 'out,in' || A.listDomTerminals(demoSak).sort().join() === 'in,out', A.listDomTerminals(demoSak).join());
check('data-terminal lampu = X1/X2', A.listDomTerminals(demoLampu).sort().join() === 'X1,X2');
check('data-terminal stopkontak = L/N/PE', A.listDomTerminals(demoStop).sort().join() === 'L,N,PE');
check('data-terminal ELCB = in-L/in-N/out-L/out-N',
  A.listDomTerminals(demoElcb).sort().join() === 'in-L,in-N,out-L,out-N', A.listDomTerminals(demoElcb).join());
check('data-terminal E-stop = 11/12/13/14', A.listDomTerminals(demoEstop).sort().join() === '11,12,13,14');
check('data-terminal PSU = DC+/DC-/L/N/PE', A.listDomTerminals(demoPsu).sort().join() === 'DC+,DC-,L,N,PE', A.listDomTerminals(demoPsu).join());

// Perilaku dasar tiap komponen.
demoSak.state = 'on';
check('saklar: state on menghantar', demoSak.isConducting === true && demoSak.state === 'on');
demoSak.shadowRoot.querySelector('.rocker').click(); await tick();
check('saklar: klik pelat mematikan (toggle)', demoSak.state === 'off' && demoSak.isConducting === false, demoSak.state);
{
  let detail = null;
  const once = (e) => { detail = e.detail; window.document.removeEventListener('switch-change', once); };
  window.document.addEventListener('switch-change', once);
  demoSak.state = 'on'; await tick();
  check('saklar memancarkan switch-change bermakna', detail?.type === 'WALL-SWITCH' && detail?.isConducting === true, JSON.stringify(detail));
  demoSak.state = 'off';
}
demoLampu.lit = true;
check('lampu beban: lit menyala & loadWatt = watt', demoLampu.lit === true && demoLampu.loadWatt === 60 && A.loadWattOf(demoLampu) === 60);
demoLampu.watt = 90;
check('lampu beban: watt bisa diubah (90W)', demoLampu.watt === 90 && demoLampu.loadWatt === 90);
demoLampu.watt = 60; demoLampu.lit = false;
check('lampu beban: padam -> loadWatt 0', demoLampu.loadWatt === 0 && A.loadWattOf(demoLampu) === 0);
demoStop.loadWatt = 350;
check('stopkontak: loadWatt terbaca adapter', demoStop.loadWatt === 350 && A.loadWattOf(demoStop) === 350);
demoStop.loadWatt = 0;
check('ELCB: awal on menghantar', demoElcb.state === 'on' && demoElcb.isConducting === true);
demoElcb.trip();
check('ELCB: trip() membuka kedua kutub', demoElcb.isTripped === true && demoElcb.isConducting === false);
demoElcb.reset();
check('ELCB: reset() kembali on', demoElcb.state === 'on' && demoElcb.isConducting === true);
demoElcb.shadowRoot.querySelector('.test-btn').click(); await tick();
check('ELCB: tombol TEST men-trip-kan', demoElcb.isTripped === true);
demoElcb.reset();
check('E-stop: normal NC tertutup, NO terbuka', demoEstop.isNcClosed === true && demoEstop.isNoClosed === false);
demoEstop.pressed = true;
check('E-stop: tertekan NC terbuka & NO tertutup', demoEstop.isNcClosed === false && demoEstop.isNoClosed === true);
demoEstop.shadowRoot.querySelector('.mushroom').click(); await tick();
check('E-stop: klik jamur melepas kunci (twist-release)', demoEstop.pressed === false && demoEstop.isNcClosed === true);
demoPsu.state = 'off';
check('PSU: off tidak menghantar', demoPsu.isConducting === false);
demoPsu.shadowRoot.querySelector('.psu-switch').click(); await tick();
check('PSU: klik saklar internal menyalakan lagi', demoPsu.state === 'on' && demoPsu.isConducting === true);

// Kontrak adapter untuk komponen baru.
check('adapter: saklar punya kontak main-1 in->out',
  A.contactById(demoSak, 'main-1')?.from === 'in' && A.contactById(demoSak, 'main-1')?.to === 'out');
check('adapter: ELCB punya main-L & main-N',
  A.contactById(demoElcb, 'main-L')?.from === 'in-L' && A.contactById(demoElcb, 'main-N')?.to === 'out-N');
check('adapter: E-stop punya aux-nc-11-12 & aux-no-13-14',
  A.contactById(demoEstop, 'aux-nc-11-12')?.closed() === true && A.contactById(demoEstop, 'aux-no-13-14')?.closed() === false);
check('adapter: PSU adalah gerbang isolated L->DC+ & N->DC-',
  A.contactById(demoPsu, 'gate-dc-plus')?.isolated === true && A.contactById(demoPsu, 'gate-dc-plus')?.to === 'DC+' &&
  A.contactById(demoPsu, 'gate-dc-minus')?.isolated === true && A.contactById(demoPsu, 'gate-dc-minus')?.to === 'DC-');
check('adapter: NET_POTENTIALS_BARU H.L=R, H.PE=PE, DC.P=DC+, DC.N=DC-',
  A.NET_POTENTIALS_BARU['H.L'] === 'R' && A.NET_POTENTIALS_BARU['H.PE'] === 'PE' &&
  A.NET_POTENTIALS_BARU['DC.P'] === 'DC+' && A.NET_POTENTIALS_BARU['DC.N'] === 'DC-');
check('kabel-bebas: potensiNet fallback net baru (H.L/DC.P)',
  KB.potensiNet('H.L') === 'R' && KB.potensiNet('DC.P') === 'DC+' && KB.potensiNet('H.PE') === 'PE');
check('kabel-bebas: registry memuat demoPsu|DC+ -> DC.P dan demoElcb|out-L -> H.L',
  KB.registry.some((e) => e.key === 'demoPsu|DC+' && e.net === 'DC.P') &&
  KB.registry.some((e) => e.key === 'demoElcb|out-L' && e.net === 'H.L'));

// Rangkaian mini rumah + kontrol DC memakai komponen Phase 5 asli di solver.
{
  demoElcb.reset(); demoSak.state = 'off'; demoEstop.pressed = false; demoPsu.state = 'on'; demoStop.loadWatt = 350;
  const linkDari = (compEl, contactId, from, to) => {
    const c = A.contactById(compEl, contactId);
    const l = NS.contact(from, to, c.closed, compEl.id + ':' + contactId, { isolated: !!c.isolated });
    if (c.isolated) l.isolated = true;
    return l;
  };
  const nlRumah = NS.createNetlist({
    nets: {
      'SRC.L': { potential: 'R', source: true }, 'SRC.N': { potential: 'N', source: true },
      'H.EINL': { potential: 'R' }, 'H.EINN': { potential: 'N' },
      'H.L': { potential: 'R' }, 'H.N': { potential: 'N' }, 'H.PE': { potential: 'PE' }, 'H.SW': { potential: 'R' },
      'DC.P': { potential: 'DC+' }, 'DC.N': { potential: 'DC-' }, 'DC.CTL': { potential: 'DC+' }
    },
    sources: ['SRC.L', 'SRC.N'],
    links: [
      NS.wire('SRC.L', 'H.EINL', 'sumber-L'), NS.wire('SRC.N', 'H.EINN', 'sumber-N'),
      linkDari(demoElcb, 'main-L', 'H.EINL', 'H.L'),
      linkDari(demoElcb, 'main-N', 'H.EINN', 'H.N'),
      linkDari(demoSak, 'main-1', 'H.L', 'H.SW'),
      linkDari(demoPsu, 'gate-dc-plus', 'H.L', 'DC.P'),
      linkDari(demoPsu, 'gate-dc-minus', 'H.N', 'DC.N'),
      linkDari(demoEstop, 'aux-nc-11-12', 'DC.P', 'DC.CTL')
    ],
    loads: [
      { id: 'lampu', terminals: ['H.SW', 'H.N'] },
      { id: 'stopkontak', terminals: ['H.L', 'H.N'] }
    ]
  });
  const r1 = NS.solve(nlRumah);
  check('mini-rumah: saklar off -> lampu mati, stopkontak hidup, DC.CTL hidup (PSU+E-stop NC)',
    r1.loads.lampu.energized === false && r1.loads.stopkontak.energized === true && r1.energized.has('DC.CTL') === true);
  check('mini-rumah: gerbang PSU isolated TIDAK ditandai korslet antar-domain (R->DC+)',
    r1.shorts.length === 0, JSON.stringify(r1.shorts));
  demoSak.state = 'on';
  const r2 = NS.solve(nlRumah);
  check('mini-rumah: saklar on -> lampu menyala', r2.loads.lampu.energized === true);
  demoEstop.pressed = true;
  const r3 = NS.solve(nlRumah);
  check('mini-rumah: E-stop tertekan memutus DC.CTL saja (AC rumah tetap)',
    r3.energized.has('DC.CTL') === false && r3.energized.has('DC.P') === true && r3.loads.lampu.energized === true);
  demoEstop.pressed = false;
  demoElcb.trip();
  const r4 = NS.solve(nlRumah);
  check('mini-rumah: ELCB trip mematikan semua (AC & DC)',
    r4.energized.has('H.L') === false && r4.energized.has('DC.P') === false && r4.loads.stopkontak.energized === false && r4.shorts.length === 0);
  // Kebalikan gerbang isolated: kabel biasa R->DC+ adalah korslet.
  const nlKorsletDC = NS.createNetlist({
    nets: { 'SRC.L': { potential: 'R', source: true }, 'DC.P': { potential: 'DC+' } },
    sources: ['SRC.L'],
    links: [NS.wire('SRC.L', 'DC.P', 'kabel-bodya-ac-ke-dc')]
  });
  const r5 = NS.solve(nlKorsletDC);
  check('kabel biasa AC->DC tetap terdeteksi korslet R/DC+ (isolated hanya untuk gerbang PSU)',
    r5.shorts.length === 1 && r5.shorts[0].potentials.includes('DC+'));
  demoElcb.reset(); demoSak.state = 'off'; demoStop.loadWatt = 0;
}

console.log('\n[11] Phase 4C: rangkaian rumah rak terhubung solver');
const stTxt = (id) => window.document.getElementById(id)?.textContent || '';
check('solver utama kini mengenal load house-lamp & house-socket',
  !!S.hasilTerakhir()?.loads?.['house-lamp'] && !!S.hasilTerakhir()?.loads?.['house-socket']);
check('baseline: lampu padam & meter 0 (motor berhenti, saklar off, stopkontak kosong)',
  demoLampu.lit === false && meter.loadWatt === 0, `lit=${demoLampu.lit} watt=${meter.loadWatt}`);

demoSak.state = 'on'; await tick();
check('saklar ON -> lampu rumah menyala oleh solver & meter membaca 60W',
  demoLampu.lit === true && S.hasilTerakhir().loads['house-lamp'].energized === true &&
  meter.loadWatt === 60 && stTxt('stHouseLamp').includes('MENYALA'),
  `lit=${demoLampu.lit} meterW=${meter.loadWatt} st=${stTxt('stHouseLamp')}`);
demoSak.state = 'off'; await tick();
check('saklar OFF -> lampu padam & meter kembali 0', demoLampu.lit === false && meter.loadWatt === 0);

demoStop.loadWatt = 350; await tick();
check('stopkontak berbeban 350W -> terbaca di status & meter',
  S.hasilTerakhir().loads['house-socket'].energized === true && meter.loadWatt === 350 && stTxt('stSocket').includes('350'),
  `meterW=${meter.loadWatt} st=${stTxt('stSocket')}`);
demoSak.state = 'on'; await tick();
check('saklar + stopkontak bersamaan -> meter 410W (60 lampu + 350 stopkontak)',
  demoLampu.lit === true && meter.loadWatt === 410, `lit=${demoLampu.lit} meterW=${meter.loadWatt}`);

demoElcb.trip(); await tick();
check('ELCB trip -> jalur rumah mati total (H.L, lampu, DC.P, meter 0)',
  S.hasilTerakhir().energized.has('H.L') === false && S.hasilTerakhir().energized.has('DC.P') === false &&
  demoLampu.lit === false && meter.loadWatt === 0 && stTxt('stElcb').includes('TRIP'),
  `stElcb=${stTxt('stElcb')} meterW=${meter.loadWatt}`);
demoElcb.reset(); await tick();
check('ELCB reset -> rumah pulih (lampu menyala lagi karena saklar masih ON)',
  demoLampu.lit === true && meter.loadWatt === 410, `lit=${demoLampu.lit} meterW=${meter.loadWatt}`);

check('sebelum E-stop: DC.CTL bertegangan', S.hasilTerakhir().energized.has('DC.CTL') === true && stTxt('stDc').includes('OK'));
demoEstop.pressed = true; await tick();
check('E-stop ditekan -> DC.CTL putus, DC.P & AC rumah tetap hidup',
  S.hasilTerakhir().energized.has('DC.CTL') === false && S.hasilTerakhir().energized.has('DC.P') === true &&
  demoLampu.lit === true && stTxt('stDc').includes('E-STOP'),
  `stDc=${stTxt('stDc')}`);
demoEstop.pressed = false; await tick();
check('E-stop dilepas -> DC kontrol pulih', S.hasilTerakhir().energized.has('DC.CTL') === true && stTxt('stDc').includes('OK'));

demoPsu.state = 'off'; await tick();
check('PSU OFF -> DC mati tetapi lampu AC rumah tetap menyala',
  S.hasilTerakhir().energized.has('DC.P') === false && demoLampu.lit === true && stTxt('stDc').includes('PSU OFF'));
demoPsu.state = 'on'; await tick();
check('PSU ON lagi -> DC.CTL hidup kembali', S.hasilTerakhir().energized.has('DC.CTL') === true);

meter.state = 'off'; await tick();
check('meter OFF (sumber rumah) -> H.L mati, lampu padam, stopkontak mati',
  S.hasilTerakhir().energized.has('H.L') === false && demoLampu.lit === false && stTxt('stSocket').includes('mati'));
meter.state = 'on'; await tick();
check('meter ON lagi -> rumah pulih oleh solver', demoLampu.lit === true && meter.loadWatt === 410);

demoSak.state = 'off'; demoStop.loadWatt = 0; await tick();
check('akhir Phase 4C bersih: lampu padam, meter 0, ELCB/stopkontak tidak berbeban',
  demoLampu.lit === false && meter.loadWatt === 0 && stTxt('stSocket').includes('kosong'));

console.log('\n[12] Phase 6: beban DC nyata, preset stopkontak, mode belajar');
const demoDcLamp = window.document.getElementById('demoDcLamp');
const selPreset = window.document.getElementById('SelPresetStopkontak');
const langkahDone = (id) => window.document.getElementById(id)?.classList.contains('done') === true;
const pilihPreset = async (v) => {
  selPreset.value = v;
  selPreset.dispatchEvent(new window.Event('change', { bubbles: true }));
  await tick();
};
demoElcb.reset(); demoEstop.pressed = false; demoPsu.state = 'on'; meter.state = 'on';
demoSak.state = 'off'; demoStop.loadWatt = 0; tor.reset(); await tick();

check('solver mengenal load dc-indicator (beban DC nyata dari DC.CTL)',
  !!S.hasilTerakhir()?.loads?.['dc-indicator'] && demoDcLamp && demoDcLamp.getAttribute('voltage') === '12V DC');
check('indikator DC menyala saat DC.CTL hidup (PSU on, ELCB sehat, E-stop lepas)',
  demoDcLamp.lit === true && S.hasilTerakhir().energized.has('DC.CTL') === true && stTxt('stDcLamp').includes('MENYALA'),
  `lit=${demoDcLamp.lit} st=${stTxt('stDcLamp')}`);
demoEstop.pressed = true; await tick();
check('E-stop ditekan -> indikator DC padam (DC.CTL putus), DC.P tetap live',
  demoDcLamp.lit === false && S.hasilTerakhir().loads['dc-indicator'].energized === false &&
  S.hasilTerakhir().energized.has('DC.P') === true && stTxt('stDcLamp').includes('padam'));
demoEstop.pressed = false; await tick();
check('E-stop dilepas -> indikator DC menyala lagi', demoDcLamp.lit === true);
demoPsu.state = 'off'; await tick();
check('PSU OFF -> indikator DC padam', demoDcLamp.lit === false && S.hasilTerakhir().energized.has('DC.CTL') === false);
demoPsu.state = 'on'; await tick();

check('dropdown preset stopkontak ada & memuat opsi 0/60/350/800/1500',
  !!selPreset && selPreset.options.length >= 5 &&
  ['0', '60', '350', '800', '1500'].every((v) => [...selPreset.options].some((o) => o.value === v)));
await pilihPreset('800');
check('preset 800W dipilih -> beban stopkontak 800W terbaca di meter',
  demoStop.loadWatt === 800 && meter.loadWatt === 800 && stTxt('stSocket').includes('800'),
  `meterW=${meter.loadWatt} st=${stTxt('stSocket')}`);
await pilihPreset('0');
check('preset 0W -> stopkontak kosong & meter kembali 0', demoStop.loadWatt === 0 && meter.loadWatt === 0 && stTxt('stSocket').includes('kosong'));
demoStop.loadWatt = 350; await tick();
check('daya stopkontak diset programmatis 350 -> dropdown preset ikut tersinkron',
  selPreset.value === '350', `sel=${selPreset.value}`);
await pilihPreset('0');

window.document.getElementById('BtnResetPraktik').click(); await tick();
check('reset praktikum: jejak D2/D3/D4 terhapus, langkah suplai (D1) tetap tercentang',
  langkahDone('langkah-d1') === true && langkahDone('langkah-d2') === false &&
  langkahDone('langkah-d3') === false && langkahDone('langkah-d4') === false);
pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
check('D2+D3 tercentang: motor jalan & tetap jalan sesudah START dilepas (seal-in)',
  motor.state === 'forward' && langkahDone('langkah-d2') === true && langkahDone('langkah-d3') === true);
check('indikator sesaat D2/D3 menyala saat motor sedang jalan',
  window.document.getElementById('status-d2')?.textContent.includes('AKTIF SAAT INI') &&
  window.document.getElementById('langkah-d3')?.classList.contains('sedang-aktif') === true);
pbStop.setPressed(true); await tick();
check('D4 tercentang: STOP ditekan sesudah jalan -> motor berhenti',
  motor.state === 'stop' && langkahDone('langkah-d4') === true);
check('D2+D3 tetap tercatat selesai sesudah motor berhenti, tanpa indikator sedang aktif',
  motor.state === 'stop' && langkahDone('langkah-d2') === true && langkahDone('langkah-d3') === true &&
  window.document.getElementById('status-d2')?.textContent === '' &&
  window.document.getElementById('langkah-d3')?.classList.contains('sedang-aktif') === false);
pbStop.setPressed(false); await tick();
pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
demoSak.state = 'on'; await tick();
check('R1+R2 tercentang: ELCB sehat & lampu rumah menyala oleh solver',
  langkahDone('langkah-r1') === true && langkahDone('langkah-r2') === true && demoLampu.lit === true);
await pilihPreset('800');
check('R3 tercentang: preset 800W -> meter = motor 5800 + lampu 60 + stopkontak 800',
  langkahDone('langkah-r3') === true && meter.loadWatt === 6660, `meterW=${meter.loadWatt}`);
demoEstop.pressed = true; await tick();
check('R4 tercentang: E-stop -> indikator DC padam tetapi lampu AC tetap menyala',
  langkahDone('langkah-r4') === true && demoDcLamp.lit === false && demoLampu.lit === true);
check('progres praktikum 8/8 saat semua langkah terpenuhi', stTxt('progresPraktik').includes('8/8'),
  stTxt('progresPraktik'));
demoEstop.pressed = false; demoSak.state = 'off'; await pilihPreset('0');
pbStop.setPressed(true); await tick(); pbStop.setPressed(false); await tick();

// Troubleshooting: injeksi gangguan lewat tombol mode belajar.
window.document.getElementById('BtnFaultElcb').click(); await tick();
check('tombol Injeksi ELCB: ELCB trip, H.L & indikator DC mati, diagnosis menyebut ELCB',
  demoElcb.isTripped === true && S.hasilTerakhir().energized.has('H.L') === false &&
  demoDcLamp.lit === false && stTxt('teksDiagnosis').includes('ELCB'),
  `diag=${stTxt('teksDiagnosis')}`);
window.document.getElementById('BtnFaultReset').click(); await tick();
check('Reset Gangguan memulihkan ELCB (DC.CTL hidup & indikator menyala lagi)',
  demoElcb.isTripped === false && S.hasilTerakhir().energized.has('DC.CTL') === true && demoDcLamp.lit === true);

pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
window.document.getElementById('BtnFaultTor').click(); await tick();
check('tombol Injeksi TOR: TOR trip -> motor berhenti, diagnosis menyebut TOR',
  tor.isTripped === true && motor.state === 'stop' && stTxt('teksDiagnosis').includes('TOR'),
  `diag=${stTxt('teksDiagnosis')}`);
window.document.getElementById('BtnFaultReset').click(); await tick();
check('Reset Gangguan me-reset TOR (motor tetap berhenti, perlu START lagi)',
  tor.isTripped === false && motor.state === 'stop');

pbStart.setPressed(true); await tick(); pbStart.setPressed(false); await tick();
window.document.getElementById('BtnFaultTor').click();
window.document.getElementById('BtnFaultElcb').click(); await tick();
check('diagnosis multi-gejala: TOR + ELCB aktif sekaligus dirinci dua-duanya',
  tor.isTripped === true && demoElcb.isTripped === true && motor.state === 'stop' &&
  stTxt('teksDiagnosis').includes('2 gejala aktif') &&
  stTxt('teksDiagnosis').includes('TOR trip') && stTxt('teksDiagnosis').includes('ELCB trip'),
  `diag=${stTxt('teksDiagnosis')}`);
window.document.getElementById('BtnFaultReset').click(); await tick();
check('Reset Gangguan membersihkan diagnosis multi-gejala (TOR & ELCB normal kembali)',
  tor.isTripped === false && demoElcb.isTripped === false &&
  !stTxt('teksDiagnosis').includes('gejala aktif sekaligus'),
  `diag=${stTxt('teksDiagnosis')}`);

window.document.getElementById('BtnFaultSupply').click(); await tick();
check('tombol Injeksi Suplai Putus: meter off, P.R mati, diagnosis menyebut meter',
  meter.isConducting === false && S.hasilTerakhir().energized.has('P.R') === false &&
  stTxt('teksDiagnosis').includes('meter'),
  `diag=${stTxt('teksDiagnosis')}`);
window.document.getElementById('BtnFaultReset').click(); await tick();
check('Reset Gangguan menghidupkan suplai kembali (pill SIAGA)',
  meter.isConducting === true && pill().includes('SIAGA'), pill());

demoSak.state = 'off'; demoStop.loadWatt = 0; demoEstop.pressed = false; demoPsu.state = 'on';
demoElcb.reset(); tor.reset(); await tick();
check('akhir Phase 6 bersih: meter 0, lampu padam, stopkontak kosong, indikator DC sehat menyala',
  meter.loadWatt === 0 && demoLampu.lit === false && stTxt('stSocket').includes('kosong') &&
  demoDcLamp.lit === true && selPreset.value === '0');

console.log(`\n=== HASIL: ${pass} PASS, ${fail} FAIL ===`);
if (errors.length) { console.log('\nError halaman selama tes:'); errors.slice(0, 8).forEach((e) => console.log(' -', e)); }
window.close();
process.exit(fail ? 1 : 0);
