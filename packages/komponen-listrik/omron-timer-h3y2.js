// <omron-timer-h3y2> — diekstrak otomatis dari file demo "TIMER DELAY RELAY H3Y-2 12V"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <omron-timer-h3y2>
         * Tampilan Muka Presisi sesuai OMRON H3Y:
         * - Pelat abu-abu terang dengan bingkai dalam tipis
         * - Baris Atas: Indikator bulat hitam [UP] di kiri, tulisan besar [sec] di tengah, indikator [PW] di kanan
         * - Lingkaran Skala Hitam: Angka putih 0, 2, 4, 6, 8, 10 dengan garis strip skala mengelilingi dial
         * - Kenop Putar Transparan Bergaris Konsentris dengan pegangan alur silang & jarum penunjuk oranye-merah
         * - Baris Bawah: Logo [OMRON] di kiri bawah dan tipe [H3Y] di kanan bawah
         * - Dilengkapi soket 8-pin PYF08A (Atas: 1, 4, 5, 8 | Bawah: 9, 12, 13-, 14+)
         */
        class OmronTimerH3Y2 extends HTMLElement {
            static get observedAttributes() {
                return ['voltage', 'max-sec', 'set-sec', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._voltage = this.getAttribute('voltage') || '12V DC';
                this._maxSec = parseFloat(this.getAttribute('max-sec')) || 10;
                this._setSec = parseFloat(this.getAttribute('set-sec')) || 10;
                this._width = this.getAttribute('width') || '175px';

                this._isEnergized = false; // Koil 13-14 mendapat tegangan 12V
                this._isTimedOut = false;  // Waktu tunda tercapai (LED UP oranye menyala)
                this._elapsedSec = 0;
                this._timerInterval = null;
                this._audioCtx = null;
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            disconnectedCallback() {
                this.stopCountdown();
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'voltage') this._voltage = newValue;
                if (name === 'max-sec') this._maxSec = parseFloat(newValue) || 10;
                if (name === 'set-sec') this._setSec = parseFloat(newValue) || 10;
                if (name === 'width') this._width = newValue;
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            // Properti publik untuk integrasi simulasi rangkaian kontrol Anda
            get isEnergized() { return this._isEnergized; }
            get isTimedOut() { return this._isTimedOut; }
            get isNoClosed() { return this._isTimedOut; }   // Kontak NO (5-9 & 8-12)
            get isNcClosed() { return !this._isTimedOut; }  // Kontak NC (1-9 & 4-12)
            get setSeconds() { return this._setSec; }

            energize(active) {
                const state = Boolean(active);
                if (this._isEnergized === state) return;
                this._isEnergized = state;

                if (state) {
                    this._elapsedSec = 0;
                    this._isTimedOut = false;
                    this.updateUI();
                    this.emitChange('coil-on');

                    const tickMs = 50;
                    this._timerInterval = setInterval(() => {
                        this._elapsedSec += tickMs / 1000;
                        if (this._elapsedSec >= this._setSec) {
                            this._elapsedSec = this._setSec;
                            this.stopCountdown();
                            if (!this._isTimedOut) {
                                this._isTimedOut = true;
                                this.playRelayClick(true);
                                this.updateUI();
                                this.emitChange('timeout');
                            }
                        }
                    }, tickMs);
                } else {
                    this.stopCountdown();
                    const wasTimedOut = this._isTimedOut;
                    this._elapsedSec = 0;
                    this._isTimedOut = false;
                    if (wasTimedOut) {
                        this.playRelayClick(false);
                    }
                    this.updateUI();
                    this.emitChange('coil-off');
                }
            }

            stopCountdown() {
                if (this._timerInterval) {
                    clearInterval(this._timerInterval);
                    this._timerInterval = null;
                }
            }

            emitChange(eventReason) {
                this.dispatchEvent(new CustomEvent('timer-change', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        id: this.id || null,
                        reason: eventReason,
                        isEnergized: this._isEnergized,
                        isTimedOut: this._isTimedOut,
                        noClosed: this.isNoClosed,
                        ncClosed: this.isNcClosed,
                        setSeconds: this._setSec
                    }
                }));
            }

            playRelayClick(energizing) {
                try {
                    if (!this._audioCtx) {
                        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    }
                    const osc = this._audioCtx.createOscillator();
                    const gain = this._audioCtx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(energizing ? 310 : 210, this._audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(90, this._audioCtx.currentTime + 0.04);

                    gain.gain.setValueAtTime(0.2, this._audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, this._audioCtx.currentTime + 0.045);

                    osc.connect(gain);
                    gain.connect(this._audioCtx.destination);
                    osc.start();
                    osc.stop(this._audioCtx.currentTime + 0.05);
                } catch (e) {}
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const ledPw = this.shadowRoot.getElementById('ledPw');
                const ledUp = this.shadowRoot.getElementById('ledUp');
                const dialKnob = this.shadowRoot.getElementById('dialKnob');

                if (ledPw) {
                    ledPw.classList.toggle('on', this._isEnergized);
                }
                if (ledUp) {
                    ledUp.classList.toggle('on', this._isTimedOut);
                }
                if (dialKnob) {
                    // Sudut 0 berada di kiri bawah (-132 deg) dan sudut 10 berada di kanan bawah (+132 deg)
                    const ratio = Math.min(Math.max(this._setSec / this._maxSec, 0), 1);
                    const angle = -132 + ratio * 264;
                    dialKnob.style.transform = `rotate(${angle}deg)`;
                }
            }

            setupEvents() {
                const dialKnob = this.shadowRoot.getElementById('dialKnob');
                const faceTopArea = this.shadowRoot.getElementById('faceTopArea');

                // 1. Klik Kenop Putar Transparan untuk memutar jarum oranye ke nilai detik berikutnya
                if (dialKnob) {
                    dialKnob.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const step = this._maxSec >= 30 ? 5 : 1;
                        let next = this._setSec + step;
                        if (next > this._maxSec) next = step;
                        this._setSec = next;
                        this.setAttribute('set-sec', String(next));
                        this.updateUI();
                        this.emitChange('dial-change');
                    });
                }

                // 2. Klik area atas (UP / sec / PW) untuk uji coba beri tegangan 12V ke koil secara manual
                if (faceTopArea) {
                    faceTopArea.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.energize(!this._isEnergized);
                    });
                }
            }

            render() {
                // Hitung label skala utama (0, 2, 4, 6, 8, 10 atau kelipatannya sesuai max-sec)
                const v0 = 0;
                const v1 = Math.round(this._maxSec * 0.2);
                const v2 = Math.round(this._maxSec * 0.4);
                const v3 = Math.round(this._maxSec * 0.6);
                const v4 = Math.round(this._maxSec * 0.8);
                const v5 = Math.round(this._maxSec);

                // Buat garis tick skala putih melingkar (21 garis dari -132 deg s/d +132 deg)
                let ticksSvg = '';
                const totalSteps = 20;
                for (let i = 0; i <= totalSteps; i++) {
                    const deg = -132 + (i / totalSteps) * 264;
                    const isMajor = i % 4 === 0;
                    const isMid = i % 2 === 0 && !isMajor;
                    const y1 = 6;
                    const y2 = isMajor ? 15 : (isMid ? 12 : 10);
                    const sw = isMajor ? 2 : 1.2;
                    ticksSvg += `<line x1="65" y1="${y1}" x2="65" y2="${y2}" stroke="#f8fafc" stroke-width="${sw}" transform="rotate(${deg} 65 65)" />`;
                }

                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-user-select: none;
                        font-family: Arial, Helvetica, sans-serif;
                    }

                    .timer-unit {
                        width: 100%;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        position: relative;
                    }

                    /* --- SOKET TERMINAL 8-PIN PYF08A (ATAS & BAWAH) --- */
                    .socket-strip {
                        width: 96%;
                        background: linear-gradient(180deg, #374151 0%, #1f2937 100%);
                        border: 1.5px solid #111827;
                        padding: 5px 6px;
                        box-sizing: border-box;
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 4px;
                        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.55);
                    }

                    .socket-top {
                        border-radius: 5px 5px 0 0;
                        border-bottom: none;
                    }

                    .socket-bottom {
                        border-radius: 0 0 5px 5px;
                        border-top: none;
                    }

                    .pin-box {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 2px;
                    }

                    .pin-label {
                        font-size: 8.5px;
                        font-weight: 800;
                        color: #e5e7eb;
                        line-height: 1;
                    }

                    .pin-type {
                        font-size: 6.5px;
                        font-weight: 700;
                        color: #9ca3af;
                    }

                    .terminal-screw {
                        width: 21px;
                        height: 21px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #f3f4f6 0%, #9ca3af 55%, #374151 100%);
                        border: 1.5px solid #111827;
                        box-shadow: inset 0 2px 3px rgba(0,0,0,0.8);
                        position: relative;
                        cursor: crosshair;
                    }

                    .terminal-screw::before,
                    .terminal-screw::after {
                        content: '';
                        position: absolute;
                        background: #1f2937;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                    }

                    .terminal-screw::before { width: 12px; height: 2px; }
                    .terminal-screw::after { width: 2px; height: 12px; }

                    /* --- BODI MUKA OMRON H3Y (PERSIS SEPERTI GAMBAR) --- */
                    .omron-body {
                        width: 88%;
                        aspect-ratio: 1 / 1.28;
                        background: linear-gradient(180deg, #e5e5e2 0%, #d6d5d0 100%);
                        border: 2px solid #8c8b86;
                        border-radius: 5px;
                        padding: 4px;
                        box-sizing: border-box;
                        box-shadow: 
                            0 8px 20px rgba(0, 0, 0, 0.6),
                            inset 0 1px 1px rgba(255, 255, 255, 0.9);
                        position: relative;
                        z-index: 2;
                    }

                    /* Bingkai Dalam Pelat Muka */
                    .faceplate-inner {
                        width: 100%;
                        height: 100%;
                        border: 1.5px solid #787772;
                        border-radius: 2px;
                        background: linear-gradient(180deg, #dfdeda 0%, #d2d1cc 100%);
                        padding: 4px 6px 5px 6px;
                        box-sizing: border-box;
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        align-items: center;
                        position: relative;
                    }

                    /* Baris Atas: [UP + LED]  [sec]  [PW + LED] */
                    .top-row {
                        width: 100%;
                        display: flex;
                        justify-content: space-between;
                        align-items: flex-start;
                        cursor: pointer;
                        z-index: 3;
                    }

                    .ind-col {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        gap: 2px;
                    }

                    .ind-text {
                        font-size: 10.5px;
                        font-weight: 900;
                        color: #18181b;
                        letter-spacing: 1px;
                        line-height: 1;
                    }

                    .lens-window {
                        width: 16px;
                        height: 16px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #3f3f46 0%, #18181b 75%, #09090b 100%);
                        border: 1px solid #52525b;
                        box-shadow: inset 0 2px 3px rgba(0,0,0,0.9);
                        transition: all 0.15s ease;
                    }

                    /* LED UP (Kiri Atas) Menyala Oranye/Merah saat Time-Up */
                    .lens-window.up.on {
                        background: radial-gradient(circle at 35% 35%, #fed7aa 0%, #f97316 55%, #c2410c 100%);
                        box-shadow: 0 0 10px #f97316, inset 0 1px 2px rgba(255,255,255,0.8);
                    }

                    /* LED PW (Kanan Atas) Menyala Hijau saat Koil 12V Aktif */
                    .lens-window.pw.on {
                        background: radial-gradient(circle at 35% 35%, #bbf7d0 0%, #22c55e 55%, #15803d 100%);
                        box-shadow: 0 0 10px #22c55e, inset 0 1px 2px rgba(255,255,255,0.8);
                    }

                    .sec-title {
                        font-size: 19px;
                        font-weight: 900;
                        color: #18181b;
                        line-height: 0.95;
                        margin-top: 2px;
                        letter-spacing: -0.3px;
                    }

                    /* --- DIAL SKALA HITAM & KENOP TRANSPARAN BERGARIS --- */
                    .dial-container {
                        width: 118px;
                        height: 118px;
                        border-radius: 50%;
                        background: #141416;
                        border: 2px solid #9ca3af;
                        box-shadow: 
                            0 2px 6px rgba(0,0,0,0.45),
                            inset 0 0 0 2px rgba(255,255,255,0.35);
                        position: relative;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        margin: -2px 0;
                    }

                    /* Ring Bening Luar Pelindung Skala */
                    .clear-bezel-ring {
                        position: absolute;
                        inset: -3px;
                        border-radius: 50%;
                        border: 3px solid rgba(255, 255, 255, 0.55);
                        box-shadow: 0 1px 4px rgba(0,0,0,0.35);
                        pointer-events: none;
                        z-index: 4;
                    }

                    .scale-svg {
                        width: 100%;
                        height: 100%;
                        position: absolute;
                        top: 0;
                        left: 0;
                        pointer-events: none;
                    }

                    /* Angka Putih 0, 2, 4, 6, 8, 10 di atas Latar Hitam */
                    .dial-num {
                        position: absolute;
                        font-size: 10.5px;
                        font-weight: 800;
                        color: #f4f4f5;
                        pointer-events: none;
                        line-height: 1;
                    }
                    .n-0  { bottom: 22px; left: 21px; }
                    .n-2  { top: 43px; left: 12px; }
                    .n-4  { top: 15px; left: 32px; }
                    .n-6  { top: 15px; right: 32px; }
                    .n-8  { top: 43px; right: 12px; }
                    .n-10 { bottom: 22px; right: 17px; }

                    /* Kenop Putar Bening Bertekstur Lingkaran Konsentris (Ribbed Clear Knob) */
                    .clear-knob {
                        width: 72px;
                        height: 72px;
                        border-radius: 50%;
                        /* Efek cincin-cincin halus transparan seperti di foto */
                        background: repeating-radial-gradient(
                            circle at center,
                            rgba(255, 255, 255, 0.78) 0px,
                            rgba(203, 213, 225, 0.52) 2px,
                            rgba(255, 255, 255, 0.85) 4px
                        );
                        border: 2px solid rgba(255, 255, 255, 0.85);
                        box-shadow: 
                            0 3px 8px rgba(0, 0, 0, 0.65),
                            inset 0 0 8px rgba(255, 255, 255, 0.9);
                        position: relative;
                        cursor: pointer;
                        z-index: 3;
                        transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
                    }

                    .clear-knob:hover {
                        filter: brightness(1.05);
                    }

                    /* Palang Pegangan Putar (Cross-rib) di Tengah Kenop */
                    .knob-bar-main {
                        position: absolute;
                        top: 50%;
                        left: 50%;
                        width: 11px;
                        height: 54px;
                        transform: translate(-50%, -50%);
                        background: linear-gradient(90deg, rgba(255,255,255,0.6), rgba(148,163,184,0.45), rgba(255,255,255,0.75));
                        border: 1px solid rgba(71, 85, 105, 0.55);
                        border-radius: 2px;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.35);
                    }

                    .knob-bar-cross {
                        position: absolute;
                        top: 50%;
                        left: 50%;
                        width: 26px;
                        height: 11px;
                        transform: translate(-50%, -50%);
                        background: linear-gradient(180deg, rgba(255,255,255,0.7), rgba(148,163,184,0.45));
                        border: 1px solid rgba(71, 85, 105, 0.5);
                        border-radius: 2px;
                    }

                    /* Jarum Penunjuk Oranye-Merah (Persis seperti di foto) */
                    .orange-pointer {
                        position: absolute;
                        top: -13px;
                        left: 50%;
                        transform: translateX(-50%);
                        width: 5px;
                        height: 28px;
                        background: linear-gradient(90deg, #ea580c 0%, #f97316 50%, #c2410c 100%);
                        border: 0.8px solid #fff7ed;
                        border-radius: 1.5px;
                        box-shadow: 0 1px 3px rgba(0,0,0,0.7);
                        z-index: 5;
                    }

                    /* Klip Kunci Kecil di Bawah Lingkaran Dial */
                    .bottom-notch {
                        width: 14px;
                        height: 5px;
                        background: #c8c7c2;
                        border: 1px solid #787772;
                        border-top: none;
                        border-radius: 0 0 2px 2px;
                        margin-top: -1px;
                    }

                    /* Baris Bawah: Logo [OMRON] di kiri dan [H3Y] di kanan */
                    .bottom-row {
                        width: 100%;
                        display: flex;
                        justify-content: space-between;
                        align-items: baseline;
                        padding: 0 2px;
                        box-sizing: border-box;
                    }

                    .omron-brand {
                        font-size: 13px;
                        font-weight: 900;
                        color: #18181b;
                        letter-spacing: 0.5px;
                        font-family: 'Arial Black', Arial, sans-serif;
                    }

                    .h3y-model {
                        font-size: 16.5px;
                        font-weight: 900;
                        color: #18181b;
                        letter-spacing: 0.2px;
                        line-height: 1;
                    }
                </style>

                <div class="timer-unit">
                    <!-- 1. Soket Atas PYF08A: Pin 1, 4 (NC) dan 5, 8 (NO) -->
                    <div class="socket-strip socket-top">
                        <div class="pin-box" data-terminal="1">
                            <span class="pin-label">1 <span class="pin-type">NC</span></span>
                            <div class="terminal-screw" id="term-1" title="Pin 1 (NC1)"></div>
                        </div>
                        <div class="pin-box" data-terminal="4">
                            <span class="pin-label">4 <span class="pin-type">NC</span></span>
                            <div class="terminal-screw" id="term-4" title="Pin 4 (NC2)"></div>
                        </div>
                        <div class="pin-box" data-terminal="5">
                            <span class="pin-label">5 <span class="pin-type">NO</span></span>
                            <div class="terminal-screw" id="term-5" title="Pin 5 (NO1)"></div>
                        </div>
                        <div class="pin-box" data-terminal="8">
                            <span class="pin-label">8 <span class="pin-type">NO</span></span>
                            <div class="terminal-screw" id="term-8" title="Pin 8 (NO2)"></div>
                        </div>
                    </div>

                    <!-- 2. Bodi Utama OMRON H3Y (Persis Gambar Referensi) -->
                    <div class="omron-body">
                        <div class="faceplate-inner">
                            <!-- Baris Atas: UP (Kiri), sec (Tengah), PW (Kanan) -->
                            <div class="top-row" id="faceTopArea" title="Klik untuk tes suplai 12V ke koil Pin 13-14">
                                <div class="ind-col">
                                    <span class="ind-text">UP</span>
                                    <div class="lens-window up" id="ledUp"></div>
                                </div>
                                <div class="sec-title">sec</div>
                                <div class="ind-col">
                                    <span class="ind-text">PW</span>
                                    <div class="lens-window pw" id="ledPw"></div>
                                </div>
                            </div>

                            <!-- Dial Skala Hitam & Kenop Putar Bening Bergaris -->
                            <div class="dial-container">
                                <div class="clear-bezel-ring"></div>
                                <svg class="scale-svg" viewBox="0 0 130 130">
                                    ${ticksSvg}
                                </svg>

                                <span class="dial-num n-0">${v0}</span>
                                <span class="dial-num n-2">${v1}</span>
                                <span class="dial-num n-4">${v2}</span>
                                <span class="dial-num n-6">${v3}</span>
                                <span class="dial-num n-8">${v4}</span>
                                <span class="dial-num n-10">${v5}</span>

                                <div class="clear-knob" id="dialKnob" title="Klik kenop untuk memutar pengaturan waktu (detik)">
                                    <div class="orange-pointer"></div>
                                    <div class="knob-bar-main"></div>
                                    <div class="knob-bar-cross"></div>
                                </div>
                            </div>
                            <div class="bottom-notch"></div>

                            <!-- Baris Bawah: OMRON & H3Y -->
                            <div class="bottom-row">
                                <span class="omron-brand">OMRON</span>
                                <span class="h3y-model">H3Y</span>
                            </div>
                        </div>
                    </div>

                    <!-- 3. Soket Bawah PYF08A: Pin 9, 12 (COM) dan 13-, 14+ (Koil 12V) -->
                    <div class="socket-strip socket-bottom">
                        <div class="pin-box" data-terminal="9">
                            <div class="terminal-screw" id="term-9" title="Pin 9 (COM 1)"></div>
                            <span class="pin-label">9 <span class="pin-type">COM</span></span>
                        </div>
                        <div class="pin-box" data-terminal="12">
                            <div class="terminal-screw" id="term-12" title="Pin 12 (COM 2)"></div>
                            <span class="pin-label">12 <span class="pin-type">COM</span></span>
                        </div>
                        <div class="pin-box" data-terminal="13">
                            <div class="terminal-screw" id="term-13" title="Pin 13 (- Koil 12V)"></div>
                            <span class="pin-label">13 <span class="pin-type">(-)</span></span>
                        </div>
                        <div class="pin-box" data-terminal="14">
                            <div class="terminal-screw" id="term-14" title="Pin 14 (+ Koil 12V)"></div>
                            <span class="pin-label">14 <span class="pin-type">(+)</span></span>
                        </div>
                    </div>
                </div>
                `;
            }
        }
        customElements.define('omron-timer-h3y2', OmronTimerH3Y2);
    
