import { useEffect } from 'react';
import {
    Unit,
    Wire,
    PlnMeter,
    MCCB,
    MCB3Phase,
    Contactor,
    TOR,
    Motor3Phase,
    PushButton,
    PilotLamp,
    TimerH3Y2,
    WallToggleSwitch,
    LoadLamp,
    WallSocket,
    ELCB,
    EmergencyStop,
    ControlPSU,
} from './KomponenListrik.jsx';

const barisStatus = [
    ['Suplai (meter + MCCB + MCB 3P)', 'stSupply'],
    ['Koil A1–A2 bertegangan', 'stCoil'],
    ['Kontaktor KM1', 'stContactor'],
    ['TOR 95–96 (NC)', 'stTor'],
    ['Timer NO (sesudah jeda)', 'stTimer'],
    ['Motor', 'stMotor'],
    ['Beban terbaca meter', 'stLoad'],
    ['Hubung singkat (short)', 'stShort'],
    ['ELCB rumah', 'stElcb'],
    ['Saklar + lampu rumah', 'stHouseLamp'],
    ['Stopkontak', 'stSocket'],
    ['DC kontrol (PSU → E-stop)', 'stDc'],
    ['Indikator beban DC', 'stDcLamp'],
];

function Header() {
    return (
        <header className="topbar">
            <div>
                <h1>Simulasi Instalasi Listrik</h1>
                <p>
                    Versi <b>JSX/React</b> dari halaman simulasi — Motor 3-Phase{' '}
                    <b>Direct-On-Line (DOL)</b> + Timer, rangkaian rumah 1-phase, dan mode belajar.
                    Material listriknya tetap komponen di folder <code>components/</code>, dipakai dari JSX
                    melalui wrapper di <code>KomponenListrik.jsx</code>.
                </p>
            </div>
            <div id="statusPill" className="status-pill is-off">TIDAK ADA SUPLAI</div>
        </header>
    );
}

function Toolbar() {
    return (
        <section className="toolbar" aria-label="Kontrol simulasi">
            <label className="toggle">
                <input type="checkbox" id="ChkTimer" />
                Pakai timer ON-delay (motor jalan setelah jeda)
            </label>
            <button type="button" id="BtnOverload" className="btn btn-danger">Simulasikan Beban Lebih (TOR Trip)</button>
            <button type="button" id="BtnResetTor" className="btn">Reset TOR</button>
            <button type="button" id="BtnShort" className="btn btn-danger">Pasang Korsleting Fasa–Netral</button>
            <button type="button" id="BtnResetAll" className="btn">Reset Simulasi</button>
        </section>
    );
}

function PanelDaya() {
    return (
        <section className="panel" aria-labelledby="judulDaya">
            <h2 id="judulDaya">1 · Rangkaian Daya (Power)</h2>
            <p className="hint">Klik <b>MCCB</b> dan <b>MCB 3-Phase</b> untuk ON/OFF. Garis yang menyala = fasa bertegangan sampai titik itu.</p>
            <div className="flow" id="powerFlow">
                <Unit label={<>Meter PLN 1-phase (sumber)</>}>
                    <PlnMeter id="meterPln1" kwh="45.80" state="on" load-watt="0" width="245px" />
                </Unit>
                <Wire id="wireMeterMccb">R–S–T</Wire>
                <Unit label={<>MCCB Utama 75A</>}>
                    <MCCB id="mccb1" ampere="75" state="off" width="280px" />
                </Unit>
                <Wire id="wireMccbMcb">R–S–T</Wire>
                <Unit label={<>MCB 3-Phase 50A</>}>
                    <MCB3Phase id="mcb3p1" rating="K 50A" state="off" width="245px" />
                </Unit>
                <Wire id="wireMain">L1–L2–L3</Wire>
                <Unit className="stack" label={<>Kontaktor + Thermal Overload Relay</>}>
                    <Contactor id="km1" model="LC1D32" state="off" width="230px" />
                    <TOR id="tor1" model="LRD21" min-amp="12" max-amp="18" current-amp="15" tripped="false" width="245px" />
                </Unit>
                <Wire id="wireMotor">2T1–4T2–6T3</Wire>
                <Unit label={<>Motor 3-Phase 5,5 kW (star)</>}>
                    <Motor3Phase id="motor1" power="5.5 kW" rpm="1450" state="stop" connection="star" color="blue" width="380px" />
                </Unit>
            </div>
        </section>
    );
}

