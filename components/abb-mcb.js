// <abb-mcb> — diekstrak otomatis dari file demo "MCB 1-Phase ABB S201 K16A"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <abb-mcb>
         * Replika MCB 1-Pole ABB System pro M compact S201 (K16A)
         * Menggunakan Shadow DOM agar CSS & JS terisolasi dan aman digabung
         * dengan komponen rangkaian listrik lainnya.
         */
        class AbbMCB extends HTMLElement {
            static get observedAttributes() {
                return ['state', 'rating', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._state = this.getAttribute('state') || 'off';
                this._rating = this.getAttribute('rating') || 'K 16A';
                this._width = this.getAttribute('width') || '95px';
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

            // Mengecek apakah arus listrik mengalir melewati MCB ini
            get isConducting() {
                return this._state === 'on';
            }

            playSnapSound(isOn) {
                try {
                    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(isOn ? 320 : 210, audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(65, audioCtx.currentTime + 0.045);
                    
                    gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.045);
                    
                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    
                    osc.start();
                    osc.stop(audioCtx.currentTime + 0.05);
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
                        type: 'MCB',
                        state: this._state,
                        isConducting: this._state === 'on',
                        rating: this._rating
                    }
                }));
            }

            updateVisualState() {
                const mcbEl = this.shadowRoot?.getElementById('abbMcbDevice');
                if (!mcbEl) return;
                mcbEl.className = `abb-mcb state-${this._state}`;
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
                        filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.55));
                    }

                    * {
                        box-sizing: border-box;
                    }

                    .abb-mcb {
                        --abb-gray-light: #cdcdc7;
                        --abb-gray-main: #bcbcb6;
                        --abb-gray-mid: #a8a8a2;
                        --abb-gray-dark: #8c8c86;
                        --abb-red: #d81e28;
                        --abb-green: #147a3d;

                        width: 100%;
                        aspect-ratio: 112 / 475;
                        background: linear-gradient(90deg, #b5b5af 0%, #cacac4 18%, #bebeb8 82%, #9e9e98 100%);
                        border-radius: 3px;
                        border: 1px solid #757570;
                        display: flex;
                        flex-direction: column;
                        position: relative;
                        overflow: hidden;
                    }

                    /* Garis sambungan molding tengah vertikal khas MCB ABB */
                    .abb-mcb::after {
                        content: '';
                        position: absolute;
                        top: 0;
                        bottom: 0;
                        left: 50%;
                        width: 1px;
                        background: rgba(0, 0, 0, 0.14);
                        pointer-events: none;
                        z-index: 3;
                    }

                    /* Bagian Atas (DIN-rail latch & Terminal Sekrup Atas) */
                    .top-section {
                        height: 29%;
                        background: linear-gradient(180deg, #b0b0aa 0%, #c6c6c0 35%, #b9b9b3 100%);
                        border-bottom: 1.5px solid #8a8a84;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: space-between;
                        padding: 6% 12% 10%;
                        position: relative;
                    }

                    /* Pengait klip atas */
                    .top-latch {
                        width: 44%;
                        height: 15%;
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

                    /* Lubang Sekrup Terminal */
                    .terminal-hole {
                        width: 48%;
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

                    /* Kepala sekrup Pozidriv / Plus-Minus */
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

                    /* Bagian Tengah (Muka Depan / Front Face) */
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

                    /* Strip Merah Logo ABB */
                    .abb-banner {
                        margin-top: 7%;
                        height: 11.5%;
                        background: linear-gradient(180deg, #e0242e 0%, var(--abb-red) 60%, #b5141d 100%);
                        display: flex;
                        align-items: center;
                        padding: 0 7%;
                        box-shadow: inset 0 1px 1px rgba(255,255,255,0.3);
                    }

                    .abb-logo-text {
                        color: #ffffff;
                        font-weight: 900;
                        font-size: 13px;
                        letter-spacing: 0.5px;
                        line-height: 1;
                        font-family: 'Arial Black', Impact, sans-serif;
                        position: relative;
                    }

                    /* Garis potong khas logo ABB */
                    .abb-logo-text::after {
                        content: '';
                        position: absolute;
                        left: 0;
                        right: 0;
                        top: 52%;
                        height: 1.2px;
                        background: var(--abb-red);
                    }

                    /* Area Teks Spesifikasi S201 K16A */
                    .spec-area {
                        height: 25%;
                        padding: 4% 8% 0;
                        display: flex;
                        justify-content: space-between;
                        color: #3a3a36;
                    }

                    /* Diagram skematik kecil di kiri */
                    .schematic-svg {
                        width: 28%;
                        height: 75%;
                        opacity: 0.75;
                    }

                    .spec-details {
                        text-align: left;
                        width: 62%;
                        line-height: 1.15;
                    }

                    .model-code {
                        font-size: 8.5px;
                        font-weight: 700;
                        color: #333330;
                    }

                    .rating-text {
                        font-size: 9px;
                        font-weight: 800;
                        color: #242421;
                    }

                    .voltage-text {
                        font-size: 6px;
                        color: #52524d;
                        margin-top: 1px;
                    }

                    .ka-box {
                        display: inline-block;
                        border: 0.8px solid #52524d;
                        padding: 0 2px;
                        font-size: 5.5px;
                        font-weight: 700;
                        color: #454540;
                        margin-top: 1px;
                    }

                    /* Area Tuas Hitam (Toggle) */
                    .toggle-zone {
                        height: 31%;
                        position: relative;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        padding: 0 10%;
                    }

                    /* Rel/Celah tempat tuas bergerak */
                    .toggle-recess {
                        width: 82%;
                        height: 78%;
                        background: linear-gradient(180deg, #8b8b85 0%, #a6a6a0 50%, #7d7d77 100%);
                        border-radius: 3px;
                        border: 1px solid #6e6e68;
                        box-shadow: inset 0 2px 5px rgba(0,0,0,0.45);
                        position: relative;
                        z-index: 4;
                    }

                    /* Tuas Hitam 3D */
                    .abb-lever {
                        position: absolute;
                        left: -4%;
                        width: 108%;
                        height: 54%;
                        background: linear-gradient(180deg, #3c3f45 0%, #1b1d20 35%, #0d0e10 75%, #292b30 100%);
                        border-radius: 3px;
                        border: 1px solid #080809;
                        box-shadow:
                            0 5px 8px rgba(0, 0, 0, 0.75),
                            inset 0 1.5px 1.5px rgba(255, 255, 255, 0.25),
                            inset 0 -1.5px 2px rgba(0, 0, 0, 0.85);
                        transition: top 0.18s cubic-bezier(0.34, 1.56, 0.64, 1), transform 0.18s ease;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    }

                    /* Garis alur jari pada tuas */
                    .abb-lever::after {
                        content: '';
                        width: 75%;
                        height: 25%;
                        border-top: 1px solid rgba(255,255,255,0.12);
                        border-bottom: 1px solid rgba(0,0,0,0.6);
                    }

                    /* Posisi Tuas OFF (Ke bawah) */
                    .abb-mcb.state-off .abb-lever {
                        top: 44%;
                    }

                    /* Posisi Tuas ON (Ke atas) */
                    .abb-mcb.state-on .abb-lever {
                        top: 2%;
                    }

                    /* Area Jendela Indikator Status (Merah / Hijau) di bawah tuas */
                    .indicator-zone {
                        height: 23%;
                        padding: 2% 16% 8%;
                        display: flex;
                        flex-direction: column;
                        justify-content: flex-start;
                    }

                    .status-window {
                        width: 44%;
                        height: 46%;
                        border: 1px solid #6b6b65;
                        border-radius: 1.5px;
                        box-shadow: inset 0 1.5px 3px rgba(0,0,0,0.75);
                        overflow: hidden;
                        position: relative;
                        z-index: 4;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 6px;
                        font-weight: 800;
                        color: rgba(255,255,255,0.85);
                        transition: background 0.18s ease;
                    }

                    /* Standar MCB ABB:
                       - Saat tuas ON (atas), jendela mekanis menampilkan warna MERAH (I / Kontak Tertutup)
                       - Saat tuas OFF (bawah), jendela mekanis menampilkan warna HIJAU (O / Kontak Terbuka)
                    */
                    .abb-mcb.state-on .status-window {
                        background: linear-gradient(180deg, #b81822 0%, #870e15 100%);
                    }
                    .abb-mcb.state-on .status-window::after {
                        content: 'I';
                    }

                    .abb-mcb.state-off .status-window {
                        background: linear-gradient(180deg, #168542 0%, #0e592c 100%);
                    }
                    .abb-mcb.state-off .status-window::after {
                        content: 'O';
                    }

                    /* Bagian Bawah (Terminal Sekrup Bawah) */
                    .bottom-section {
                        height: 20%;
                        background: linear-gradient(0deg, #a8a8a2 0%, #bdbdb7 100%);
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        padding: 6% 12%;
                    }
                </style>

                <div class="abb-mcb state-${this._state}" id="abbMcbDevice">
                    
                    <!-- Terminal Atas (Line / Input) -->
                    <div class="top-section" data-terminal="line">
                        <div class="top-latch">
                            <div class="top-latch-tab"></div>
                        </div>
                        <div class="terminal-hole">
                            <div class="terminal-screw"></div>
                        </div>
                    </div>

                    <!-- Muka Depan MCB -->
                    <div class="front-face">
                        <!-- Strip Merah ABB -->
                        <div class="abb-banner">
                            <span class="abb-logo-text">ABB</span>
                        </div>

                        <!-- Spesifikasi S201 K 16A -->
                        <div class="spec-area">
                            <svg class="schematic-svg" viewBox="0 0 30 50">
                                <line x1="15" y1="2" x2="15" y2="16" stroke="#3a3a36" stroke-width="1.5"/>
                                <line x1="15" y1="16" x2="8" y2="30" stroke="#3a3a36" stroke-width="1.5"/>
                                <line x1="15" y1="30" x2="15" y2="48" stroke="#3a3a36" stroke-width="1.5"/>
                                <rect x="11" y="34" width="8" height="8" fill="none" stroke="#3a3a36" stroke-width="1.2"/>
                            </svg>
                            <div class="spec-details">
                                <div class="model-code">S 201</div>
                                <div class="rating-text">${this._rating}</div>
                                <div class="voltage-text">~230/400V</div>
                                <div class="ka-box">6000</div>
                            </div>
                        </div>

                        <!-- Tuas Switch Hitam Interaktif -->
                        <div class="toggle-zone" id="toggleArea" title="Klik tuas MCB untuk ON / OFF">
                            <div class="toggle-recess">
                                <div class="abb-lever"></div>
                            </div>
                        </div>

                        <!-- Jendela Indikator Mekanis (Hijau = OFF / Merah = ON) -->
                        <div class="indicator-zone">
                            <div class="status-window"></div>
                        </div>
                    </div>

                    <!-- Terminal Bawah (Load / Output) -->
                    <div class="bottom-section" data-terminal="load">
                        <div class="terminal-hole">
                            <div class="terminal-screw"></div>
                        </div>
                    </div>

                </div>
                `;
            }
        }
        customElements.define('abb-mcb', AbbMCB);


        // =========================================================================
        // LISTENER GLOBAL UNTUK KOMPONEN MCB ABB
        // =========================================================================
        document.addEventListener('breaker-change', (e) => {
            // e.detail berisi:
            // { id: 'mcb1', type: 'MCB', state: 'on'|'off', isConducting: true|false, rating: 'K 16A' }
            console.log('Perubahan status MCB:', e.detail);
        });
    
