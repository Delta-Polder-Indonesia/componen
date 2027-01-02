// <led-bulb-fitting> — lampu LED dengan fiting plafon.
// Terminal sekrup (data-terminal): "center" = kontak tengah (Fasa/L),
// "thread" = ulir (Netral/N). Tanda cetak timbul "L" dan "N" menyatu pada
// bodi plastik fiting di bawah masing-masing baut. Lampu TIDAK bisa
// dinyalakan manual dengan klik: ia menyala hanya bila solver menyatakan
// dialiri arus (setter state/lit adalah keluaran solver, bukan saklar).
// Atribut: state ("on"/"off" — digerakkan solver), watt (label daya), width.
class LedBulbFitting extends HTMLElement {
    static get observedAttributes() {
        return ['state', 'watt', 'width'];
    }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this._state = (this.getAttribute('state') || 'off').toLowerCase(); // 'on' | 'off'
        this._watt = this.getAttribute('watt') || '';
        this._width = this.getAttribute('width') || '190px';
    }

    connectedCallback() {
        this.render();
        this.setupEvents();
        this.updateUI();
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'state') {
            this._state = newValue.toLowerCase();
            this.updateUI();
            return;
        }
        if (name === 'watt') this._watt = newValue;
        if (name === 'width') this._width = newValue;
        this.render();
        this.setupEvents();
        this.updateUI();
    }

    // Properti publik untuk integrasi simulasi rangkaian listrik Anda
    get watt() {
        return this._watt;
    }

    get isLit() {
        return this._state === 'on';
    }

    set lit(val) {
        this.state = val ? 'on' : 'off';
    }

    get state() {
        return this._state;
    }

    set state(val) {
        const next = val === 'on' ? 'on' : 'off';
        if (this._state === next) return;
        this._state = next;
        this.setAttribute('state', next);
        this.updateUI();
        this.dispatchEvent(new CustomEvent('lamp-change', {
            bubbles: true,
            composed: true,
            detail: {
                id: this.id || null,
                state: this._state,
                isLit: this.isLit
            }
        }));
    }

    updateUI() {
        if (!this.shadowRoot) return;
        const isOn = this._state === 'on';
        const bulbUnit = this.shadowRoot.getElementById('bulbUnit');
        if (bulbUnit) {
            bulbUnit.classList.toggle('lit', isOn);
        }
    }

    setupEvents() {
        // Sengaja TIDAK ada klik manual: lampu menyala hanya bila dialiri
        // arus (solver/state luar menggerakkan state). Klik hanya berhenti
        // menyebar agar tidak mengganggu drag komponen.
        const bulbHitbox = this.shadowRoot.getElementById('bulbHitbox');
        if (bulbHitbox) {
            bulbHitbox.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }
    }

    render() {
        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: inline-block;
                width: ${this._width};
                user-select: none;
                -webkit-user-select: none;
                font-family: 'Segoe UI', Arial, sans-serif;
            }

            .lamp-wrapper {
                width: 100%;
                position: relative;
                display: flex;
                flex-direction: column;
                align-items: center;
            }

            svg.lamp-svg {
                width: 100%;
                height: auto;
                overflow: visible;
                display: block;
            }

            /* Terminal sekrup interaktif (untuk sambungan skun kabel) */
            .terminal-hitbox {
                cursor: crosshair;
            }

            .terminal-hitbox:hover circle.screw-ring {
                stroke: #38bdf8;
                stroke-width: 2.2;
            }

            /* Area bohlam (tanpa klik manual — lampu hanya menyala dari arus) */
            .bulb-clickable {
                cursor: default;
            }

            /* Efek Pendaran Cahaya Kuning Hangat saat state="on" */
            .lamp-wrapper .glow-halo {
                opacity: 0;
                transition: opacity 0.18s ease;
            }

            .lamp-wrapper.lit .glow-halo {
                opacity: 1;
            }

            .lamp-wrapper .bulb-glass {
                fill: url(#bulbOffGrad);
                transition: fill 0.18s ease, filter 0.18s ease;
            }

            .lamp-wrapper.lit .bulb-glass {
                fill: url(#bulbOnGrad);
                filter: drop-shadow(0 6px 18px rgba(253, 224, 71, 0.75));
            }

            .lamp-wrapper .bulb-core-glow {
                opacity: 0;
                transition: opacity 0.18s ease;
            }

            .lamp-wrapper.lit .bulb-core-glow {
                opacity: 0.9;
            }

            /* Efek cetakan timbul/molding langsung pada bodi fiting */
            .molded-mark {
                font-family: 'Segoe UI', Arial, sans-serif;
                font-size: 11px;
                font-weight: 800;
                fill: #64748b;
                letter-spacing: 0.4px;
                pointer-events: none;
            }

            .molded-highlight {
                font-family: 'Segoe UI', Arial, sans-serif;
                font-size: 11px;
                font-weight: 800;
                fill: rgba(255, 255, 255, 0.9);
                letter-spacing: 0.4px;
                pointer-events: none;
            }
        </style>

        <div class="lamp-wrapper ${this._state === 'on' ? 'lit' : ''}" id="bulbUnit">
            <svg class="lamp-svg" viewBox="0 0 220 250" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <!-- Gradasi Fiting Plafon Putih -->
                    <linearGradient id="fittingBodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stop-color="#cbd5e1" />
                        <stop offset="22%" stop-color="#f8fafc" />
                        <stop offset="78%" stop-color="#f1f5f9" />
                        <stop offset="100%" stop-color="#94a3b8" />
                    </linearGradient>

                    <!-- Gradasi Leher Bohlam LED -->
                    <linearGradient id="ledNeckGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stop-color="#cbd5e1" />
                        <stop offset="30%" stop-color="#ffffff" />
                        <stop offset="75%" stop-color="#e2e8f0" />
                        <stop offset="100%" stop-color="#94a3b8" />
                    </linearGradient>

                    <!-- Gradasi Kubah Bohlam Saat PADAM (OFF) -->
                    <radialGradient id="bulbOffGrad" cx="38%" cy="35%" r="65%">
                        <stop offset="0%" stop-color="#ffffff" />
                        <stop offset="55%" stop-color="#e2e8f0" />
                        <stop offset="88%" stop-color="#cbd5e1" />
                        <stop offset="100%" stop-color="#94a3b8" />
                    </radialGradient>

                    <!-- Gradasi Kubah Bohlam Saat MENYALA (ON - Kuning Hangat) -->
                    <radialGradient id="bulbOnGrad" cx="42%" cy="40%" r="62%">
                        <stop offset="0%" stop-color="#fefce8" />
                        <stop offset="45%" stop-color="#fef08a" />
                        <stop offset="82%" stop-color="#fde047" />
                        <stop offset="100%" stop-color="#eab308" />
                    </radialGradient>

                    <!-- Halo Cahaya Radial Luar -->
                    <radialGradient id="outerHaloGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="rgba(254, 240, 138, 0.65)" />
                        <stop offset="55%" stop-color="rgba(253, 224, 71, 0.25)" />
                        <stop offset="100%" stop-color="rgba(253, 224, 71, 0)" />
                    </radialGradient>
                </defs>

                <!-- 1. Pendaran Cahaya Luar (Aktif saat ON) -->
                <circle class="glow-halo" cx="110" cy="175" r="88" fill="url(#outerHaloGrad)" />

                <!-- 2. Dudukan Plafon / Fiting Atas -->
                <path d="M 16 14 L 204 14 L 204 34 Q 204 42 195 42 L 156 42 L 156 62 Q 156 68 148 68 L 72 68 Q 64 68 64 62 L 64 42 L 25 42 Q 16 42 16 34 Z"
                      fill="url(#fittingBodyGrad)" stroke="#64748b" stroke-width="1.5" />

                <!-- Blok Dudukan Terminal Abu-abu Gelap di Tengah Atas -->
                <rect x="66" y="14" width="88" height="26" rx="2" fill="#64748b" stroke="#475569" stroke-width="1" />

                <!-- 3. Terminal Sekrup Kiri (Kontak Tengah / Fasa) -->
                <g class="terminal-hitbox" id="term-center" data-terminal="center">
                    <title>Terminal Kiri: Kontak Tengah Fiting (Fasa / L)</title>
                    <circle class="screw-ring" cx="84" cy="26" r="10" fill="#f8fafc" stroke="#1e293b" stroke-width="2" />
                    <line x1="79" y1="21" x2="89" y2="31" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round" />
                    <line x1="89" y1="21" x2="79" y2="31" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round" />
                </g>

                <!-- 4. Terminal Sekrup Kanan (Kontak Ulir / Netral) -->
                <g class="terminal-hitbox" id="term-thread" data-terminal="thread">
                    <title>Terminal Kanan: Kontak Ulir Fiting (Netral / N)</title>
                    <circle class="screw-ring" cx="136" cy="26" r="10" fill="#f8fafc" stroke="#1e293b" stroke-width="2" />
                    <line x1="131" y1="21" x2="141" y2="31" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round" />
                    <line x1="141" y1="21" x2="131" y2="31" stroke="#1e293b" stroke-width="2.2" stroke-linecap="round" />
                </g>

                <!-- Tanda Cetakan Timbul (Embossed) "L" & "N" Menyatu di Bodi Fiting Bawah Baut -->
                <g>
                    <!-- Cetakan L di bawah baut kiri -->
                    <text x="84" y="56.8" text-anchor="middle" class="molded-highlight">L</text>
                    <text x="84" y="56" text-anchor="middle" class="molded-mark">L</text>

                    <!-- Cetakan N di bawah baut kanan -->
                    <text x="136" y="56.8" text-anchor="middle" class="molded-highlight">N</text>
                    <text x="136" y="56" text-anchor="middle" class="molded-mark">N</text>
                </g>

                <!-- 5. Badan Bohlam LED (menyala hanya bila dialiri arus; tanpa klik manual) -->
                <g class="bulb-clickable" id="bulbHitbox">
                    <title>Lampu menyala hanya bila dialiri arus listrik</title>

                    <!-- Ulir Logam E27 Kecil di Puncak Bohlam -->
                    <rect x="93" y="68" width="34" height="8" rx="1.5" fill="#94a3b8" stroke="#475569" stroke-width="1.2" />

                    <!-- Leher Bohlam Kerucut Putih Bertuliskan "LED" -->
                    <path d="M 91 75 L 129 75 L 158 142 Q 110 148 62 142 Z"
                          fill="url(#ledNeckGrad)" stroke="#64748b" stroke-width="1.4" />

                    <!-- Garis Cincin Halus pada Leher Bohlam -->
                    <path d="M 84 92 Q 110 95 136 92" fill="none" stroke="#cbd5e1" stroke-width="1.2" />
                    <path d="M 76 112 Q 110 116 144 112" fill="none" stroke="#cbd5e1" stroke-width="1.2" />

                    <!-- Tulisan "LED" di Tengah Leher Bohlam -->
                    <text x="110" y="114" text-anchor="middle" font-size="14" font-weight="900" fill="#475569" letter-spacing="0.5">LED</text>
                    ${this._watt ? `<text x="110" y="128" text-anchor="middle" font-size="8.5" font-weight="800" fill="#64748b">${this._watt}</text>` : ''}

                    <!-- Kubah Diffuser Bohlam Bulat -->
                    <path class="bulb-glass"
                          d="M 62 142 C 42 178 62 234 110 234 C 158 234 178 178 158 142 Q 110 148 62 142 Z"
                          stroke="#ca8a04" stroke-width="1.3" />

                    <!-- Kilau Putih Halus pada Kaca Bohlam -->
                    <path d="M 73 156 C 63 178 69 204 86 218"
                          fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="5" stroke-linecap="round" />
                </g>
            </svg>
        </div>
        `;
    }
}
customElements.define('led-bulb-fitting', LedBulbFitting);
