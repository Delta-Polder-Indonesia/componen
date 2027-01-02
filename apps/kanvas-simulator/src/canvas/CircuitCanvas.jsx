import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    PlnMeter,
    MCB1Phase,
    MCB2Phase,
    MCCB,
    MCB3Phase,
    Contactor,
    TOR,
    Motor3Phase,
    PushButton,
    PilotLamp,
    TimerH3Y2,
    WallToggleSwitch,
    LedBulbFitting,
    WallSocket,
    ELCB1P, ELCB2P, ELCB3P, ELCB4P,
    RCBO,
    BusbarTerminal,
    EmergencyStop,
    ControlPSU,
    ForkSkunLug,
    ThreePhaseTransformer,
    RotaryValueDial,
    MultiKabelWire,
} from '../components/KomponenListrik.jsx';
import '../../../simulasi-statis/adapter.js';
import '../../../simulasi-statis/netlist.js';
import { buatSolverKanvas, hitungInfoMeter, KAPASITAS_KABEL } from './solverKanvas.js';
import './CircuitCanvas.css';

const LEBAR_PAPAN = 12000;
const TINGGI_PAPAN = 12000;
const GRID_SIZE = 20;

const snapGrid = (nilai) => Math.round(nilai / GRID_SIZE) * GRID_SIZE;

function baris(terminal, posisiY, potongan = 0.16) {
    const hasil = {};
    terminal.forEach((nama, i) => {
        hasil[nama] = [potongan + (i * (1 - potongan * 2)) / Math.max(1, terminal.length - 1 || 1), posisiY];
        if (terminal.length === 1) hasil[nama] = [0.5, posisiY];
    });
    return hasil;
}

function gabungTitik(...daftar) {
    return Object.assign({}, ...daftar);
}

// Atribut keadaan lampu yang TIDAK boleh diubah manual dari panel
// pengaturan: lampu menyala hanya bila dialiri arus (digerakkan solver),
// tidak ada mode ON/OFF manual seperti saklar.
const ATRIBUT_LAMPU_MANUAL = {
    'lampu-beban': ['state'],
    'lampu-run': ['lit'],
    'lampu-trip': ['lit'],
    'lampu-dc': ['lit'],
};

const KATALOG = [
    {
        id: 'trafo-distribusi', nama: 'Trafo Distribusi 3P', komponen: ThreePhaseTransformer, lebar: 260,
        atribut: { kva: '160', voltage: '380/220', state: 'on' },
        terminal: ['R', 'S', 'T', 'N'],
        titik: { R: [0.285, 0.122], S: [0.438, 0.122], T: [0.592, 0.122], N: [0.746, 0.145] },
    },
    {
        id: 'meter', nama: 'Meter PLN', komponen: PlnMeter, lebar: 196,
        atribut: { kwh: '45.80', state: 'on', 'load-watt': '0', 'solver-driven': 'true' },
        terminal: ['1', '2', '3', '4'],
        titik: baris(['1', '2', '3', '4'], 0.92),
    },
    {
        id: 'mcb1', nama: 'MCB 1P', komponen: MCB1Phase, lebar: 70,
        atribut: { rating: 'C 16A', state: 'off' },
        terminal: ['line', 'load'],
        titik: gabungTitik(baris(['line'], 0.08), baris(['load'], 0.92)),
    },
    {
        id: 'mcb2', nama: 'MCB 2P', komponen: MCB2Phase, lebar: 132,
        atribut: { rating: 'C 16A', state: 'off' },
        terminal: ['line-1', 'line-2', 'load-1', 'load-2'],
        titik: gabungTitik(baris(['line-1', 'line-2'], 0.08), baris(['load-1', 'load-2'], 0.92)),
    },
    {
        id: 'mccb', nama: 'MCCB 75A', komponen: MCCB, lebar: 256,
        atribut: { ampere: '75', state: 'off' },
        terminal: ['line-1', 'line-2', 'line-3', 'load-1', 'load-2', 'load-3'],
        titik: gabungTitik(baris(['line-1', 'line-2', 'line-3'], 0.08), baris(['load-1', 'load-2', 'load-3'], 0.92)),
    },
    {
        id: 'mcb3', nama: 'MCB 3P 50A', komponen: MCB3Phase, lebar: 194,
        atribut: { rating: 'K 50A', state: 'off' },
        terminal: ['line-1', 'line-2', 'line-3', 'load-1', 'load-2', 'load-3'],
        titik: gabungTitik(baris(['line-1', 'line-2', 'line-3'], 0.08), baris(['load-1', 'load-2', 'load-3'], 0.92)),
    },
    {
        id: 'kontaktor', nama: 'Kontaktor KM1', komponen: Contactor, lebar: 195,
        atribut: { model: 'LC1D32', state: 'off' },
        terminal: ['1-L1', '3-L2', '5-L3', '13-NO', '14-NO', '21-NC', '22-NC', '2-T1', '4-T2', '6-T3', 'A1', 'A2'],
        titik: gabungTitik(
            baris(['1-L1', '3-L2', '5-L3'], 0.08),
            baris(['2-T1', '4-T2', '6-T3'], 0.92),
            baris(['13-NO', '14-NO', '21-NC', '22-NC'], 0.55),
            baris(['A1', 'A2'], 0.98),
        ),
    },
    {
        id: 'tor', nama: 'TOR LRD21', komponen: TOR, lebar: 200,
        atribut: { model: 'LRD21', 'min-amp': '12', 'max-amp': '18', 'current-amp': '15', tripped: 'false' },
        terminal: ['1L1', '3L2', '5L3', '2T1', '4T2', '6T3', '95', '96', '97', '98'],
        titik: gabungTitik(
            baris(['1L1', '3L2', '5L3'], 0.06),
            baris(['2T1', '4T2', '6T3'], 0.94),
            baris(['95', '96', '97', '98'], 0.98),
        ),
    },
    {
        id: 'motor', nama: 'Motor 3P', komponen: Motor3Phase, lebar: 340,
        atribut: { power: '5.5 kW', rpm: '1450', state: 'stop', connection: 'star', color: 'blue' },
        terminal: ['U1', 'V1', 'W1', 'U2', 'V2', 'W2'],
        // Fraksi katalog = posisi sekrup asli di kotak terminal
        // (diperlebar ke 340 agar sekrup tidak terlalu rapat untuk
        // skun): kolom di 48%/61%/74% dan baris atas 45% / bawah 56%.
        // Urutan bawah fisik: W2-U2-V2. Dipakai hanya sebelum
        // pengukuran DOM selesai; pengukuran [data-terminal] selalu
        // didahulukan bila tersedia.
        titik: { U1: [0.480, 0.448], V1: [0.608, 0.448], W1: [0.735, 0.448], W2: [0.480, 0.562], U2: [0.608, 0.562], V2: [0.735, 0.562] },
    },
    {
        id: 'tombol-stop', nama: 'STOP (NC)', komponen: PushButton, lebar: 85,
        atribut: { color: 'red', label: 'STOP', contact: 'nc' },
        terminal: ['1', '2'],
        titik: baris(['1', '2'], 0.92),
    },
    {
        id: 'tombol-start', nama: 'START (NO)', komponen: PushButton, lebar: 85,
        atribut: { color: 'green', label: 'START', contact: 'no' },
        terminal: ['3', '4'],
        titik: baris(['3', '4'], 0.92),
    },
    {
        id: 'timer', nama: 'Timer H3Y-2', komponen: TimerH3Y2, lebar: 210,
        atribut: { voltage: '12V DC', 'max-sec': '10', 'set-sec': '3' },
        terminal: ['1', '4', '5', '8', '9', '12', '13', '14'],
        titik: gabungTitik(baris(['1', '4', '5', '8'], 0.08), baris(['9', '12', '13', '14'], 0.92)),
    },
    {
        id: 'lampu-run', nama: 'Pilot RUN', komponen: PilotLamp, lebar: 75,
        atribut: { color: 'green', label: 'RUN', voltage: '220V AC', lit: 'false' },
        terminal: ['X1', 'X2'],
        titik: baris(['X1', 'X2'], 0.94),
    },
    {
        id: 'lampu-trip', nama: 'Pilot TRIP', komponen: PilotLamp, lebar: 75,
        atribut: { color: 'yellow', label: 'TRIP', voltage: '220V AC', lit: 'false' },
        terminal: ['X1', 'X2'],
        titik: baris(['X1', 'X2'], 0.94),
    },
    {
        id: 'saklar', nama: 'Saklar Tunggal', komponen: WallToggleSwitch, lebar: 125,
        atribut: { state: 'off', label: 'SAKLAR' },
        terminal: ['L', 'L1'],
        titik: { L: [0.12, 0.88], L1: [0.88, 0.88] },
    },
    {
        id: 'lampu-beban', nama: 'Lampu LED', komponen: LedBulbFitting, lebar: 205,
        atribut: { state: 'off', watt: '9W' },
        terminal: ['center', 'thread'],
        titik: { center: [0.382, 0.104], thread: [0.618, 0.104] },
    },
    {
        id: 'stopkontak', nama: 'Stopkontak', komponen: WallSocket, lebar: 150,
        atribut: { label: 'STOPKONTAK', 'load-watt': '0' },
        terminal: ['L', 'N', 'PE'],
        titik: baris(['L', 'PE', 'N'], 0.94),
    },
    {
        id: 'elcb-1p', nama: 'ELCB 1P', komponen: ELCB1P, lebar: 74,
        atribut: { state: 'on', 'sensitivity-ma': '30' },
        terminal: ['in-L', 'out-L'],
        titik: gabungTitik(baris(['in-L'], 0.117), baris(['out-L'], 0.883)),
    },
    {
        id: 'elcb-2p', nama: 'ELCB 2P', komponen: ELCB2P, lebar: 136,
        atribut: { state: 'on', 'sensitivity-ma': '30' },
        terminal: ['in-L', 'in-N', 'out-L', 'out-N'],
        titik: gabungTitik(baris(['in-L', 'in-N'], 0.117), baris(['out-L', 'out-N'], 0.883)),
    },
    {
        id: 'elcb-3p', nama: 'ELCB 3P', komponen: ELCB3P, lebar: 198,
        atribut: { state: 'on', 'sensitivity-ma': '30' },
        terminal: ['in-R', 'in-S', 'in-T', 'out-R', 'out-S', 'out-T'],
        titik: gabungTitik(baris(['in-R', 'in-S', 'in-T'], 0.117), baris(['out-R', 'out-S', 'out-T'], 0.883)),
    },
    {
        id: 'elcb-4p', nama: 'ELCB 4P', komponen: ELCB4P, lebar: 260,
        atribut: { state: 'on', 'sensitivity-ma': '30' },
        terminal: ['in-R', 'in-S', 'in-T', 'in-N', 'out-R', 'out-S', 'out-T', 'out-N'],
        titik: gabungTitik(baris(['in-R', 'in-S', 'in-T', 'in-N'], 0.117), baris(['out-R', 'out-S', 'out-T', 'out-N'], 0.883)),
    },
    {
        id: 'rcbo', nama: 'RCBO HUYU C16', komponen: RCBO, lebar: 217,
        atribut: { state: 'off' },
        terminal: ['1', 'N1', '2', 'N2'],
        titik: { 1: [0.147, 0.091], N1: [0.442, 0.091], 2: [0.147, 0.791], N2: [0.442, 0.791] },
    },
    {
        id: 'busbar', nama: 'Busbar Terminal', komponen: BusbarTerminal, lebar: 54,
        atribut: { color: 'red' },
        terminal: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11'],
        titik: { b1: [0.5, 0.06], b2: [0.5, 0.163], b3: [0.5, 0.247], b4: [0.5, 0.332], b5: [0.5, 0.416], b6: [0.5, 0.5], b7: [0.5, 0.584], b8: [0.5, 0.668], b9: [0.5, 0.753], b10: [0.5, 0.837], b11: [0.5, 0.941] },
    },
    {
        id: 'estop', nama: 'E-Stop', komponen: EmergencyStop, lebar: 136,
        atribut: { label: 'E-STOP', pressed: 'false' },
        terminal: ['11', '12', '13', '14'],
        titik: { 11: [0.11, 0.11], 12: [0.89, 0.11], 13: [0.11, 0.89], 14: [0.89, 0.89] },
    },
    {
        id: 'psu', nama: 'PSU Kontrol DC', komponen: ControlPSU, lebar: 152,
        atribut: { state: 'on', 'in-voltage': '220V AC', 'out-voltage': '12V DC' },
        terminal: ['DC+', 'DC-', 'L', 'N', 'PE'],
        titik: { 'DC+': [0.28, 0.09], 'DC-': [0.57, 0.09], L: [0.23, 0.89], N: [0.5, 0.89], PE: [0.77, 0.89] },
    },
    {
        id: 'lampu-dc', nama: 'Pilot DC', komponen: PilotLamp, lebar: 75,
        atribut: { color: 'blue', label: 'DC', voltage: '12V DC', lit: 'false' },
        terminal: ['X1', 'X2'],
        titik: baris(['X1', 'X2'], 0.94),
    },
    {
        id: 'skun-kuning', nama: 'Skun Kuning', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'yellow', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.747] },
    },
    {
        id: 'skun-hitam', nama: 'Skun Hitam', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'black', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.747] },
    },
    {
        id: 'skun-biru', nama: 'Skun Biru', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'blue', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.747] },
    },
    {
        id: 'skun-merah', nama: 'Skun Merah', komponen: ForkSkunLug, lebar: 74,
        atribut: { color: 'red', size: 'medium', angle: '0' },
        terminal: ['fork'],
        titik: { fork: [0.5, 0.747] },
    },
];

const katalogById = Object.fromEntries(KATALOG.map((k) => [k.id, k]));

// Parameter numerik utama tiap komponen untuk dial putar & baris nilai panel
// pengaturan: [kunci atribut, satuan tampil, akhiran tersimpan pada atribut].
const PARAM_KHUSUS = {
    'trafo-distribusi': ['kva', 'kVA', ''],
    meter: ['kwh', 'kWh', ''],
    mccb: ['ampere', 'A', ''],
    tor: ['current-amp', 'A', ''],
    motor: ['rpm', 'rpm', ''],
    timer: ['set-sec', 's', ''],
    'lampu-beban': ['watt', 'W', 'W'],
    'elcb-1p': ['sensitivity-ma', 'mA', ''],
    'elcb-2p': ['sensitivity-ma', 'mA', ''],
    'elcb-3p': ['sensitivity-ma', 'mA', ''],
    'elcb-4p': ['sensitivity-ma', 'mA', ''],
    stopkontak: ['load-watt', 'W', ''],
};

function fungsiParam(inst) {
    const khusus = PARAM_KHUSUS[inst.typeId];
    if (khusus && inst.atribut[khusus[0]] !== undefined) {
        return { kunci: khusus[0], satuan: khusus[1], akhiran: khusus[2] };
    }
    for (const [kunci, nilai] of Object.entries(inst.atribut)) {
        if (kunci === 'angle') continue;
        const teks = String(nilai).trim();
        const cocok = teks.match(/^-?\d+(?:[.,]\d+)?(\s*[a-z%]*)$/i);
        if (cocok) {
            return { kunci, satuan: cocok[1].trim(), akhiran: cocok[1] };
        }
    }
    return null;
}

function angkaParam(asal) {
    const n = parseFloat(String(asal).replace(',', '.'));
    return Number.isNaN(n) ? 1 : n;
}

function formatAngkaParam(angka, asal) {
    const cocok = String(asal).match(/^-?\d+(?:[.,](\d+))?/);
    const desimal = cocok?.[1]?.length || 0;
    return desimal ? angka.toFixed(desimal) : String(Math.round(angka));
}

function teksNilaiParam(angka, asal, satuan) {
    const dasar = formatAngkaParam(angka, asal);
    return satuan ? `${dasar} ${satuan}` : dasar;
}

