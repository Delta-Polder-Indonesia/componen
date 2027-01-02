/**
 * KomponenListrik.jsx — wrapper JSX untuk material simulasi.
 *
 * Material listriknya tetap Web Components lama di `packages/komponen-listrik/`
 * (kontrak terminal/event/solver tidak berubah), sedangkan pemakaiannya
 * di halaman sekarang ditulis sebagai komponen JSX/React.
 *
 * Penting: props diteruskan sebagai ATTRIBUTE HTML lewat ref, bukan
 * sebagai property JS. React 19 akan mencoba meng-assign property bila
 * namanya ada di elemen; beberapa material hanya punya getter untuk
 * atribut tertentu (mis. `label`), dan assignment itu melempar TypeError
 * sehingga seluruh render berhenti (halaman blank).
 *
 * Diffing atribut: ref hanya memasang atribut yang berubah dibanding
 * render sebelumnya. Keadaan internal komponen (klik saklar/MCB, hasil
 * solver Simulation) yang ditulis komponen itu sendiri ke atribut DOM
 * TIDAK boleh ditimpa render React berikutnya — tanpa diffing, setiap
 * render (mis. mousemove kanvas) akan mengembalikan semua atribut ke
 * nilai props terakhir dan komponen "lupa" bahwa ia sudah diklik.
 */
import { createElement, useCallback, useRef } from 'react';

function buatElemen(tag) {
    return function KomponenListrik(props) {
        const { children, ...atribut } = props;
        const sebelumnyaRef = useRef({});
        const elemenRef = useRef(null);
        const kunciRef = useRef('');

        // Kunci stabil selama nilai atribut tidak berubah, agar React
        // tidak memanggil ulang ref pada render yang tidak relevan.
        const kunci = JSON.stringify(atribut);
        if (kunci !== kunciRef.current) kunciRef.current = kunci;

        const ref = useCallback((el) => {
            if (!el) return;
            if (elemenRef.current !== el) {
                elemenRef.current = el;
                sebelumnyaRef.current = {};
            }
            const sebelumnya = sebelumnyaRef.current;
            Object.entries(atribut).forEach(([nama, nilai]) => {
                if (nilai === undefined || nilai === null) return;
                const teks = String(nilai);
                if (sebelumnya[nama] !== teks) {
                    el.setAttribute(nama, teks);
                    sebelumnya[nama] = teks;
                }
            });
            Object.keys(sebelumnya).forEach((nama) => {
                if (!(nama in atribut) || atribut[nama] === undefined || atribut[nama] === null) {
                    el.removeAttribute(nama);
                    delete sebelumnya[nama];
                }
            });
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [kunciRef.current]);

        return createElement(tag, { ref }, children);
    };
}

export const PlnMeter = buatElemen('pln-kwh-meter');
export const MCB1Phase = buatElemen('abb-mcb');
export const MCB2Phase = buatElemen('abb-mcb-2p');
export const MCCB = buatElemen('mitsubishi-mccb');
export const MCB3Phase = buatElemen('abb-mcb-3p');
export const Contactor = buatElemen('schneider-contactor');
export const TOR = buatElemen('schneider-tor');
export const Motor3Phase = buatElemen('three-phase-motor');
export const PushButton = buatElemen('industrial-push-button');
export const PilotLamp = buatElemen('industrial-pilot-lamp');
export const TimerH3Y2 = buatElemen('omron-timer-h3y2');
export const WallToggleSwitch = buatElemen('wall-toggle-switch');
export const LedBulbFitting = buatElemen('led-bulb-fitting');
export const WallSocket = buatElemen('wall-socket');
export const ELCB1P = buatElemen('elcb-1p');
export const ELCB2P = buatElemen('elcb-2p');
export const ELCB3P = buatElemen('elcb-3p');
export const ELCB4P = buatElemen('elcb-4p');
export const RCBO = buatElemen('huyu-rcbo');
export const BusbarTerminal = buatElemen('busbar-terminal');
export const EmergencyStop = buatElemen('emergency-stop');
export const ControlPSU = buatElemen('control-psu');
export const ForkSkunLug = buatElemen('fork-skun-lug');
export const ThreePhaseTransformer = buatElemen('three-phase-transformer');
export const RotaryValueDial = buatElemen('rotary-value-dial');
export const MultiKabelWire = buatElemen('multi-kabel-wire');
