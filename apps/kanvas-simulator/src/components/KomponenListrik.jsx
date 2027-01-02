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
 */
import { createElement } from 'react';

function buatElemen(tag) {
    return function KomponenListrik(props) {
        const ref = (el) => {
            if (!el) return;
            Object.entries(props).forEach(([nama, nilai]) => {
                if (nilai !== undefined && nilai !== null) {
                    el.setAttribute(nama, String(nilai));
                }
            });
        };
        return createElement(tag, { ref });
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
export const ELCB = buatElemen('elcb-rcb');
export const EmergencyStop = buatElemen('emergency-stop');
export const ControlPSU = buatElemen('control-psu');
export const ForkSkunLug = buatElemen('fork-skun-lug');
export const ThreePhaseTransformer = buatElemen('three-phase-transformer');
