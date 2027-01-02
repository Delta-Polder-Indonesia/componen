// <elcb-4p> — ELCB/RCD 4 kutub (adaptasi demo HTML pengguna; 1P/3P/4P
// adalah file saudara dengan konstruksi sama, beda jumlah kutub).
//
// Terminal daya: atas ['in-R', 'in-S', 'in-T', 'in-N'] (masuk), bawah ['out-R', 'out-S', 'out-T', 'out-N'] (keluar).
// Semua kutub menghantar hanya saat state 'on' (isConducting).
// State: 'on' | 'off' | 'trip' (setter menerima ketiganya; nilai lain
// jatuh ke 'off', sama seperti versi lama <elcb-rcb>).
//
// Perilaku (dari demo pengguna):
// - Klik tuas kanan bawah: ON (naik) <-> OFF (turun)
// - Klik tombol Test abu-abu kiri atas saat ON: trip (tuas turun +
//   animasi guncang singkat); saat OFF tidak terjadi apa-apa
// - reset() (atau klik tuas) dari trip kembali menghantar
//
// Trip otomatis arus bocor TIDAK dimodelkan solver (tidak ada jalur
// gangguan ke tanah/PE) — tombol Test adalah jalan trip manualnya.
//
// Event 'elcb-change' (bubbles+composed) setiap state berubah:
// detail = { id, type:'ELCB', state, isConducting, isTripped,
//            sensitivityMA, poles }
//
// Atribut: state (on|off|trip), sensitivity-ma (mA, bawaan 30 —
// hanya data, tidak digambar), width (px, tinggi menyusul rasio 260:290)
const ELCB_STAGE_W = 260;
const ELCB_STAGE_H = 290;
const ELCB_POLES = 4;
const ELCB_TERMINAL_ATAS = ['in-R', 'in-S', 'in-T', 'in-N'];
const ELCB_TERMINAL_BAWAH = ['out-R', 'out-S', 'out-T', 'out-N'];