function simpanNilaiParam(angka, asal, akhiran) {
    return `${formatAngkaParam(angka, asal)}${akhiran}`;
}

// Pengelompokan palet meniru struktur repo referensi; isinya komponen listrik kita.
const KATEGORI = [
    { nama: 'Sumber & Proteksi', ids: ['trafo-distribusi', 'meter', 'mcb1', 'mcb2', 'mccb', 'mcb3', 'elcb-1p', 'elcb-2p', 'elcb-3p', 'elcb-4p', 'rcbo', 'busbar'] },
    { nama: 'Daya & Motor', ids: ['kontaktor', 'tor', 'motor'] },
    { nama: 'Kontrol', ids: ['tombol-stop', 'tombol-start', 'timer'] },
    { nama: 'Rumah & Beban', ids: ['saklar', 'lampu-beban', 'stopkontak', 'lampu-run', 'lampu-trip'] },
    { nama: 'DC Kontrol', ids: ['psu', 'estop', 'lampu-dc'] },
    { nama: 'Aksesoris & Skun', ids: ['skun-kuning', 'skun-hitam', 'skun-biru', 'skun-merah'] },
];

function useIsMobile() {
    const [mobile, setMobile] = useState(
        () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 900px)').matches,
    );
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 900px)');
        const berubah = () => setMobile(mq.matches);
        berubah();
        mq.addEventListener?.('change', berubah);
        return () => mq.removeEventListener?.('change', berubah);
    }, []);
    return mobile;
}

function buatPreset(jenis) {
    const specs = jenis === 'dol'
        ? [
            ['meter', 'meter', 36, 50], ['mccb', 'mccb', 300, 42], ['mcb3', 'mcb3', 620, 50],
            ['kontaktor', 'kontaktor', 950, 42], ['tor', 'tor', 950, 330], ['motor', 'motor', 1210, 300],
            ['stop', 'tombol-stop', 330, 620], ['start', 'tombol-start', 560, 620], ['timer', 'timer', 790, 600],
            ['run', 'lampu-run', 1090, 620], ['trip', 'lampu-trip', 1240, 620],
            ['trafo', 'trafo-distribusi', 560, 330],
        ]
        : [
            ['meter', 'meter', 50, 70], ['trafo', 'trafo-distribusi', 300, 50], ['elcb-2p', 'elcb-2p', 640, 64], ['saklar', 'saklar', 790, 80],
            ['lampu', 'lampu-beban', 1120, 70], ['stopkontak', 'stopkontak', 790, 390],
            ['psu', 'psu', 430, 380], ['estop', 'estop', 790, 660], ['lcd', 'lampu-dc', 1120, 600],
        ];

    const instances = specs.map(([kunci, typeId, x, y]) => ({
        uid: `${typeId}-preset-${kunci}`,
        typeId,
        label: katalogById[typeId].nama,
        x,
        y,
        atribut: { ...katalogById[typeId].atribut },
    }));
    if (jenis === 'dol') {
        instances.forEach((inst) => {
            if (inst.typeId === 'mccb' || inst.typeId === 'mcb3') inst.atribut.state = 'on';
        });
    }
    const uidDariKunci = Object.fromEntries(specs.map(([kunci, typeId]) => [kunci, `${typeId}-preset-${kunci}`]));

    // Preset DOL lengkap secara listrik: trafo->meter (fasa R masuk meter PLN,
    // S/T langsung) ->MCCB->MCB3P->KM->TOR->motor, common kontrol disuplai N trafo,
    // rantai kontrol sadapan fasa -> STOP(NC) -> START(NO) -> timer NO (5-9) -> TOR NC
    // 95-96 -> koil A1, koil timer 13-14 ke titik yang sama, seal-in 13-14 mem-bypass
    // START+timer (bukan TOR), lampu RUN dari A1 dan TRIP dari 97-98 ke common kontrol.
    const kabelSpecs = jenis === 'dol'
        ? [
            ['trafo', 'R', 'meter', '1'], ['trafo', 'N', 'meter', '3'], ['meter', '4', 'trafo', 'N'],
            ['meter', '2', 'mccb', 'line-1'], ['trafo', 'S', 'mccb', 'line-2'], ['trafo', 'T', 'mccb', 'line-3'],
            ['trafo', 'N', 'stop', '2'],
            ['mccb', 'load-1', 'mcb3', 'line-1'], ['mccb', 'load-2', 'mcb3', 'line-2'], ['mccb', 'load-3', 'mcb3', 'line-3'],
            ['mcb3', 'load-1', 'kontaktor', '1-L1'], ['mcb3', 'load-2', 'kontaktor', '3-L2'], ['mcb3', 'load-3', 'kontaktor', '5-L3'],
            ['kontaktor', '2-T1', 'tor', '1L1'], ['kontaktor', '4-T2', 'tor', '3L2'], ['kontaktor', '6-T3', 'tor', '5L3'],
            ['tor', '2T1', 'motor', 'U1'], ['tor', '4T2', 'motor', 'V1'], ['tor', '6T3', 'motor', 'W1'],
            ['mcb3', 'load-1', 'stop', '1'], ['stop', '2', 'start', '3'],
            ['start', '4', 'timer', '5'], ['start', '4', 'timer', '14'], ['timer', '13', 'stop', '2'],
            ['timer', '9', 'tor', '95'], ['tor', '96', 'kontaktor', 'A1'], ['kontaktor', 'A2', 'stop', '2'],
            ['stop', '2', 'kontaktor', '13-NO'], ['kontaktor', '14-NO', 'tor', '95'],
            ['kontaktor', 'A1', 'run', 'X1'], ['run', 'X2', 'stop', '2'],
            ['stop', '1', 'tor', '97'], ['tor', '98', 'trip', 'X1'], ['trip', 'X2', 'stop', '2'],
        ]
        : [
            ['trafo', 'R', 'meter', '1'], ['trafo', 'N', 'meter', '3'],
            ['meter', '2', 'elcb-2p', 'in-L'], ['meter', '4', 'elcb-2p', 'in-N'],
            ['elcb-2p', 'out-L', 'saklar', 'L'], ['saklar', 'L1', 'lampu', 'center'],
            ['lampu', 'thread', 'elcb-2p', 'out-N'], ['elcb-2p', 'out-L', 'stopkontak', 'L'],
            ['elcb-2p', 'out-N', 'stopkontak', 'N'], ['elcb-2p', 'out-L', 'psu', 'L'],
            ['elcb-2p', 'out-N', 'psu', 'N'], ['psu', 'DC+', 'estop', '11'],
            ['estop', '12', 'lcd', 'X1'], ['lcd', 'X2', 'psu', 'DC-'],
        ];

    const wires = kabelSpecs.map(([dariKunci, dariTerm, keKunci, keTerm], i) => ({
        id: `kabel-preset-${i + 1}`,
        from: { uid: uidDariKunci[dariKunci], terminal: dariTerm },
        to: { uid: uidDariKunci[keKunci], terminal: keTerm },
    }));

    return { instances, wires };
}

const WARNA_KABEL = [
    { id: 'black', nama: 'Hitam', swatch: '#1c1e22' },
    { id: 'red', nama: 'Merah', swatch: '#b51d22' },
    { id: 'blue', nama: 'Biru', swatch: '#145da8' },
    { id: 'yellow', nama: 'Kuning', swatch: '#b4c421' },
    { id: 'earth', nama: 'Earth (hijau-kuning)', swatch: 'linear-gradient(45deg, #488726 55%, #b6c926 55%)' },
];

const kunciTitik = (uid, terminal) => `${uid}|${terminal}`;

// Skala kanvas untuk panjang kabel: basis DIN tinggi baris 85mm = 290px.
const PX_PER_METER = 290 / 0.085;

