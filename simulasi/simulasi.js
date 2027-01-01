/**
 * Simulasi.js — "solver" PoC Skenario A (DOL starter) + Skenario B (timer ON-delay).
 *
 * Cara kerja (Phase 1 di docs/RENCANA-SIMULASI.md): event-chain.
 * Setiap komponen material memancarkan event `*-change` (bubbles + composed,
 * detail berisi id & status kontak). Listener di bawah menangkap SEMUA event
 * itu lalu menjalankan evaluasi() yang menghitung ulang seluruh rangkaian
 * dari keadaan komponen saat ini, lalu MENGATUR komponen output
 * (kontaktor, motor, pilot lamp, meter) sesuai hasil hitungan.
 *
 * Urutan seri koil kontaktor (A1-A2):
 *   suplai (meter, MCCB, MCB 3P ON)
 *   -> STOP (NC) -> [ START (NO) ATAU seal-in KM 13-14 ] -> timer NO (opsional)
 *   -> TOR 95-96 (NC) -> koil
 */
(function () {
    'use strict';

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
    const chkTimer  = el('ChkTimer');
    const logList   = el('logList');

    let evaluating = false;             // cegah evaluasi masuk balik (loop event)
    let lastStateKey = '';              // untuk log yang tidak spam

    /* ---------------- util kecil ---------------- */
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

    /* ---------------- inti simulasi ---------------- */
    function evaluasi() {
        if (evaluating) return;
        evaluating = true;
        try {
            // 1) Suplai daya: semua pengaman di depan harus ON.
            const supply = !!(meter.isConducting && mccb.isConducting && mcb3p.isConducting);

            // 2) Timer: koilnya disuplai lewat jalur STOP (saat suplai ada).
            //    Kontak NO timer menutup HANYA setelah jeda 'set-sec' tercapai.
            let timerPass = true;
            const timerDipakai = chkTimer.checked;
            if (timerDipakai) {
                timer.energize(supply && pbStop.isNcClosed);
                timerPass = !!timer.isNoClosed;
            } else {
                timer.energize(false);
            }

            // 3) Koil kontaktor: seri STOP(NC) - cabang START/seal-in - timer - TOR 95-96(NC).
            const sealIn = km.state === 'on'; // kontak NO 13-14 ikut state, lihat detail event contactor-change
            const coil = supply
                && pbStop.isNcClosed
                && (pbStart.isNoClosed || sealIn)
                && timerPass
                && tor.isNc95_96Closed;

            km.energize(coil);

            // 4) Output daya: motor jalan bila kontaktor menarik DAN suplai sehat.
            const motorRun = supply && km.isConducting && !tor.isTripped;
            motor.state = motorRun ? 'forward' : 'stop';

            // 5) Pilot lamp: RUN = motor jalan, TRIP = TOR 97-98, STOP = suplai ada tapi berhenti.
            lampRun.lit  = motorRun;
            lampTrip.lit = supply && tor.isNo97_98Closed;
            lampStop.lit = supply && !motorRun;

            // 6) Meter membaca beban: motor 5,5 kW terpasang ~5.800 W di meter.
            meter.loadWatt = motorRun ? 5800 : 0;

            /* ---- tampilan panel ---- */
            const coilOn = km.state === 'on';
            el('coilBadge').classList.toggle('on', coilOn);
            el('coilBadge').innerHTML = 'KOIL A1–A2<br><b>' + (coilOn ? 'ON' : 'OFF') + '</b>';

            setWire('wireMeterMccb', meter.isConducting, 'BERTEGANGAN', 'mati');
            setWire('wireMccbMcb', meter.isConducting && mccb.isConducting, 'BERTEGANGAN', 'mati');
            setWire('wireMain', supply, 'L1–L2–L3', 'tidak ada suplai');
            setWire('wireMotor', motorRun, 'KE MOTOR', 'putus di KM/TOR');

            setWire('wireStop', supply && pbStop.isNcClosed, 'tertutup', 'STOP terbuka');
            setWire('wireSeal', pbStart.isNoClosed || sealIn, 'START/seal-in tertutup', 'terbuka');
            setWire('wireTorNc', tor.isNc95_96Closed, '95–96 tertutup', '95–96 putus (trip)');

            el('stSupply').innerHTML = onOff(supply);
            el('stCoil').innerHTML = onOff(coilOn);
            el('stContactor').innerHTML = onOff(km.isConducting);
            el('stTor').innerHTML = tor.isTripped
                ? '<span class="st-bad">TRIP</span>'
                : onOff(tor.isNc95_96Closed);
            el('stTimer').innerHTML = !timerDipakai
                ? '<span class="st-off">tidak dipakai</span>'
                : onOff(timerPass);
            el('stMotor').innerHTML = motorRun
                ? '<span class="st-on">JALAN (CW)</span>'
                : '<span class="st-off">BERHENTI</span>';
            el('stLoad').textContent = motorRun ? '≈ 5.800 W' : '0 W';

            const pill = el('statusPill');
            pill.className = 'status-pill';
            if (tor.isTripped && supply) { pill.classList.add('is-trip'); pill.textContent = 'TOR TRIP — BEBAN LEBIH'; }
            else if (motorRun)           { pill.classList.add('is-on');  pill.textContent = 'MOTOR JALAN'; }
            else if (supply)             { pill.textContent = 'SIAGA (suplai ada, motor berhenti)'; }
            else                         { pill.classList.add('is-off'); pill.textContent = 'TIDAK ADA SUPLAI'; }

            // Log hanya saat keadaan penting berubah (tidak spam per event).
            const key = [supply, coilOn, motorRun, tor.isTripped, timerPass].join('|');
            if (key !== lastStateKey) {
                if (lastStateKey !== '') {
                    if (tor.isTripped)            log('TOR trip → kontak 95–96 putus → koil KM1 lepas → motor berhenti.');
                    else if (motorRun)            log('Motor jalan. Kontaktor KM1 menarik (L1–L2–L3 ke motor).');
                    else if (coilOn && !motorRun) log('Koil KM1 bertegangan, menunggu kontak daya…');
                    else if (supply)              log('Suplai ada. Tekan START untuk menjalankan motor.');
                    else                          log('Suplai putus (meter/MCCB/MCB ada yang OFF).');
                }
                lastStateKey = key;
            }
        } finally {
            evaluating = false;
        }
    }

    /* ---------------- dengarkan semua komponen ----------------
       Event komponen sudah bubbles+composed, jadi satu listener dokumen
       untuk semua jenis `*-change` cukup. `motor-change` & `lamp-change`
       SENGAJA tidak didengarkan: motor/lampu adalah output solver, kalau
       diklik manual solver akan mengembalikannya pada evaluasi berikutnya. */
    ['button-change', 'contactor-change', 'breaker-change',
     'tor-change', 'meter-change', 'timer-change'].forEach((name) => {
        document.addEventListener(name, function (e) {
            const d = e.detail || {};
            if (name === 'button-change') {
                log('Push button ' + (d.id || '') + ' ' + (d.isPressed ? 'ditekan' : 'dilepas') +
                    ' (NO=' + !!d.noClosed + ', NC=' + !!d.ncClosed + ').');
            }
            evaluasi();
        });
    });
    // Jaring pengaman untuk setter `state` yang diam (MCB/MCCB/kontaktor):
    // perubahan atribut `state` secara programatis tidak memancarkan *-change,
    // jadi amati atributnya langsung. Klik manual juga mengubah atribut ini,
    // evaluasi() idempotent sehingga panggilan ganda tidak masalah.
    const stateObserver = new MutationObserver(() => evaluasi());
    [mccb, mcb3p, km].forEach((unit) => {
        stateObserver.observe(unit, { attributes: true, attributeFilter: ['state'] });
    });

    chkTimer.addEventListener('change', () => {
        log(chkTimer.checked ? 'Mode timer ON-delay aktif: motor menunggu timer selesai.' : 'Mode timer nonaktif (DOL langsung).');
        evaluasi();
    });

    /* ---------------- tombol bantu simulasi ---------------- */
    el('BtnOverload').addEventListener('click', () => {
        tor.trip(); // API resmi komponen TOR (bukan set atribut manual)
        log('Skenario beban lebih: TOR dipaksa trip.');
        evaluasi();
    });
    el('BtnResetTor').addEventListener('click', () => {
        tor.reset();
        log('TOR di-reset. Tekan START lagi untuk jalan.');
        evaluasi();
    });
    el('BtnResetAll').addEventListener('click', () => {
        mccb.state = 'off';
        mcb3p.state = 'off';
        tor.reset();
        timer.energize(false);
        log('Simulasi di-reset: MCCB & MCB 3P OFF, TOR normal.');
        evaluasi();
    });

    // Keadaan awal + pegangan debug untuk pengujian manual di console browser.
    log('Panel siap. ON-kan MCCB lalu MCB 3-Phase, kemudian tahan START sesaat.');
    evaluasi();
    window.simulasi = { evaluasi, meter, mccb, mcb3p, km, tor, motor, pbStop, pbStart, timer };
})();
