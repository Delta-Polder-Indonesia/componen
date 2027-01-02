// <emergency-stop> — Tombol darurat jamur (mushroom) latching:
// kontak NC 11-12 (utama, tertutup saat tidak ditekan) + NO 13-14
// (bantu, tertutup saat ditekan). Tampilan kotak kuning dengan
// sekrup sudut, cincin teks melengkung EMERGENCY/STOP, dan kepala
// jamur merah berpana putar twist-release (persis demo "Emergency
// Stop Button"). Keempat sekrup sudut adalah terminal kanvas:
// 11·NC & 12·NC di atas, 13·NO & 14·NO di bawah — penanda NC/NO
// tercetak di bodi dekat bautnya masing-masing.
// Klik jamur: tekan & kunci; klik lagi: panah berputar +60 derajat
// dan kunci lepas. Event 'estop-change' (bubbles + composed).

class EmergencyStop extends HTMLElement {
    static get observedAttributes() { return ['label', 'pressed', 'width']; }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this._label = this.getAttribute('label') || 'E-STOP';
        this._pressed = this.getAttribute('pressed') === 'true';
        this._width = this.getAttribute('width') || '150px';
        this._rotDeg = 0;
        this._audioCtx = null;
    }

    connectedCallback() { this.render(); this.setupEvents(); this.updateUI(); }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'label') { this._label = newValue || ''; this.updateUI(); }
        else if (name === 'pressed') { this._pressed = newValue === 'true'; this.updateUI(); }
        else if (name === 'width') { this._width = newValue || '150px'; this._applyScale(); }
    }

    get pressed() { return this._pressed; }
    set pressed(val) {
        const next = Boolean(val);
        if (this._pressed === next) return;
        if (this._pressed && !next) this._rotDeg += 60; // twist-release berputar
        this._pressed = next;
        this.setAttribute('pressed', next ? 'true' : 'false');
        this.updateUI();
        this.playClick();
        this.emitChange();
    }
    get isPressed() { return this._pressed; }
    get isNcClosed() { return !this._pressed; }  // NC 11-12 tertutup saat tidak ditekan
    get isNoClosed() { return this._pressed; }   // NO 13-14 tertutup saat ditekan
    get label() { return this._label; }

    toggle() { this.pressed = !this._pressed; }

    emitChange() {
        this.dispatchEvent(new CustomEvent('estop-change', {
            bubbles: true, composed: true,
            detail: { id: this.id || null, type: 'E-STOP', label: this._label, isPressed: this._pressed, ncClosed: this.isNcClosed, noClosed: this.isNoClosed }
        }));
    }

    playClick() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this._audioCtx) this._audioCtx = new AudioCtx();
            const ctx = this._audioCtx;
            const osc = ctx.createOscillator(); const gain = ctx.createGain();
            osc.type = 'square'; osc.frequency.value = this._pressed ? 900 : 1500;
            gain.gain.setValueAtTime(0.06, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(); osc.stop(ctx.currentTime + 0.08);
        } catch (e) { /* audio tidak tersedia */ }
    }

    _applyScale() {
        const w = parseFloat(this._width) || 290;
        const s = w / 290;
        const stage = this.shadowRoot && this.shadowRoot.querySelector('.estop-stage');
        if (stage) stage.style.transform = `scale(${s})`;
        this.style.height = `${Math.round(290 * s * 100) / 100}px`;
    }

    updateUI() {
        if (!this.shadowRoot) return;
        const mush = this.shadowRoot.querySelector('.mushroom');
        if (mush) {
            mush.classList.toggle('pressed', this._pressed);
            mush.setAttribute('aria-pressed', this._pressed ? 'true' : 'false');
        }
        const arrows = this.shadowRoot.querySelector('.arrows-svg');
        if (arrows) arrows.style.transform = `rotate(${this._rotDeg || 0}deg)`;
        const lab = this.shadowRoot.querySelector('.estop-label');
        if (lab) lab.textContent = this._label;
        const atas = this._label && this._label.toUpperCase() !== 'E-STOP' ? this._label.toUpperCase() : 'EMERGENCY';
        const top = this.shadowRoot.querySelector('.label-top-text');
        const bot = this.shadowRoot.querySelector('.label-bot-text');
        if (top) top.textContent = atas;
        if (bot) bot.textContent = 'STOP';
    }

    setupEvents() {
        const mush = this.shadowRoot.querySelector('.mushroom');
        if (!mush) return;
        mush.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
        mush.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.toggle(); }
        });
    }

    render() {
        const uid = Math.random().toString(36).substring(2, 8);
        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: inline-block;
                width: ${this._width};
                user-select: none;
                -webkit-user-select: none;
                font-family: "Arial", "Helvetica Neue", Helvetica, sans-serif;
            }

            .estop-stage {
                position: relative;
                width: 290px;
                height: 290px;
                transform-origin: top left;
            }

            /* Label atribut dipertahankan di DOM (kontrak lama) tanpa tampil:
               legenda fisiknya adalah teks melengkung EMERGENCY/STOP. */
            .estop-label {
                position: absolute; width: 1px; height: 1px; overflow: hidden;
                opacity: 0; pointer-events: none;
            }

            /* Kotak Dasar Kuning (Yellow Housing) */
            .estop-box {
                position: absolute; inset: 0;
                background: radial-gradient(circle at 45% 40%, #c9a100 0%, #b58d00 72%, #9a7600 100%);
                border-radius: 30px;
                box-shadow:
                    0 10px 22px rgba(0, 0, 0, 0.35),
                    inset 0 2px 3px rgba(255, 235, 110, 0.45),
                    inset 0 -4px 8px rgba(70, 50, 0, 0.55);
                display: flex;
                align-items: center;
                justify-content: center;
            }

            /* 4 Sekrup Sudut — sekaligus terminal 11/12 (NC) dan 13/14 (NO) */
            .corner-screw {
                position: absolute;
                width: 24px;
                height: 24px;
                border-radius: 50%;
                background: radial-gradient(circle at 35% 30%, #6d7075 0%, #3a3c40 65%, #1c1d20 100%);
                border: 1.5px solid #18191b;
                box-shadow:
                    0 2px 3px rgba(0, 0, 0, 0.55),
                    inset 0 1px 1px rgba(255, 255, 255, 0.35);
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .corner-screw::before,
            .corner-screw::after {
                content: "";
                position: absolute;
                background-color: #111214;
                border-radius: 1px;
            }

            .corner-screw::before { width: 13px; height: 3.2px; }
            .corner-screw::after { width: 3.2px; height: 13px; }

            .screw-tl { top: 20px; left: 20px; }
            .screw-tr { top: 20px; right: 20px; }
            .screw-bl { bottom: 20px; left: 20px; }
            .screw-br { bottom: 20px; right: 20px; }

            /* Penanda cetak terminal di bodi, tepat di sisi dalam tiap baut */
            .term-print {
                position: absolute;
                z-index: 3;
                font-size: 14px;
                font-weight: 800;
                letter-spacing: 0.08em;
                color: #241a02;
                pointer-events: none;
            }
            .tp-tl { top: 25px; left: 52px; }
            .tp-tr { top: 25px; right: 52px; text-align: right; }
            .tp-bl { bottom: 25px; left: 52px; }
            .tp-br { bottom: 25px; right: 52px; text-align: right; }

            /* Cincin Kerah Melingkar Tempat Tulisan EMERGENCY STOP */
            .bezel-ring {
                position: relative;
                width: 244px;
                height: 244px;
                border-radius: 50%;
                background: radial-gradient(circle at 50% 50%, #997600 54%, #ba9200 62%, #b89000 94%, #8f6d00 100%);
                box-shadow:
                    0 1px 3px rgba(0, 0, 0, 0.3),
                    inset 0 1px 2px rgba(255, 230, 100, 0.35);
                display: flex;
                align-items: center;
                justify-content: center;
            }

            .label-svg {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                pointer-events: none;
            }

            .label-text {
                font-family: "Arial", "Helvetica Neue", sans-serif;
                font-weight: 800;
                font-size: 27px;
                fill: #080808;
                letter-spacing: 1.5px;
            }

            /* Cekungan Dudukan Tombol Jamur Merah */
            .button-well {
                position: relative;
                width: 166px;
                height: 166px;
                border-radius: 50%;
                background: #420707;
                box-shadow:
                    0 4px 10px rgba(0, 0, 0, 0.65),
                    inset 0 4px 8px rgba(0, 0, 0, 0.85);
                display: flex;
                align-items: center;
                justify-content: center;
            }

            /* Kepala Jamur Merah (Interactive Mushroom Head) */
            .red-mushroom {
                position: relative;
                width: 160px;
                height: 160px;
                border-radius: 50%;
                background: radial-gradient(circle at 50% 45%, #b81919 0%, #a31212 65%, #730909 94%, #520505 100%);
                box-shadow:
                    0 7px 12px rgba(0, 0, 0, 0.65),
                    inset 0 3px 5px rgba(255, 130, 130, 0.45),
                    inset 0 -6px 10px rgba(55, 0, 0, 0.75);
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: transform 0.22s cubic-bezier(0.25, 1, 0.5, 1), box-shadow 0.22s ease, filter 0.22s ease;
            }

            .red-mushroom::before {
                content: "";
                position: absolute;
                top: 6px;
                left: 16px;
                right: 16px;
                height: 58px;
                border-radius: 50%;
                background: linear-gradient(
                    180deg,
                    rgba(255, 255, 255, 0.34) 0%,
                    rgba(255, 255, 255, 0.08) 55%,
                    rgba(255, 255, 255, 0) 100%
                );
                pointer-events: none;
            }

            .red-mushroom::after {
                content: "";
                position: absolute;
                inset: 14px;
                border-radius: 50%;
                border: 1.5px solid rgba(75, 4, 4, 0.35);
                box-shadow: inset 0 1px 2px rgba(255, 110, 110, 0.15);
                pointer-events: none;
            }

            /* Status Tertekan / Terkunci (Pressed / Latched State) */
            .red-mushroom.pressed {
                transform: scale(0.925);
                filter: brightness(0.88);
                box-shadow:
                    0 2px 4px rgba(0, 0, 0, 0.85),
                    inset 0 5px 12px rgba(20, 0, 0, 0.85),
                    inset 0 -2px 4px rgba(255, 90, 90, 0.2);
            }

            /* SVG 3 Anak Panah Putar Putih (twist-release) */
            .arrows-svg {
                width: 132px;
                height: 132px;
                pointer-events: none;
                transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
            }
        </style>
        <div class="estop-stage">
            <div class="estop-box">
                <div class="corner-screw screw-tl" data-terminal="11" title="Terminal 11 — NC masuk"></div>
                <div class="corner-screw screw-tr" data-terminal="12" title="Terminal 12 — NC keluar"></div>
                <div class="corner-screw screw-bl" data-terminal="13" title="Terminal 13 — NO masuk"></div>
                <div class="corner-screw screw-br" data-terminal="14" title="Terminal 14 — NO keluar"></div>
                <div class="term-print tp-tl">11 · NC</div>
                <div class="term-print tp-tr">12 · NC</div>
                <div class="term-print tp-bl">13 · NO</div>
                <div class="term-print tp-br">14 · NO</div>

                <div class="bezel-ring">
                    <svg class="label-svg" viewBox="0 0 244 244" aria-hidden="true">
                        <defs>
                            <path id="topArc-${uid}" d="M 33,122 A 89,89 0 1,1 211,122" />
                            <path id="bottomArc-${uid}" d="M 30,122 A 92,92 0 0,0 214,122" />
                        </defs>
                        <text class="label-text" text-anchor="middle">
                            <textPath class="label-top-text" href="#topArc-${uid}" startOffset="50%">EMERGENCY</textPath>
                        </text>
                        <text class="label-text" text-anchor="middle" dy="18">
                            <textPath class="label-bot-text" href="#bottomArc-${uid}" startOffset="50%">STOP</textPath>
                        </text>
                    </svg>

                    <div class="button-well">
                        <div class="red-mushroom mushroom${this._pressed ? ' pressed' : ''}" role="button" tabindex="0" aria-pressed="${this._pressed ? 'true' : 'false'}" title="Klik untuk menekan Emergency Stop, klik lagi untuk memutar & melepas (Reset)">
                            <svg class="arrows-svg" viewBox="0 0 140 140" aria-hidden="true">
                                <g fill="none" stroke="#c8cacc" stroke-width="5.5" stroke-linecap="butt">
                                    <path d="M 22,70 A 48,48 0 0,1 55,24.5" />
                                    <path d="M 88,26 A 48,48 0 0,1 114.5,87" />
                                    <path d="M 94,111.5 A 48,48 0 0,1 35,103" />
                                </g>
                                <g fill="#c8cacc">
                                    <polygon points="69,22 52,15 55,31" />
                                    <polygon points="109,99 123,88 108,82" />
                                    <polygon points="27,92 29,110 42,100" />
                                </g>
                            </svg>
                        </div>
                    </div>
                </div>
            </div>
            <span class="estop-label"></span>
        </div>`;
        this._applyScale();
    }
}

customElements.define('emergency-stop', EmergencyStop);