function PanelKontrol() {
    return (
        <section className="panel" aria-labelledby="judulKontrol">
            <h2 id="judulKontrol">2 · Rangkaian Kontrol (Koil Kontaktor A1–A2)</h2>
            <p className="hint">
                Tahan <b>START</b> (hijau, NO) sesaat → kontaktor “ngunci” lewat kontak bantu NO 13–14-nya sendiri (seal-in).
                Tekan <b>STOP</b> (merah, NC) sesaat → koil putus dan motor berhenti walau START sudah dilepas.
                Kontak NC TOR 95–96 ikut seri di koil: kalau TOR trip, koil ikut putus.
                Klik dial <b>timer</b> untuk mengubah jedanya; timer hanya dipakai kalau kotak centang di atas aktif —
                di mode timer, <b>tahan START</b>: timer menghitung sejak START ditekan dan motor berputar setelah jeda habis.
            </p>
            <div className="flow">
                <Unit label={<>STOP (NC 1–2)</>}>
                    <PushButton id="pbStop" color="red" label="STOP" contact="nc" width="115px" />
                </Unit>
                <Wire small id="wireStop">seri</Wire>
                <Unit label={<>START (NO 3–4)</>}>
                    <PushButton id="pbStart" color="green" label="START" contact="no" width="115px" />
                </Unit>
                <Wire small id="wireSeal">seal-in 13–14</Wire>
                <Unit label={<>Timer ON-delay (NO sesudah jeda)</>}>
                    <TimerH3Y2 id="timer1" voltage="12V DC" max-sec="10" set-sec="3" width="175px" />
                </Unit>
                <Wire small id="wireTorNc">TOR 95–96</Wire>
                <Unit label={<>Koil kontaktor KM1</>}>
                    <span className="coil-badge" id="coilBadge">KOIL A1–A2<br /><b>OFF</b></span>
                </Unit>
            </div>
            <div className="lamps">
                <Unit label={<>Berhenti</>}>
                    <PilotLamp id="lampStop" color="red" label="STOP" voltage="220V AC" lit="false" width="105px" />
                </Unit>
                <Unit label={<>Jalan</>}>
                    <PilotLamp id="lampRun" color="green" label="RUN" voltage="220V AC" lit="false" width="105px" />
                </Unit>
                <Unit label={<>Trip TOR (NO 97–98)</>}>
                    <PilotLamp id="lampTrip" color="yellow" label="TRIP" voltage="220V AC" lit="false" width="105px" />
                </Unit>
            </div>
        </section>
    );
}

function PanelKabelBebas() {
    return (
        <section className="panel" aria-labelledby="judulKabel">
            <h2 id="judulKabel">3 · Kabel Bebas (Phase 3) — tarik &amp; colokkan sendiri</h2>
            <p className="hint">
                Empat kabel skun (<code>kabelR/S/T/N</code>) terparkir di kotak di bawah. <b>Tarik ujung skun</b> dengan mouse/sentuh:
                terminal dalam jangkauan snap ditandai — <span style={{ color: '#37d67a' }}>hijau = valid</span>,{' '}
                <span style={{ color: '#ff5347' }}>
                    merah = tidak valid (menimbulkan korsleting fasa–netral / fasa–fasa berdasarkan net aktual kedua ujung)
                </span>
                . Lepaskan di terminal untuk men-snap; kabel yang kedua ujungnya tercolok langsung menjadi jalur di netlist solver
                (mis. bypass kontaktor lewat STOP). Kabel yang ditolak dikembalikan ke posisi asal.
                Tarik badan kabel untuk melengkungkan; klik dua kali untuk meluruskan.
            </p>
            <div id="kabelDock" className="kabel-dock">
                <span className="kabel-dock-label">Area parkir kabel — tarik ujung skun dari sini ke terminal komponen di panel 1 &amp; 2</span>
            </div>
            <ul id="daftarKabel" className="daftar-kabel" aria-live="polite"></ul>
        </section>
    );
}