class Elcb4P extends HTMLElement {
    static get observedAttributes() { return ['state', 'sensitivity-ma', 'width']; }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        const s = this.getAttribute('state');
        this._state = ['on', 'off', 'trip'].includes(s) ? s : 'on';
        this._lastState = this._state;
        this._sensMA = Math.max(1, parseFloat(this.getAttribute('sensitivity-ma')) || 30);
        this._width = this.getAttribute('width') || (ELCB_STAGE_W + 'px');
        this._audioCtx = null;
        this._shakeTimer = null;
    }

    connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

    disconnectedCallback() {
        if (this._shakeTimer) { clearTimeout(this._shakeTimer); this._shakeTimer = null; }
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'state') {
            this._state = ['on', 'off', 'trip'].includes(newValue) ? newValue : 'off';
            this.updateUI();
        } else if (name === 'sensitivity-ma') {
            this._sensMA = Math.max(1, parseFloat(newValue) || 30);
        } else if (name === 'width') {
            this._width = newValue || (ELCB_STAGE_W + 'px');
            if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width;
            this._applyScale();
        }
    }

    get state() { return this._state; }
    set state(val) {
        const next = ['on', 'off', 'trip'].includes(val) ? val : 'off';
        if (this._state === next) return;
        this._state = next;
        this.setAttribute('state', next);
        this.updateUI();
        this.playClick();
        this.emitChange();
    }
    get isConducting() { return this._state === 'on'; }
    get isTripped() { return this._state === 'trip'; }
    get sensitivityMA() { return this._sensMA; }
    get poles() { return ELCB_POLES; }

    // Tuas: ON<->OFF; dari trip klik tuas meng-ON-kan lagi (reset).
    toggle() { this.state = this._state === 'on' ? 'off' : 'on'; }
    trip() { if (this._state !== 'trip') this.state = 'trip'; }
    reset() { if (this._state !== 'on') this.state = 'on'; }

    emitChange() {
        this.dispatchEvent(new CustomEvent('elcb-change', {
            bubbles: true, composed: true,
            detail: {
                id: this.id || null, type: 'ELCB', state: this._state,
                isConducting: this.isConducting, isTripped: this.isTripped,
                sensitivityMA: this._sensMA, poles: ELCB_POLES,
            }
        }));
    }

    playClick() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this._audioCtx) this._audioCtx = new AudioCtx();
            const ctx = this._audioCtx;
            if (ctx.state === 'suspended') ctx.resume();
            const osc = ctx.createOscillator(); const gain = ctx.createGain();
            osc.type = 'square'; osc.frequency.value = 1400;
            gain.gain.setValueAtTime(0.06, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(); osc.stop(ctx.currentTime + 0.07);
        } catch (e) { /* audio tidak tersedia */ }
    }

    updateUI() {
        const body = this.shadowRoot?.getElementById('elcbBody');
        if (!body) return;
        body.classList.toggle('is-on', this._state === 'on');
        body.classList.toggle('is-trip', this._state === 'trip');
        // Guncangan singkat saat baru saja trip dari posisi ON (efek demo).
        if (this._state === 'trip' && this._lastState === 'on') {
            body.classList.remove('just-tripped');
            void body.offsetWidth; // reset animasi
            body.classList.add('just-tripped');
            if (this._shakeTimer) clearTimeout(this._shakeTimer);
            this._shakeTimer = setTimeout(() => body.classList.remove('just-tripped'), 220);
        }
        this._lastState = this._state;
    }

    // Panggung digambar pada ukuran asli demo lalu diskalakan ke lebar
    // atribut, supaya tata letak pikselnya utuh di lebar berapa pun.
    _applyScale() {
        const w = parseFloat(this._width) || ELCB_STAGE_W;
        const scale = w / ELCB_STAGE_W;
        const stage = this.shadowRoot?.querySelector('.elcb-stage');
        if (stage) stage.style.transform = `scale(${scale})`;
        const host = this.shadowRoot?.host;
        if (host) host.style.height = `${ELCB_STAGE_H * scale}px`;
    }

    setupEvents() {
        const lever = this.shadowRoot.querySelector('.lever-area');
        if (lever) lever.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
        const testBtn = this.shadowRoot.querySelector('.test-btn');
        if (testBtn) testBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this._state === 'on') this.trip();
        });
    }

    render() {
        const labelT = (t) => {
            const f = t.split('-')[1];
            if (f === 'N') return 'N';
            if (f === 'L') return 'L1';
            return 'L' + ({ R: '1', S: '2', T: '3' }[f] || '');
        };
        const slot = (t, keterangan) =>
            `<div class="pole-slot-term"><span class="term-print">${labelT(t)}</span><div class="screw-hole" data-terminal="${t}" title="Terminal ${t} ${keterangan}"><div class="screw-head"></div></div></div>`;
        const barisAtas = ELCB_TERMINAL_ATAS.map((t) => slot(t, '(masuk)')).join('');
        const barisBawah = ELCB_TERMINAL_BAWAH.map((t) => slot(t, '(keluar)')).join('');
        const garisModul = '<span></span>'.repeat(ELCB_POLES);
        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: block;
                position: relative;
                width: ${this._width};
                user-select: none;
                -webkit-user-select: none;
                -webkit-tap-highlight-color: transparent;
                font-family: Arial, Helvetica, sans-serif;
            }
            .elcb-stage {
                position: absolute;
                left: 0;
                top: 0;
                width: ${ELCB_STAGE_W}px;
                height: ${ELCB_STAGE_H}px;
                transform-origin: 0 0;
            }

            /* Badan Utama Unit ELCB */
            .elcb-body {
                position: relative;
                height: 290px;
                background: linear-gradient(180deg, #eceeed 0%, #e2e4e3 100%);
                border-radius: 5px;
                border: 1px solid #c5c8c6;
                box-shadow:
                    6px 10px 18px rgba(0, 0, 0, 0.16),
                    inset 0 1px 0 rgba(255, 255, 255, 0.9),
                    -2px 0 0 #d4d6d5;
                display: flex;
                flex-direction: column;
                overflow: hidden;
            }

            /* Baris Terminal Atas & Bawah */
            .terminal-row {
                height: 68px;
                display: flex;
                background: linear-gradient(180deg, #e5e7e6 0%, #dcdfde 100%);
                position: relative;
            }

            .terminal-row.top {
                border-bottom: 1px solid #bfc2c0;
            }

            .terminal-row.bottom {
                border-top: 1px solid #bfc2c0;
            }

            .pole-slot-term {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: center;
                position: relative;
            }

            /* Tanda terminal tercetak di bodi (di atas sekrup atas, di bawah sekrup bawah) */
            .term-print {
                position: absolute;
                left: 50%;
                transform: translateX(-50%);
                font-size: 10px;
                font-weight: 800;
                line-height: 1;
                letter-spacing: 0.06em;
                color: #666b68;
                pointer-events: none;
            }

            .terminal-row.top .term-print { top: 5px; }
            .terminal-row.bottom .term-print { bottom: 5px; }

            .pole-slot-term:not(:last-child) {
                border-right: 1px solid #cfd2d0;
            }

            /* Lubang Sekrup Terminal */
            .screw-hole {
                width: 30px;
                height: 30px;
                border-radius: 50%;
                background: radial-gradient(circle at 40% 40%, #8f9290, #595c5a);
                box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.6), 0 1px 0 rgba(255, 255, 255, 0.8);
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .screw-head {
                width: 24px;
                height: 24px;
                border-radius: 50%;
                background: radial-gradient(circle at 35% 30%, #f2f3f2 0%, #b5b8b6 65%, #828583 100%);
                border: 1px solid #6b6e6c;
                position: relative;
                box-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
            }

            /* Alur Plus/Pozidriv Sekrup */
            .screw-head::before,
            .screw-head::after {
                content: "";
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background-color: #464847;
                border-radius: 1px;
            }

            .screw-head::before {
                width: 15px;
                height: 3.5px;
            }

            .screw-head::after {
                width: 3.5px;
                height: 15px;
            }

            /* Wajah Depan Menonjol (Front Face) */
            .front-face {
                flex: 1;
                position: relative;
                background: linear-gradient(180deg, #f3f4f3 0%, #e7e9e8 55%, #dfe1e0 100%);
                box-shadow:
                    0 4px 8px rgba(0, 0, 0, 0.12),
                    inset 0 2px 1px rgba(255, 255, 255, 0.95),
                    inset 0 -2px 3px rgba(0, 0, 0, 0.08);
                z-index: 2;
            }

            /* Garis pembatas antar modul tipis */
            .module-lines {
                position: absolute;
                inset: 0;
                display: flex;
                pointer-events: none;
            }

            .module-lines span {
                flex: 1;
            }

            .module-lines span:not(:last-child) {
                border-right: 1px solid rgba(0, 0, 0, 0.06);
            }

            /* Tombol Test Abu-abu Persegi di Kiri Atas */
            .test-btn {
                position: absolute;
                top: 16px;
                left: 14px;
                width: 38px;
                height: 22px;
                background: linear-gradient(180deg, #888a89 0%, #6d6f6e 100%);
                border: 1px solid #525453;
                border-radius: 3px;
                box-shadow:
                    0 3px 4px rgba(0, 0, 0, 0.32),
                    inset 0 1px 1px rgba(255, 255, 255, 0.35);
                cursor: pointer;
                z-index: 5;
                transition: transform 0.1s ease, box-shadow 0.1s ease, filter 0.1s ease;
            }

            .test-btn:hover {
                filter: brightness(1.06);
            }

            .test-btn:active {
                transform: translateY(2px);
                box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
            }

            /* Area Tuas Sakelar di Kanan Bawah Wajah Depan */
            .lever-area {
                position: absolute;
                right: 16px; width: 92px;
                bottom: 14px;
                height: 66px;
                display: flex;
                align-items: center;
                cursor: pointer;
                z-index: 5;
            }

            /* Jendela indikator status seperti MCB: hijau O = OFF, merah I = ON, merah T = TRIP */
            .status-window {
                position: absolute;
                right: 16px;
                bottom: 88px;
                width: 92px;
                height: 15px;
                border: 1px solid #6b6b65;
                border-radius: 1.5px;
                box-shadow: inset 0 1.5px 3px rgba(0,0,0,0.75);
                overflow: hidden;
                z-index: 5;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 9px;
                font-weight: 800;
                color: rgba(255,255,255,0.85);
                background: linear-gradient(180deg, #168542 0%, #0e592c 100%); /* OFF: hijau */
                transition: background 0.18s ease;
            }

            .status-window::after { content: 'O'; }

            .elcb-body.is-on .status-window {
                background: linear-gradient(180deg, #b81822 0%, #870e15 100%); /* ON: merah */
            }

            .elcb-body.is-on .status-window::after { content: 'I'; }

            .elcb-body.is-trip .status-window {
                background: linear-gradient(180deg, #b81822 0%, #870e15 100%); /* TRIP: merah */
            }

            .elcb-body.is-trip .status-window::after { content: 'T'; }

            /* Celah Tuas Gelap */
            .lever-slot {
                width: 100%;
                height: 58px;
                background: linear-gradient(180deg, #2d2f2e 0%, #4b4d4c 50%, #3a3c3b 100%);
                border-radius: 3px;
                box-shadow: inset 0 3px 6px rgba(0, 0, 0, 0.75);
                position: relative;
                overflow: visible;
            }

            /* Silinder Tuas Melengkung */
            .lever-drum {
                position: absolute;
                left: 2px;
                right: 2px;
                top: 3px;
                bottom: 3px;
                border-radius: 3px;
                background: linear-gradient(
                    180deg,
                    #3a3c3b 0%,
                    #686a69 35%,
                    #525453 60%,
                    #7a7c7b 100%
                );
                transition: background 0.18s ease;
            }

            .elcb-body.is-on .lever-drum {
                background: linear-gradient(
                    180deg,
                    #7a7c7b 0%,
                    #525453 40%,
                    #686a69 65%,
                    #3a3c3b 100%
                );
            }

            /* Gagang Tuas Abu-abu yang Digerakkan (Default: BAWAH / OFF) */
            .lever-handle {
                position: absolute;
                left: -3px;
                right: -3px;
                height: 18px;
                bottom: -3px;
                background: linear-gradient(180deg, #7c7e7d 0%, #616362 60%, #4a4c4b 100%);
                border: 1px solid #424443;
                border-radius: 3px;
                box-shadow:
                    0 4px 6px rgba(0, 0, 0, 0.45),
                    inset 0 1px 1px rgba(255, 255, 255, 0.35);
                transition: transform 0.18s cubic-bezier(0.25, 0.8, 0.25, 1), box-shadow 0.18s ease;
            }

            /* Posisi Tuas Saat ON (Naik ke Atas) */
            .elcb-body.is-on .lever-handle {
                transform: translateY(-44px);
                background: linear-gradient(180deg, #878988 0%, #6a6c6b 60%, #525453 100%);
                box-shadow:
                    0 6px 8px rgba(0, 0, 0, 0.35),
                    inset 0 1px 1px rgba(255, 255, 255, 0.45);
            }

            /* Efek kedip lembut saat tombol Test memicu trip */
            @keyframes tripShake {
                0%, 100% { transform: translateX(0); }
                25% { transform: translateX(-2px); }
                75% { transform: translateX(2px); }
            }

            .elcb-body.just-tripped {
                animation: tripShake 0.18s ease;
            }
        </style>
        <div class="elcb-stage">
          <div class="elcb-body ${this._state === 'on' ? 'is-on' : ''}${this._state === 'trip' ? ' is-trip' : ''}" id="elcbBody">
            <div class="terminal-row top">${barisAtas}</div>
            <div class="front-face">
              <div class="module-lines">${garisModul}</div>
              <button type="button" class="test-btn" title="Tombol Test (Trip)"></button>
              <div class="status-window" title="Indikator status"></div>
              <div class="lever-area" title="Klik untuk ON / OFF">
                <div class="lever-slot">
                  <div class="lever-drum"></div>
                  <div class="lever-handle"></div>
                </div>
              </div>
            </div>
            <div class="terminal-row bottom">${barisBawah}</div>
          </div>
        </div>`;
        this._applyScale();
    }
}

customElements.define('elcb-4p', Elcb4P);
