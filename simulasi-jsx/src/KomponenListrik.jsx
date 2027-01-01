/**
 * KomponenListrik.jsx — wrapper JSX untuk material simulasi.
 *
 * Material listriknya tetap Web Components lama di folder `components/`
 * (kontrak terminal/event/solver tidak berubah), sedangkan pemakaiannya
 * di halaman sekarang ditulis sebagai komponen JSX/React.
 */

export function Unit({ label, className = '', children }) {
    return (
        <div className={`unit ${className}`.trim()}>
            {children}
            {label ? <span className="unit-name">{label}</span> : null}
        </div>
    );
}

export function Wire({ id, small = false, children }) {
    return (
        <div className={`wire${small ? ' small' : ''}`} id={id}>
            <span>{children}</span>
        </div>
    );
}

export function PlnMeter(props) {
    return <pln-kwh-meter {...props} />;
}

export function MCCB(props) {
    return <mitsubishi-mccb {...props} />;
}

export function MCB3Phase(props) {
    return <abb-mcb-3p {...props} />;
}

export function Contactor(props) {
    return <schneider-contactor {...props} />;
}

export function TOR(props) {
    return <schneider-tor {...props} />;
}

export function Motor3Phase(props) {
    return <three-phase-motor {...props} />;
}

export function PushButton(props) {
    return <industrial-push-button {...props} />;
}

export function PilotLamp(props) {
    return <industrial-pilot-lamp {...props} />;
}

export function TimerH3Y2(props) {
    return <omron-timer-h3y2 {...props} />;
}

export function WallToggleSwitch(props) {
    return <wall-toggle-switch {...props} />;
}

export function LoadLamp(props) {
    return <load-lamp {...props} />;
}

export function WallSocket(props) {
    return <wall-socket {...props} />;
}

export function ELCB(props) {
    return <elcb-rcb {...props} />;
}

export function EmergencyStop(props) {
    return <emergency-stop {...props} />;
}

export function ControlPSU(props) {
    return <control-psu {...props} />;
}
