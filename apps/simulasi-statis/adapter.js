/**
 * Adapter.js — kontrak terminal & penggerak komponen (Phase 2).
 *
 * Satu-satunya lapisan yang tahu cara membaca/menggerakkan tiap jenis
 * komponen material. Netlist & skenario hanya berbicara dalam
 * "kontak" abstrak: {id, from, to, kind, closed()} — from/to adalah
 * NAMA TERMINAL LOGIS komponen (lihat TERMINALS), bukan nama net.
 *
 * Hal-hal yang ditangani adapter (temuan di docs/AUDIT.md):
 *  1. Pemetaan soket timer H3Y-2 (pin soket PYF08A -> pasangan kontak NC/NO/COM/koil).
 *  2. Terminal atas TOR 1L1/3L2/5L3: pin tembaga itu ada di markup tapi
 *     TIDAK punya data-terminal -> hanya bisa disebut sebagai terminal logis;
 *     terminalPoint() mengembalikan null untuk mereka (terbukti via DOM).
 *  3. Setter `state` MCB/MCCB/kontaktor yang DIAM (tidak memancarkan event):
 *     observer MutationObserver (observeSilentStates) + driver yang
 *     memverifikasi hasil (syncContactorEnergize/syncTimerEnergize).
 *     Kontaktor selalu digerakkan lewat energize() yang memancarkan event.
 *  4. Push button: getter isNoClosed/isNcClosed bersifat generik; pasangan
 *     terminal yang diekspos mengikuti atribut `contact`
 *     (nc -> 1-2, no -> 3-4; 'both' diekspos logis dua-duanya tapi render
 *     komponen saat ini hanya menggambar satu pasangan — lihat catatan).
 */