export default function CircuitCanvas() {
    const [presetAwal] = useState(() => buatPreset('rumah'));
    const [instances, setInstances] = useState(presetAwal.instances);
    const [wires, setWires] = useState(presetAwal.wires);
    const [titikTerminal, setTitikTerminal] = useState({});
    const [kotakPemilik, setKotakPemilik] = useState({});
    const [batasKontaktor, setBatasKontaktor] = useState({});
    // Catatan tempelan skun: dipasang saat peristiwa snap (magnet/lepas/
    // spawn), dicabut saat skun ditarik menjauh — sama seperti kelas
    // .connected pada contoh. Deteksi geometri murni bisa meleset karena
    // drift pengukuran rect (terutama sesudah rotasi), sedangkan snap
    // adalah fakta kejadian.
    const [tempelan, setTempelan] = useState({});
    // Skun yang sedang digenggam dikecualikan dari deteksi baut geometris,
    // sehingga tidak tertarik kembali ke baut selama pointer masih menahannya.
    const [skunDiangkat, setSkunDiangkat] = useState(null);
    const catatTempelan = (uidSkun, baut) => setTempelan((lama) => (
        lama[uidSkun]?.uid === baut.uid && lama[uidSkun]?.terminal === baut.terminal
            ? lama
            : { ...lama, [uidSkun]: { uid: baut.uid, terminal: baut.terminal } }));
    const cabutTempelan = (uidSkun) => setTempelan((lama) => {
        if (!lama[uidSkun]) return lama;
        const baru = { ...lama };
        delete baru[uidSkun];
        return baru;
    });
    const [terminalAsli, setTerminalAsli] = useState(() => new Set());
    const [pending, setPending] = useState(null);
    const [draftPoints, setDraftPoints] = useState([]);
    const [mouse, setMouse] = useState({ x: 0, y: 0 });
    const [terpilih, setTerpilih] = useState(null);
    const [pesan, setPesan] = useState('Klik lubang sekrup pertama, lalu klik lubang sekrup tujuan untuk memasang kabel.');
    const isMobile = useIsMobile();
    const [panel, setPanel] = useState({ left: true, right: true, bottom: true });
    const [tabKiri, setTabKiri] = useState('komponen');
    const [searchOpen, setSearchOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [placingType, setPlacingType] = useState(null);
    // Drag dari palet: komponen asli mengikuti kursor (bukan kartu panel).
    const [seretPalet, setSeretPalet] = useState(null);
    const paletGhostRef = useRef(null);
    const placingGhostRef = useRef(null);
    const paletDragAckRef = useRef(null);
    const [mouseDiPapan, setMouseDiPapan] = useState(false);
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [jalan, setJalan] = useState(false);
    const [propCiut, setPropCiut] = useState(false);
    const [pesanSim, setPesanSim] = useState(null);
    const [kabelBermasalah, setKabelBermasalah] = useState(() => new Set());
    const [infoKabel, setInfoKabel] = useState(() => ({}));
    const [kabelPanas, setKabelPanas] = useState(() => new Set());

    const boardRef = useRef(null);
    const boardWrapRef = useRef(null);
    const zoomRef = useRef(1);
    const panViewRef = useRef({ x: 0, y: 0 });
    const panRef = useRef(null);
    const pointersRef = useRef(new Map());
    const pinchRef = useRef(null);
    const clickSuppressedRef = useRef(false);
    const kabelSeretRef = useRef(false);
    const suppressScrewClickRef = useRef(false);
    const wrapRefs = useRef({});
    const counterRef = useRef({});
    const dragRef = useRef(null);
    const selesaiGeserRef = useRef(null); // selesaiGeser terbaru utk listener window
    const draggedRef = useRef(false);
    // Menjaga skun tetap lepas setelah diangkat, termasuk bila pointer dilepas
    // tanpa perpindahan; hanya snap hasil drop yang boleh menghapus penanda ini.
    const skunLepasManualRef = useRef({});
    const solverKanvasRef = useRef(null);
    const schedulerKanvasRef = useRef(null);
    const dialBaruRef = useRef(null);

    const byUid = useMemo(() => Object.fromEntries(instances.map((i) => [i.uid, i])), [instances]);
    const terminalTerpakai = useMemo(() => {
        const s = new Set();
        wires.forEach((w) => {
            s.add(kunciTitik(w.from.uid, w.from.terminal));
            s.add(kunciTitik(w.to.uid, w.to.terminal));
        });
        return s;
    }, [wires]);

    const ukurTerminal = useCallback(() => {
        if (!boardRef.current) return;
        const next = {};
        const nextKotak = {};
        const nextBatas = {};
        const asli = new Set();
        instances.forEach((inst) => {
            const wrap = wrapRefs.current[inst.uid];
            const host = wrap?.querySelector('.rakit-host > *');
            if (!wrap || !host) return;
            const wrapRect = wrap.getBoundingClientRect();
            const hostRect = host.getBoundingClientRect();
            const katalog = katalogById[inst.typeId];

            // Kotak dunia pemilik (sumbu sejajar layar) untuk penempatan
            // mulut selongsong skun di tepi komponen.
            nextKotak[inst.uid] = {
                x: inst.x + (hostRect.left - wrapRect.left) / zoom,
                y: inst.y + (hostRect.top - wrapRect.top) / zoom,
                w: hostRect.width / zoom,
                h: hostRect.height / zoom,
            };
            if (inst.typeId === 'kontaktor' && (inst.rotasi || 0) % 360 === 0 && (inst.balik || 0) !== -1) {
                const elAtas = host.shadowRoot?.querySelector('.aux-top');
                const elBawah = host.shadowRoot?.querySelector('.aux-bottom');
                const elPowerAtas = host.shadowRoot?.querySelector('.power-top');
                const elPowerBawah = host.shadowRoot?.querySelector('.power-bottom');
                if (elAtas && elBawah) {
                    nextBatas[inst.uid] = {
                        atas: inst.y + (elAtas.getBoundingClientRect().top - wrapRect.top) / zoom,
                        bawah: inst.y + (elBawah.getBoundingClientRect().bottom - wrapRect.top) / zoom,
                        powerAtas: elPowerAtas
                            ? inst.y + (elPowerAtas.getBoundingClientRect().top - wrapRect.top) / zoom
                            : undefined,
                        powerBawah: elPowerBawah
                            ? inst.y + (elPowerBawah.getBoundingClientRect().bottom - wrapRect.top) / zoom
                            : undefined,
                    };
                }
            }

            katalog.terminal.forEach((terminal) => {
                let x;
                let y;
                const node = host.shadowRoot?.querySelector(`[data-terminal="${String(terminal).replace(/"/g, '')}"]`);
                if (node) {
                    const r = node.getBoundingClientRect();
                    x = r.left + r.width / 2 - wrapRect.left;
                    y = r.top + r.height / 2 - wrapRect.top;
                    asli.add(kunciTitik(inst.uid, terminal));
                } else if (katalog.titik?.[terminal]) {
                    const [fx, fy] = katalog.titik[terminal];
                    x = hostRect.left - wrapRect.left + fx * hostRect.width;
                    y = hostRect.top - wrapRect.top + fy * hostRect.height;
                }
                if (x !== undefined && y !== undefined) {
                    next[kunciTitik(inst.uid, terminal)] = { x: x / zoom, y: y / zoom };
                }
            });

            // Motor: tepi luar strip label putih terminal (atas & bawah)
            // diukur dari DOM — target mulut skun motor berhenti di sini
            // agar jarak skun atas dan bawah ke kotak label sama persis.
            if (inst.typeId === 'motor' && (inst.rotasi || 0) % 360 === 0) {
                const strip = host.shadowRoot?.querySelectorAll('.label-strip');
                if (strip && strip.length >= 2) {
                    const atas = strip[0].getBoundingClientRect();
                    const bawah = strip[1].getBoundingClientRect();
                    next[kunciTitik(inst.uid, '__labelAtas')] = { x: 0, y: (atas.top - wrapRect.top) / zoom };
                    next[kunciTitik(inst.uid, '__labelBawah')] = { x: 0, y: (bawah.bottom - wrapRect.top) / zoom };
                }
            }

            // Jangkar kabel skun: bibir barrel diukur dari DOM komponennya.
            // Kabel berlabuh di sini — skun jadi jembatan ke baut lewat garpunya.
            const jangkar = host.shadowRoot?.querySelector('[data-anchor="kabel"]');
            if (jangkar) {
                const r = jangkar.getBoundingClientRect();
                next[kunciTitik(inst.uid, '__kabel')] = {
                    x: (r.left + r.width / 2 - wrapRect.left) / zoom,
                    y: (r.top + r.height / 2 - wrapRect.top) / zoom,
                };
            }
        });
        setTitikTerminal(next);
        setKotakPemilik(nextKotak);
        setBatasKontaktor(nextBatas);
        setTerminalAsli(asli);
    }, [instances, zoom]);

    useEffect(() => {
        const raf = requestAnimationFrame(() => requestAnimationFrame(ukurTerminal));
        window.addEventListener('resize', ukurTerminal);
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', ukurTerminal);
        };
    }, [ukurTerminal]);


    // ---- Solver netlist kanvas bebas (tombol Simulation) ----
    const instancesRef = useRef(instances);
    instancesRef.current = instances;
    const wiresRef = useRef(wires);
    wiresRef.current = wires;
    const jalanRef = useRef(jalan);
    jalanRef.current = jalan;
    const kunciListrikRef = useRef(kunciListrik);
    kunciListrikRef.current = kunciListrik;
    const titikTerminalRef = useRef({});
    useEffect(() => { titikTerminalRef.current = titikTerminal; }, [titikTerminal]);

    const ambilSolver = (A, NS) => {
        if (!solverKanvasRef.current) solverKanvasRef.current = buatSolverKanvas(A, NS);
        return solverKanvasRef.current;
    };

    const solveKanvas = useCallback(() => {
        if (!jalanRef.current) return;
        const A = window.SimAdapter;
        const NS = window.NetlistSolver;
        if (!A || !NS) return;
        const solver = ambilSolver(A, NS);
        const elemenByUid = {};
        instancesRef.current.forEach((inst) => {
            const host = wrapRefs.current[inst.uid]?.querySelector('.rakit-host > *');
            if (host) elemenByUid[inst.uid] = host;
        });
        const instSiap = instancesRef.current.map((inst) => ({
            uid: inst.uid,
            label: inst.label,
            terminals: katalogById[inst.typeId].terminal,
        }));
        // Panjang kabel (meter) dari geometri rute gambarnya, untuk
        // tahanan & jatuh tegangan di solver. Ukuran kabel (mm2) ikut
        // dari properti kabelnya (default 1,5 di solver).
        const panjangKabelM = (w) => {
            const cara = (s) => titikTerminalRef.current[kunciTitik(s.uid, s.terminal)];
            const a = cara(w.from); const b = cara(w.to);
            if (!a || !b) return 0;
            let pts;
            if (w.titik?.length) {
                const tengah = w.titik.filter((p) => !(p.x === a.x && p.y === a.y) && !(p.x === b.x && p.y === b.y));
                pts = [a, ...tengah, b];
            } else if (a.x === b.x || a.y === b.y) pts = [a, b];
            else pts = w.belok === 'vh' ? [a, { x: a.x, y: b.y }, b] : [a, { x: b.x, y: a.y }, b];
            let px = 0;
            for (let i = 1; i < pts.length; i++) px += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
            return px / PX_PER_METER;
        };
        const wiresSiap = wiresRef.current.map((w) => ({ ...w, panjangM: panjangKabelM(w) }));
        const out = solver.solve({
            instances: instSiap,
            wires: wiresSiap,
            elemenByUid,
            resolveKunci: (s) => kunciListrikRef.current(s),
            now: Date.now(),
        });
        setKabelBermasalah(out.kabelBermasalah || new Set());
        setInfoKabel(out.infoKabel || {});
        setKabelPanas(out.kabelPanas || new Set());
        const pesanBaru = out.pesan || out.ringkasan;
        setPesanSim((lama) => (lama === pesanBaru ? lama : pesanBaru));
    }, []);

    // Tampilan meter mengikuti kabelnya SEPERTI meter asli: setiap
    // perubahan kabel/komponen — Simulation jalan atau berhenti —
    // info suplai dihitung ulang dari topologinya dan diterapkan.
    // Kabel lepas/salah pasang = LCD & LED padam seketika.
    const sinkronMeterCanvas = useCallback(() => {
        const A = window.SimAdapter;
        if (!A || !hitungInfoMeter) return;
        const elemenByUid = {};
        instancesRef.current.forEach((inst) => {
            const host = wrapRefs.current[inst.uid]?.querySelector('.rakit-host > *');
            if (host) elemenByUid[inst.uid] = host;
        });
        const instSiap = instancesRef.current.map((inst) => ({
            uid: inst.uid,
            label: inst.label,
            terminals: katalogById[inst.typeId].terminal,
        }));
        const infoMap = hitungInfoMeter(A, instSiap, wiresRef.current, elemenByUid, kunciListrikRef.current);
        infoMap.forEach((info, uid) => {
            const el = elemenByUid[uid];
            if (el && A.driveMeterSupply) A.driveMeterSupply(el, info);
        });
    }, []);

    // Output yang digerakkan solver dibersihkan saat simulasi dimatikan,
    // supaya motor/lampu tidak tetap "hidup" di mode penyuntingan.
    // Lampu hanya menyala saat Simulation berjalan (digerakkan solver);
    // hanya tampilan meter yang live mengikuti kabel kapan pun.
    function matikanOutputSim() {
        const A = window.SimAdapter;
        if (!A) return;
        instancesRef.current.forEach((inst) => {
            const host = wrapRefs.current[inst.uid]?.querySelector('.rakit-host > *');
            if (!host) return;
            const tag = host.tagName.toLowerCase();
            if (tag === 'schneider-contactor') A.syncContactorEnergize(host, false);
            else if (tag === 'omron-timer-h3y2') A.syncTimerEnergize(host, false);
            else if (tag === 'three-phase-motor') A.driveMotor(host, 'stop');
            else if (tag === 'industrial-pilot-lamp' || tag === 'load-lamp') A.driveLamp(host, false);
            else if (tag === 'led-bulb-fitting' && host.isLit) host.state = 'off';
        });
    }

    useEffect(() => {
        if (!jalan) return undefined;
        const A = window.SimAdapter;
        if (A && !schedulerKanvasRef.current) schedulerKanvasRef.current = A.createScheduler(solveKanvas);
        solveKanvas();
        const iv = setInterval(solveKanvas, 700);
        const board = boardRef.current;
        const pemicu = () => { if (schedulerKanvasRef.current) schedulerKanvasRef.current.schedule(); };
        const namaEvent = ['breaker-change', 'contactor-change', 'tor-change', 'timer-change', 'meter-change', 'button-change', 'switch-change', 'elcb-change', 'estop-change', 'psu-change', 'lamp-change', 'lamp-load-change', 'socket-change', 'motor-change', 'transformer-change'];
        namaEvent.forEach((n) => board?.addEventListener(n, pemicu));
        return () => {
            clearInterval(iv);
            namaEvent.forEach((n) => board?.removeEventListener(n, pemicu));
        };
    }, [jalan, solveKanvas]);

    // Kabel/komponen berubah: meter selalu disinkronkan dengan
    // kabelnya (play atau tidak), lalu hitung ulang bila hidup.
    useEffect(() => {
        sinkronMeterCanvas();
        if (jalan) solveKanvas();
    }, [jalan, instances, wires, solveKanvas, sinkronMeterCanvas]);

    // Komponen di-toggle saat mode edit (trafo, meter, saklar, pengaman,
    // e-stop, tombol, PSU): tampilan meter ikut padam/hidup live karena
    // sinkronMeterCanvas selalu menghitung ulang dari topologi kabel.
    // (Lampu tetap hanya hidup saat Simulation berjalan.)
    useEffect(() => {
        const board = boardRef.current;
        const pemicu = () => sinkronMeterCanvas();
        const namaEvent = ['transformer-change', 'meter-change', 'switch-change', 'breaker-change', 'elcb-change', 'estop-change', 'button-change', 'psu-change'];
        namaEvent.forEach((n) => board?.addEventListener(n, pemicu));
        return () => namaEvent.forEach((n) => board?.removeEventListener(n, pemicu));
    }, [sinkronMeterCanvas]);

    useEffect(() => {
        instances.forEach((inst) => {
            const host = wrapRefs.current[inst.uid]?.querySelector('.rakit-host > *');
            const root = host?.shadowRoot;
            if (!root) return;
            katalogById[inst.typeId].terminal.forEach((terminal) => {
                const node = root.querySelector(`[data-terminal="${String(terminal).replace(/"/g, '')}"]`);
                if (!node) return;
                const aktif = pending?.uid === inst.uid && pending.terminal === terminal;
                const terkabel = terminalTerpakai.has(kunciTitik(inst.uid, terminal));
                node.setAttribute('data-canvas', aktif ? 'aktif' : terkabel ? 'terkabel' : '');
                node.style.cursor = 'default';
                node.style.filter = aktif
                    ? 'drop-shadow(0 0 5px #c2410c)'
                    : terkabel
                        ? 'drop-shadow(0 0 4px rgba(22, 163, 74, 0.85))'
                        : '';
            });
        });
    }, [instances, pending, terminalTerpakai]);

    const titikDari = useCallback((sambungan) => {
        const inst = byUid[sambungan.uid];
        if (!inst) return null;
        // Skun adalah jembatan ke baut: kabel berlabuh di bibir barrel skun,
        // BUKAN di garpu logamnya. Garpu tetap titik tempel/magnet ke baut
        // (offsetTerminal 'fork' di logika snap tidak berubah).
        if (inst.typeId.startsWith('skun-') && sambungan.terminal === 'fork') {
            const jangkar = titikTerminal[kunciTitik(sambungan.uid, '__kabel')];
            if (jangkar) return { x: inst.x + jangkar.x, y: inst.y + jangkar.y };
            const el = wrapRefs.current[sambungan.uid];
            if (el) return { x: inst.x + 0.5 * el.offsetWidth, y: inst.y + 0.126 * el.offsetHeight };
            return null;
        }
        const off = titikTerminal[kunciTitik(sambungan.uid, sambungan.terminal)];
        if (!off) {
            // Belum terukur dari DOM (mis. komponen baru ditaruh dari
            // palet): pakai fraksi katalog agar snap skun tetap bisa
            // bekerja segera — sebelumnya titik ini null sehingga skun
            // tidak pernah menempel pada komponen yang belum terukur.
            const el = wrapRefs.current[sambungan.uid];
            const f = katalogById[inst.typeId]?.titik?.[sambungan.terminal];
            if (el && f) return { x: inst.x + f[0] * el.offsetWidth, y: inst.y + f[1] * el.offsetHeight };
            return null;
        }
        return { x: inst.x + off.x, y: inst.y + off.y };
    }, [byUid, titikTerminal]);

    // ---- Model poros skun: mulut bawah selongsong adalah porosnya ----
    // Saat tercolok, elemen ditaruh agar poros mulut berhenti tepat di
    // dekat bautnya (maksimal 12px dari baut ke arah luar; bila baut
    // dekat tepi bodi, mulut berhenti di tepi itu), lalu diputar
    // mengikuti arah terminal. Baut yang jauh di dalam bodi tidak lagi
    // membuat selongsong menggantung jauh di tepi bodi. Khusus motor,
    // mulut berhenti di penanda putih label terminalnya (label U1/V1/W1
    // di atas sekrup atas, W2/U2/V2 di bawah sekrup bawah).
    function sudutArahanSkun(baut) {
        const pemilik = byUid[baut.uid];
        const tBaut = titikDari(baut);
        if (!pemilik || !tBaut) return 0;
        const kotak = kotakPemilik[pemilik.uid];
        const elP = wrapRefs.current[pemilik.uid];
        const cx = kotak ? kotak.x + kotak.w / 2 : pemilik.x + (elP?.offsetWidth || 0) / 2;
        const cy = kotak ? kotak.y + kotak.h / 2 : pemilik.y + (elP?.offsetHeight || 0) / 2;
        // Pilot lamp memiliki terminal X1/X2 di sisi bawah bodi, berjajar
        // kiri-kanan. Arahkan skun keluar ke samping agar tidak menimpa lensa
        // maupun rumah fisik lampu pilot.
        if (katalogById[pemilik.typeId]?.komponen === PilotLamp) {
            const dx = tBaut.x - cx;
            return dx <= 0 ? 270 : 90; // kiri / kanan
        }
        const dy = tBaut.y - cy;
        // Komponen lain tetap mengikuti sisi terminal: atas (0°) / bawah (180°).
        return dy <= 0 ? 0 : 180;
    }

    function targetMulutSkun(baut, thetaDeg) {
        const tBaut = titikDari(baut);
        if (!tBaut) return null;
        const pemilik = byUid[baut.uid];
        if (!pemilik) return null;
        const batas = batasKontaktor[pemilik.uid];
        const aux = ['13-NO', '14-NO', '21-NC', '22-NC', 'A1', 'A2'].includes(baut.terminal);
        if (pemilik.typeId === 'kontaktor' && batas && (thetaDeg === 0 || thetaDeg === 180)) {
            const y = aux
                ? (thetaDeg === 0 ? batas.atas : batas.bawah)
                : (thetaDeg === 0 ? batas.powerAtas : batas.powerBawah);
            if (y !== undefined && y !== null) return { x: tBaut.x, y };
        }
        if (pemilik.typeId === 'motor' && (thetaDeg === 0 || thetaDeg === 180)) {
            // Berhenti tepat di tepi luar penanda putih label terminal:
            // atas -> tepi atas label U1/V1/W1, bawah -> tepi bawah label
            // W2/U2/V2 — jarak skun atas & bawah ke kotak label sama
            // persis karena kedua tepi diukur dari DOM aslinya.
            const lab = titikTerminal[kunciTitik(pemilik.uid, thetaDeg === 0 ? '__labelAtas' : '__labelBawah')];
            if (lab) return { x: tBaut.x, y: pemilik.y + lab.y };
        }
        if (pemilik.typeId === 'psu' && (thetaDeg === 0 || thetaDeg === 180)) {
            // PSU: mulut berhenti tepat 29px dari pusat baut — ke atas
            // untuk sekrup DC (baris atas), ke bawah untuk L/N/PE (baris
            // bawah) — jarak selongsong dari baut sama dua arah.
            const jarakPsu = 29;
            const rp = (thetaDeg * Math.PI) / 180;
            return { x: tBaut.x + Math.sin(rp) * jarakPsu, y: tBaut.y - Math.cos(rp) * jarakPsu };
        }
        const kotak = kotakPemilik[pemilik.uid];
        if (!kotak) return null;
        const r = (thetaDeg * Math.PI) / 180;
        const ax = Math.sin(r);
        const ay = -Math.cos(r);
        let t = Infinity;
        if (Math.abs(ax) > 1e-6) {
            const tx = (ax > 0 ? (kotak.x + kotak.w - tBaut.x) / ax : (kotak.x - tBaut.x) / ax);
            if (tx > 0) t = Math.min(t, tx);
        }
        if (Math.abs(ay) > 1e-6) {
            const ty = (ay > 0 ? (kotak.y + kotak.h - tBaut.y) / ay : (kotak.y - tBaut.y) / ay);
            if (ty > 0) t = Math.min(t, ty);
        }
        if (!Number.isFinite(t)) return null;
        // Berhenti tepat di dekat baut: mulut selongsong maksimal 12px
        // dari pusat baut ke arah luar (bukan di tepi bodi pemilik bila
        // bautnya jauh di dalam). Khusus motor bila label putihnya belum
        // terukur, cadangan ±33px dari pusat sekrup (tepi luar label
        // U1/V1/W1 untuk baris atas, W2/U2/V2 untuk baris bawah).
        const tEfektif = pemilik.typeId === 'motor' ? Math.min(t, 33) : Math.min(t, 12);
        return { x: tBaut.x + ax * tEfektif, y: tBaut.y + ay * tEfektif };
    }

    function posisiDariPivotMulut(target, thetaTotalDeg, lebar) {
        // Mulut selongsong di y=103, pusat elemen di y=95 (viewBox 120x190):
        // poros contoh tepat di mulut, jadi elemen diposisikan dari poros.
        const elemH = (lebar * 190) / 120;
        const r = (thetaTotalDeg * Math.PI) / 180;
        const pfc = { x: 0, y: (lebar * 8) / 120 };
        const rot = {
            x: pfc.x * Math.cos(r) - pfc.y * Math.sin(r),
            y: pfc.x * Math.sin(r) + pfc.y * Math.cos(r),
        };
        // Posisi instans adalah sudut kiri-atas WRAPPER (.rakit-komponen:
        // border 1px + padding 2px), sedangkan poros dihitung dari
        // sudut elemen host — kurangi 3px itu agar mulut tepat di target.
        return { x: target.x - lebar / 2 - rot.x - 3, y: target.y - elemH / 2 - rot.y - 3 };
    }

    // Perilaku skun mengikuti arah terminal saat pertama menempel:
    // baut di separuh atas pemilik -> selongsong ke atas (0°), separuh
    // bawah -> 180°. Posisi skun yang sudah menempel dikoreksi bila
    // menyimpang >2px dari poros mulutnya (mis. kotak pemilik belum
    // terukur saat pertama menempel); putaran manual sesudahnya tidak
    // pernah ditimpa.
    const bautTetapRef = useRef({});
    useEffect(() => {
        const baru = {};
        instances.forEach((inst) => {
            if (!inst.typeId.startsWith('skun-')) return;
            const baut = bautDiFork(inst) || tempelan[inst.uid] || null;
            const kunci = baut ? `${baut.uid}|${baut.terminal}` : null;
            baru[inst.uid] = kunci;
            if (!baut) return;
            if (dragRef.current?.uid === inst.uid) return; // sedang diseret: jangan dilawan
            if ((inst.balik || 0) === -1) return;
            const kini = (((inst.rotasi || 0) % 360) + 360) % 360;
            const kunciSama = kunci === bautTetapRef.current[inst.uid];
            let diinginkan = sudutArahanSkun(baut);
            if (kunciSama && kini !== diinginkan) return; // putaran manual: jangan ditimpa
            if (kunciSama) diinginkan = kini; // koreksi posisi saja, rotasi dipertahankan
            const target = targetMulutSkun(baut, diinginkan);
            if (!target) return;
            const lebarSkun = katalogById[inst.typeId].lebar;
            const posBaru = posisiDariPivotMulut(target, diinginkan + parseFloat(inst.atribut.angle || 0), lebarSkun);
            if (Math.abs(posBaru.x - inst.x) < 2 && Math.abs(posBaru.y - inst.y) < 2 && diinginkan === kini) return;
            const geser = { x: posBaru.x - inst.x, y: posBaru.y - inst.y };
            setInstances((lama) => lama.map((i) => (i.uid === inst.uid
                ? { ...i, x: posBaru.x, y: posBaru.y, rotasi: diinginkan }
                : i)));
            if (dragRef.current?.uid === inst.uid) {
                dragRef.current.awalX += geser.x;
                dragRef.current.awalY += geser.y;
            }
        });
        bautTetapRef.current = baru;
    }, [instances, titikDari, byUid, tempelan, skunDiangkat]);

    function offsetTerminal(uid, typeId, terminal) {
        const off = titikTerminal[kunciTitik(uid, terminal)];
        if (off) return off;
        const el = wrapRefs.current[uid];
        const f = katalogById[typeId]?.titik?.[terminal];
        if (el && f) return { x: f[0] * el.offsetWidth, y: f[1] * el.offsetHeight };
        return { x: 0, y: 0 };
    }

    function terminalTerdekat(titik, abaikanUid) {
        let best = null;
        instances.forEach((inst) => {
            if (inst.uid === abaikanUid || inst.typeId.startsWith('skun-')) return;
            katalogById[inst.typeId].terminal.forEach((terminal) => {
                const p = titikDari({ uid: inst.uid, terminal });
                if (!p) return;
                const jarak = Math.hypot(p.x - titik.x, p.y - titik.y);
                if (!best || jarak < best.jarak) best = { uid: inst.uid, terminal, x: p.x, y: p.y, jarak };
            });
        });
        return best;
    }

    // Terminal terdekat di antara pemilik yang kotaknya (diperluas 48px)
    // mengandung titik uji — cadangan bila garpu dilepas tepat di atas
    // bodi komponen tetapi jarak titik garpu ke baut terukur > 64px
    // (mis. titik garpu hasil ukur DOM bergeser saat skun terotasi).
    function terminalDiBodi(titik, abaikanUid) {
        let best = null;
        instances.forEach((inst) => {
            if (inst.uid === abaikanUid || inst.typeId.startsWith('skun-')) return;
            const el = wrapRefs.current[inst.uid];
            const w = el?.offsetWidth || 0;
            const h = el?.offsetHeight || 0;
            if (!(titik.x >= inst.x - 48 && titik.x <= inst.x + w + 48 && titik.y >= inst.y - 48 && titik.y <= inst.y + h + 48)) return;
            katalogById[inst.typeId].terminal.forEach((terminal) => {
                const p = titikDari({ uid: inst.uid, terminal });
                if (!p) return;
                const jarak = Math.hypot(p.x - titik.x, p.y - titik.y);
                if (!best || jarak < best.jarak) best = { uid: inst.uid, terminal, x: p.x, y: p.y, jarak };
            });
        });
        return best;
    }

    function skunDiTerminal(uid, terminal) {
        const sasaran = titikDari({ uid, terminal });
        if (!sasaran) return null;
        return instances.find((inst) => {
            if (!inst.typeId.startsWith('skun-') || skunDiangkat === inst.uid || skunLepasManualRef.current[inst.uid]) return false;
            const t = tempelan[inst.uid];
            if (t && t.uid === uid && t.terminal === terminal) return true;
            const off = offsetTerminal(inst.uid, inst.typeId, 'fork');
            return Math.abs(inst.x + off.x - sasaran.x) < 16 && Math.abs(inst.y + off.y - sasaran.y) < 16;
        }) || null;
    }

    function skunMenempelDi(inst) {
        if (!inst.typeId.startsWith('skun-') || skunDiangkat === inst.uid || skunLepasManualRef.current[inst.uid]) return null;
        const off = offsetTerminal(inst.uid, inst.typeId, 'fork');
        const p = { x: inst.x + off.x, y: inst.y + off.y };
        for (const lain of instances) {
            if (lain.uid === inst.uid || lain.typeId.startsWith('skun-')) continue;
            for (const terminal of katalogById[lain.typeId].terminal) {
                const t = titikDari({ uid: lain.uid, terminal });
                if (t && Math.abs(t.x - p.x) < 16 && Math.abs(t.y - p.y) < 16) return lain.uid;
            }
        }
        return null;
    }

    function resolveTujuan(uid, terminal) {
        if (byUid[uid]?.typeId.startsWith('skun-')) return { uid, terminal };
        const skun = skunDiTerminal(uid, terminal);
        return skun ? { uid: skun.uid, terminal: 'fork' } : { uid, terminal };
    }

    // Baut pemilik sebuah skun berdasarkan titik garpu yang menempel (<8px,
    // logika yang sama dengan skunMenempelDi) — versi lengkap dengan terminal.
    function bautDiFork(inst) {
        if (!inst.typeId.startsWith('skun-') || skunDiangkat === inst.uid || skunLepasManualRef.current[inst.uid]) return null;
        const off = offsetTerminal(inst.uid, inst.typeId, 'fork');
        const p = { x: inst.x + off.x, y: inst.y + off.y };
        for (const lain of instances) {
            if (lain.uid === inst.uid || lain.typeId.startsWith('skun-')) continue;
            for (const terminal of katalogById[lain.typeId].terminal) {
                const t = titikDari({ uid: lain.uid, terminal });
                if (t && Math.abs(t.x - p.x) < 16 && Math.abs(t.y - p.y) < 16) return { uid: lain.uid, terminal };
            }
        }
        return null;
    }

    // Kunci net listrik sebuah ujung kabel: ujung pada skun diteruskan ke baut
    // pemiliknya (skun = jembatan listrik ke baut); skun yang belum menempel
    // adalah net mati tersendiri.
    function kunciListrik(sambungan) {
        const inst = byUid[sambungan.uid];
        if (inst && inst.typeId.startsWith('skun-') && sambungan.terminal === 'fork') {
            const baut = bautDiFork(inst) || tempelan[sambungan.uid] || null;
            return baut ? `${baut.uid}|${baut.terminal}` : `${sambungan.uid}|fork`;
        }
        return `${sambungan.uid}|${sambungan.terminal}`;
    }

    const namaSambungan = useCallback((sambungan) => {
        const inst = byUid[sambungan.uid];
        return `${inst ? inst.label : sambungan.uid} • ${sambungan.terminal}`;
    }, [byUid]);

    function tambahKomponen(typeId, posisi) {
        const katalog = katalogById[typeId];
        if (!katalog) return null;
        counterRef.current[typeId] = (counterRef.current[typeId] || 0) + 1;
        const nomor = counterRef.current[typeId];
        const uid = `${typeId}-${nomor}`;
        const i = instances.length;
        let posX = posisi ? Math.max(0, Math.min(LEBAR_PAPAN - 120, snapGrid(posisi.x))) : 28 + (i % 6) * 225;
        let posY = posisi ? Math.max(0, Math.min(TINGGI_PAPAN - 120, snapGrid(posisi.y))) : 28 + Math.floor(i / 6) * 205;
        let rotasiSpawn;
        if (typeId.startsWith('skun-')) {
            const f = katalog.titik.fork;
            const off = { x: f[0] * katalog.lebar, y: f[1] * katalog.lebar * (190 / 120) };
            const dekat = terminalTerdekat({ x: posX + off.x, y: posY + off.y }, null);
            if (dekat && dekat.jarak <= 64) {
                catatTempelan(uid, dekat);
                rotasiSpawn = sudutArahanSkun(dekat);
                const target = targetMulutSkun(dekat, rotasiSpawn);
                if (target) {
                    const pp = posisiDariPivotMulut(target, rotasiSpawn, katalog.lebar);
                    posX = pp.x;
                    posY = pp.y;
                } else {
                    posX = dekat.x - off.x;
                    posY = dekat.y - off.y;
                }
            }
        }
        const inst = {
            uid,
            typeId,
            label: `${katalog.nama} ${nomor}`,
            x: posX,
            y: posY,
            rotasi: rotasiSpawn || 0,
            atribut: { ...katalog.atribut },
        };
        setInstances((lama) => [...lama, inst]);
        setTerpilih(uid);
        setPlacingType(null);
        setPesan(`${katalog.nama} ditambahkan.`);
        return inst;
    }

    function hapusKomponen(uid) {
        delete skunLepasManualRef.current[uid];
        cabutTempelan(uid);
        setInstances((lama) => lama.filter((i) => i.uid !== uid));
        setWires((lama) => lama.filter((w) => w.from.uid !== uid && w.to.uid !== uid));
        setTerpilih(null);
        if (pending?.uid === uid) setPending(null);
        setPesan('Komponen dihapus beserta kabel yang terhubung padanya.');
    }

    function selesaikanKabel(uid, terminal) {
        if (!pending) return;
        const tujuan = resolveTujuan(uid, terminal);
        if (tujuan.uid === pending.uid && tujuan.terminal === pending.terminal) {
            setPending(null);
            setPesan('Penyambungan kabel dibatalkan.');
            return;
        }
        if (!byUid[tujuan.uid]?.typeId.startsWith('skun-')) {
            setPesan('Kabel harus lewat skun: pasang skun pada baut tujuan dulu, lalu sambungkan ke skunnya.');
            return;
        }
        // Bentukan draft (klik-klik belokan saat menarik) disimpan agar
        // kabel jadi mengikuti garis yang sudah dibuat pengguna.
        const awalBentuk = titikDari(pending);
        const akhirBentuk = titikDari(tujuan);
        const tengahBentuk = awalBentuk && akhirBentuk && draftPoints.length
            ? titikJalurDraft(awalBentuk, draftPoints, akhirBentuk, bendAwalDari(pending)).slice(1, -1)
            : [];
        setWires((lama) => {
            const sama = (a, b) => a.uid === b.uid && a.terminal === b.terminal;
            const sudahAda = lama.some((w) => (sama(w.from, pending) && sama(w.to, tujuan)) || (sama(w.from, tujuan) && sama(w.to, pending)));
            if (sudahAda) return lama;
            return [...lama, {
                id: `kabel-${Date.now()}`, from: pending, to: tujuan, color: 'black', label: 'MULTI KABEL', ukuran: 1.5,
                ...(tengahBentuk.length ? { titik: tengahBentuk } : {}),
            }];
        });
        setPesan(tengahBentuk.length
            ? `Kabel tersambung mengikuti bentukan Anda: ${namaSambungan(pending)} → ${namaSambungan(tujuan)}.`
            : `Kabel tersambung: ${namaSambungan(pending)} → ${namaSambungan(tujuan)}.`);
        setPending(null);
    }

    // Mengembalikan true bila tekanan sudah ditangani (menyelesaikan/
    // membatalkan kabel yang sedang keluar). Tanpa pending, tekanan pada
    // baut TIDAK memulai kabel — kabel hanya keluar lewat klik dua kali
    // pada skun; klik satu kali berarti menggeser komponen/skunnya.
    function tekanSekrup(uid, terminal) {
        if (!pending) return false;
        const sama = pending.uid === uid && pending.terminal === terminal;
        if (sama) {
            setPending(null);
            setPesan('Penyambungan kabel dibatalkan.');
            suppressScrewClickRef.current = true;
            kabelSeretRef.current = false;
            return true;
        }
        selesaikanKabel(uid, terminal);
        suppressScrewClickRef.current = true;
        kabelSeretRef.current = false;
        return true;
    }

    function lepasSekrup(uid, terminal) {
        const sama = pending?.uid === uid && pending?.terminal === terminal;
        if (kabelSeretRef.current && pending && !sama) {
            selesaikanKabel(uid, terminal);
            suppressScrewClickRef.current = true;
        }
        kabelSeretRef.current = false;
    }

    function terminalDariEvent(e, inst) {
        const jalur = e.nativeEvent?.composedPath?.() || e.composedPath?.() || [];
        const node = jalur.find((n) => n?.nodeType === 1 && n.hasAttribute?.('data-terminal'));
        if (!node) return null;
        const nama = node.getAttribute('data-terminal');
        return katalogById[inst.typeId].terminal.includes(nama) ? nama : null;
    }

    function klikTerminal(uid, terminal) {
        const tujuan = resolveTujuan(uid, terminal);
        if (!pending) {
            if (!byUid[tujuan.uid]?.typeId.startsWith('skun-')) {
                setPesan('Tidak bisa langsung ke baut. Pasang skun pada baut itu dulu, lalu sambungkan kabel ke skun.');
                return;
            }
            setPending(tujuan);
            setPesan(`Kabel dimulai dari ${namaSambungan(tujuan)}. Sekarang klik garpu skun tujuan.`);
            return;
        }
        if (pending.uid === uid && pending.terminal === terminal) {
            setPending(null);
            setPesan('Penyambungan kabel dibatalkan.');
            return;
        }
        selesaikanKabel(uid, terminal);
    }

    useEffect(() => {
        setDraftPoints([]);
    }, [pending]);

    function posisiDiPapan(e) {
        const rect = boardRef.current.getBoundingClientRect();
        return { x: (e.clientX - rect.left) / zoom, y: (e.clientY - rect.top) / zoom };
    }

    function mulaiGeser(e, inst) {
        e.preventDefault();
        panRef.current = null;
        setTerpilih(inst.uid);
        const awal = posisiDiPapan(e);
        // Pointer-down saja belum berarti skun diangkat. Kait baut baru
        // diputus setelah gerakan melewati ambang drag, agar klik tetap aman
        // untuk memilih skun dan memulai penyambungan kabel.
        dragRef.current = {
            uid: inst.uid,
            awalMouse: awal,
            awalX: inst.x,
            awalY: inst.y,
            skunTerangkat: false,
        };
    }

    function geserKomponen(e) {
        if ((e.buttons & 1) === 0) {
            dragRef.current = null;
            return;
        }
        const drag = dragRef.current;
        if (!drag) return;
        const sekarang = posisiDiPapan(e);
        const dx = sekarang.x - drag.awalMouse.x;
        const dy = sekarang.y - drag.awalMouse.y;
        const jarakGerak = Math.hypot(dx, dy);
        const asal = byUid[drag.uid];
        if (asal?.typeId.startsWith('skun-') && !drag.skunTerangkat) {
            // Toleransi kecil mencegah klik biasa dianggap sebagai genggaman.
            if (jarakGerak < 5) return;
            drag.skunTerangkat = true;
            setSkunDiangkat(drag.uid);
            skunLepasManualRef.current[drag.uid] = true;
            cabutTempelan(drag.uid);
            bautTetapRef.current[drag.uid] = null;
        }
        if (jarakGerak >= 5) draggedRef.current = true;
        let nx = snapGrid(Math.max(0, Math.min(LEBAR_PAPAN - 90, drag.awalX + dx)));
        let ny = snapGrid(Math.max(0, Math.min(TINGGI_PAPAN - 90, drag.awalY + dy)));
        // Selama digenggam skun bergerak bebas tanpa magnet yang menariknya
        // kembali ke baut. Proses snap hanya dijalankan saat pointer dilepas.
        setInstances((lama) => {
            const asal = lama.find((i) => i.uid === drag.uid);
            if (!asal) return lama;
            const dxGeser = nx - asal.x;
            const dyGeser = ny - asal.y;
            const nempel = new Set();
            if ((dxGeser !== 0 || dyGeser !== 0) && !asal.typeId.startsWith('skun-')) {
                lama.forEach((inst) => {
                    if (!inst.typeId.startsWith('skun-')) return;
                    if (tempelan[inst.uid]?.uid === asal.uid) {
                        nempel.add(inst.uid);
                        return;
                    }
                    const offFork = offsetTerminal(inst.uid, inst.typeId, 'fork');
                    const forkPt = { x: inst.x + offFork.x, y: inst.y + offFork.y };
                    katalogById[asal.typeId].terminal.forEach((terminal) => {
                        const offTerm = offsetTerminal(asal.uid, asal.typeId, terminal);
                        if (Math.abs(asal.x + offTerm.x - forkPt.x) < 16 && Math.abs(asal.y + offTerm.y - forkPt.y) < 16) {
                            nempel.add(inst.uid);
                        }
                    });
                });
            }
            return lama.map((inst) => {
                if (inst.uid === drag.uid) return { ...inst, x: nx, y: ny };
                if (nempel.has(inst.uid)) return { ...inst, x: inst.x + dxGeser, y: inst.y + dyGeser };
                return inst;
            });
        });
    }

    function selesaiGeser() {
        const drag = dragRef.current;
        dragRef.current = null;
        if (drag && byUid[drag.uid]?.typeId.startsWith('skun-') && drag.skunTerangkat) {
            const kini = byUid[drag.uid];
            const off = offsetTerminal(drag.uid, kini.typeId, 'fork');
            const titikUji = { x: kini.x + off.x, y: kini.y + off.y };
            let dekat = terminalTerdekat(titikUji, drag.uid);
            if (!dekat || dekat.jarak > 64) {
                dekat = terminalDiBodi(titikUji, drag.uid);
            }
            if (!dekat) {
                cabutTempelan(drag.uid);
            } else {
                // Efek samping di luar updater setInstances: updater harus
                // murni karena React dapat memanggilnya dua kali
                // (StrictMode dev) — mutasi/SET state di dalamnya rapuh.
                delete skunLepasManualRef.current[drag.uid];
                catatTempelan(drag.uid, dekat);
                const sudut = sudutArahanSkun(dekat);
                const target = targetMulutSkun(dekat, sudut);
                const pos = target
                    ? posisiDariPivotMulut(target, sudut + parseFloat(kini.atribut.angle || 0), katalogById[kini.typeId].lebar)
                    : { x: dekat.x - off.x, y: dekat.y - off.y };
                setInstances((lama) => lama.map((i) => (i.uid === drag.uid
                    ? { ...i, x: pos.x, y: pos.y, rotasi: sudut }
                    : i)));
            }
        }
        if (drag && byUid[drag.uid]?.typeId.startsWith('skun-')) {
            // Klik tanpa drag tidak mengubah kait mekanis skun.
            setSkunDiangkat(null);
        }
        draggedRef.current = false;
        requestAnimationFrame(ukurTerminal);
    }
    selesaiGeserRef.current = selesaiGeser;

    useEffect(() => {
        const lepas = (e) => {
            const drag = dragRef.current;
            pointersRef.current.delete(e.pointerId);
            if (pinchRef.current && pointersRef.current.size < 2) pinchRef.current = null;
            if (!drag) return;
            // Lepas di luar elemen skun (mis. garpu dilepas tepat di atas
            // bodi saklar/LED/trafo) tidak memicu onPointerUp wrapper skun.
            // JANGAN hanya bersih-bersih: jalankan penyelesaian drag yang
            // sama agar snap skun ke terminal tetap tercatat — tanpa ini
            // garpu yang terlihat menempel tidak pernah terhubung listrik.
            selesaiGeserRef.current?.();
            dragRef.current = null;
        };
        window.addEventListener('pointerup', lepas);
        window.addEventListener('pointercancel', lepas);
        return () => {
            window.removeEventListener('pointerup', lepas);
            window.removeEventListener('pointercancel', lepas);
        };
    }, []);

    function muatPreset(jenis) {
        const preset = buatPreset(jenis);
        setInstances(preset.instances);
        setWires(preset.wires);
        setPending(null);
        setTerpilih(null);
        setPesan(jenis === 'dol'
            ? 'Contoh DOL dimuat. Kabel masih bisa kamu lepas, geser komponennya, lalu sambung ulang pada sekrup lain.'
            : 'Contoh rumah dimuat. Kabel masih bisa kamu lepas, geser komponennya, lalu sambung ulang pada sekrup lain.');
    }

    function bersihkan() {
        setInstances([]);
        setWires([]);
        setPending(null);
        setTerpilih(null);
        setPesan('Kanvas dibersihkan. Tambahkan material dari palet untuk merakit sendiri.');
    }

    function hapusKabel(id) {
        setWires((lama) => lama.filter((w) => w.id !== id));
        setTerpilih(null);
        setPesan('Kabel dihapus.');
    }

    function duplikatKomponen(uid) {
        const asal = byUid[uid];
        if (!asal) return;
        const katalog = katalogById[asal.typeId];
        counterRef.current[asal.typeId] = (counterRef.current[asal.typeId] || 0) + 1;
        const nomor = counterRef.current[asal.typeId];
        const inst = {
            ...asal,
            uid: `${asal.typeId}-${nomor}`,
            label: `${katalog.nama} ${nomor}`,
            x: Math.min(LEBAR_PAPAN - 140, asal.x + 42),
            y: Math.min(TINGGI_PAPAN - 140, asal.y + 42),
            atribut: { ...asal.atribut },
        };
        setInstances((lama) => [...lama, inst]);
        setTerpilih(inst.uid);
    }

    function hapusTerpilih() {
        if (!terpilih) return;
        if (byUid[terpilih]) hapusKomponen(terpilih);
        else hapusKabel(terpilih);
    }

    function klikPalet(typeId) {
        if (isMobile) {
            tambahKomponen(typeId);
            return;
        }
        // Klik yang merupakan akhir drag palet sudah ditangani lepasnya:
        // jangan ikut mengaktifkan mode menempatkan.
        const ack = paletDragAckRef.current;
        paletDragAckRef.current = null;
        if (ack && ack.typeId === typeId && Date.now() - ack.waktu < 800) return;
        setPlacingType((lama) => (lama === typeId ? null : typeId));
        setTabKiri('komponen');
    }

    // Drag dari palet ke kanvas: begitu genggaman bergeser > 5px, yang
    // mengikuti kursor adalah KOMPONEN ASLI (bukan kartu panel). Lepas
    // di area kanvas = komponen ditaruh terpusat di titik lepas.
    function mulaiSeretPalet(e, item) {
        if (isMobile || e.button !== 0) return;
        if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        const typeId = item.id;
        const katalog = katalogById[typeId];
        if (!katalog) return;
        let aktif = false;
        let selesai = false;
        let skalaTerakhir = 1;
        const skalaDi = (ev) => {
            const r = boardWrapRef.current && boardWrapRef.current.getBoundingClientRect();
            const diKanvas = r && ev.clientX >= r.left && ev.clientX <= r.right
                && ev.clientY >= r.top && ev.clientY <= r.bottom;
            return diKanvas ? zoomRef.current : 1;
        };
        const pindah = (ev) => {
            if (!aktif) {
                if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) <= 5) return;
                aktif = true;
            }
            if (window.getSelection) window.getSelection().removeAllRanges();
            skalaTerakhir = skalaDi(ev);
            setSeretPalet({ typeId, x: ev.clientX, y: ev.clientY, skala: skalaTerakhir });
        };
        // Klik kanan saat drag = batal: ghost hilang, komponen tidak
        // jadi ditaruh. Listener pointerup/contextmenu dipertahankan
        // sesudah batal agar lepas tombol kiri tidak menaruh komponen
        // dan menu konteks browser tetap tertekan sampai genggaman lepas.
        const bersihkanListener = () => {
            window.removeEventListener('pointermove', pindah);
            window.removeEventListener('pointerup', lepas);
            window.removeEventListener('pointercancel', lepas);
            window.removeEventListener('pointerdown', tahanKanan);
            window.removeEventListener('contextmenu', tahanMenu);
        };
        const batalkan = (ev) => {
            if (selesai) return;
            selesai = true;
            if (ev && ev.preventDefault) ev.preventDefault();
            window.removeEventListener('pointermove', pindah);
            window.removeEventListener('pointerdown', tahanKanan);
            paletDragAckRef.current = { typeId, waktu: Date.now() };
            setSeretPalet(null);
            setPesan(`Drag ${item.nama} dibatalkan.`);
        };
        const tahanKanan = (ev) => {
            if (ev.button === 2) batalkan(ev);
        };
        const tahanMenu = (ev) => {
            ev.preventDefault();
            batalkan(ev);
        };
        const lepas = (ev) => {
            bersihkanListener();
            if (selesai) {
                // Segarkan ack agar klik lepas ini tetap ditekan walau
                // tombol kiri ditahan lama sesudah pembatalan.
                paletDragAckRef.current = { typeId, waktu: Date.now() };
                return;
            }
            if (!aktif) return; // klik biasa: diteruskan ke klikPalet
            paletDragAckRef.current = { typeId, waktu: Date.now() };
            setSeretPalet(null);
            const target = document.elementFromPoint(ev.clientX, ev.clientY);
            if (target && boardWrapRef.current && boardWrapRef.current.contains(target)) {
                const pos = posisiDiPapan(ev);
                const tinggiPapan = paletGhostRef.current
                    ? paletGhostRef.current.offsetHeight / (skalaTerakhir || 1)
                    : katalog.lebar;
                tambahKomponen(typeId, { x: pos.x - katalog.lebar / 2, y: pos.y - tinggiPapan / 2 });
            } else {
                setPesan(`Letakkan ${item.nama} di area kanvas untuk menaruhnya.`);
            }
        };
        window.addEventListener('pointermove', pindah);
        window.addEventListener('pointerup', lepas);
        window.addEventListener('pointercancel', lepas);
        window.addEventListener('pointerdown', tahanKanan);
        window.addEventListener('contextmenu', tahanMenu);
    }

    useEffect(() => {
        const padaTombol = (e) => {
            if (e.key !== 'Escape') return;
            setPlacingType(null);
            setPending(null);
        };
        window.addEventListener('keydown', padaTombol);
        return () => window.removeEventListener('keydown', padaTombol);
    }, []);

    useEffect(() => {
        const padaTombol = (e) => {
            if (e.key !== 'Delete' && e.key !== 'Backspace') return;
            if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
            if (!terpilih) return;
            e.preventDefault();
            hapusTerpilih();
        };
        window.addEventListener('keydown', padaTombol);
        return () => window.removeEventListener('keydown', padaTombol);
    }, [terpilih, instances]);

    // Collapse panel pengaturan adalah pilihan manual pengguna: bila
    // sudah ditutup, panel TETAP tertutup saat komponen lain dipilih
    // (tidak mengganggu saat menyusun) sampai pengguna membukanya
    // lagi dengan mengklik header panel.
    useEffect(() => {
        setPesanSim(null);
    }, [terpilih]);

    useEffect(() => {
        setPesanSim(null);
    }, [pesan]);

    // Model viewport ala repo referensi: dunia digambar dengan
    // translate(pan) lalu scale(zoom); layar ke dunia: (titik - pan) / zoom.
    const MIN_ZOOM = 0.35;
    const MAX_ZOOM = 2.5;

    function aturViewport(scaleBaru, panBaru) {
        const dibatasi = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scaleBaru));
        zoomRef.current = dibatasi;
        panViewRef.current = { x: panBaru.x, y: panBaru.y };
        setZoom(dibatasi);
        setPan({ x: panBaru.x, y: panBaru.y });
    }

    function ubahZoom(baru, pusatClient) {
        const dibatasi = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, baru));
        const wrap = boardWrapRef.current;
        if (!wrap) {
            aturViewport(dibatasi, panViewRef.current);
            return;
        }
        const rect = wrap.getBoundingClientRect();
        const titikX = pusatClient ? pusatClient.x - rect.left : wrap.clientWidth / 2;
        const titikY = pusatClient ? pusatClient.y - rect.top : wrap.clientHeight / 2;
        const duniaX = (titikX - panViewRef.current.x) / zoomRef.current;
        const duniaY = (titikY - panViewRef.current.y) / zoomRef.current;
        aturViewport(dibatasi, {
            x: titikX - duniaX * dibatasi,
            y: titikY - duniaY * dibatasi,
        });
    }

    useEffect(() => {
        const wrap = boardWrapRef.current;
        if (!wrap) return undefined;
        const roda = (e) => {
            e.preventDefault();
            const delta = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
            const faktor = Math.exp(-delta * 0.0015);
            ubahZoom(zoomRef.current * faktor, { x: e.clientX, y: e.clientY });
        };
        wrap.addEventListener('wheel', roda, { passive: false });
        return () => wrap.removeEventListener('wheel', roda);
    }, []);

    function pasangkan() {
        const wrap = boardWrapRef.current;
        if (!wrap || !wrap.clientWidth || !wrap.clientHeight) return;
        if (instances.length === 0) {
            aturViewport(1, { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 });
            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        instances.forEach((inst) => {
            const el = wrapRefs.current[inst.uid];
            const w = el?.offsetWidth || katalogById[inst.typeId]?.lebar || 160;
            const h = el?.offsetHeight || 160;
            minX = Math.min(minX, inst.x);
            minY = Math.min(minY, inst.y);
            maxX = Math.max(maxX, inst.x + w);
            maxY = Math.max(maxY, inst.y + h);
        });
        minX -= 40;
        minY -= 40;
        maxX += 40;
        maxY += 40;
        const skala = Math.max(
            MIN_ZOOM,
            Math.min(1.5, wrap.clientWidth / (maxX - minX), wrap.clientHeight / (maxY - minY)),
        );
        aturViewport(skala, {
            x: wrap.clientWidth / 2 - ((minX + maxX) / 2) * skala,
            y: wrap.clientHeight / 2 - ((minY + maxY) / 2) * skala,
        });
    }

    useEffect(() => {
        pasangkan();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const panelTerbuka = (sisi) => isMobile || panel[sisi];
    const aturPanel = (sisi, terbuka) => setPanel((lama) => ({ ...lama, [sisi]: terbuka }));
    const ubahAtribut = (uid, nama, nilai) => {
        setInstances((lama) => lama.map((inst) => (inst.uid === uid
            ? { ...inst, atribut: { ...inst.atribut, [nama]: nilai } }
            : inst)));
    };

    // Aksi toolbar bawah & panel pengaturan (pengganti inspector kanan lama).
    const ubahLabelInst = (uid, nilai) => {
        setInstances((lama) => lama.map((inst) => (inst.uid === uid ? { ...inst, label: nilai } : inst)));
    };
    const putarKomponen = (uid) => {
        setInstances((lama) => lama.map((inst) => (inst.uid === uid
            ? { ...inst, rotasi: ((inst.rotasi || 0) + 90) % 360 } : inst)));
    };
    const balikKomponen = (uid) => {
        setInstances((lama) => lama.map((inst) => (inst.uid === uid
            ? { ...inst, balik: (inst.balik || 1) * -1 } : inst)));
    };
    const redupKomponen = (uid) => {
        setInstances((lama) => lama.map((inst) => (inst.uid === uid
            ? { ...inst, redup: !inst.redup } : inst)));
    };
    const ambilGambar = () => {
        const svg = document.querySelector('.rakit-svg');
        if (!svg) return;
        const salinan = svg.cloneNode(true);
        salinan.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const blob = new Blob([salinan.outerHTML], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const tautan = document.createElement('a');
        tautan.href = url;
        tautan.download = 'rangkaian.svg';
        tautan.click();
        URL.revokeObjectURL(url);
        setPesan('Gambar rangkaian (SVG kabel) diunduh.');
    };

    // Rute kabel persis referensi (getWirePath/getRoutePath): satu sudut L;
    // 'hv' ke x tujuan dulu lalu vertikal, 'vh' kebalikannya. Ruas pertama
    // draft memakai bend asal sekrup, ruas berikutnya selalu 'hv'.
    const segmenKabel = (a, b, belok) => {
        if (a.x === b.x || a.y === b.y) return `L ${b.x} ${b.y}`;
        return belok === 'vh' ? `V ${b.y} H ${b.x}` : `H ${b.x} V ${b.y}`;
    };

    // Titik-titik absolut kabel untuk digambar <multi-kabel-wire>:
    // rute sama seperti sebelumnya — antar-skun keluar vertikal dari bibir
    // barrel (kabel tidak pernah menyentuh baut/garpu; skunnya yang
    // menjembatani ke baut), selain itu satu sudut L sesuai `belok`.
    const titikPointsKabel = (wire) => {
        const a = titikDari(wire.from);
        const b = titikDari(wire.to);
        if (!a || !b) return null;
        if (wire.titik?.length) {
            const tengah = wire.titik.filter((p) => !(p.x === a.x && p.y === a.y) && !(p.x === b.x && p.y === b.y));
            return [a, ...tengah, b];
        }
        const ujungSkun = byUid[wire.from.uid]?.typeId.startsWith('skun-')
            || byUid[wire.to.uid]?.typeId.startsWith('skun-');
        if (!wire.belok && ujungSkun) {
            const naik = Math.min(48, Math.max(16, Math.abs(b.y - a.y) / 2));
            return [a, { x: a.x, y: a.y - naik }, { x: b.x, y: a.y - naik }, b];
        }
        if (a.x === b.x || a.y === b.y) return [a, b];
        return wire.belok === 'vh' ? [a, { x: a.x, y: b.y }, b] : [a, { x: b.x, y: a.y }, b];
    };

    const jalurDraft = (awal, titikTengah, akhir, bend) => {
        let d = `M ${awal.x} ${awal.y}`;
        let prev = awal;
        let pertama = true;
        [...titikTengah, akhir].forEach((titik) => {
            d += ` ${segmenKabel(prev, titik, pertama ? bend : undefined)}`;
            prev = titik;
            pertama = false;
        });
        return d;
    };

    // Arah ruas pertama kabel yang keluar dari `dari`: skun selalu vertikal
    // keluar dari bibir barrel; baut lain mengikuti sisi dominan.
    const bendAwalDari = (dari) => {
        const awal = titikDari(dari);
        const instAsal = byUid[dari.uid];
        if (!awal || !instAsal) return 'vh';
        if (instAsal.typeId.startsWith('skun-')) return 'vh';
        return Math.abs(awal.x - instAsal.x) > Math.abs(awal.y - instAsal.y) ? 'hv' : 'vh';
    };

    // Ekspansi draft menjadi daftar titik eksplisit (sudut L tiap ruas
    // disisipkan sebagai titik), persis seperti jalurDraft menggambarnya —
    // disimpan pada kabel agar bentukan pengguna tidak melompat hilang.
    const titikJalurDraft = (awal, tengah, akhir, bend) => {
        const pts = [{ ...awal }];
        let prev = awal;
        let pertama = true;
        [...tengah, akhir].forEach((titik) => {
            if (prev.x !== titik.x && prev.y !== titik.y) {
                pts.push(pertama && bend === 'vh' ? { x: prev.x, y: titik.y } : { x: titik.x, y: prev.y });
            }
            pts.push({ ...titik });
            prev = titik;
            pertama = false;
        });
        return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
    };

    const kiriTerbuka = panelTerbuka('left');
    const kata = query.trim().toLowerCase();
    const kategoriTersaring = KATEGORI.map((kategori) => ({
        ...kategori,
        items: kategori.ids
            .map((id) => katalogById[id])
            .filter((item) => !kata || `${item.nama} ${kategori.nama} ${item.id}`.toLowerCase().includes(kata)),
    })).filter((kategori) => kategori.items.length > 0);
    const instTerpilih = byUid[terpilih] || null;
    const kabelTerpilih = wires.find((w) => w.id === terpilih) || null;
    const ubahKabelTerpilih = (ubah) => setWires((lama) => lama.map((w) => (w.id === kabelTerpilih.id ? { ...w, ...ubah } : w)));
    const jumlahSekrup = instances.reduce((total, inst) => total + (katalogById[inst.typeId]?.terminal.length || 0), 0);
    const paramTerpilih = instTerpilih ? fungsiParam(instTerpilih) : null;
    const angkaTerpilih = paramTerpilih ? angkaParam(instTerpilih.atribut[paramTerpilih.kunci]) : null;
    const skunTerpilih = instTerpilih?.typeId.startsWith('skun-') ? instTerpilih : null;
    const bautSkunTerpilih = skunTerpilih
        ? (tempelan[skunTerpilih.uid] || bautDiFork(skunTerpilih))
        : null;
    const skunDialAktif = Boolean(skunTerpilih && bautSkunTerpilih && skunDiangkat !== skunTerpilih.uid);

    const ubahArahSkun = (arah) => {
        if (!skunTerpilih || !bautSkunTerpilih) return;
        const sudut = ((arah % 360) + 360) % 360;
        const target = targetMulutSkun(bautSkunTerpilih, sudut);
        if (!target) return;
        const lebar = katalogById[skunTerpilih.typeId].lebar;
        const sudutAtribut = parseFloat(skunTerpilih.atribut.angle || '0');
        const posisi = posisiDariPivotMulut(target, sudut + sudutAtribut, lebar);
        setInstances((lama) => lama.map((i) => i.uid === skunTerpilih.uid
            ? { ...i, x: posisi.x, y: posisi.y, rotasi: sudut }
            : i));
    };

    const teksBar = pesanSim
        || (placingType ? `Menempatkan: ${katalogById[placingType].nama} — klik kanvas untuk menaruh · Esc batal`
            : instTerpilih ? `Mengatur properti: ${instTerpilih.label}`
                : kabelTerpilih ? 'Kabel terpilih — klik latar kanvas kosong untuk melepas pilihan'
                    : 'Klik salah satu komponen di kanvas untuk membuka pengaturan');
    const ubahNilaiParamTerpilih = (angka) => {
        if (!instTerpilih || !paramTerpilih || Number.isNaN(angka)) return;
        ubahAtribut(instTerpilih.uid, paramTerpilih.kunci,
            simpanNilaiParam(angka, instTerpilih.atribut[paramTerpilih.kunci], paramTerpilih.akhiran));
    };

    // Dial putar baru (<rotary-value-dial>, kanan bawah): event dial-change
    // dari komponen asli diteruskan ke penyesuaian atribut yang sama dengan
    // panel pengaturan. Listener dipasang ulang tiap pilihan berubah agar
    // closure selalu membaca instTerpilih/paramTerpilih terbaru.
    useEffect(() => {
        const host = dialBaruRef.current;
        if (!host) return undefined;
        const handler = (e) => {
            const nilai = e.detail && typeof e.detail.value === 'number' ? e.detail.value : NaN;
            if (Number.isNaN(nilai)) return;
            if (skunDialAktif) ubahArahSkun(nilai);
            else ubahNilaiParamTerpilih(nilai);
        };
        host.addEventListener('dial-change', handler);
        return () => host.removeEventListener('dial-change', handler);
    }, [instTerpilih, paramTerpilih, skunDialAktif, skunTerpilih, bautSkunTerpilih]);

    return (
        <div className={`rakit-app${kiriTerbuka ? '' : ' rakit-kiri-ciut'}`}>
            <header className="rakit-topbar">
                <div className="rakit-topbar-row">
                    <h1 className="rakit-judul">Electric Circuits Simulator</h1>
                    <div className="rakit-topbar-actions">
                        <button type="button" className="btn-primary" onClick={() => muatPreset('rumah')}>Contoh Rumah</button>
                        <button type="button" className="btn" onClick={() => muatPreset('dol')}>Contoh DOL</button>
                        <button type="button" className="btn" disabled={!terpilih} onClick={hapusTerpilih}>Hapus</button>
                        <button type="button" className="btn" onClick={pasangkan}>Paskan</button>
                        <button type="button" className="btn btn-danger" onClick={bersihkan}>Kosongkan</button>
                    </div>
                    <span className="rakit-meta">{instances.length} komponen · {wires.length} kabel · {jumlahSekrup} sekrup</span>
                </div>
                <div className="rakit-statusbar">
                    <span className="rakit-status-dot" aria-hidden="true" />
                    <span className="rakit-status-teks">{pesan}</span>
                    {placingType && !isMobile ? (
                        <span className="rakit-status-mode">Menempatkan: {katalogById[placingType].nama} — klik kanvas untuk menaruh · Esc batal</span>
                    ) : null}
                </div>
            </header>

            <aside className="rakit-panel-kiri" aria-label="Panel komponen dan contoh">
                {kiriTerbuka ? (
                    <>
                        <div className="rakit-tabs" role="tablist" aria-label="Panel kiri">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tabKiri === 'komponen'}
                                className={tabKiri === 'komponen' ? 'tab-aktif' : ''}
                                onClick={() => {
                                    if (tabKiri === 'komponen') setSearchOpen((v) => !v);
                                    else { setTabKiri('komponen'); setSearchOpen(true); }
                                }}
                            >
                                Komponen
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={tabKiri === 'contoh'}
                                className={tabKiri === 'contoh' ? 'tab-aktif' : ''}
                                onClick={() => { setTabKiri('contoh'); setSearchOpen(false); }}
                            >
                                Sirkuit Contoh
                            </button>
                            {!isMobile ? (
                                <button type="button" className="rakit-toggle-panel" onClick={() => aturPanel('left', false)} aria-label="Sembunyikan panel kiri" title="Sembunyikan panel">‹</button>
                            ) : null}
                        </div>

                        {tabKiri === 'komponen' && searchOpen ? (
                            <div className="rakit-search">
                                <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari material…" aria-label="Cari material" />
                                {query ? <button type="button" onClick={() => setQuery('')} aria-label="Bersihkan pencarian">×</button> : null}
                            </div>
                        ) : null}

                        {tabKiri === 'komponen' ? (
                            <div className="rakit-palet-scroll">
                                {kategoriTersaring.length === 0 ? (
                                    <p className="rakit-kosong">Tidak ada material cocok.</p>
                                ) : kategoriTersaring.map((kategori) => (
                                    <div key={kategori.nama}>
                                        <h2 className="rakit-kategori-judul">{kategori.nama}</h2>
                                        <div className="rakit-palet-grid">
                                            {kategori.items.map((item) => (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    className={`rakit-palet-item${placingType === item.id ? ' menempatkan' : ''}`}
                                                    onClick={() => klikPalet(item.id)}
                                                    onDoubleClick={(e) => {
                                                        e.preventDefault();
                                                        const ack = paletDragAckRef.current;
                                                        paletDragAckRef.current = null;
                                                        if (ack && ack.typeId === item.id && Date.now() - ack.waktu < 800) return;
                                                        tambahKomponen(item.id);
                                                    }}
                                                    onPointerDown={(e) => mulaiSeretPalet(e, item)}
                                                    title={isMobile ? `Tambah ${item.nama}` : `${item.nama}: seret ke kanvas (komponen asli mengikuti kursor), klik lalu klik kanvas, atau klik dua kali untuk langsung menaruh`}
                                                >
                                                    <span className="rakit-palet-ikon" aria-hidden="true">{item.nama.slice(0, 2).toUpperCase()}</span>
                                                    <span className="rakit-palet-nama">{item.nama}</span>
                                                    <small>{isMobile ? '+ Tambah' : '+ Letakkan'}</small>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="rakit-contoh-list">
                                <button type="button" className="rakit-contoh-item" onClick={() => muatPreset('rumah')}>
                                    <strong>Contoh Rumah</strong>
                                    <span>MCB, saklar, lampu, stopkontak</span>
                                </button>
                                <button type="button" className="rakit-contoh-item" onClick={() => muatPreset('dol')}>
                                    <strong>Contoh DOL</strong>
                                    <span>Motor 3 fasa, kontaktor, TOR</span>
                                </button>
                            </div>
                        )}
                    </>
                ) : (
                    <button type="button" className="rakit-strip-btn" onClick={() => aturPanel('left', true)} aria-label="Tampilkan panel kiri" title="Panel komponen">›</button>
                )}
            </aside>

            <main className="rakit-kanvas-area" aria-label="Kanvas perakit listrik">
                {jalan && kabelPanas.size > 0 ? (
                    <div className="rakit-notif-panas" role="alert">
                        ⚠ KABEL PANAS: {[...kabelPanas].map((id) => {
                            const w = wires.find((x) => x.id === id);
                            const ik = infoKabel[id];
                            const nama = w ? `${namaSambungan(w.from)} → ${namaSambungan(w.to)}` : id;
                            return ik ? `${nama} (${ik.arus.toFixed(1)}A > ${ik.kapasitas}A, ${ik.ukuran}mm²)` : nama;
                        }).join(' • ')}
                    </div>
                ) : null}
                <div
                    ref={boardWrapRef}
                    className={`rakit-canvas-wrap${placingType && !isMobile ? ' menempatkan' : ''}`}
                    onContextMenu={(e) => {
                        e.preventDefault();
                        if (pending) {
                            setPending(null);
                            setPesan('Penyambungan kabel dibatalkan.');
                        }
                    }}
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
                    onDrop={(e) => {
                        e.preventDefault();
                        const id = e.dataTransfer.getData('text/plain');
                        if (id && katalogById[id]) tambahKomponen(id, posisiDiPapan(e));
                    }}
                    onClick={(e) => {
                        const pan = panRef.current;
                        panRef.current = null;
                        if (pan?.bergeser) return;
                        if (clickSuppressedRef.current) {
                            clickSuppressedRef.current = false;
                            return;
                        }
                        if (draggedRef.current) {
                            draggedRef.current = false;
                            return;
                        }
                        if (placingType && !isMobile && e.target === boardRef.current) {
                            // Preview komponen terpusat di kursor: taruh terpusat juga.
                            const kat = katalogById[placingType];
                            const pos = posisiDiPapan(e);
                            const tinggi = placingGhostRef.current?.offsetHeight || kat.lebar;
                            tambahKomponen(placingType, { x: pos.x - kat.lebar / 2, y: pos.y - tinggi / 2 });
                        }
                    }}
                    onPointerLeave={() => { panRef.current = null; }}
                >
                    <div
                        ref={boardRef}
                        className="rakit-board"
                        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                        onPointerEnter={() => setMouseDiPapan(true)}
                        onPointerLeave={() => setMouseDiPapan(false)}
                        onPointerMove={(e) => {
                            setMouse(posisiDiPapan(e));
                            if (pointersRef.current.has(e.pointerId)) {
                                pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                            }
                            if (pinchRef.current && pointersRef.current.size >= 2) {
                                const [a, b] = [...pointersRef.current.values()];
                                const wrap = boardWrapRef.current;
                                const awal = pinchRef.current;
                                if (wrap && a && b) {
                                    const rect = wrap.getBoundingClientRect();
                                    const jarak = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
                                    const tengahX = (a.x + b.x) / 2 - rect.left;
                                    const tengahY = (a.y + b.y) / 2 - rect.top;
                                    const duniaX = (awal.tengahX - awal.pan.x) / awal.zoom;
                                    const duniaY = (awal.tengahY - awal.pan.y) / awal.zoom;
                                    const skalaBaru = Math.max(
                                        MIN_ZOOM,
                                        Math.min(MAX_ZOOM, (awal.zoom * jarak) / awal.jarak),
                                    );
                                    aturViewport(skalaBaru, {
                                        x: tengahX - duniaX * skalaBaru,
                                        y: tengahY - duniaY * skalaBaru,
                                    });
                                }
                                return;
                            }
                            if (!panRef.current) geserKomponen(e);
                            const panGerak = panRef.current;
                            if (panGerak && (e.buttons & 1) === 0) {
                                panRef.current = null;
                            } else if (panGerak) {
                                const dx = e.clientX - panGerak.mulaiX;
                                const dy = e.clientY - panGerak.mulaiY;
                                if (Math.abs(dx) + Math.abs(dy) > 4) panGerak.bergeser = true;
                                if (panGerak.bergeser) {
                                    aturViewport(zoomRef.current, {
                                        x: panGerak.panAwal.x + dx,
                                        y: panGerak.panAwal.y + dy,
                                    });
                                }
                            }
                        }}
                        onPointerUp={(e) => {
                            const panKlik = panRef.current;
                            selesaiGeser();
                            pointersRef.current.delete(e.pointerId);
                            if (pinchRef.current && pointersRef.current.size < 2) {
                                pinchRef.current = null;
                                clickSuppressedRef.current = true;
                            }
                            if (panKlik && !panKlik.bergeser && pending && e.target === boardRef.current) {
                                const titikKlik = posisiDiPapan(e);
                                setDraftPoints((lama) => [...lama, { x: snapGrid(titikKlik.x), y: snapGrid(titikKlik.y) }]);
                            }
                            if (!panKlik?.bergeser) panRef.current = null;
                        }}
                        onPointerCancel={(e) => {
                            selesaiGeser();
                            pointersRef.current.delete(e.pointerId);
                            if (pinchRef.current && pointersRef.current.size < 2) {
                                pinchRef.current = null;
                                clickSuppressedRef.current = true;
                            }
                        }}
                        onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            draggedRef.current = false;
                            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                            if (pointersRef.current.size === 2) {
                                const [a, b] = [...pointersRef.current.values()];
                                const rect = boardWrapRef.current?.getBoundingClientRect();
                                pinchRef.current = {
                                    jarak: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
                                    tengahX: (a.x + b.x) / 2 - (rect?.left || 0),
                                    tengahY: (a.y + b.y) / 2 - (rect?.top || 0),
                                    zoom: zoomRef.current,
                                    pan: { ...panViewRef.current },
                                };
                                panRef.current = null;
                                dragRef.current = null;
                                return;
                            }
                            if (e.target === boardRef.current) {
                                if (!pending) setTerpilih(null);
                                dragRef.current = null;
                                panRef.current = {
                                    mulaiX: e.clientX,
                                    mulaiY: e.clientY,
                                    panAwal: { ...panViewRef.current },
                                    bergeser: false,
                                };
                            }
                        }}
                    >
                        <h2 className="sr-only">Papan perakit listrik</h2>

                        {placingType && mouseDiPapan && !isMobile ? (() => {
                            const kat = katalogById[placingType];
                            const Tag = kat.komponen;
                            return (
                                <div ref={placingGhostRef} className="rakit-ghost" style={{ left: mouse.x, top: mouse.y }} aria-hidden="true">
                                    <Tag {...kat.atribut} width={`${kat.lebar}px`} />
                                </div>
                            );
                        })() : null}

                        {wires.map((wire) => {
                            const ptsAbs = titikPointsKabel(wire);
                            if (!ptsAbs) return null;
                            const dipilih = terpilih === wire.id;
                            const PAD = 44;
                            const minX = Math.min(...ptsAbs.map((p) => p.x)) - PAD;
                            const minY = Math.min(...ptsAbs.map((p) => p.y)) - PAD;
                            const lebar = Math.max(...ptsAbs.map((p) => p.x)) - minX + PAD;
                            const tinggi = Math.max(...ptsAbs.map((p) => p.y)) - minY + PAD;
                            const ptsRel = ptsAbs.map((p) => ({ x: p.x - minX, y: p.y - minY }));
                            return (
                                <div
                                    key={wire.id}
                                    className={`rakit-kabel-multi${dipilih ? ' dipilih' : ''}${kabelBermasalah.has(wire.id) ? ' bermasalah' : ''}`}
                                    style={{ left: minX, top: minY, width: lebar, height: tinggi }}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setTerpilih(wire.id);
                                        setPesan(`Kabel terpilih: ${namaSambungan(wire.from)} → ${namaSambungan(wire.to)}. Ganti label & warna di panel bawah.`);
                                    }}
                                    onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        setTerpilih(wire.id);
                                        if (wire.titik?.length) {
                                            setWires((lama) => lama.map((w) => (w.id === wire.id ? { ...w, titik: undefined } : w)));
                                            setPesan('Bentuk kabel diatur ulang mengikuti rute otomatis. Klik dua kali lagi untuk membalik tikungan.');
                                        } else {
                                            setWires((lama) => lama.map((w) => (w.id === wire.id
                                                ? { ...w, belok: w.belok === 'vh' ? 'hv' : 'vh' }
                                                : w)));
                                            setPesan('Arah tikungan kabel dibalik.');
                                        }
                                    }}
                                >
                                    <MultiKabelWire
                                        color={kabelBermasalah.has(wire.id) ? '#dc2626' : (wire.color || 'black')}
                                        label={wire.label || 'MULTI KABEL'}
                                        points={JSON.stringify(ptsRel)}
                                        hide-copper-start={byUid[wire.from.uid]?.typeId.startsWith('skun-') ? 'true' : undefined}
                                        hide-copper-end={byUid[wire.to.uid]?.typeId.startsWith('skun-') ? 'true' : undefined}
                                        interactive="false"
                                    />
                                </div>
                            );
                        })}

                        <svg className="rakit-svg" aria-hidden="true">
                            {pending && titikDari(pending) ? (() => {
                                const awal = titikDari(pending);
                                const bendAwal = bendAwalDari(pending);
                                const akhir = { x: snapGrid(mouse.x), y: snapGrid(mouse.y) };
                                return (
                                    <>
                                        <path d={jalurDraft(awal, draftPoints, akhir, bendAwal)} fill="none" stroke="#c2410c" strokeWidth="2.5" strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round" />
                                        {draftPoints.map((titik, idx) => (
                                            <circle key={`titik-draft-${idx}`} cx={titik.x} cy={titik.y} r="3" fill="#c2410c" />
                                        ))}
                                    </>
                                );
                            })() : null}
                        </svg>

                        {instances.map((inst) => {
                            const katalog = katalogById[inst.typeId];
                            const Tag = katalog.komponen;
                            // Skun yang menempel di terminal bantu kontaktor
                            // (13/14 NO, 21/22 NC, A1/A2) tetap di atas badan
                            // kontaktor — bila diturunkan seperti skun lain ia
                            // tenggelam di belakang blok putihnya; mulut
                            // selongsongnya berhenti di garis perbatasan.
                            const pemilikSkun = skunMenempelDi(inst);
                            let bautSkun = pemilikSkun ? bautDiFork(inst) : null;
                            if (!bautSkun && inst.typeId.startsWith('skun-') && tempelan[inst.uid]) {
                                // Validasi berbasis poros mulut: poros skun
                                // masih dekat target garis batasnya.
                                const rKasat = (((inst.rotasi || 0) + parseFloat(inst.atribut.angle || 0)) * Math.PI) / 180;
                                const pfcKasat = { x: 0, y: (katalog.lebar * 8) / 120 };
                                const rotKasat = {
                                    x: pfcKasat.x * Math.cos(rKasat) - pfcKasat.y * Math.sin(rKasat),
                                    y: pfcKasat.x * Math.sin(rKasat) + pfcKasat.y * Math.cos(rKasat),
                                };
                                const pPivotKasat = {
                                    x: inst.x + katalog.lebar / 2 + rotKasat.x,
                                    y: inst.y + (katalog.lebar * 190) / 240 + rotKasat.y,
                                };
                                const tTargetKasat = targetMulutSkun(tempelan[inst.uid], (((inst.rotasi || 0) % 360) + 360) % 360);
                                if (tTargetKasat && Math.hypot(pPivotKasat.x - tTargetKasat.x, pPivotKasat.y - tTargetKasat.y) <= 40) {
                                    bautSkun = tempelan[inst.uid];
                                }
                            }
                            const diKontaktorAux = bautSkun
                                && byUid[bautSkun.uid]?.typeId === 'kontaktor'
                                && ['13-NO', '14-NO', '21-NC', '22-NC', 'A1', 'A2'].includes(bautSkun.terminal);
                            const diMotor = bautSkun && byUid[bautSkun.uid]?.typeId === 'motor';
                            const diPsu = bautSkun && byUid[bautSkun.uid]?.typeId === 'psu';
                            // Skun motor harus berada di atas bodi dan kotak terminal.
                            // Target mulutnya tetap diarahkan 33px ke luar dari baut,
                            // sejajar dengan strip label putih U1/V1/W1 atau W2/U2/V2.
                            // Skun PSU juga di atas bodi dan blok terminalnya — wrapper
                            // umum .rakit-komponen ber-z-index 2 (CSS), jadi skun
                            // menempel perlu 7 agar tidak tertimpa bodi PSU.
                            // BautSkun juga menentukan mode attached (garpu tersembunyi).

                            return (
                                <div
                                    key={inst.uid}
                                    ref={(el) => {
                                        if (el) wrapRefs.current[inst.uid] = el;
                                        else delete wrapRefs.current[inst.uid];
                                    }}
                                    className={`rakit-komponen${terpilih === inst.uid ? ' terpilih' : ''}${inst.redup ? ' redup' : ''}`}
                                    style={{ left: inst.x, top: inst.y, zIndex: diKontaktorAux ? 4 : diMotor || diPsu ? 7 : bautSkun ? 1 : undefined }}
                                    onPointerDown={(e) => {
                                        if (e.button !== 0) return;
                                        setTerpilih(inst.uid);
                                        const term = terminalDariEvent(e, inst);
                                        if (term) {
                                            // Klik 1x pada baut: bila kabel sedang keluar,
                                            // tekanan ini menyelesaikannya; selain itu
                                            // berarti menggeser komponen/skunnya.
                                            if (tekanSekrup(inst.uid, term)) return;
                                            mulaiGeser(e, inst);
                                            return;
                                        }
                                        if (e.target?.closest?.('button, input, select, textarea, a')) return;
                                        mulaiGeser(e, inst);
                                    }}
                                    onPointerMove={geserKomponen}
                                    onPointerUp={(e) => {
                                        const term = terminalDariEvent(e, inst);
                                        if (term) lepasSekrup(inst.uid, term);
                                        selesaiGeser();
                                    }}
                                    onPointerCancel={selesaiGeser}
                                    onClick={(e) => {
                                        const term = terminalDariEvent(e, inst);
                                        if (!term || !pending) return;
                                        e.stopPropagation();
                                        if (suppressScrewClickRef.current) {
                                            suppressScrewClickRef.current = false;
                                            return;
                                        }
                                        klikTerminal(inst.uid, term);
                                    }}
                                    onDoubleClick={(e) => {
                                        let tujuan = null;
                                        if (inst.typeId.startsWith('skun-')) {
                                            tujuan = { uid: inst.uid, terminal: 'fork' };
                                        } else {
                                            const term = terminalDariEvent(e, inst);
                                            if (term) {
                                                const skun = skunDiTerminal(inst.uid, term);
                                                if (skun) tujuan = { uid: skun.uid, terminal: 'fork' };
                                            }
                                        }
                                        if (!tujuan) return;
                                        dragRef.current = null;
                                        if (!pending) {
                                            setPending(tujuan);
                                            setPesan(`Kabel keluar dari ${namaSambungan(tujuan)}. Klik skun tujuan untuk menyambung.`);
                                        } else if (pending.uid === tujuan.uid && pending.terminal === tujuan.terminal) {
                                            setPending(null);
                                            setPesan('Penyambungan kabel dibatalkan.');
                                        } else {
                                            selesaikanKabel(tujuan.uid, tujuan.terminal);
                                        }
                                    }}
                                >
                                    <span
                                        className="rakit-host"
                                        style={{
                                            display: 'block',
                                            transform: (inst.rotasi || inst.balik === -1)
                                                ? `rotate(${inst.rotasi || 0}deg) scaleX(${inst.balik || 1})`
                                                : undefined,
                                            transformOrigin: 'center',
                                        }}
                                    >
                                        <Tag id={inst.uid} {...inst.atribut} width={`${katalog.lebar}px`} attached={bautSkun ? true : undefined} />
                                    </span>
                                </div>
                            );
                        })}

                        {instances.flatMap((inst) => {
                            const katalog = katalogById[inst.typeId];
                            return katalog.terminal.map((terminal) => {
                                const titik = titikDari({ uid: inst.uid, terminal });
                                if (!titik) return null;
                                if (terminalAsli.has(kunciTitik(inst.uid, terminal))) return null;
                                const aktif = pending?.uid === inst.uid && pending?.terminal === terminal;
                                const terkabel = terminalTerpakai.has(kunciTitik(inst.uid, terminal));
                                return (
                                    <button
                                        key={kunciTitik(inst.uid, terminal)}
                                        type="button"
                                        className={`rakit-terminal${aktif ? ' aktif' : ''}${terkabel ? ' terkabel' : ''}`}
                                        style={{ left: titik.x, top: titik.y }}
                                        title={`${inst.label} — sekrup ${terminal}`}
                                        aria-label={`Sekrup ${terminal} pada ${inst.label}`}
                                        onPointerDown={(e) => {
                                            if (e.button === 0) tekanSekrup(inst.uid, terminal);
                                        }}
                                        onPointerUp={(e) => {
                                            e.stopPropagation();
                                            lepasSekrup(inst.uid, terminal);
                                        }}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (suppressScrewClickRef.current) {
                                                suppressScrewClickRef.current = false;
                                                return;
                                            }
                                            klikTerminal(inst.uid, terminal);
                                        }}
                                    >
                                        {terminal}
                                    </button>
                                );
                            });
                        })}
                    </div>
                </div>
                <div className="rakit-kanvas-hint" aria-hidden="true">
                    {pending ? 'Klik sekrup tujuan…' : placingType ? 'Klik kanvas untuk menaruh…' : 'Seret latar: geser · scroll mouse: zoom'}
                </div>
                {instTerpilih ? (
                    <aside className={`rakit-prop-bawah${propCiut ? ' ciut' : ''}`} aria-label="Pengaturan komponen terpilih">
                        <div className="rakit-prop-head" onClick={() => setPropCiut((v) => !v)}>
                            <svg className="rakit-prop-chevron" viewBox="0 0 12 12" aria-hidden="true">
                                <polyline points="2,4 6,8 10,4" />
                            </svg>
                            <span>{katalogById[instTerpilih.typeId].nama}</span>
                        </div>
                        <div className="rakit-prop-body">
                            <div className="rakit-prop-row">
                                <span className="rakit-prop-nama">Label</span>
                                <input
                                    type="text"
                                    className="rakit-prop-label"
                                    value={instTerpilih.label}
                                    onChange={(e) => ubahLabelInst(instTerpilih.uid, e.target.value)}
                                />
                            </div>
                            {'waveform' in instTerpilih.atribut ? (
                                <div className="rakit-prop-row">
                                    <span className="rakit-prop-nama">Waveform</span>
                                    <div className="rakit-waveform-group">
                                        <button type="button" className={`rakit-wave-btn${instTerpilih.atribut.waveform === 'dc' ? ' aktif' : ''}`} title="DC (Direct Current)" onClick={() => ubahAtribut(instTerpilih.uid, 'waveform', 'dc')}>
                                            <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"><line x1="1" y1="6" x2="15" y2="6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                                        </button>
                                        <button type="button" className={`rakit-wave-btn${instTerpilih.atribut.waveform === 'ac' ? ' aktif' : ''}`} title="AC (Sinusoidal)" onClick={() => ubahAtribut(instTerpilih.uid, 'waveform', 'ac')}>
                                            <svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true"><path d="M1 6 Q 4.5 0, 8 6 T 15 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                                        </button>
                                        <button type="button" className={`rakit-wave-btn${instTerpilih.atribut.waveform === 'pulse' ? ' aktif' : ''}`} title="Pulse / Square Wave" onClick={() => ubahAtribut(instTerpilih.uid, 'waveform', 'pulse')}>
                                            <svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true"><path d="M1 9 H4.5 V3 H11.5 V9 H15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                        </button>
                                    </div>
                                </div>
                            ) : null}
                            {instTerpilih.typeId === 'busbar' ? (
                                <div className="rakit-prop-row">
                                    <span className="rakit-prop-nama">Warna busbar</span>
                                    <span className="rakit-kabel-warna">
                                        {WARNA_KABEL.map((warna) => (
                                            <button
                                                key={warna.id}
                                                type="button"
                                                className={`rakit-kabel-warna-btn${(instTerpilih.atribut.color || 'red') === warna.id ? ' aktif' : ''}`}
                                                title={warna.nama}
                                                aria-label={`Warna busbar ${warna.nama}`}
                                                style={{ background: warna.swatch }}
                                                onClick={() => ubahAtribut(instTerpilih.uid, 'color', warna.id)}
                                            />
                                        ))}
                                    </span>
                                </div>
                            ) : null}
                            {instTerpilih.typeId === 'motor' ? (
                                <div className="rakit-prop-row">
                                    <span className="rakit-prop-nama">Sambungan</span>
                                    <span className="rakit-waveform-group">
                                        <button
                                            type="button"
                                            className={`rakit-wave-btn${(instTerpilih.atribut.connection || 'none') === 'delta' ? ' aktif' : ''}`}
                                            title="Delta"
                                            aria-label="Sambungan delta"
                                            onClick={() => ubahAtribut(instTerpilih.uid, 'connection', 'delta')}
                                        >Δ</button>
                                        <button
                                            type="button"
                                            className={`rakit-wave-btn${(instTerpilih.atribut.connection || 'none') === 'star' ? ' aktif' : ''}`}
                                            title="Star"
                                            aria-label="Sambungan star"
                                            onClick={() => ubahAtribut(instTerpilih.uid, 'connection', 'star')}
                                        >Y</button>
                                        <button
                                            type="button"
                                            className={`rakit-wave-btn${(instTerpilih.atribut.connection || 'none') === 'none' ? ' aktif' : ''}`}
                                            title="Tanpa jumper (kosong)"
                                            aria-label="Sambungan tanpa jumper"
                                            onClick={() => ubahAtribut(instTerpilih.uid, 'connection', 'none')}
                                        >0</button>
                                    </span>
                                </div>
                            ) : null}
                            {paramTerpilih ? (
                                <div className="rakit-prop-row rakit-prop-row-aktif">
                                    <span className="rakit-prop-nama">{paramTerpilih.kunci}</span>
                                    <div className="rakit-prop-nilai">
                                        <input
                                            key={`${instTerpilih.uid}-${paramTerpilih.kunci}-${teksNilaiParam(angkaTerpilih, instTerpilih.atribut[paramTerpilih.kunci], paramTerpilih.satuan)}`}
                                            type="text"
                                            className="rakit-prop-input"
                                            defaultValue={teksNilaiParam(angkaTerpilih, instTerpilih.atribut[paramTerpilih.kunci], paramTerpilih.satuan)}
                                            onBlur={(e) => { const n = parseFloat(String(e.target.value).replace(',', '.')); if (!Number.isNaN(n)) ubahNilaiParamTerpilih(n); }}
                                            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                                        />
                                    </div>
                                </div>
                            ) : null}
                            {Object.entries(instTerpilih.atribut)
                                .filter(([nama]) => nama !== paramTerpilih?.kunci && nama !== 'waveform' && !(instTerpilih.typeId === 'busbar' && nama === 'color') && !(ATRIBUT_LAMPU_MANUAL[instTerpilih.typeId] || []).includes(nama) && !(instTerpilih.typeId === 'motor' && nama === 'connection'))
                                .map(([nama, nilai]) => (
                                    <div key={nama} className="rakit-prop-row">
                                        <span className="rakit-prop-nama">{nama}</span>
                                        {typeof nilai === 'boolean' ? (
                                            <input type="checkbox" checked={nilai} onChange={(e) => ubahAtribut(instTerpilih.uid, nama, e.target.checked)} />
                                        ) : (
                                            <input
                                                type="text"
                                                className="rakit-prop-input-plain"
                                                value={String(nilai)}
                                                onChange={(e) => ubahAtribut(instTerpilih.uid, nama, e.target.value)}
                                            />
                                        )}
                                    </div>
                                ))}
                            <div className="rakit-prop-row">
                                <span className="rakit-prop-nama">Terminal</span>
                                <span className="rakit-prop-ringkas">
                                    {katalogById[instTerpilih.typeId].terminal.map((terminal) => (
                                        <span key={terminal} className={terminalTerpakai.has(kunciTitik(instTerpilih.uid, terminal)) ? 'terpakai' : ''}>{terminal}</span>
                                    ))}
                                </span>
                            </div>
                        </div>
                    </aside>
                ) : kabelTerpilih ? (
                    <div className="rakit-prop-bawah">
                        <div className="rakit-prop-head tetap">
                            <span>Kabel</span>
                        </div>
                        <div className="rakit-prop-body">
                            <div className="rakit-prop-row">
                                <span className="rakit-prop-nama">Ujung</span>
                                <span className="rakit-prop-ringkas">{namaSambungan(kabelTerpilih.from)} → {namaSambungan(kabelTerpilih.to)}</span>
                            </div>
                            <div className="rakit-prop-row">
                                <span className="rakit-prop-nama">Label kabel</span>
                                <input
                                    type="text"
                                    className="rakit-prop-input-plain"
                                    value={kabelTerpilih.label || 'MULTI KABEL'}
                                    onChange={(e) => ubahKabelTerpilih({ label: e.target.value })}
                                />
                            </div>
                            <div className="rakit-prop-row">
                                <span className="rakit-prop-nama">Ukuran kabel</span>
                                <span className="rakit-kabel-ukuran">
                                    {KAPASITAS_KABEL.map((k) => (
                                        <button
                                            key={k.mm}
                                            type="button"
                                            className={`rakit-kabel-ukuran-btn${Math.abs((kabelTerpilih.ukuran || 1.5) - k.mm) < 1e-9 ? ' aktif' : ''}`}
                                            title={`${k.mm} mm² — kapasitas ${k.kha} A`}
                                            aria-label={`Ukuran kabel ${k.mm} mm persegi, kapasitas ${k.kha} ampere`}
                                            onClick={() => ubahKabelTerpilih({ ukuran: k.mm })}
                                        >{k.mm}</button>
                                    ))}
                                </span>
                            </div>
                            <div className="rakit-prop-row">
                                <span className="rakit-prop-nama">Kapasitas &amp; arus</span>
                                <span className={`rakit-prop-ringkas${infoKabel[kabelTerpilih.id]?.panas ? ' panas' : ''}`}>
                                    {(() => {
                                        const ik = infoKabel[kabelTerpilih.id];
                                        if (ik) return `${ik.arus.toFixed(1)} A / maks ${ik.kapasitas} A · ${ik.panjangM.toFixed(2)} m · ${ik.tahanan.toFixed(3)} Ω${ik.panas ? ' — PANAS!' : ''}`;
                                        const kha = KAPASITAS_KABEL.find((k) => Math.abs(k.mm - (kabelTerpilih.ukuran || 1.5)) < 1e-9)?.kha ?? 16;
                                        return `maks ${kha} A — jalankan Simulation untuk arus nyata`;
                                    })()}
                                </span>
                            </div>
                            <div className="rakit-prop-row">
                                <span className="rakit-prop-nama">Warna kabel</span>
                                <span className="rakit-kabel-warna">
                                    {WARNA_KABEL.map((warna) => (
                                        <button
                                            key={warna.id}
                                            type="button"
                                            className={`rakit-kabel-warna-btn${(kabelTerpilih.color || 'black') === warna.id ? ' aktif' : ''}`}
                                            title={warna.nama}
                                            aria-label={`Warna ${warna.nama}`}
                                            style={{ background: warna.swatch }}
                                            onClick={() => ubahKabelTerpilih({ color: warna.id })}
                                        />
                                    ))}
                                </span>
                            </div>
                        </div>
                    </div>
                ) : null}

                {skunDialAktif || (instTerpilih && paramTerpilih) ? (
                    <div className="rakit-dial-baru"
                        aria-label={skunDialAktif ? "Pengaturan arah skun" : "Penyesuaian nilai komponen"}
                        ref={dialBaruRef}>
                        <RotaryValueDial
                            mode={skunDialAktif ? "direction" : "value"}
                            value={skunDialAktif
                                ? String((((skunTerpilih.rotasi || 0) % 360) + 360) % 360)
                                : String(Math.max(0, angkaTerpilih || 0))}
                            unit={skunDialAktif ? "°" : (paramTerpilih?.satuan || '')}
                            size="180px"
                        />
                    </div>
                ) : null}
            </main>

            <footer className="rakit-bar-bawah">
                <div className="rakit-bar-kiri">
                    {instTerpilih ? (
                        <div className="rakit-bar-aksi">
                            <button type="button" className={`rakit-bar-btn${instTerpilih.redup ? ' aktif' : ''}`} title="Sembunyikan / Redupkan Komponen" onClick={() => redupKomponen(instTerpilih.uid)}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                    <circle cx="12" cy="12" r="3" />
                                </svg>
                            </button>
                            <button type="button" className="rakit-bar-btn" title="Putar Komponen (90°)" onClick={() => putarKomponen(instTerpilih.uid)}>
                                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0-4.42-3.58-8 8 8v3l4-4-4-4v3z" transform="scale(0.85) translate(2 2)" />
                                </svg>
                            </button>
                            <button type="button" className="rakit-bar-btn" title="Balik Arah Komponen (Flip)" onClick={() => balikKomponen(instTerpilih.uid)}>
                                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <path d="M9 3L5 6.99h3V14h2V6.99h3L9 3zm7 14.01V10h-2v7.01h-3L15 21l4-3.99h-3z" />
                                </svg>
                            </button>
                            <button type="button" className="rakit-bar-btn btn-hapus" title="Hapus Komponen (Del)" onClick={() => hapusKomponen(instTerpilih.uid)}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                    <line x1="10" y1="11" x2="10" y2="17" />
                                    <line x1="14" y1="11" x2="14" y2="17" />
                                </svg>
                            </button>
                        </div>
                    ) : kabelTerpilih ? (
                        <div className="rakit-bar-aksi">
                            <button type="button" className="rakit-bar-btn btn-hapus" title="Hapus Kabel" onClick={() => hapusKabel(kabelTerpilih.id)}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                    <line x1="10" y1="11" x2="10" y2="17" />
                                    <line x1="14" y1="11" x2="14" y2="17" />
                                </svg>
                            </button>
                        </div>
                    ) : null}
                    <button
                        type="button"
                        className={`rakit-btn-sim${jalan ? ' jalan' : ''}`}
                        title="Jalankan / Hentikan Simulasi"
                        onClick={() => {
                            const berikutnya = !jalan;
                            setJalan(berikutnya);
                            if (!berikutnya) {
                                matikanOutputSim();
                                setKabelBermasalah(new Set());
                                setInfoKabel({});
                                setKabelPanas(new Set());
                            }
                            setPesanSim(berikutnya ? 'Simulasi AKTIF — rangkaian dihitung dari kabel Anda' : 'Simulasi BERHENTI');
                        }}
                    >
                        <span>Simulation</span>
                        <svg className="rakit-sim-icon" viewBox="0 0 20 20" aria-hidden="true">
                            <polygon className="play-segitiga" points="2,1.5 18.5,10 2,18.5" fill="#9ca3af" />
                            <text x="7.3" y="13.2" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="9.5" fontWeight="900" fill="#262b31">T</text>
                        </svg>
                    </button>
                </div>
                <div className="rakit-bar-tengah">{teksBar}</div>
                <div className="rakit-bar-kanan">
                    <button type="button" className="rakit-bar-tool" title="Ambil Gambar Rangkaian" onClick={ambilGambar}>
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M9 3L7.17 5H4C2.9 5 2 5.9 2 7V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V7C22 5.9 21.1 5 20 5H16.83L15 3H9ZM12 18C9.24 18 7 15.76 7 13C7 10.24 9.24 8 12 8C14.76 8 17 10.24 17 13C17 15.76 14.76 18 12 18ZM12 10C10.34 10 9 11.34 9 13C9 14.66 10.34 16 12 16C13.66 16 15 14.66 15 13C15 11.34 13.66 10 12 10Z" />
                        </svg>
                    </button>
                    <button type="button" className="rakit-bar-tool" title="Undo (Ctrl+Z)" disabled>
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M12.5 8C9.85 8 7.45 8.99 5.6 10.6L2 7V16H11L7.38 12.38C8.77 11.22 10.54 10.5 12.5 10.5C16.04 10.5 19.05 12.81 20.1 16L22.47 15.22C21.08 11.03 17.15 8 12.5 8Z" />
                        </svg>
                    </button>
                    <button type="button" className="rakit-bar-tool" title="Redo (Ctrl+Y)" disabled>
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M18.4 10.6C16.55 8.99 14.15 8 11.5 8C6.85 8 2.92 11.03 1.54 15.22L3.9 16C4.95 12.81 7.95 10.5 11.5 10.5C13.45 10.5 15.23 11.22 16.62 12.38L13 16H22V7L18.4 10.6Z" />
                        </svg>
                    </button>
                </div>
            </footer>

            {/* Drag dari palet: komponen asli terpusat mengikuti kursor */}
            {seretPalet ? (() => {
                const kat = katalogById[seretPalet.typeId];
                if (!kat) return null;
                const Tag = kat.komponen;
                return (
                    <div
                        ref={paletGhostRef}
                        className="rakit-pal-ghost"
                        aria-hidden="true"
                        style={{ left: seretPalet.x, top: seretPalet.y, transform: `translate(-50%, -50%) scale(${seretPalet.skala || 1})` }}
                    >
                        <Tag {...kat.atribut} width={`${kat.lebar}px`} />
                    </div>
                );
            })() : null}
        </div>
    );
}
