/**
 * Simulasi.js — Skenario A (DOL starter) + B (timer ON-delay) di atas mesin netlist (Phase 2).
 *
 * Rangkaian dinyatakan sebagai NETLIST (lihat netlist.js), kontak-kontaknya
 * dibaca dari komponen asli lewat adapter (adapter.js). Solver BFS iteratif
 * menghitung net mana yang bertegangan sampai titik setimbang: koil yang
 * kedua ujungnya bertegangan diaktifkan (energize), kontaknya menutup,
 * BFS diulang — seal-in 13-14, rantai STOP/TOR 95-96, dan NO timer
 * ON-delay bekerja sebagai akibat umum dari mekanisme itu, bukan rumus
 * seri/paralel tempelan seperti PoC event-chain sebelumnya.
 *
 * Pemicu solve (semua digabung adapter.createScheduler):
 *  - event *-change dari komponen (bubbles+composed)
 *  - MutationObserver pada atribut `state` MCB/MCCB/kontaktor (setter diam, AUDIT no.5)
 *  - tombol UI & checkbox timer
 * Output (motor, pilot lamp, beban meter) diterapkan hanya bila berubah,
 * sehingga solve kedua yang dipicu event output berhenti sendiri.
 */
(function () {
    'use strict';

    const A = window.SimAdapter;
    const NS = window.NetlistSolver;
    if (!A || !NS) { console.error('SimAdapter/NetlistSolver belum dimuat — periksa urutan <script> di index.html'); return; }

    const el = (id) => document.getElementById(id);
    const meter     = el('meterPln1');
    const mccb      = el('mccb1');
    const mcb3p     = el('mcb3p1');
    const km        = el('km1');        // schneider-contactor
    const tor       = el('tor1');       // schneider-tor
    const motor     = el('motor1');
    const pbStop    = el('pbStop');
    const pbStart   = el('pbStart');
    const timer     = el('timer1');
    const lampStop  = el('lampStop');
    const lampRun   = el('lampRun');
    const lampTrip  = el('lampTrip');
    // Phase 4C: komponen rak Phase 5 yang kini terhubung ke solver sebagai rangkaian rumah.
    const demoSak     = el('demoSak');
    const demoLampu   = el('demoLampu');
    const demoStop    = el('demoStopkontak');
    const demoElcb    = el('demoElcb');
    const demoEstop   = el('demoEstop');
    const demoPsu     = el('demoPsu');
    // Phase 6: indikator beban DC nyata (DC.CTL -> DC-) & preset beban stopkontak.
    const demoDcLamp  = el('demoDcLamp');
    const selPreset   = el('SelPresetStopkontak');
    const chkTimer  = el('ChkTimer');
    const logList   = el('logList');

    const timerDipakai = () => !!chkTimer.checked;
    let lastStateKey = '';
    let lastResult = null;
    let faultActive = false;
    let overloadSince = null;   // TOR: awal motor jalan dengan arus > setting
    let overloadTicker = null;  // ticker solve berkala khusus trip otomatis TOR
    // Phase 6: jejak praktikum terpandu yang tak bisa dibaca dari keadaan sesaat.
    let pernahJalan = false;   // motor sempat berjalan (langkah D2 tercatat selesai)
    let pernahSealIn = false;  // motor sempat tetap jalan sesudah START dilepas (langkah D3)
    let pernahStop = false;    // STOP ditekan sesudah motor jalan (langkah D4)

    /* ---------------- bangun netlist skenario dari kontak adapter ---------------- */
    function contactLink(fromNet, toNet, compEl, contactId) {
        const c = A.contactById(compEl, contactId);
        if (!c) throw new Error('Kontak "' + contactId + '" tidak dikenal untuk <' + A.typeOf(compEl) + '>');
        const link = NS.contact(fromNet, toNet, c.closed, compEl.id + ':' + contactId, { isolated: !!c.isolated });
        if (c.isolated) link.isolated = true;
        return link;
    }

    function bangunNetlist() {
        const nets = {};
        function net(name, potential, source) { nets[name] = { potential: potential || null, source: !!source }; }
        ['SRC.R', 'SRC.S', 'SRC.T', 'SRC.N'].forEach((n) => net(n, n.slice(4), true));
        ['M.R', 'M.S', 'M.T', 'M.N'].forEach((n) => net(n, n.slice(2), false));
        ['B.R', 'B.S', 'B.T', 'B.N'].forEach((n) => net(n, n.slice(2), false));
        ['P.R', 'P.S', 'P.T', 'P.N'].forEach((n) => net(n, n.slice(2), false));
        ['D.R', 'D.S', 'D.T'].forEach((n) => net(n, n.slice(2), false));       // keluar KM1
        ['MO.R', 'MO.S', 'MO.T'].forEach((n) => net(n, n.slice(3), false));    // keluar TOR ke motor U1/V1/W1
        ['MU.U2', 'MU.V2', 'MU.W2'].forEach((n) => net(n, null, false));        // ujung bebas motor
        ['C0', 'C1', 'C2', 'C3', 'C4', 'C5'].forEach((n) => net(n, 'R', false)); // kontrol (disadap dari P.R)
        // Phase 3: net cadangan untuk terminal bebas yang belum terpakai di rangkaian tetap.
        ['X.KM21', 'X.KM22', 'X.T1', 'X.T4', 'X.T8', 'X.T12'].forEach((n) => net(n, null, false));
        // Phase 5: net instalasi rumah (H.*) & DC kontrol (DC.*) dari adapter (sumber tunggal).
        (A.NET_BARU || []).forEach((n) => net(n.name, n.potential, false));

        const links = [];
        // Meter (gerbang suplai) -> MCCB -> MCB 3P
        links.push(contactLink('SRC.R', 'M.R', meter, 'gate-R'));
        links.push(contactLink('SRC.S', 'M.S', meter, 'gate-S'));
        links.push(contactLink('SRC.T', 'M.T', meter, 'gate-T'));
        links.push(contactLink('SRC.N', 'M.N', meter, 'gate-N'));
        ['R', 'S', 'T'].forEach((s, i) => {
            links.push(contactLink('M.' + s, 'B.' + s, mccb, 'main-' + (i + 1)));
            links.push(contactLink('B.' + s, 'P.' + s, mcb3p, 'main-' + (i + 1)));
        });
        links.push(NS.wire('M.N', 'B.N', 'wire-netral-1'));
        links.push(NS.wire('B.N', 'P.N', 'wire-netral-2'));
        // Daya utama: KM1 lalu TOR ke motor
        ['R', 'S', 'T'].forEach((s, i) => {
            links.push(contactLink('P.' + s, 'D.' + s, km, 'main-' + (i + 1)));
            links.push(contactLink('D.' + s, 'MO.' + s, tor, 'main-' + (i + 1)));
        });
        // Ujung bebas motor & jumper star/delta mengikuti mode komponen
        const motorTermNet = { U1: 'MO.R', V1: 'MO.S', W1: 'MO.T', U2: 'MU.U2', V2: 'MU.V2', W2: 'MU.W2' };
        A.motorJumpers(motor).forEach((j) => {
            links.push(NS.contact(motorTermNet[j.from], motorTermNet[j.to], j.closed, 'motor:' + j.id));
        });
        // Kontrol: sadapan fasa P.R -> STOP(NC) -> [START(NO) ∥ seal-in 13-14] -> timer NO -> TOR 95-96 -> koil A1
        links.push(NS.wire('P.R', 'C0', 'sadap-kontrol'));
        links.push(contactLink('C0', 'C1', pbStop, 'nc-1-2'));
        links.push(contactLink('C1', 'C2', pbStart, 'no-3-4'));
        links.push(contactLink('C1', 'C2', km, 'aux-no-13-14'));
        const timerNo = A.contactById(timer, 'timer-no-1');
        links.push(NS.contact('C2', 'C3', () => !timerDipakai() || !!timerNo.closed(), 'timer1:timer-no-1'));
        links.push(contactLink('C3', 'C4', tor, 'aux-nc-95-96'));
        // Cabang lampu TRIP dari TOR NO 97-98 (disadap sebelum STOP agar tetap terlihat saat stop ditekan)
        links.push(contactLink('C0', 'C5', tor, 'aux-no-97-98'));
        // Phase 4C — cabang rumah 1-fasa (disadap dari keluaran meter M.*, sebelum MCCB motor):
        // M.R/M.N -> ELCB (in->out) -> H.L/H.N; saklar H.L->H.SW; PSU gerbang terisolasi ke DC;
        // E-stop NC memutus DC.CTL. Lampu & stopkontak adalah load pada H.SW/H.L terhadap H.N.
        links.push(NS.wire('M.R', 'H.EINL', 'rumah-sumber-L'));
        links.push(NS.wire('M.N', 'H.EINN', 'rumah-sumber-N'));
        links.push(contactLink('H.EINL', 'H.L', demoElcb, 'main-L'));
        links.push(contactLink('H.EINN', 'H.N', demoElcb, 'main-N'));
        links.push(contactLink('H.L', 'H.SW', demoSak, 'main-1'));
        links.push(contactLink('H.L', 'DC.P', demoPsu, 'gate-dc-plus'));
        links.push(contactLink('H.N', 'DC.N', demoPsu, 'gate-dc-minus'));
        links.push(contactLink('DC.P', 'DC.CTL', demoEstop, 'aux-nc-11-12'));

        return NS.createNetlist({
            nets,
            sources: ['SRC.R', 'SRC.S', 'SRC.T', 'SRC.N'],
            links,
            coils: [
                {
                    id: 'km1-coil', a: 'C4', b: 'B.N',
                    isOn: () => km.state === 'on',
                    apply: (on) => A.syncContactorEnergize(km, on)
                },
                {
                    // Mode timer mati: koil dipaksa lepas (apply selalu false) & kontak NO di-bypass di atas.
                    id: 'timer1-coil', a: 'C1', b: 'B.N',
                    isOn: () => !!timer.isEnergized,
                    apply: (on) => A.syncTimerEnergize(timer, on && timerDipakai())
                }
            ],
            loads: [
                { id: 'motor', terminals: ['MO.R', 'MO.S', 'MO.T'], needs: 'all' },
                { id: 'lamp-run', terminals: ['C4', 'B.N'], needs: 'all' },
                { id: 'lamp-trip', terminals: ['C5', 'B.N'], needs: 'all' },
                // Lampu STOP = indikator "disuplai tapi berhenti": bukan load pasif, maka check kustom.
                { id: 'lamp-stop', terminals: [], check: (live, results) => live.has('C0') && !(results.motor && results.motor.energized) },
                // Phase 4C: beban rumah — lampu lewat saklar, stopkontak langsung dari H.L.
                { id: 'house-lamp', terminals: ['H.SW', 'H.N'] },
                { id: 'house-socket', terminals: ['H.L', 'H.N'] },
                // Phase 6: beban DC nyata — indikator pilot-lamp 12V pada DC.CTL terhadap DC.N.
                { id: 'dc-indicator', terminals: ['DC.CTL', 'DC.N'] }
            ]
        });
    }

    const netlist = bangunNetlist();

    /* Phase 3: registry terminal komponen -> net skenario (untuk kabel bebas).
       Timer: pin 9 = sisi C3 (COM bersama NO1 5-9 & NC1 1-9), 13/14 = koil.
       Terminal meter tidak dibuka (fungsi 1-4 mengikuti datasheet; gerbangnya
       sudah dimodelkan sebagai gate-R/S/T/N). */
    const TERMINAL_NET = {
        'mccb1|line-1': 'M.R', 'mccb1|line-2': 'M.S', 'mccb1|line-3': 'M.T',
        'mccb1|load-1': 'B.R', 'mccb1|load-2': 'B.S', 'mccb1|load-3': 'B.T',
        'mcb3p1|line-1': 'B.R', 'mcb3p1|line-2': 'B.S', 'mcb3p1|line-3': 'B.T',
        'mcb3p1|load-1': 'P.R', 'mcb3p1|load-2': 'P.S', 'mcb3p1|load-3': 'P.T',
        'km1|1-L1': 'P.R', 'km1|2-T1': 'D.R', 'km1|3-L2': 'P.S', 'km1|4-T2': 'D.S',
        'km1|5-L3': 'P.T', 'km1|6-T3': 'D.T', 'km1|13-NO': 'C1', 'km1|14-NO': 'C2',
        'km1|21-NC': 'X.KM21', 'km1|22-NC': 'X.KM22', 'km1|A1': 'C4', 'km1|A2': 'B.N',
        'tor1|1L1': 'D.R', 'tor1|2T1': 'MO.R', 'tor1|3L2': 'D.S', 'tor1|4T2': 'MO.S',
        'tor1|5L3': 'D.T', 'tor1|6T3': 'MO.T', 'tor1|95': 'C3', 'tor1|96': 'C4',
        'tor1|97': 'C0', 'tor1|98': 'C5',
        'motor1|U1': 'MO.R', 'motor1|V1': 'MO.S', 'motor1|W1': 'MO.T',
        'motor1|U2': 'MU.U2', 'motor1|V2': 'MU.V2', 'motor1|W2': 'MU.W2',
        'pbStop|1': 'C0', 'pbStop|2': 'C1', 'pbStart|3': 'C1', 'pbStart|4': 'C2',
        'lampStop|X1': 'C0', 'lampStop|X2': 'B.N',
        'lampRun|X1': 'C4', 'lampRun|X2': 'B.N',
        'lampTrip|X1': 'C5', 'lampTrip|X2': 'B.N',
        'timer1|14': 'C1', 'timer1|13': 'B.N', 'timer1|5': 'C2', 'timer1|9': 'C3',
        'timer1|1': 'X.T1', 'timer1|4': 'X.T4', 'timer1|8': 'X.T8', 'timer1|12': 'X.T12',
        // Phase 5: terminal komponen dasar rumah & kontrol (panel 4) -> net H.*/DC.*
        'demoSak|in': 'H.L', 'demoSak|out': 'H.SW',
        'demoLampu|X1': 'H.SW', 'demoLampu|X2': 'H.N',
        'demoStopkontak|L': 'H.L', 'demoStopkontak|N': 'H.N', 'demoStopkontak|PE': 'H.PE',
        'demoElcb|in-L': 'H.EINL', 'demoElcb|in-N': 'H.EINN', 'demoElcb|out-L': 'H.L', 'demoElcb|out-N': 'H.N',
        'demoEstop|11': 'DC.P', 'demoEstop|12': 'DC.CTL', 'demoEstop|13': 'DC.P', 'demoEstop|14': 'DC.CTL2',
        'demoPsu|L': 'H.L', 'demoPsu|N': 'H.N', 'demoPsu|PE': 'H.PE', 'demoPsu|DC+': 'DC.P', 'demoPsu|DC-': 'DC.N',
        // Phase 6: indikator beban DC (panel 4) — terminalnya ikut registry kabel bebas.
        'demoDcLamp|X1': 'DC.CTL', 'demoDcLamp|X2': 'DC.N'
    };
    let kabelBebas = null; // dibuat sesudah scheduler ada, di bawah

    /* Kabel korsleting Fasa-Netral untuk demonstrasi (di luar jalur normal). */
    const faultLink = NS.wire('P.R', 'B.N', 'korslet-fasa-netral');
    let faultInstalled = false;
    function setFault(installed, silent) {
        const idx = netlist.links.indexOf(faultLink);
        if (installed && idx < 0) netlist.links.push(faultLink);
        if (!installed && idx >= 0) netlist.links.splice(idx, 1);
        faultInstalled = installed;
        el('BtnShort').textContent = installed
            ? 'Lepas Kabel Korsleting'
            : 'Pasang Korsleting Fasa–Netral';
        if (!silent) {
            log(installed
                ? 'Kabel korsleting Fasa–Netral terpasang (mode demonstrasi).'
                : 'Kabel korsleting dilepas. MCCB yang trip harus di-ON-kan manual.');
        }
    }

    /* ---------------- util tampilan ---------------- */
    const onOff = (b) => b ? '<span class="st-on">ON</span>' : '<span class="st-off">OFF</span>';

    function log(text) {
        const li = document.createElement('li');
        li.textContent = text;
        logList.prepend(li);
        while (logList.children.length > 14) logList.lastChild.remove();
    }

    function setWire(id, live, labelLive, labelDead) {
        const w = el(id);
        if (!w) return;
        w.classList.toggle('live', !!live);
        const span = w.querySelector('span');
        if (span) span.textContent = live ? labelLive : labelDead;
    }

    /* ---------------- Phase 6: mode belajar ---------------- */
    function perbaruiPraktikum(k) {
        // D2/D3 memakai jejak pencapaian (tetap tercentang sesudah motor berhenti);
        // label "sedang aktif" di bawahnya menunjukkan keadaan sesaat secara terpisah.
        const langkah = {
            'langkah-d1': k.supply,
            'langkah-d2': pernahJalan,
            'langkah-d3': pernahSealIn,
            'langkah-d4': pernahStop,
            'langkah-r1': !!demoElcb.isConducting,
            'langkah-r2': k.houseLampOn,
            'langkah-r3': k.socketWatt > 0,
            'langkah-r4': demoEstop.isPressed && k.live.has('DC.P') && !k.live.has('DC.CTL') && k.houseLampOn
        };
        const sedangAktif = {
            'langkah-d2': k.motorRun,
            'langkah-d3': k.motorRun && !pbStart.isPressed
        };
        let done = 0;
        Object.keys(langkah).forEach((id) => {
            const li = el(id);
            if (!li) return;
            const on = !!langkah[id];
            li.classList.toggle('done', on);
            const tanda = li.querySelector('.langkah-tanda');
            if (tanda) tanda.textContent = on ? '☑' : '☐';
            const aktifSaatIni = !!sedangAktif[id];
            li.classList.toggle('sedang-aktif', aktifSaatIni);
            const status = li.querySelector('.langkah-status');
            if (status) status.textContent = aktifSaatIni ? ' ● AKTIF SAAT INI' : '';
            if (on) done++;
        });
        const teks = el('progresPraktik');
        if (teks) teks.textContent = done + '/8 langkah selesai';
        const fill = el('barPraktikFill');
        if (fill) fill.style.width = (done / 8 * 100) + '%';
        return done;
    }

    function perbaruiDiagnosis(k) {
        const box = el('teksDiagnosis');
        if (!box) return;
        // Semua gejala yang AKTIF saat ini dikumpulkan dulu; bila lebih dari satu,
        // semuanya dirinci sekaligus (bukan hanya penyebab dengan prioritas tertinggi).
        const gejala = [];
        if (k.res.shorts.length) gejala.push('⚠ Hubung singkat terdeteksi → MCCB trip. Lepas penyebab korslet, lalu ON-kan MCCB manual.');
        if (demoElcb.isTripped) gejala.push('ELCB trip: jalur rumah (lampu, stopkontak) & DC kontrol mati, tetapi cabang motor masih bisa jalan. Periksa penyebabnya, lalu reset ELCB.');
        if (tor.isTripped) gejala.push('TOR trip: motor berhenti karena kontak NC 95–96 membuka, lampu TRIP menyala. Reset TOR, lalu tekan START lagi.');
        if (!k.live.has('M.R')) gejala.push('Suplai dari meter putus: semua cabang (motor, rumah, DC) mati. Hidupkan meter PLN.');
        else if (!k.supply) gejala.push('Motor tidak bersuplai (MCCB/MCB 3P OFF), tetapi rumah tetap bertegangan. ON-kan MCCB + MCB 3P.');
        if (demoEstop.isPressed && demoPsu.isConducting) gejala.push('E-stop memutus jalur DC: DC.CTL putus → indikator DC padam, tetapi AC rumah & motor tidak terpengaruh. Lepas E-stop untuk memulihkan DC.');
        if (!demoPsu.isConducting) gejala.push('PSU kontrol OFF: tidak ada tegangan DC di DC.CTL. Hidupkan PSU.');

        let teks;
        if (gejala.length > 1) {
            teks = '⚠ ' + gejala.length + ' gejala aktif sekaligus — perbaiki satu per satu:\n• ' + gejala.join('\n• ');
        } else if (gejala.length === 1) {
            teks = gejala[0];
        } else if (k.motorRun) {
            teks = 'Semua normal: motor jalan, rumah & DC kontrol bertegangan.';
        } else {
            teks = 'Siaga: suplai ada. Tekan START untuk menjalankan motor; pakai saklar/preset stopkontak untuk sisi rumah.';
        }
        box.textContent = teks;
    }

    function resetPraktikum() { pernahJalan = false; pernahSealIn = false; pernahStop = false; }

    /* ---------------- solve + terapkan output + render ---------------- */
    function solveAndRender() {
        const res = NS.solve(netlist);
        lastResult = res;
        const live = res.energized;

        // Kebijakan korslet: MCCB utama yang trip. Sesudah trip kabel masih
        // terpasang -> solver tetap melaporkan short; log hanya sekali per episode.
        if (res.shorts.length && !faultActive) {
            faultActive = true;
            if (mccb.isConducting) {
                if (typeof mccb.changeState === 'function') mccb.changeState('trip');
                else A.setBreakerState(mccb, 'trip');
            }
            log('⚠ Hubung singkat terdeteksi (' + res.shorts[0].potentials.join('–') + ') → MCCB trip.');
            solveAndRenderOnceMore();
            return;
        }
        if (!res.shorts.length && faultActive) {
            faultActive = false;
            log('Hubung singkat hilang dari rangkaian.');
        }

        const motorRun = !!res.loads.motor.energized;
        const supply = live.has('P.R');
        const coilLive = !!(res.coils['km1-coil'] && res.coils['km1-coil'].live);
        const timerPass = !timerDipakai() || !!A.contactById(timer, 'timer-no-1').closed();

        // Terapkan output hanya bila berubah (idempotent -> solve berikutnya stabil).
        A.driveMotor(motor, motorRun ? 'forward' : 'stop');
        A.driveLamp(lampRun, !!res.loads['lamp-run'].energized);
        A.driveLamp(lampTrip, !!res.loads['lamp-trip'].energized);
        A.driveLamp(lampStop, !!res.loads['lamp-stop'].energized);
        // Phase 4C: output rumah — lampu mengikuti solver; meter membaca motor + rumah.
        const houseLampOn = !!(res.loads['house-lamp'] && res.loads['house-lamp'].energized);
        const houseSocketLive = !!(res.loads['house-socket'] && res.loads['house-socket'].energized);
        const lampWatt = houseLampOn ? (parseFloat(demoLampu.watt) || 0) : 0;
        const socketWatt = houseSocketLive ? (parseFloat(demoStop.loadWatt) || 0) : 0;
        const houseWatt = lampWatt + socketWatt;
        if (demoLampu) A.driveLamp(demoLampu, houseLampOn);
        // Phase 6: indikator DC mengikuti DC.CTL (output solver, seperti pilot lamp lain).
        const dcLampOn = !!(res.loads['dc-indicator'] && res.loads['dc-indicator'].energized);
        if (demoDcLamp) A.driveLamp(demoDcLamp, dcLampOn);
        // Jejak praktikum: motor sempat jalan, lalu STOP ditekan.
        if (motorRun) pernahJalan = true;
        if (motorRun && !pbStart.isPressed) pernahSealIn = true;
        if (pbStop.isPressed && pernahJalan) pernahStop = true;
        A.driveMeterLoad(meter, (motorRun ? 5800 : 0) + houseWatt);

        // TOR beban lebih otomatis: arus motor (estimasi dari daya terpasang) yang
        // melewati setting TOR selama ~2,5 detik (jeda termal) men-trip-kan TOR.
        // Ticker berkala memastikan trip terjadi meski tidak ada event lain.
        const arusMotor = A.motorCurrentAmp ? A.motorCurrentAmp(motorRun ? A.motorPowerWatt(motor) : 0) : 0;
        const settingTor = parseFloat(tor.getAttribute('current-amp')) || tor.settingAmpere || 0;
        if (motorRun && !tor.isTripped && settingTor > 0 && arusMotor > settingTor) {
            if (overloadSince == null) overloadSince = Date.now();
            if (!overloadTicker) overloadTicker = setInterval(() => scheduler.schedule(), 400);
            if (Date.now() - overloadSince >= 2500) {
                A.tripTor(tor);
                overloadSince = null;
                clearInterval(overloadTicker); overloadTicker = null;
                log('TOR trip otomatis: beban lebih (≈' + arusMotor.toFixed(1) + ' A melewati setting ' + settingTor + ' A).');
                solveAndRenderOnceMore();
                return;
            }
        } else {
            overloadSince = null;
            if (overloadTicker) { clearInterval(overloadTicker); overloadTicker = null; }
        }
        if (kabelBebas) kabelBebas.perbaruiEnergized(res); // Phase 3: cahaya alir kabel bebas

        /* ---- tampilan panel ---- */
        el('coilBadge').classList.toggle('on', km.state === 'on');
        el('coilBadge').innerHTML = 'KOIL A1–A2<br><b>' + (km.state === 'on' ? 'ON' : 'OFF') + '</b>';

        setWire('wireMeterMccb', live.has('M.R'), 'BERTEGANGAN', 'mati');
        setWire('wireMccbMcb', live.has('B.R'), 'BERTEGANGAN', 'mati');
        setWire('wireMain', supply, 'L1–L2–L3', 'tidak ada suplai');
        setWire('wireMotor', live.has('MO.R'), 'KE MOTOR', 'putus di KM/TOR');
        setWire('wireStop', live.has('C1'), 'tertutup', live.has('C0') ? 'STOP terbuka' : 'tidak ada suplai');
        setWire('wireSeal', live.has('C1') && live.has('C2'), 'START/seal-in tertutup', 'terbuka');
        setWire('wireTorNc', live.has('C3') && live.has('C4'), '95–96 tertutup', '95–96 putus (trip)');

        el('stSupply').innerHTML = onOff(supply);
        el('stCoil').innerHTML = onOff(coilLive);
        el('stContactor').innerHTML = onOff(!!km.isConducting);
        el('stTor').innerHTML = tor.isTripped ? '<span class="st-bad">TRIP</span>' : onOff(!!tor.isNc95_96Closed);
        el('stTimer').innerHTML = !timerDipakai() ? '<span class="st-off">tidak dipakai</span>' : onOff(timerPass);
        el('stMotor').innerHTML = motorRun ? '<span class="st-on">JALAN (CW)</span>' : '<span class="st-off">BERHENTI</span>';
        el('stLoad').textContent = (motorRun ? 5800 : 0) + houseWatt === 0
            ? '0 W'
            : (motorRun && houseWatt > 0
                ? '≈ ' + ((5800 + houseWatt).toLocaleString('id-ID')) + ' W (motor 5.800 + rumah ' + houseWatt + ')'
                : '≈ ' + (((motorRun ? 5800 : 0) + houseWatt).toLocaleString('id-ID')) + ' W');
        const stShort = el('stShort');
        if (stShort) stShort.innerHTML = res.shorts.length
            ? '<span class="st-bad">ADA — ' + res.shorts[0].potentials.join('–') + '</span>'
            : '<span class="st-off">TIDAK</span>';

        // Phase 4C: status rangkaian rumah & DC kontrol.
        const stElcb = el('stElcb');
        if (stElcb) stElcb.innerHTML = demoElcb.isTripped
            ? '<span class="st-bad">TRIP</span>' : onOff(!!demoElcb.isConducting);
        const stHouseLamp = el('stHouseLamp');
        if (stHouseLamp) stHouseLamp.innerHTML = houseLampOn
            ? '<span class="st-on">MENYALA — ' + lampWatt + ' W</span>' : '<span class="st-off">padam</span>';
        const stSocket = el('stSocket');
        if (stSocket) stSocket.innerHTML = !houseSocketLive
            ? '<span class="st-off">mati</span>'
            : (socketWatt > 0 ? '<span class="st-on">' + socketWatt + ' W</span>' : '<span class="st-off">bertegangan, kosong</span>');
        const stDc = el('stDc');
        if (stDc) stDc.innerHTML = live.has('DC.CTL')
            ? '<span class="st-on">12V OK — indikator menyala</span>'
            : (!demoPsu.isConducting ? '<span class="st-off">PSU OFF</span>'
                : (demoEstop.isPressed ? '<span class="st-bad">E-STOP PUTUS — indikator padam</span>' : '<span class="st-off">mati</span>'));
        const stDcLamp = el('stDcLamp');
        if (stDcLamp) stDcLamp.innerHTML = dcLampOn
            ? '<span class="st-on">MENYALA (DC.CTL bertegangan)</span>' : '<span class="st-off">padam</span>';
        // Phase 6: selaraskan dropdown preset bila daya stopkontak diubah dari program.
        if (selPreset && selPreset.options) {
            const v = String(socketWatt);
            const punya = Array.from(selPreset.options).some((o) => o.value === v);
            if (punya && selPreset.value !== v) selPreset.value = v;
        }

        // Phase 6: checklist praktikum & diagnosis mengikuti keadaan solver terbaru.
        perbaruiPraktikum({ supply, motorRun, houseLampOn, socketWatt, live, res });
        perbaruiDiagnosis({ supply, motorRun, live, res });

        const pill = el('statusPill');
        pill.className = 'status-pill';
        if (res.shorts.length)              { pill.classList.add('is-trip'); pill.textContent = 'HUBUNG SINGKAT — MCCB TRIP'; }
        else if (tor.isTripped && supply)   { pill.classList.add('is-trip'); pill.textContent = 'TOR TRIP — BEBAN LEBIH'; }
        else if (motorRun)                  { pill.classList.add('is-on');   pill.textContent = 'MOTOR JALAN'; }
        else if (supply)                    { pill.textContent = 'SIAGA (suplai ada, motor berhenti)'; }
        else                                { pill.classList.add('is-off');  pill.textContent = 'TIDAK ADA SUPLAI'; }

        const key = [supply, coilLive, motorRun, tor.isTripped, timerPass, res.shorts.length > 0, res.converged,
                     houseLampOn, houseSocketLive && socketWatt > 0, demoElcb.isTripped, demoEstop.isPressed, demoPsu.isConducting].join('|');
        if (key !== lastStateKey) {
            if (lastStateKey !== '') {
                if (!res.converged)                    log('⚠ Solver mencapai batas iterasi tanpa titik setimbang.');
                else if (res.shorts.length)            { /* sudah dicatat saat episode dimulai */ }
                else if (tor.isTripped)                log('TOR trip → kontak 95–96 putus → koil KM1 lepas → motor berhenti.');
                else if (demoElcb.isTripped)           log('ELCB trip → jalur rumah H.L/H.N putus → lampu, stopkontak & DC kontrol mati.');
                else if (demoEstop.isPressed && demoPsu.isConducting && live.has('H.L'))
                                                       log('E-stop ditekan → NC 11–12 membuka → jalur DC kontrol (DC.CTL) putus; AC rumah tidak terpengaruh.');
                else if (houseLampOn)                  log('Lampu rumah menyala (saklar ON, ELCB sehat).');
                else if (motorRun)                     log('Motor jalan. Kontaktor KM1 menarik (L1–L2–L3 ke motor).');
                else if (coilLive && !motorRun)        log('Koil KM1 bertegangan, menunggu kontak daya…');
                else if (supply)                       log('Suplai ada. Tekan START untuk menjalankan motor.');
                else                                   log('Suplai putus (meter/MCCB/MCB ada yang OFF).');
            }
            lastStateKey = key;
        }
    }

    // Sesudah MCCB trip oleh solver, hitung ulang sekali dengan keadaan pengaman baru.
    // Pakai penjadwal agar tidak rekursif sinkron di dalam solve yang sedang jalan.
    let tripResolveQueued = false;
    function solveAndRenderOnceMore() {
        if (tripResolveQueued) return;
        tripResolveQueued = true;
        queueMicrotask(() => { tripResolveQueued = false; scheduler.schedule(); });
    }

    /* ---------------- penjadwal & semua pemicu ---------------- */
    const scheduler = A.createScheduler(solveAndRender);
    const schedule = () => scheduler.schedule();

    ['button-change', 'contactor-change', 'breaker-change',
     'tor-change', 'meter-change', 'timer-change',
     // Phase 4C: event komponen rumah & kontrol ikut memicu solve ulang.
     'switch-change', 'lamp-load-change', 'socket-change', 'elcb-change', 'estop-change', 'psu-change'].forEach((name) => {
        document.addEventListener(name, function (e) {
            const d = e.detail || {};
            if (name === 'button-change') {
                log('Push button ' + (d.id || '') + ' ' + (d.isPressed ? 'ditekan' : 'dilepas') +
                    ' (NO=' + !!d.noClosed + ', NC=' + !!d.ncClosed + ').');
            }
            schedule();
        });
    });

    // Setter diam MCB/MCCB/kontaktor: amati atribut `state`-nya (AUDIT no. 5).
    A.observeSilentStates([mccb, mcb3p, km], schedule);

    // Phase 3: buat kabel bebas <skun-wire> (butuh scheduler untuk solve ulang).
    if (window.SimKabelBebas) {
        kabelBebas = window.SimKabelBebas.create({
            adapter: A, solver: NS, netlist, schedule, log,
            elemen: {
                mccb1: mccb, mcb3p1: mcb3p, km1: km, tor1: tor, motor1: motor,
                pbStop, pbStart, lampStop, lampRun, lampTrip, timer1: timer,
                demoSak: el('demoSak'), demoLampu: el('demoLampu'), demoStopkontak: el('demoStopkontak'),
                demoElcb: el('demoElcb'), demoEstop: el('demoEstop'), demoPsu: el('demoPsu'),
                demoDcLamp: el('demoDcLamp')
            },
            terminalNet: TERMINAL_NET,
            dockEl: el('kabelDock'),
            listEl: el('daftarKabel')
        });
    } else {
        console.error('SimKabelBebas belum dimuat — kabel bebas Phase 3 nonaktif.');
    }

    chkTimer.addEventListener('change', () => {
        log(chkTimer.checked ? 'Mode timer ON-delay aktif: motor menunggu timer selesai.' : 'Mode timer nonaktif (DOL langsung).');
        if (!chkTimer.checked) A.syncTimerEnergize(timer, false);
        schedule();
    });

    /* ---------------- tombol bantu simulasi ---------------- */
    /* ---------------- Phase 6: preset stopkontak & mode belajar ---------------- */
    if (selPreset) selPreset.addEventListener('change', () => {
        const watt = parseFloat(selPreset.value) || 0;
        const label = selPreset.options[selPreset.selectedIndex]
            ? selPreset.options[selPreset.selectedIndex].textContent : (watt + ' W');
        demoStop.loadWatt = watt; // memancarkan socket-change -> ikut solve
        log('Preset stopkontak dipilih: ' + label + '.');
        schedule();
    });

    const klikBelajar = (id, fn) => { const b = el(id); if (b) b.addEventListener('click', fn); };
    klikBelajar('BtnFaultElcb', () => {
        demoElcb.trip();
        log('Troubleshooting: ELCB di-trip paksa (injeksi gangguan). Amati lampu rumah, indikator DC & diagnosis!');
        schedule();
    });
    klikBelajar('BtnFaultTor', () => {
        A.tripTor(tor);
        log('Troubleshooting: TOR di-trip paksa (injeksi gangguan). Perhatikan lampu TRIP & motor.');
        schedule();
    });
    klikBelajar('BtnFaultSupply', () => {
        meter.state = 'off';
        log('Troubleshooting: suplai meter diputus (injeksi gangguan). Semua cabang ikut mati.');
        schedule();
    });
    klikBelajar('BtnFaultReset', () => {
        if (demoElcb.isTripped) demoElcb.reset();
        A.resetTor(tor);
        if (meter.state !== 'on') meter.state = 'on';
        A.setBreakerState(mccb, 'on');
        A.setBreakerState(mcb3p, 'on');
        log('Reset Gangguan: ELCB & TOR normal, meter/MCCB/MCB ON. Bila motor perlu jalan, tekan START lagi.');
        schedule();
    });
    klikBelajar('BtnResetPraktik', () => {
        resetPraktikum();
        log('Praktikum di-reset: jejak jalan/STOP dihapus. Langkah yang masih terpenuhi tetap tercentang.');
        schedule();
    });

    el('BtnOverload').addEventListener('click', () => {
        A.tripTor(tor);
        log('Skenario beban lebih: TOR dipaksa trip.');
        schedule();
    });
    el('BtnResetTor').addEventListener('click', () => {
        A.resetTor(tor);
        log('TOR di-reset. Tekan START lagi untuk jalan.');
        schedule();
    });
    el('BtnShort').addEventListener('click', () => { setFault(!faultInstalled); schedule(); });
    el('BtnResetAll').addEventListener('click', () => {
        A.setBreakerState(mccb, 'off');
        A.setBreakerState(mcb3p, 'off');
        A.resetTor(tor);
        if (kabelBebas) kabelBebas.lepasSemua(true);
        if (faultInstalled) setFault(false, true);
        A.syncTimerEnergize(timer, false);
        resetPraktikum();
        log('Simulasi di-reset: MCCB & MCB 3P OFF, TOR normal, korsleting dilepas.');
        schedule();
    });

    // Keadaan awal + pegangan debug/API untuk pengujian (window.simulasi).
    log('Panel siap (mesin netlist Phase 2). ON-kan MCCB lalu MCB 3-Phase, kemudian tahan START sesaat.');
    scheduler.flush();
    window.simulasi = {
        evaluasi: solveAndRender,          // nama lama dipertahankan (kompatibilitas PoC & tes)
        solve: solveAndRender,
        scheduler,
        netlist,
        faultLink,
        setFault,
        hasilTerakhir: () => lastResult,
        kabelBebas,
        terminalNet: TERMINAL_NET,
        adapter: A,
        solver: NS,
        meter, mccb, mcb3p, km, tor, motor, pbStop, pbStart, timer,
        demoSak, demoLampu, demoStop, demoElcb, demoEstop, demoPsu,
        // Phase 6: indikator beban DC, preset stopkontak, mode belajar.
        demoDcLamp, selPresetStopkontak: selPreset,
        belajar: { perbaruiPraktikum, perbaruiDiagnosis, resetPraktikum }
    };
})();