(function (global) {
    'use strict';

    /** Pemetaan soket PYF08A pada timer Omron H3Y-2 (dari komentar & judul pin di komponen). */
    const TIMER_SOCKET = {
        coilMinus: '13',        // koil 12 V (-)
        coilPlus: '14',         // koil 12 V (+)
        com1: '9', com2: '12',  // common
        ncPairs: [['1', '9'], ['4', '12']],   // NC: tertutup sebelum timeout
        noPairs: [['5', '9'], ['8', '12']]    // NO: tertutup sesudah timeout
    };

    /** Terminal logis per tag (nama sesuai label/`data-terminal` pada komponen bila ada). */
    const TERMINALS = {
        'abb-mcb':                { daya: [['line', 'load']] },
        'abb-mcb-2p':             { daya: [['line-1', 'load-1'], ['line-2', 'load-2']] },
        'abb-mcb-3p':             { daya: [['line-1', 'load-1'], ['line-2', 'load-2'], ['line-3', 'load-3']] },
        'mitsubishi-mccb':        { daya: [['line-1', 'load-1'], ['line-2', 'load-2'], ['line-3', 'load-3']] },
        'schneider-contactor':    {
            daya: [['1-L1', '2-T1'], ['3-L2', '4-T2'], ['5-L3', '6-T3']],
            auxNO: [['13-NO', '14-NO']], auxNC: [['21-NC', '22-NC']], koil: ['A1', 'A2']
        },
        'schneider-tor':          {
            // Atas: LOGIS saja (pin tembaga tanpa data-terminal). Bawah: data-terminal ada.
            daya: [['1L1', '2T1'], ['3L2', '4T2'], ['5L3', '6T3']],
            auxNC: [['95', '96']], auxNO: [['97', '98']]
        },
        'three-phase-motor':      { terminal: ['U1', 'V1', 'W1', 'U2', 'V2', 'W2'] },
        'industrial-push-button': { no: [['3', '4']], nc: [['1', '2']] },
        'industrial-pilot-lamp':  { terminal: ['X1', 'X2'] },
        'omron-timer-h3y2':       {
            koil: [TIMER_SOCKET.coilMinus, TIMER_SOCKET.coilPlus],
            nc: TIMER_SOCKET.ncPairs, no: TIMER_SOCKET.noPairs,
            com: [TIMER_SOCKET.com1, TIMER_SOCKET.com2]
        },
        'pln-kwh-meter':          { terminal: ['1', '2', '3', '4'] },
        // Phase 5: komponen dasar instalasi rumah & kontrol
        'wall-toggle-switch':     { daya: [['in', 'out']] },
        'load-lamp':              { terminal: ['X1', 'X2'] },
        'wall-socket':            { terminal: ['L', 'N', 'PE'] },
        // Kanvas bebas: trafo = sumber 3P+N (seed solver skenario), LED = beban (center/thread), skun = titik sambung.
        'three-phase-transformer': { terminal: ['R', 'S', 'T', 'N'] },
        'led-bulb-fitting':       { terminal: ['center', 'thread'] },
        'fork-skun-lug':          { terminal: ['fork'] },
        'elcb-1p':                { daya: [['in-L', 'out-L']] },
        'elcb-2p':                { daya: [['in-L', 'out-L'], ['in-N', 'out-N']] },
        'elcb-3p':                { daya: [['in-R', 'out-R'], ['in-S', 'out-S'], ['in-T', 'out-T']] },
        'elcb-4p':                { daya: [['in-R', 'out-R'], ['in-S', 'out-S'], ['in-T', 'out-T'], ['in-N', 'out-N']] },
        'huyu-rcbo':              { daya: [['1', '2'], ['N1', 'N2']] },
        'busbar-terminal':        { terminal: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11'] },
        'emergency-stop':         { auxNC: [['11', '12']], auxNO: [['13', '14']] },
        'control-psu':            { acIn: ['L', 'N', 'PE'], dcOut: ['DC+', 'DC-'], terminal: ['DC+', 'DC-', 'L', 'N', 'PE'] }
    };

    const SIDES_3P = ['R', 'S', 'T'];

    /**
     * Phase 5: definisi net baru instalasi rumah (AC 1-fasa) & jalur DC kontrol,
     * beserta label potensialnya untuk deteksi korslet. Fasa rumah memakai
     * kelas potensial 'R' yang sama dengan fasa panel 3-fasa, sehingga kabel
     * bebas tidak salah menilai sambungan H.L <-> P.R (sama-sama fasa).
     * 'PE' dan 'DC+'/'DC-'/'GND' adalah kelas tersendiri: mencampurnya dengan
     * fasa/netral lain dalam satu komponen kabel = korslet.
     */
    const NET_BARU = [
        { name: 'H.L', potential: 'R' },     // fasa rumah 1-fasa
        { name: 'H.N', potential: 'N' },     // netral rumah
        { name: 'H.PE', potential: 'PE' },   // arde rumah
        { name: 'H.SW', potential: 'R' },    // keluaran saklar (fasa hasil saklar)
        { name: 'H.EINL', potential: 'R' },  // masuk ELCB fasa
        { name: 'H.EINN', potential: 'N' },  // masuk ELCB netral
        { name: 'DC.P', potential: 'DC+' },  // output DC positif PSU
        { name: 'DC.N', potential: 'DC-' },  // output DC negatif PSU (return)
        { name: 'DC.GND', potential: 'GND' },// tanah referensi DC
        { name: 'DC.CTL', potential: 'DC+' },// jalur kontrol DC sesudah E-stop NC
        { name: 'DC.CTL2', potential: 'DC+' }// jalur NO bantu E-stop
    ];
    const NET_POTENTIALS_BARU = {};
    NET_BARU.forEach((n) => { NET_POTENTIALS_BARU[n.name] = n.potential; });

    function typeOf(el) { return (el && el.tagName || '').toLowerCase(); }

    function breakerPairContacts(el, prefix) {
        const pairs = TERMINALS[typeOf(el)].daya;
        return pairs.map((p, i) => ({
            id: prefix + '-' + (i + 1), kind: 'daya', from: p[0], to: p[1],
            closed: () => !!el.isConducting
        }));
    }

    /**
     * Daftar kontak logis sebuah komponen. `closed()` selalu membaca
     * keadaan komponen saat dipanggil (getter asli), aman dipanggil
     * berulang di setiap iterasi solver.
     * kind: 'daya' | 'auxNO' | 'auxNC' | 'gate' | 'coil'
     */
    function contactsFor(el) {
        if (!el) return [];
        switch (typeOf(el)) {
            case 'abb-mcb': return breakerPairContacts(el, 'main');
            case 'abb-mcb-2p': return breakerPairContacts(el, 'main');
            case 'abb-mcb-3p': return breakerPairContacts(el, 'main');
            case 'mitsubishi-mccb': return breakerPairContacts(el, 'main');

            case 'schneider-contactor': {
                const main = TERMINALS['schneider-contactor'].daya.map((p, i) => ({
                    id: 'main-' + (i + 1), kind: 'daya', from: p[0], to: p[1],
                    closed: () => !!el.isConducting
                }));
                const auxNO = [{
                    id: 'aux-no-13-14', kind: 'auxNO', from: '13-NO', to: '14-NO',
                    // Tidak ada getter NO; state==='on' <=> 13-14 tertutup (lihat detail contactor-change).
                    closed: () => el.state === 'on'
                }];
                const auxNC = [{
                    id: 'aux-nc-21-22', kind: 'auxNC', from: '21-NC', to: '22-NC',
                    closed: () => !!el.isNcClosed
                }];
                return main.concat(auxNO, auxNC, [{
                    id: 'coil', kind: 'coil', from: 'A1', to: 'A2', closed: () => el.state === 'on'
                }]);
            }

            case 'schneider-tor': {
                const main = TERMINALS['schneider-tor'].daya.map((p, i) => ({
                    id: 'main-' + (i + 1), kind: 'daya', from: p[0], to: p[1],
                    // Jalur elemen panas TOR menghantar kecuali saat trip.
                    closed: () => !el.isTripped
                }));
                return main.concat([
                    { id: 'aux-nc-95-96', kind: 'auxNC', from: '95', to: '96', closed: () => !!el.isNc95_96Closed },
                    { id: 'aux-no-97-98', kind: 'auxNO', from: '97', to: '98', closed: () => !!el.isNo97_98Closed }
                ]);
            }

            case 'industrial-push-button': {
                const contact = el.getAttribute('contact') || 'no';
                const out = [];
                if (contact === 'nc' || contact === 'both') out.push({
                    id: 'nc-1-2', kind: 'auxNC', from: '1', to: '2', closed: () => !!el.isNcClosed
                });
                if (contact !== 'nc') out.push({ // 'no' dan 'both' (render saat ini menggambar 3-4)
                    id: 'no-3-4', kind: 'auxNO', from: '3', to: '4', closed: () => !!el.isNoClosed
                });
                return out;
            }

            case 'omron-timer-h3y2': {
                const nc = TIMER_SOCKET.ncPairs.map((p, i) => ({
                    id: 'timer-nc-' + (i + 1), kind: 'auxNC', from: p[0], to: p[1],
                    closed: () => !!el.isNcClosed
                }));
                const no = TIMER_SOCKET.noPairs.map((p, i) => ({
                    id: 'timer-no-' + (i + 1), kind: 'auxNO', from: p[0], to: p[1],
                    closed: () => !!el.isNoClosed
                }));
                return nc.concat(no, [{
                    id: 'coil', kind: 'coil', from: TIMER_SOCKET.coilMinus, to: TIMER_SOCKET.coilPlus,
                    closed: () => !!el.isEnergized
                }]);
            }

            case 'pln-kwh-meter': {
                // Gerbang suplai meter. Terminal DOM '1'..'4' dipetakan logis ke
                // bus R/S/T/N panel: penyederhanaan PoC (meter fisik 1-fasa;
                // fungsi tiap terminal mengikuti datasheet Hexing).
                return SIDES_3P.concat(['N']).map((side, i) => ({
                    id: 'gate-' + side, kind: 'gate',
                    from: String(i + 1), to: 'bus-' + side,
                    closed: () => !!el.isConducting
                }));
            }

            case 'wall-toggle-switch': return breakerPairContacts(el, 'main');

            case 'elcb-1p':
            case 'elcb-2p':
            case 'elcb-3p':
            case 'elcb-4p': return TERMINALS[typeOf(el)].daya.map((p) => ({
                id: 'main-' + p[0].split('-')[1], kind: 'daya', from: p[0], to: p[1],
                closed: () => !!el.isConducting
            }));

            case 'busbar-terminal': {
                // Satu batang tembaga = semua baut satu simpul listrik:
                // rantai kontak daya yang selalu tertutup dari b1..b11.
                const daftar = TERMINALS['busbar-terminal'].terminal;
                const rantai = [];
                for (let i = 0; i < daftar.length - 1; i++) {
                    rantai.push({ id: 'bus-' + (i + 1), kind: 'daya', from: daftar[i], to: daftar[i + 1], closed: () => true });
                }
                return rantai;
            }

            case 'huyu-rcbo': return TERMINALS['huyu-rcbo'].daya.map((p, i) => ({
                id: 'main-' + (i === 0 ? 'L' : 'N'), kind: 'daya', from: p[0], to: p[1],
                closed: () => !!el.isConducting
            }));

            case 'emergency-stop': return [
                { id: 'aux-nc-11-12', kind: 'auxNC', from: '11', to: '12', closed: () => !!el.isNcClosed },
                { id: 'aux-no-13-14', kind: 'auxNO', from: '13', to: '14', closed: () => !!el.isNoClosed }
            ];

            case 'control-psu': return [
                { id: 'gate-dc-plus', kind: 'isolated-gate', isolated: true, from: 'L', to: 'DC+', closed: () => !!el.isConducting },
                { id: 'gate-dc-minus', kind: 'isolated-gate', isolated: true, from: 'N', to: 'DC-', closed: () => !!el.isConducting }
            ];

            case 'three-phase-transformer':
                // Sumber tegangan: tidak punya kontak internal. Skenario/solver
                // men-seed terminal R/S/T/N sebagai net berpotensial bila trafo ON.
                return [];

            default: return []; // motor, pilot/load lamp, LED fitting, socket, skun-wire/fork: beban/titik, bukan pengalih
        }
    }

    /** Jumper internal motor (selalu tertutup sesuai mode sambungan). */
    function motorJumpers(el) {
        if (!el || typeOf(el) !== 'three-phase-motor') return [];
        return [
            { id: 'star-U2-V2', kind: 'jumper', from: 'U2', to: 'V2', closed: () => el.connection === 'star' },
            { id: 'star-V2-W2', kind: 'jumper', from: 'V2', to: 'W2', closed: () => el.connection === 'star' },
            { id: 'delta-U2-V1', kind: 'jumper', from: 'U2', to: 'V1', closed: () => el.connection === 'delta' },
            { id: 'delta-V2-W1', kind: 'jumper', from: 'V2', to: 'W1', closed: () => el.connection === 'delta' },
            { id: 'delta-W2-U1', kind: 'jumper', from: 'W2', to: 'U1', closed: () => el.connection === 'delta' }
        ];
    }

    function contactById(el, id) {
        return contactsFor(el).find((c) => c.id === id) || null;
    }

    /** Semua nilai data-terminal yang benar-benar ada di shadow DOM elemen. */
    function listDomTerminals(el) {
        if (!el || !el.shadowRoot) return [];
        const found = Array.from(el.shadowRoot.querySelectorAll('[data-terminal]'))
            .map((n) => n.getAttribute('data-terminal'));
        return Array.from(new Set(found));
    }

    /** Titik tengah terminal di viewport, atau null bila tidak ada di DOM (mis. TOR 1L1). */
    function terminalPoint(el, terminal) {
        if (!el || !el.shadowRoot) return null;
        const node = el.shadowRoot.querySelector('[data-terminal="' + String(terminal).replace(/"/g, '') + '"]');
        if (!node || typeof node.getBoundingClientRect !== 'function') return null;
        const r = node.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    /* ---- Phase 3: titik snap terminal ---- */

    /**
     * Node DOM terminal untuk penandaan visual. Untuk pin tembaga atas TOR
     * ( tanpa data-terminal ) mengembalikan elemen .copper-pin yang sesuai:
     * urutan di markup adalah 1L1, 3L2, 5L3.
     */
    const TOR_TOP_TERMINALS = ['1L1', '3L2', '5L3'];
    function terminalNode(el, terminal) {
        if (!el || !el.shadowRoot) return null;
        const byAttr = el.shadowRoot.querySelector('[data-terminal="' + String(terminal).replace(/"/g, '') + '"]');
        if (byAttr) return byAttr;
        const idx = TOR_TOP_TERMINALS.indexOf(terminal);
        if (idx >= 0 && typeOf(el) === 'schneider-tor') {
            return el.shadowRoot.querySelectorAll('.copper-pin')[idx] || null;
        }
        return null;
    }

    /**
     * Offset logis pin tembaga atas TOR dari rect host komponen.
     * Markup komponen: .tor-unit{align-items:center} > .copper-pins-row{width:84%;
     * height:22px; justify-content:space-between; padding:0 12px} dengan 3 pin 14px.
     * Maka: baris mulai di 8% lebar host & terpusat 84%; pusat pin kiri =
     * rowLeft+19, tengah = tengah host, kanan = rowLeft+rowW-19; y = top+11.
     */
    function torTopTerminalPoint(el, terminal) {
        const idx = TOR_TOP_TERMINALS.indexOf(terminal);
        if (idx < 0 || !el || typeOf(el) !== 'schneider-tor') return null;
        if (typeof el.getBoundingClientRect !== 'function') return null;
        const r = el.getBoundingClientRect();
        if (!r || !r.width) return null;
        const rowLeft = r.left + r.width * 0.08;
        const rowW = r.width * 0.84;
        const xs = [rowLeft + 19, r.left + r.width / 2, rowLeft + rowW - 19];
        return { x: xs[idx], y: r.top + 11 };
    }

    /**
     * Titik snap kanvas Phase 3: data-terminal bila ada, selain itu offset
     * logis (TOR atas). terminalPoint() asli TIDAK diubah (tetap null untuk
     * TOR atas — kontrak Phase 2 dipertahankan).
     */
    function terminalSnapPoint(el, terminal) {
        return terminalPoint(el, terminal) || torTopTerminalPoint(el, terminal);
    }

    /* ---------------- penggerak (drivers) ---------------- */

    /** Gerakkan koil kontaktor lewat energize() (memancarkan event), lalu verifikasi. */
    function syncContactorEnergize(el, on) {
        const want = !!on;
        if (el && typeof el.energize === 'function') el.energize(want);
        else if (el) el.state = want ? 'on' : 'off';
        if (el && (el.state === 'on') !== want && typeof el.setAttribute === 'function') {
            el.setAttribute('state', want ? 'on' : 'off'); // jalur diam, sebagai verifikasi terakhir
        }
        return !!el && el.state === 'on';
    }

    /** Gerakkan koil timer lewat energize(), lalu verifikasi isEnergized. */
    function syncTimerEnergize(el, on) {
        const want = !!on;
        if (el && typeof el.energize === 'function') el.energize(want);
        return !!el && !!el.isEnergized;
    }

    function driveMotor(el, state) { if (el) el.state = state; }
    function driveLamp(el, lit) { if (el && !!el.lit !== !!lit) el.lit = !!lit; }
    function driveMeterLoad(el, watt) { if (el && el.loadWatt !== watt) el.loadWatt = watt; }

    /** Info suplai meter dari solver kanvas (daya masuk dari trafo): { powered, voltage, hz }. */
    function driveMeterSupply(el, info) {
        if (el && info && typeof el.driveSupply === 'function') el.driveSupply(info);
    }

    /** Ubah MCB/MCCB dari program. PERINGATAN: setter ini diam — panggil lewat observer/scheduler. */
    function setBreakerState(el, state) { if (el) el.state = state; }
    function tripTor(el) { if (el && typeof el.trip === 'function') el.trip(); }

    /**
     * Trip-kan pengaman arus (MCB/MCCB) dari solver, mis. sesudah hubung singkat.
     * MCCB punya changeState('trip'); MCB ABB setter-nya hanya menerima on/off
     * sehingga jalur atribut dipakai sebagai verifikasi terakhir (state='trip'
     * tetap diterima attributeChangedCallback dan isConducting menjadi false).
     */
    function tripBreaker(el) {
        if (!el) return;
        if (typeof el.changeState === 'function') el.changeState('trip');
        else { try { el.state = 'trip'; } catch (e) { /* setter menolak: lanjut ke jalur atribut */ } }
        if (el.isConducting && typeof el.setAttribute === 'function') el.setAttribute('state', 'trip');
    }

    /** Daya motor dari atribut `power` ('5.5 kW' -> 5500, '750 W' -> 750). */
    function motorPowerWatt(el) {
        if (!el || typeof el.getAttribute !== 'function') return 0;
        const teks = el.getAttribute('power') || '';
        const m = String(teks).match(/([\d.,]+)\s*(kW|W)?/i);
        if (!m) return 0;
        const nilai = parseFloat(m[1].replace(',', '.')) || 0;
        return (m[2] || '').toLowerCase() === 'kw' ? nilai * 1000 : nilai;
    }

    /** Estimasi arus motor 3-fasa: I = P / (√3 · V · cosφ · η), V=380, cosφ=0.85, η=0.9. */
    function motorCurrentAmp(watt) {
        const p = parseFloat(watt) || 0;
        return p > 0 ? p / (Math.sqrt(3) * 380 * 0.85 * 0.9) : 0;
    }
    function resetTor(el) { if (el && typeof el.reset === 'function') el.reset(); }

    /** "K 50A" -> {kurva:'K', ampere:50}; "75" -> {ampere:75}; tak terurai -> null. */
    function parseRating(text) {
        if (text == null) return null;
        const m = String(text).match(/([A-Za-z])?\s*(\d+(?:[.,]\d+)?)\s*A?/i);
        if (!m) return null;
        return { kurva: m[1] ? m[1].toUpperCase() : null, ampere: parseFloat(m[2].replace(',', '.')) };
    }

    /**
     * Daya beban sebuah elemen bila sedang menghantar/menyala (Phase 5):
     * load-lamp -> watt saat lit; wall-socket -> loadWatt; lainnya 0.
     */
    function loadWattOf(el) {
        if (!el) return 0;
        if (typeOf(el) === 'load-lamp') return el.lit ? (parseFloat(el.watt) || 0) : 0;
        if (typeOf(el) === 'led-bulb-fitting') return el.isLit ? (parseFloat(el.watt) || 0) : 0;
        if (typeOf(el) === 'wall-socket') return parseFloat(el.loadWatt) || 0;
        return 0;
    }

    /* ---------------- pengamat & penjadwal ---------------- */

    /**
     * Amati atribut `state` elemen yang setter-nya diam.
     * Mengembalikan observer (punya .disconnect()).
     */
    function observeSilentStates(elements, onChange) {
        const obs = new MutationObserver(() => onChange());
        (elements || []).forEach((el) => {
            if (el) obs.observe(el, { attributes: true, attributeFilter: ['state'] });
        });
        return obs;
    }

    /**
     * Penjadwal solve: menggabungkan banyak pemicu (event komponen,
     * observer, tombol) dalam satu microtask menjadi SATU solve.
     * Solve yang memicu event baru akan menjadwalkan solve berikutnya
     * secara asinkron (bukan rekursi), dan berhenti sendiri saat hasil
     * solve tidak lagi mengubah output (idempotent di lapisan skenario).
     */
    function createScheduler(solveFn) {
        let queued = false;
        let running = false;
        const queueMicro = typeof queueMicrotask === 'function'
            ? queueMicrotask
            : (fn) => setTimeout(fn, 0);

        function run() {
            queued = false;
            if (running) { schedule(); return; }
            running = true;
            try { solveFn(); } finally { running = false; }
        }
        function schedule() {
            if (queued) return;
            queued = true;
            queueMicro(run);
        }
        /** Jalankan sekarang (sinkron) bila tidak sedang berjalan. */
        function flush() { if (!running) { queued = false; run(); } }
        return { schedule, flush, isRunning: () => running };
    }

    global.SimAdapter = {
        TIMER_SOCKET,
        TERMINALS,
        SIDES_3P,
        NET_BARU,
        NET_POTENTIALS_BARU,
        typeOf,
        contactsFor,
        contactById,
        motorJumpers,
        listDomTerminals,
        terminalPoint,
        TOR_TOP_TERMINALS,
        terminalNode,
        torTopTerminalPoint,
        terminalSnapPoint,
        syncContactorEnergize,
        syncTimerEnergize,
        driveMotor,
        driveLamp,
        driveMeterLoad,
        driveMeterSupply,
        setBreakerState,
        tripTor,
        resetTor,
        tripBreaker,
        motorPowerWatt,
        motorCurrentAmp,
        parseRating,
        loadWattOf,
        observeSilentStates,
        createScheduler
    };
})(window);