function PanelRumah() {
    return (
        <section className="panel" aria-labelledby="judulPhase5">
            <h2 id="judulPhase5">4 · Komponen Dasar Baru (Phase 5) — instalasi rumah &amp; kontrol</h2>
            <p className="hint">
                Enam material baru dengan kontrak terminal yang sama (<code>data-terminal</code> di semua terminal,
                event <code>*-change</code>, terdaftar di <code>adapter.js</code> &amp; bisa dicolok kabel bebas ke net <code>H.*</code>/<code>DC.*</code>):
                saklar tunggal, lampu beban, stopkontak, ELCB, E-stop, dan PSU kontrol DC.
                Komponen ini sekarang <b>terhubung ke solver</b> sebagai rangkaian rumah 1-fasa: meter → ELCB → saklar → lampu,
                stopkontak pada jalur yang sama, dan PSU → E-stop untuk jalur DC kontrol 12V. Klik saklar/ELCB (termasuk tombol T)/E-stop/PSU
                untuk mencoba — lampu adalah output solver (mengikuti saklar &amp; ELCB), dan daya lampu + stopkontak ikut terbaca di meter.
            </p>
            <div className="shelf">
                <Unit label={<>Saklar Tunggal<br />(in → out)</>}>
                    <WallToggleSwitch id="demoSak" state="off" label="SAKLAR" width="120px" />
                </Unit>
                <Unit label={<>Lampu Beban<br />(X1 → X2)</>}>
                    <LoadLamp id="demoLampu" watt="60" lit="false" label="LAMPU" voltage="220V AC" width="130px" />
                </Unit>
                <Unit label={<>Stopkontak<br />(L / PE / N)</>}>
                    <WallSocket id="demoStopkontak" label="STOPKONTAK" load-watt="0" width="150px" />
                    <label className="preset-label">
                        Preset beban:
                        <select id="SelPresetStopkontak" className="preset-select" aria-label="Preset beban stopkontak" defaultValue="0">
                            <option value="0">Tanpa beban — 0 W</option>
                            <option value="60">Kipas angin — 60 W</option>
                            <option value="120">TV + lampu LED — 120 W</option>
                            <option value="350">Setrika — 350 W</option>
                            <option value="800">Bor listrik — 800 W</option>
                            <option value="1500">Pemanas air — 1500 W</option>
                        </select>
                    </label>
                </Unit>
                <Unit label={<>ELCB 30 mA<br />(in-L/in-N → out-L/out-N)</>}>
                    <ELCB id="demoElcb" state="on" sensitivity-ma="30" width="170px" />
                </Unit>
                <Unit label={<>E-Stop<br />(NC 11–12, NO 13–14)</>}>
                    <EmergencyStop id="demoEstop" label="E-STOP" pressed="false" width="150px" />
                </Unit>
                <Unit label={<>PSU Kontrol DC<br />(L/N → DC+/DC−)</>}>
                    <ControlPSU id="demoPsu" state="on" in-voltage="220V AC" out-voltage="12V DC" width="190px" />
                </Unit>
                <Unit label={<>Indikator Beban DC<br />(X1 = DC.CTL, X2 = DC−)</>}>
                    <PilotLamp id="demoDcLamp" color="blue" label="DC" voltage="12V DC" lit="false" width="105px" />
                </Unit>
            </div>
            <p className="hint">
                Indikator biru di atas adalah <b>beban DC nyata pertama</b> (Phase 6): ia menyala hanya bila jalur{' '}
                <code>DC.CTL</code> bertegangan — yaitu PSU ON, ELCB sehat, dan E-stop belum ditekan.
            </p>
        </section>
    );
}

function LangkahPraktik({ id, kode, children, statusId }) {
    return (
        <li className="langkah" id={id}>
            <span className="langkah-tanda">☐</span> <b>{kode}</b> — {children}
            {statusId ? <span className="langkah-status" id={statusId}></span> : null}
        </li>
    );
}

