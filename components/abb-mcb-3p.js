// <abb-mcb-3p> — diekstrak otomatis dari file demo "MCB 3-Phase ABB S203M K50A"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <abb-mcb-3p>
         * Replika MCB 3-Pole ABB System pro M compact S203M (K50A)
         * Menggunakan Shadow DOM agar CSS & JS terisolasi dan aman digabung
         * dengan komponen rangkaian listrik lainnya.
         */
        class AbbMCB3P extends HTMLElement {
            static get observedAttributes() {
                return ['state', 'rating', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._state = this.getAttribute('state') || 'off';
                this._rating = this.getAttribute('rating') || 'K 50A';
                this._width = this.getAttribute('width') || '245px';
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.updateVisualState();
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'state') {
                    this._state = newValue;
                    this.updateVisualState();
                } else if (name === 'rating') {
                    this._rating = newValue;
                    const ratingEl = this.shadowRoot?.querySelector('.rating-text');
                    if (ratingEl) ratingEl.textContent = newValue;
                } else if (name === 'width') {
                    this._width = newValue;
                    if (this.shadowRoot?.host) {
                        this.shadowRoot.host.style.width = newValue;
                    }
                }
            }

            get state() {
                return this._state;
            }

            set state(val) {
                if (['on', 'off'].includes(val)) {
                    this.setAttribute('state', val);
                }
            }

            // Mengecek apakah arus listrik 3-fasa mengalir melewati MCB ini
            get isConducting() {
                return this._state === 'on';
            }

            playSnapSound(isOn) {
                try {
                    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(isOn ? 280 : 185, audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(55, audioCtx.currentTime + 0.055);
                    
                    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.055);
                    
                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    
                    osc.start();
                    osc.stop(audioCtx.currentTime + 0.06);
                } catch (e) {}
            }

            toggle() {
                const nextState = this._state === 'off' ? 'on' : 'off';
                this._state = nextState;
                this.setAttribute('state', nextState);
                this.updateVisualState();
                this.playSnapSound(nextState === 'on');

                // Memancarkan event standar yang sama agar mudah digabung di sistem rangkaian listrik
                this.dispatchEvent(new CustomEvent('breaker-change', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        id: this.id || null,
                        type: 'MCB-3P',
                        poles: 3,
                        state: this._state,
                        isConducting: this._state === 'on',
                        rating: this._rating
                    }
                }));
            }

            updateVisualState() {
                const mcbEl = this.shadowRoot?.getElementById('abbMcb3pDevice');
                if (!mcbEl) return;
                mcbEl.className = `abb-mcb-3p state-${this._state}`;
            }

            setupEvents() {
                const toggleArea = this.shadowRoot.getElementById('toggleArea');
                toggleArea.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.toggle();
                });
            }

            render() {
                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-tap-highlight-color: transparent;
                        font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
                        filter: drop-shadow(0 16px 26px rgba(0, 0, 0, 0.58));
                    }

                    * {
                        box-sizing: border-box;
                    }

                    .abb-mcb-3p {
                        --abb-gray-light: #cecec8;
                        --abb-gray-main: #bdbdb7;
                        --abb-gray-mid: #a7a7a1;
                        --abb-gray-dark: #8b8b85;
                        --abb-red: #d81e28;
                        --abb-green: #147a3d;

                        width: 100%;
                        aspect-ratio: 310 / 475;
                        background: linear-gradient(90deg, #b5b5af 0%, #cacac4 10%, #bebeb8 90%, #9e9e98 100%);
                        border-radius: 3px;
                        border: 1px solid #757570;
                        display: flex;
                        flex-direction: column;
                        position: relative;
                        overflow: hidden;
                    }

                    /* Garis pemisah antar 3 kutub (Poles L1, L2, L3) & garis molding vertikal */
                    .pole-dividers {
                        position: absolute;
                        inset: 0;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        pointer-events: none;
                        z-index: 3;
                    }

                    .pole-col {
                        position: relative;
                        border-right: 1.5px solid rgba(0, 0, 0, 0.25);
                        box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.25);
                    }

                    .pole-col:last-child {
                        border-right: none;
                    }

                    /* Garis molding halus di tengah tiap kutub */
                    .pole-col::after {
                        content: '';
                        position: absolute;
                        top: 0;
                        bottom: 0;
                        left: 50%;
                        width: 1px;
                        background: rgba(0, 0, 0, 0.11);
                    }

                    /* Bagian Atas: 3 DIN-rail latches & 3 Terminal Sekrup Atas (1, 3, 5) */
                    .top-section {
                        height: 29%;
                        background: linear-gradient(180deg, #b0b0aa 0%, #c6c6c0 35%, #b9b9b3 100%);
                        border-bottom: 1.5px solid #8a8a84;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        position: relative;
                    }

                    .terminal-cell {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: space-between;
                        padding: 16% 12% 24%;
                    }

                    .bottom-section .terminal-cell {
                        justify-content: center;
                        padding: 14% 12%;
                    }

                    .top-latch {
                        width: 44%;
                        height: 16%;
                        background: #94948e;
                        border: 1px solid #6e6e68;
                        border-radius: 1px;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        box-shadow: inset 0 1px 2px rgba(0,0,0,0.4);
                    }

                    .top-latch-tab {
                        width: 45%;
                        height: 115%;
                        background: #232528;
                        border-radius: 1px;
                    }

                    .terminal-hole {
                        width: 52%;
                        aspect-ratio: 1;
                        border-radius: 50%;
                        background: radial-gradient(circle at 50% 60%, #16181a 55%, #4a4d52 100%);
                        border: 1.5px solid #7c7c76;
                        box-shadow:
                            inset 0 4px 7px rgba(0, 0, 0, 0.95),
                            0 1px 1px rgba(255, 255, 255, 0.5);
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        position: relative;
                    }

                    .terminal-screw {
                        width: 78%;
                        height: 78%;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #5e626b 0%, #26282c 65%, #111214 100%);
                        position: relative;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    .terminal-screw::before {
                        content: '';
                        position: absolute;
                        width: 82%;
                        height: 16%;
                        background: #0b0c0d;
                        border-radius: 1px;
                    }

                    .terminal-screw::after {
                        content: '';
                        position: absolute;
                        width: 16%;
                        height: 62%;
                        background: #0b0c0d;
                        border-radius: 1px;
                    }

                    /* Bagian Tengah (Muka Depan 3-Pole) */
                    .front-face {
                        height: 51%;
                        background: linear-gradient(180deg, #cfcfc9 0%, #c2c2bc 50%, #b5b5af 100%);
                        border-top: 1px solid rgba(255,255,255,0.6);
                        border-bottom: 1.5px solid #7f7f79;
                        box-shadow: 0 3px 6px rgba(0,0,0,0.18);
                        display: flex;
                        flex-direction: column;
                        justify-content: space-between;
                        position: relative;
                        z-index: 2;
                    }

                    /* Strip Merah Logo ABB Memanjang 3 Kutub */
                    .abb-banner {
                        margin-top: 4%;
                        height: 11.5%;
                        background: linear-gradient(180deg, #e0242e 0%, var(--abb-red) 60%, #b5141d 100%);
                        display: flex;
                        align-items: center;
                        padding: 0 3%;
                        box-shadow: inset 0 1px 1px rgba(255,255,255,0.3);
                    }

                    .abb-logo-text {
                        color: #ffffff;
                        font-weight: 900;
                        font-size: 14px;
                        letter-spacing: 0.5px;
                        line-height: 1;
                        font-family: 'Arial Black', Impact, sans-serif;
                        position: relative;
                    }

                    .abb-logo-text::after {
                        content: '';
                        position: absolute;
                        left: 0;
                        right: 0;
                        top: 52%;
                        height: 1.2px;
                        background: var(--abb-red);
                    }

                    /* Area Spesifikasi S203M K 50A + Diagram Skematik 3-Pole */
                    .spec-area {
                        height: 26%;
                        padding: 2.5% 4% 0;
                        display: flex;
                        align-items: flex-start;
                        gap: 4%;
                        color: #3a3a36;
                    }

                    .spec-details {
                        width: 32%;
                        line-height: 1.12;
                    }

                    .model-code {
                        font-size: 9px;
                        font-weight: 700;
                        color: #333330;
                    }

                    .rating-text {
                        font-size: 10px;
                        font-weight: 800;
                        color: #222220;
                    }

                    .voltage-text {
                        font-size: 6.5px;
                        color: #4f4f4a;
                        margin-top: 1px;
                    }

                    .ka-box {
                        display: inline-block;
                        border: 0.8px solid #4f4f4a;
                        padding: 0 2.5px;
                        font-size: 6px;
                        font-weight: 700;
                        color: #454540;
                        margin-top: 1px;
                    }

                    /* Diagram Skematik 3-Kutub Terkopel di Tengah */
                    .schematic-3p {
                        width: 34%;
                        height: 88%;
                        opacity: 0.78;
                    }

                    /* Area Tuas Hitam Panjang Terkopel (3-Pole Handle Bar) */
                    .toggle-zone {
                        height: 31%;
                        position: relative;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        padding: 0 3.5%;
                    }

                    /* 3 Celah/Slot Mekanis di Bawah Tuas Panjang */
                    .toggle-recess-grid {
                        width: 100%;
                        height: 78%;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        gap: 5%;
                        position: relative;
                        z-index: 4;
                    }

                    .pole-recess {
                        background: linear-gradient(180deg, #8b8b85 0%, #a6a6a0 50%, #7d7d77 100%);
                        border-radius: 3px;
                        border: 1px solid #6e6e68;
                        box-shadow: inset 0 2px 5px rgba(0,0,0,0.45);
                    }

                    /* Batang Tuas Hitam Panjang 3D (Menyambungkan 3 Kutub) */
                    .abb-lever-bar {
                        position: absolute;
                        left: -1.5%;
                        width: 103%;
                        height: 55%;
                        background: linear-gradient(180deg, #3f4248 0%, #1c1e21 35%, #0d0e10 75%, #2a2c31 100%);
                        border-radius: 3.5px;
                        border: 1px solid #080809;
                        box-shadow:
                            0 6px 10px rgba(0, 0, 0, 0.78),
                            inset 0 1.5px 1.5px rgba(255, 255, 255, 0.25),
                            inset 0 -1.5px 2px rgba(0, 0, 0, 0.85);
                        transition: top 0.18s cubic-bezier(0.34, 1.56, 0.64, 1);
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        align-items: center;
                        padding: 0 1%;
                    }

                    /* Detail garis alur pada masing-masing segmen tuas */
                    .lever-segment {
                        height: 45%;
                        margin: 0 6%;
                        background: repeating-linear-gradient(
                            0deg,
                            rgba(255, 255, 255, 0.09),
                            rgba(255, 255, 255, 0.09) 1.5px,
                            transparent 1.5px,
                            transparent 3px
                        );
                        border-left: 1px solid rgba(0,0,0,0.5);
                        border-right: 1px solid rgba(255,255,255,0.08);
                    }

                    /* Posisi Tuas OFF (Ke bawah) */
                    .abb-mcb-3p.state-off .abb-lever-bar {
                        top: 44%;
                    }

                    /* Posisi Tuas ON (Ke atas) */
                    .abb-mcb-3p.state-on .abb-lever-bar {
                        top: 2%;
                    }

                    /* Area 3 Jendela Indikator Status (Merah / Hijau) */
                    .indicator-zone {
                        height: 22%;
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                        padding: 2% 0 6%;
                    }

                    .indicator-cell {
                        padding-left: 16%;
                        display: flex;
                        align-items: flex-start;
                    }

                    .status-window {
                        width: 44%;
                        height: 48%;
                        border: 1px solid #6b6b65;
                        border-radius: 1.5px;
                        box-shadow: inset 0 1.5px 3px rgba(0,0,0,0.75);
                        overflow: hidden;
                        position: relative;
                        z-index: 4;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 6.5px;
                        font-weight: 800;
                        color: rgba(255,255,255,0.88);
                        transition: background 0.18s ease;
                    }

                    .abb-mcb-3p.state-on .status-window {
                        background: linear-gradient(180deg, #b81822 0%, #870e15 100%);
                    }
                    .abb-mcb-3p.state-on .status-window::after {
                        content: 'I';
                    }

                    .abb-mcb-3p.state-off .status-window {
                        background: linear-gradient(180deg, #168542 0%, #0e592c 100%);
                    }
                    .abb-mcb-3p.state-off .status-window::after {
                        content: 'O';
                    }

                    /* Bagian Bawah: 3 Terminal Sekrup Bawah (2, 4, 6) */
                    .bottom-section {
                        height: 20%;
                        background: linear-gradient(0deg, #a8a8a2 0%, #bdbdb7 100%);
                        display: grid;
                        grid-template-columns: repeat(3, 1fr);
                    }
                </style>

                <div class="abb-mcb-3p state-${this._state}" id="abbMcb3pDevice">
                    
                    <!-- Garis pemisah 3 kutub -->
                    <div class="pole-dividers">
                        <div class="pole-col"></div>
                        <div class="pole-col"></div>
                        <div class="pole-col"></div>
                    </div>

                    <!-- Terminal Atas (L1, L2, L3) -->
                    <div class="top-section">
                        <div class="terminal-cell" data-terminal="line-1">
                            <div class="top-latch"><div class="top-latch-tab"></div></div>
                            <div class="terminal-hole"><div class="terminal-screw"></div></div>
                        </div>
                        <div class="terminal-cell" data-terminal="line-2">
                            <div class="top-latch"><div class="top-latch-tab"></div></div>
                            <div class="terminal-hole"><div class="terminal-screw"></div></div>
                        </div>
                        <div class="terminal-cell" data-terminal="line-3">
                            <div class="top-latch"><div class="top-latch-tab"></div></div>
                            <div class="terminal-hole"><div class="terminal-screw"></div></div>
                        </div>
                    </div>

                    <!-- Muka Depan 3-Pole -->
                    <div class="front-face">
                        <!-- Strip Merah ABB -->
                        <div class="abb-banner">
                            <span class="abb-logo-text">ABB</span>
                        </div>

                        <!-- Spesifikasi S203M K 50A + Diagram Skematik 3-Kutub -->
                        <div class="spec-area">
                            <div class="spec-details">
                                <div class="model-code">S 203M</div>
                                <div class="rating-text">${this._rating}</div>
                                <div class="voltage-text">~400V</div>
                                <div class="ka-box">10000</div>
                            </div>

                            <!-- Diagram 3-Pole Terkopel -->
                            <svg class="schematic-3p" viewBox="0 0 90 50">
                                <!-- Kutub 1 -->
                                <line x1="15" y1="2" x2="15" y2="15" stroke="#3a3a36" stroke-width="1.3"/>
                                <line x1="15" y1="15" x2="9" y2="29" stroke="#3a3a36" stroke-width="1.3"/>
                                <line x1="15" y1="29" x2="15" y2="48" stroke="#3a3a36" stroke-width="1.3"/>
                                <rect x="11.5" y="33" width="7" height="7" fill="none" stroke="#3a3a36" stroke-width="1.1"/>
                                <!-- Kutub 2 -->
                                <line x1="45" y1="2" x2="45" y2="15" stroke="#3a3a36" stroke-width="1.3"/>
                                <line x1="45" y1="15" x2="39" y2="29" stroke="#3a3a36" stroke-width="1.3"/>
                                <line x1="45" y1="29" x2="45" y2="48" stroke="#3a3a36" stroke-width="1.3"/>
                                <rect x="41.5" y="33" width="7" height="7" fill="none" stroke="#3a3a36" stroke-width="1.1"/>
                                <!-- Kutub 3 -->
                                <line x1="75" y1="2" x2="75" y2="15" stroke="#3a3a36" stroke-width="1.3"/>
                                <line x1="75" y1="15" x2="69" y2="29" stroke="#3a3a36" stroke-width="1.3"/>
                                <line x1="75" y1="29" x2="75" y2="48" stroke="#3a3a36" stroke-width="1.3"/>
                                <rect x="71.5" y="33" width="7" height="7" fill="none" stroke="#3a3a36" stroke-width="1.1"/>
                                <!-- Garis mekanis penghubung antar tuas -->
                                <line x1="12" y1="22" x2="72" y2="22" stroke="#3a3a36" stroke-width="1" stroke-dasharray="2,2"/>
                            </svg>
                        </div>

                        <!-- Tuas Switch Hitam Panjang 3-Kutub -->
                        <div class="toggle-zone" id="toggleArea" title="Klik tuas MCB 3-Phase untuk ON / OFF">
                            <div class="toggle-recess-grid">
                                <div class="pole-recess"></div>
                                <div class="pole-recess"></div>
                                <div class="pole-recess"></div>
                                <div class="abb-lever-bar">
                                    <div class="lever-segment"></div>
                                    <div class="lever-segment"></div>
                                    <div class="lever-segment"></div>
                                </div>
                            </div>
                        </div>

                        <!-- 3 Jendela Indikator Mekanis (Hijau = OFF / Merah = ON) -->
                        <div class="indicator-zone">
                            <div class="indicator-cell"><div class="status-window"></div></div>
                            <div class="indicator-cell"><div class="status-window"></div></div>
                            <div class="indicator-cell"><div class="status-window"></div></div>
                        </div>
                    </div>

                    <!-- Terminal Bawah (T1, T2, T3) -->
                    <div class="bottom-section">
                        <div class="terminal-cell" data-terminal="load-1">
                            <div class="terminal-hole"><div class="terminal-screw"></div></div>
                        </div>
                        <div class="terminal-cell" data-terminal="load-2">
                            <div class="terminal-hole"><div class="terminal-screw"></div></div>
                        </div>
                        <div class="terminal-cell" data-terminal="load-3">
                            <div class="terminal-hole"><div class="terminal-screw"></div></div>
                        </div>
                    </div>

                </div>
                `;
            }
        }
        customElements.define('abb-mcb-3p', AbbMCB3P);


        // =========================================================================
        // LISTENER GLOBAL UNTUK KOMPONEN MCB 3-PHASE ABB
        // =========================================================================
        document.addEventListener('breaker-change', (e) => {
            // e.detail berisi:
            // { id: 'mcb3p_1', type: 'MCB-3P', poles: 3, state: 'on'|'off', isConducting: true|false, rating: 'K 50A' }
            console.log('Perubahan status MCB 3-Phase:', e.detail);
        });
    
