// <industrial-pilot-lamp> — diekstrak otomatis dari file demo "Pilot Lamp"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <industrial-pilot-lamp>
         * Pilot Lamp LED Panel Industri 22mm (seri Schneider Harmony XB4/XB5 style)
         * lengkap dengan bezel krom, lensa difuser bermotif prisma/fresnel,
         * bodi bawah dengan terminal sekrup X1 (Fasa) dan X2 (Netral).
         *
         * Cara integrasi ke rangkaian listrik:
         * - Di logika rangkaian Anda, aktifkan lampu saat terminal X1 dan X2 mendapat tegangan:
         *   document.getElementById('lamp_run').lit = true; // atau .setLit(true)
         * - Lampu TIDAK bisa diklik manual: menyala hanya bila dialiri arus.
         */
        class IndustrialPilotLamp extends HTMLElement {
            static get observedAttributes() {
                return ['color', 'label', 'voltage', 'lit', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._color = this.getAttribute('color') || 'green';
                this._label = this.getAttribute('label') || 'RUN';
                this._voltage = this.getAttribute('voltage') || '220V AC';
                this._lit = this.getAttribute('lit') === 'true';
                this._width = this.getAttribute('width') || '105px';
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'color') this._color = newValue;
                if (name === 'label') this._label = newValue;
                if (name === 'voltage') this._voltage = newValue;
                if (name === 'lit') {
                    this._lit = newValue === 'true';
                    this.updateUI();
                    return;
                }
                if (name === 'width') this._width = newValue;
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            // Getter & Setter untuk mengontrol nyala lampu dari simulasi kabel X1-X2 Anda
            get lit() {
                return this._lit;
            }

            set lit(val) {
                const boolVal = Boolean(val);
                if (this._lit === boolVal) return;
                this._lit = boolVal;
                this.setAttribute('lit', boolVal ? 'true' : 'false');
                this.updateUI();

                this.dispatchEvent(new CustomEvent('lamp-change', {
                    bubbles: true,
                    composed: true,
                    detail: {
                        id: this.id || null,
                        label: this._label,
                        color: this._color,
                        lit: this._lit
                    }
                }));
            }

            setLit(val) {
                this.lit = val;
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const lens = this.shadowRoot.getElementById('lampLens');
                const coreGlow = this.shadowRoot.getElementById('ledCore');
                const ledIcon = this.shadowRoot.getElementById('ledStatusText');

                if (lens) {
                    if (this._lit) {
                        lens.classList.add('is-lit');
                    } else {
                        lens.classList.remove('is-lit');
                    }
                }

                if (coreGlow) {
                    coreGlow.style.opacity = this._lit ? '1' : '0';
                }

                if (ledIcon) {
                    ledIcon.textContent = this._lit ? 'ON' : 'OFF';
                    ledIcon.style.color = this._lit ? '#fef08a' : '#4b5563';
                }
            }

            setupEvents() {
                const lens = this.shadowRoot.getElementById('lampLens');
                if (!lens) return;

                // Sengaja TIDAK ada klik manual: lampu menyala hanya bila
                // dialiri arus (lit digerakkan solver). Klik hanya berhenti
                // menyebar agar tidak mengganggu drag komponen.
                lens.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                });
            }

            getColorPalette() {
                switch (this._color) {
                    case 'red':
                        return {
                            offBase: '#7f1d1d',
                            offEdge: '#450a0a',
                            onCore: '#ffffff',
                            onMid: '#ff4d4d',
                            onOuter: '#dc2626',
                            glow: 'rgba(239, 68, 68, 0.9)',
                            outerHalo: 'rgba(239, 68, 68, 0.45)',
                            strip: '#b91c1c'
                        };
                    case 'yellow':
                    case 'amber':
                        return {
                            offBase: '#854d0e',
                            offEdge: '#422006',
                            onCore: '#ffffff',
                            onMid: '#fde047',
                            onOuter: '#eab308',
                            glow: 'rgba(250, 204, 21, 0.9)',
                            outerHalo: 'rgba(234, 179, 8, 0.45)',
                            strip: '#ca8a04'
                        };
                    case 'blue':
                        return {
                            offBase: '#1e3a8a',
                            offEdge: '#172554',
                            onCore: '#ffffff',
                            onMid: '#60a5fa',
                            onOuter: '#2563eb',
                            glow: 'rgba(59, 130, 246, 0.9)',
                            outerHalo: 'rgba(37, 99, 235, 0.45)',
                            strip: '#1d4ed8'
                        };
                    case 'green':
                    default:
                        return {
                            offBase: '#14532d',
                            offEdge: '#052e16',
                            onCore: '#ffffff',
                            onMid: '#4ade80',
                            onOuter: '#16a34a',
                            glow: 'rgba(34, 197, 94, 0.9)',
                            outerHalo: 'rgba(22, 163, 74, 0.45)',
                            strip: '#15803d'
                        };
                }
            }

            render() {
                const pal = this.getColorPalette();

                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-user-select: none;
                        font-family: Arial, Helvetica, sans-serif;
                    }

                    .pl-wrapper {
                        width: 100%;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        position: relative;
                    }

                    /* --- BAGIAN 1: BEZEL KROM 22MM & LENSA FRESNEL PILOT LAMP --- */
                    .bezel-outer {
                        width: 84%;
                        aspect-ratio: 1 / 1;
                        border-radius: 50%;
                        background: conic-gradient(
                            from 135deg,
                            #f8fafc 0deg,
                            #94a3b8 55deg,
                            #334155 120deg,
                            #cbd5e1 180deg,
                            #475569 250deg,
                            #f1f5f9 320deg,
                            #f8fafc 360deg
                        );
                        padding: 8.5%;
                        box-sizing: border-box;
                        box-shadow: 
                            0 8px 16px rgba(0, 0, 0, 0.65),
                            inset 0 1px 2px rgba(255, 255, 255, 0.9),
                            inset 0 -2px 4px rgba(0, 0, 0, 0.65);
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        position: relative;
                        z-index: 3;
                    }

                    .bezel-inner-ring {
                        width: 100%;
                        height: 100%;
                        border-radius: 50%;
                        background: #0f172a;
                        padding: 4%;
                        box-sizing: border-box;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }

                    /* Lensa Kubah Pilot Lamp */
                    .lamp-lens {
                        width: 100%;
                        height: 100%;
                        border-radius: 50%;
                        position: relative;
                        overflow: hidden;
                        cursor: default;
                        background: radial-gradient(circle at 38% 35%, ${pal.offBase} 0%, ${pal.offEdge} 95%);
                        box-shadow: 
                            inset 0 3px 8px rgba(255, 255, 255, 0.25),
                            inset 0 -5px 10px rgba(0, 0, 0, 0.85);
                        transition: box-shadow 0.15s ease, background 0.15s ease;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }

                    /* Tekstur Cincin Fresnel / Prisma di dalam Lensa Pilot Lamp */
                    .fresnel-rings {
                        position: absolute;
                        inset: 0;
                        border-radius: 50%;
                        background-image: 
                            repeating-radial-gradient(
                                circle at 50% 50%,
                                transparent 0px,
                                transparent 3px,
                                rgba(0, 0, 0, 0.22) 4px,
                                rgba(255, 255, 255, 0.14) 5px
                            ),
                            repeating-conic-gradient(
                                from 0deg,
                                rgba(255, 255, 255, 0.06) 0deg 10deg,
                                rgba(0, 0, 0, 0.08) 10deg 20deg
                            );
                        pointer-events: none;
                        z-index: 2;
                    }

                    /* Kilau Kaca Cembung */
                    .glass-glare {
                        position: absolute;
                        top: 8%;
                        left: 14%;
                        width: 48%;
                        height: 28%;
                        border-radius: 50%;
                        background: linear-gradient(180deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0) 100%);
                        transform: rotate(-28deg);
                        pointer-events: none;
                        z-index: 4;
                    }

                    /* Inti Cahaya LED saat Menyala */
                    .led-core {
                        position: absolute;
                        inset: 0;
                        border-radius: 50%;
                        background: radial-gradient(circle at 50% 50%, ${pal.onCore} 0%, ${pal.onMid} 42%, ${pal.onOuter} 85%);
                        opacity: 0;
                        transition: opacity 0.14s ease;
                        z-index: 1;
                    }

                    /* Efek Pendaran Cahaya Keluar saat Menyala */
                    .lamp-lens.is-lit {
                        box-shadow: 
                            0 0 18px ${pal.glow},
                            0 0 36px ${pal.outerHalo},
                            inset 0 0 12px #ffffff;
                    }

                    .lens-label {
                        position: relative;
                        z-index: 5;
                        font-size: 11px;
                        font-weight: 800;
                        letter-spacing: 0.6px;
                        color: rgba(255, 255, 255, 0.72);
                        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
                        pointer-events: none;
                    }

                    .lamp-lens.is-lit .lens-label {
                        color: #ffffff;
                        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
                    }

                    /* --- BAGIAN 2: COLLAR DUDUKAN PANEL --- */
                    .mounting-collar {
                        width: 64%;
                        height: 11px;
                        margin-top: -4px;
                        background: linear-gradient(90deg, #334155 0%, #94a3b8 30%, #cbd5e1 50%, #64748b 80%, #1e293b 100%);
                        border-left: 1px solid #0f172a;
                        border-right: 1px solid #0f172a;
                        box-shadow: 0 3px 5px rgba(0, 0, 0, 0.5);
                        z-index: 2;
                    }

                    /* --- BAGIAN 3: BODI MODUL LED & TERMINAL X1 - X2 --- */
                    .lamp-body {
                        width: 80%;
                        background: linear-gradient(180deg, #d1d5db 0%, #9ca3af 100%);
                        border: 1.5px solid #374151;
                        border-radius: 4px;
                        box-shadow: 0 8px 14px rgba(0, 0, 0, 0.55);
                        padding: 4px;
                        box-sizing: border-box;
                        display: flex;
                        flex-direction: column;
                        gap: 4px;
                        z-index: 1;
                    }

                    .body-header {
                        width: 100%;
                        background: ${pal.strip};
                        color: #ffffff;
                        font-size: 8.5px;
                        font-weight: 800;
                        padding: 2px 5px;
                        box-sizing: border-box;
                        border-radius: 2px;
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                    }

                    /* Terminal Sekrup X1 dan X2 */
                    .terminal-row {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        background: #e5e7eb;
                        border: 1px solid #6b7280;
                        border-radius: 3px;
                        padding: 3px 6px;
                    }

                    .term-id {
                        font-size: 10px;
                        font-weight: 800;
                        color: #1f2937;
                    }

                    .term-pol {
                        font-size: 8.5px;
                        font-weight: 700;
                        color: #4b5563;
                    }

                    .screw-terminal {
                        width: 18px;
                        height: 18px;
                        border-radius: 50%;
                        background: radial-gradient(circle at 35% 35%, #f3f4f6 0%, #9ca3af 60%, #4b5563 100%);
                        border: 1.5px solid #1f2937;
                        box-shadow: inset 0 1px 2px rgba(255,255,255,0.8), 0 1px 2px rgba(0,0,0,0.4);
                        position: relative;
                        cursor: crosshair;
                    }

                    .screw-terminal::before,
                    .screw-terminal::after {
                        content: '';
                        position: absolute;
                        background: #374151;
                        top: 50%;
                        left: 50%;
                        transform: translate(-50%, -50%);
                    }

                    .screw-terminal::before {
                        width: 11px;
                        height: 2px;
                    }

                    .screw-terminal::after {
                        width: 2px;
                        height: 11px;
                    }

                    /* Info Tegangan & Status Internal */
                    .spec-footer {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        padding: 1px 3px;
                        font-size: 8px;
                        font-weight: 700;
                        color: #374151;
                    }
                </style>

                <div class="pl-wrapper">
                    <!-- 1. Kepala Bezel Krom & Lensa Pilot Lamp -->
                    <div class="bezel-outer">
                        <div class="bezel-inner-ring">
                            <div class="lamp-lens" id="lampLens" title="Lampu menyala hanya bila dialiri arus listrik">
                                <div class="led-core" id="ledCore"></div>
                                <div class="fresnel-rings"></div>
                                <div class="glass-glare"></div>
                                <span class="lens-label">${this._label}</span>
                            </div>
                        </div>
                    </div>

                    <!-- 2. Leher Dudukan Panel -->
                    <div class="mounting-collar"></div>

                    <!-- 3. Modul Bodi & Terminal Sekrup X1 - X2 -->
                    <div class="lamp-body">
                        <div class="body-header">
                            <span>LED</span>
                            <span>${this._voltage}</span>
                        </div>

                        <!-- Terminal X1 (Fasa / Positif) -->
                        <div class="terminal-row" data-terminal="X1">
                            <span class="term-id">X1</span>
                            <div class="screw-terminal" id="term-X1" title="Terminal X1 (L / +)"></div>
                            <span class="term-pol">L/+</span>
                        </div>

                        <!-- Terminal X2 (Netral / Negatif) -->
                        <div class="terminal-row" data-terminal="X2">
                            <span class="term-id">X2</span>
                            <div class="screw-terminal" id="term-X2" title="Terminal X2 (N / -)"></div>
                            <span class="term-pol">N/-</span>
                        </div>

                        <div class="spec-footer">
                            <span>X1-X2</span>
                            <span id="ledStatusText">OFF</span>
                        </div>
                    </div>
                </div>
                `;
            }
        }
        customElements.define('industrial-pilot-lamp', IndustrialPilotLamp);
    