function PanelBelajar() {
    return (
        <section className="panel" aria-labelledby="judulBelajar">
            <h2 id="judulBelajar">5 · Mode Belajar (Phase 6) — praktikum terpandu &amp; troubleshooting</h2>
            <div className="belajar-grid">
                <div className="kartu-belajar">
                    <h3>Praktikum Terpandu</h3>
                    <p className="hint">
                        Checklist tercentang otomatis oleh solver saat langkahnya terpenuhi. D2/D3 tetap tercatat
                        selesai sesudah motor berhenti — label <b>“● AKTIF SAAT INI”</b> pada D2/D3 menunjukkan keadaan sesaatnya secara terpisah.
                        Kerjakan berurutan: DOL dulu (D1–D4), lalu rumah &amp; DC (R1–R4).
                    </p>
                    <p className="progres-teks"><b id="progresPraktik">0/8 langkah</b></p>
                    <div className="progres-bar"><div id="barPraktikFill" className="progres-fill"></div></div>
                    <ol className="daftar-langkah">
                        <LangkahPraktik id="langkah-d1" kode="D1">Suplai utama ON: klik MCCB lalu MCB 3-Phase.</LangkahPraktik>
                        <LangkahPraktik id="langkah-d2" kode="D2" statusId="status-d2">Tekan START sesaat → motor jalan.</LangkahPraktik>
                        <LangkahPraktik id="langkah-d3" kode="D3" statusId="status-d3">Lepas START → motor tetap jalan (seal-in 13–14 bekerja).</LangkahPraktik>
                        <LangkahPraktik id="langkah-d4" kode="D4">Tekan STOP → motor berhenti.</LangkahPraktik>
                        <LangkahPraktik id="langkah-r1" kode="R1">ELCB rumah ON (tidak trip).</LangkahPraktik>
                        <LangkahPraktik id="langkah-r2" kode="R2">Saklar lampu ON → lampu rumah menyala.</LangkahPraktik>
                        <LangkahPraktik id="langkah-r3" kode="R3">Pilih preset beban stopkontak → daya terbaca di meter.</LangkahPraktik>
                        <LangkahPraktik id="langkah-r4" kode="R4">Tekan E-stop → indikator DC padam (DC.CTL putus), lampu AC tetap menyala.</LangkahPraktik>
                    </ol>
                    <button type="button" id="BtnResetPraktik" className="btn">Reset Praktikum</button>
                </div>
                <div className="kartu-belajar">
                    <h3>Troubleshooting — injeksi gangguan</h3>
                    <p className="hint">
                        Sengaja buat gangguan, amati gejalanya di Status Rangkaian &amp; kotak diagnosis,
                        lalu perbaiki dengan <b>Reset Gangguan</b>.
                    </p>
                    <div className="fault-btns">
                        <button type="button" id="BtnFaultElcb" className="btn btn-danger">Injeksi: ELCB Trip</button>
                        <button type="button" id="BtnFaultTor" className="btn btn-danger">Injeksi: TOR Trip</button>
                        <button type="button" id="BtnFaultSupply" className="btn btn-danger">Injeksi: Suplai Putus</button>
                        <button type="button" id="BtnFaultReset" className="btn">Reset Gangguan</button>
                    </div>
                    <p className="diagnosis-label">Diagnosis otomatis:</p>
                    <p id="teksDiagnosis" className="diagnosis" aria-live="polite">—</p>
                </div>
            </div>
        </section>
    );
}

function Monitor() {
    return (
        <section className="monitor">
            <div className="panel">
                <h2>Status Rangkaian</h2>
                <table className="status-table">
                    <tbody>
                        {barisStatus.map(([label, id]) => (
                            <tr key={id}>
                                <td>{label}</td>
                                <td id={id}>—</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="panel">
                <h2>Log Kejadian</h2>
                <ul id="logList" className="log" aria-live="polite"></ul>
                <p className="hint">
                    Phase 2 — rangkaian dihitung <b>mesin netlist</b> (<code>netlist.js</code>):
                    solver BFS iteratif membaca kontak tiap komponen lewat <code>adapter.js</code>
                    (termasuk pemetaan soket timer &amp; terminal atas TOR), mengaktifkan koil yang
                    bertegangan, lalu mengulang sampai setimbang — seal-in, rantai STOP/TOR, dan
                    ON-delay timer mengikuti dari mekanisme itu. Motor &amp; lampu adalah <i>output</i> solver.
                </p>
            </div>
        </section>
    );
}

export default function App() {
    useEffect(() => {
        let aktif = true;

        (async () => {
            // Urutan yang sama dengan halaman HTML lama: adapter dan solver
            // harus terdaftar dulu sebelum skenario simulasi membaca DOM React.
            await import('../../simulasi/adapter.js');
            await import('../../simulasi/netlist.js');
            await import('../../simulasi/kabel-bebas.js');
            if (!aktif) return;
            await import('../../simulasi/simulasi.js');
        })().catch((err) => {
            console.error('Gagal memuat mesin simulasi', err);
        });

        return () => {
            aktif = false;
        };
    }, []);

    return (
        <>
            <Header />
            <Toolbar />
            <PanelDaya />
            <PanelKontrol />
            <PanelKabelBebas />
            <PanelRumah />
            <PanelBelajar />
            <Monitor />
            <footer className="footer">
                Simulasi edukasi <b>tanpa tegangan asli</b>. Perencanaan pengembangan lengkap (audit + tahapan kerja) ada di{' '}
                <code>docs/AUDIT.md</code> dan <code>docs/RENCANA-SIMULASI.md</code>.
            </footer>
        </>
    );
}
