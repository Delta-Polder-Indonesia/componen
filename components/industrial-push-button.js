// <industrial-push-button> — diekstrak otomatis dari file demo "Push Button"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <industrial-push-button>
         * Push Button Panel Industri 22mm (seri Schneider Harmony XB4/XB5 style)
         * lengkap dengan bezel krom metalik, kepala tombol cekung, dan contact block
         * transparan (1-2 NC merah / 3-4 NO hijau) dengan sekrup terminal kabel.
         *
         * Mendukung 2 mode pengoperasian di simulasi rangkaian:
         * 1. Tekan & Tahan (Momentary): Menekan tombol akan menutup NO (3-4) & membuka NC (1-2),
         *    dan otomatis membal kembali saat dilepas.
         * 2. Double-Click (Latch / Tahan): Klik 2x pada tombol jika ingin mengunci posisi ditekan
         *    (sangat berguna saat menguji rangkaian tanpa menahan tombol terus-menerus).
         */
        class IndustrialPushButton extends HTMLElement {
            static get observedAttributes() {
                return ['color', 'label', 'contact', 'width'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                this._color = this.getAttribute('color') || 'green';
                this._label = this.getAttribute('label') || (this._color === 'red' ? 'STOP' : 'START');
                this._contact = this.getAttribute('contact') || (this._color === 'red' ? 'nc' : 'no');
                this._width = this.getAttribute('width') || '115px';

                this._isPressed = false;
                this._isLatched = false; // Kunci posisi ditekan saat di-double-click
                this._audioCtx = null;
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
                if (name === 'contact') this._contact = newValue;
                if (name === 'width') this._width = newValue;
                this.render();
                this.setupEvents();
                this.updateUI();
            }

            // Properti status kontak untuk integrasi rangkaian listrik Anda
            get isPressed() {
                return this._isPressed;
            }

            // Status penghantar listrik pada kontak NO (Terminal 3 - 4)
            get isNoClosed() {
                return this._isPressed;
            }

            // Status penghantar listrik pada kontak NC (Terminal 1 - 2)
            get isNcClosed() {
                return !this._isPressed;
            }

            playClickSound(isDown) {
                try {
                    if (!this._audioCtx) {
                        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    }
                    const osc = this._audioCtx.createOscillator();
                    const gain = this._audioCtx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(isDown ? 260 : 340, this._audioCtx.currentTime);
                    osc.frequency.exponentialRampToValueAtTime(isDown ? 95 : 130, this._audioCtx.currentTime + 0.045);

                    gain.gain.setValueAtTime(0.18, this._audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.01, this._audioCtx.currentTime + 0.045);

                    osc.connect(gain);
                    gain.connect(this._audioCtx.destination);
                    osc.start();
                    osc.stop(this._audioCtx.currentTime + 0.05);
                } catch (e) {}
            }

            setPressed(pressedState, emit = true) {
                if (this._isPressed === pressedState) return;
                this._isPressed = pressedState;
                this.playClickSound(pressedState);
                this.updateUI();

                if (emit) {
                    this.dispatchEvent(new CustomEvent('button-change', {
                        bubbles: true,
                        composed: true,
                        detail: {
                            id: this.id || null,
                            label: this._label,
                            isPressed: this._isPressed,
                            noClosed: this.isNoClosed, // Terminal 3 - 4
                            ncClosed: this.isNcClosed  // Terminal 1 - 2
                        }
                    }));
                }
            }

            updateUI() {
                if (!this.shadowRoot) return;
                const cap = this.shadowRoot.getElementById('btnCap');
                const plunger = this.shadowRoot.getElementById('plungerRod');
                const bridge = this.shadowRoot.getElementById('contactBridge');
                const lockBadge = this.shadowRoot.getElementById('lockIndicator');

                if (cap) {
                    if (this._isPressed) {
                        cap.classList.add('pressed');
                    } else {
                        cap.classList.remove('pressed');
                    }
                }

                if (plunger) {
                    plunger.style.transform = this._isPressed ? 'translateY(8px)' : 'translateY(0px)';
                }

                if (bridge) {
                    bridge.style.transform = this._isPressed ? 'translateY(8px)' : 'translateY(0px)';
                }

                if (lockBadge) {
                    lockBadge.style.opacity = this._isLatched ? '1' : '0';
                }
            }

            setupEvents() {
                const cap = this.shadowRoot.getElementById('btnCap');
                if (!cap) return;

                // Tekan tombol (Momentary)
                const handlePressDown = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (this._isLatched) {
                        // Jika sedang terkunci (latch), klik sekali akan melepaskan kunci
                        this._isLatched = false;
                        this.setPressed(false);
                        return;
                    }
                    this.setPressed(true);
                };

                // Lepas tombol (Otomatis membal jika tidak di-latch)
                const handlePressUp = () => {
                    if (this._isPressed && !this._isLatched) {
                        this.setPressed(false);
                    }
                };

                // Double-click untuk mengunci tombol tetap tertekan (Hold Mode untuk testing rangkaian)
                const handleDoubleClick = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this._isLatched = !this._isLatched;
                    this.setPressed(this._isLatched);
                };

                cap.addEventListener('mousedown', handlePressDown);
                cap.addEventListener('touchstart', handlePressDown, { passive: false });
                cap.addEventListener('dblclick', handleDoubleClick);

                window.addEventListener('mouseup', handlePressUp);
                window.addEventListener('touchend', handlePressUp);
            }

            getColorPalette() {
                if (this._color === 'red') {
                    return {
                        base: '#dc2626',
                        light: '#f87171',
                        dark: '#7f1d1d',
                        glow: 'rgba(239, 68, 68, 0.45)',
                        blockTop: '#b91c1c',
                        blockBody: 'rgba(220, 38, 38, 0.22)',
                        term1: '1',
                        term2: '2',
                        typeText: 'NC'
                    };
                }
                if (this._color === 'yellow') {
                    return {
                        base: '#eab308',
                        light: '#fde047',
                        dark: '#854d0e',
                        glow: 'rgba(234, 179, 8, 0.45)',
                        blockTop: '#ca8a04',
                        blockBody: 'rgba(234, 179, 8, 0.22)',
                        term1: '3',
                        term2: '4',
                        typeText: 'NO'
                    };
                }
                // Default: Hijau (START / NO 3-4)
                return {
                    base: '#16a34a',
                    light: '#4ade80',
                    dark: '#14532d',
                    glow: 'rgba(34, 197, 94, 0.45)',
                    blockTop: '#15803d',
                    blockBody: 'rgba(22, 163, 74, 0.22)',
                    term1: '3',
                    term2: '4',
                    typeText: 'NO'
                };
            }

            render() {
                const pal = this.getColorPalette();
                const isNC = this._contact === 'nc';
                const tTop = isNC ? '1' : '3';
                const tBot = isNC ? '2' : '4';
                const contactLabel = isNC ? 'NC' : 'NO';

                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        display: inline-block;
                        width: ${this._width};
                        user-select: none;
                        -webkit-user-select: none;
                        font-family: Arial, Helvetica, sans-serif;
                    }

                    .pb-wrapper {
                        width: 100%;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        position: relative;
                    }

                    /* --- BAGIAN 1: KEPALA PUSH BUTTON & BEZEL KROM 22MM --- */
                    .bezel-outer {
                        width: 86%;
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
                        padding: 8%;
                        box-sizing: border-box;
                        box-shadow: 
                            0 8px 16px rgba(0, 0, 0, 0.6),
                            inset 0 1px 2px rgba(255, 255, 255, 0.9),
                            inset 0 -2px 4px rgba(0, 0, 0, 0.6);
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
                        background: linear-gradient(145deg, #1e293b, #64748b);
                        padding: 5%;
                        box-sizing: border-box;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.85);
                    }

                    /* Kepala Tombol Aktuator (Dapat ditekan) */
                    .btn-cap {
                        width: 100%;
                        height: 100%;
                        border-radius: 50%;
                        background: radial-gradient(circle at 32% 28%, ${pal.light} 0%, ${pal.base} 52%, ${pal.dark} 100%);
                        border: 1.5px solid ${pal.dark};
                        box-shadow: 
                            0 5px 8px rgba(0, 0, 0, 0.75),
                            inset 0 3px 6px rgba(255, 255, 255, 0.45),
                            inset 0 -4px 7px rgba(0, 0, 0, 0.55);
                        display: flex;
                        flex-direction: column;
                        justify-content: center;
                        align-items: center;
                        cursor: pointer;
                        transition: transform 0.06s cubic-bezier(0.2, 0.9, 0.3, 1), box-shadow 0.06s ease, filter 0.12s ease;
                        position: relative;
                    }

                    .btn-cap:hover {
                        filter: brightness(1.06);
                    }

                    /* Posisi Tombol Saat Ditekan Masuk */
                    .btn-cap.pressed {
                        transform: scale(0.91);
                        background: radial-gradient(circle at 50% 50%, ${pal.base} 10%, ${pal.dark} 95%);
                        box-shadow: 
                            0 1px 2px rgba(0, 0, 0, 0.9),
                            inset 0 4px 9px rgba(0, 0, 0, 0.75);
                    }

                    .btn-label {
                        color: #ffffff;
                        font-weight: 800;
                        font-size: 13px;
                        letter-spacing: 0.8px;
                        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.75);
                        pointer-events: none;
                    }

                    /* Indikator kecil saat tombol terkunci (Double-click Hold) */
                    .lock-dot {
                        position: absolute;
                        bottom: 12%;
                        width: 6px;
                        height: 6px;
                        border-radius: 50%;
                        background-color: #fef08a;
                        box-shadow: 0 0 5px #fef08a;
                        opacity: 0;
                        transition: opacity 0.15s ease;
                    }

                    /* --- BAGIAN 2: COLLAR / LEHER DUDUKAN PANEL --- */
                    .mounting-collar {
                        width: 68%;
                        height: 12px;
                        margin-top: -4px;
                        background: linear-gradient(90deg, #334155 0%, #94a3b8 30%, #cbd5e1 50%, #64748b 80%, #1e293b 100%);
                        border-left: 1px solid #0f172a;
                        border-right: 1px solid #0f172a;
                        box-shadow: 0 3px 5px rgba(0, 0, 0, 0.5);
                        z-index: 2;
                    }

                    /* --- BAGIAN 3: CONTACT BLOCK (TERMINAL 1-2 NC / 3-4 NO) --- */
                    .contact-block {
                        width: 82%;
                        background: linear-gradient(180deg, #d1d5db 0%, #9ca3af 100%);
                        border: 1.5px solid #374151;
                        border-radius: 4px;
                        box-shadow: 0 8px 14px rgba(0, 0, 0, 0.55);
                        padding: 4px;
                        box-sizing: border-box;
                        display: flex;
                        flex-direction: column;
                        gap: 4px;
                        position: relative;
                        z-index: 1;
                    }

                    /* Strip Identitas Warna Blok Kontak (Hijau = NO, Merah = NC) */
                    .block-header {
                        width: 100%;
                        background: ${pal.blockTop};
                        color: #ffffff;
                        font-size: 9px;
                        font-weight: 800;
                        padding: 2px 5px;
                        box-sizing: border-box;
                        border-radius: 2px;
                        display: flex;
                        justify-content: space-between;
                        letter-spacing: 0.4px;
                    }

                    /* Area Terminal Sekrup & Jendela Mekanisme Kontak */
                    .terminal-row {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        background: #e5e7eb;
                        border: 1px solid #6b7280;
                        border-radius: 3px;
                        padding: 3px 5px;
                    }

                    .term-num {
                        font-size: 10px;
                        font-weight: 800;
                        color: #1f2937;
                    }

                    /* Sekrup Terminal untuk Menempelkan Kabel Skun */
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

                    /* Jendela Transparan Mekanisme Kontak Internal (Terlihat gerak saat ditekan) */
                    .contact-window {
                        width: 100%;
                        height: 28px;
                        background: #1f2937;
                        border: 1px solid #4b5563;
                        border-radius: 2px;
                        position: relative;
                        overflow: hidden;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                    }

                    /* Kontak Tetap Atas & Bawah */
                    .fixed-contact-top,
                    .fixed-contact-bot {
                        position: absolute;
                        width: 36px;
                        height: 3px;
                        background: #f59e0b; /* Tembaga */
                        border-radius: 1px;
                    }

                    .fixed-contact-top {
                        top: 6px;
                    }

                    .fixed-contact-bot {
                        bottom: 6px;
                    }

                    /* Batang Plunger & Jembatan Kontak Bergerak */
                    .plunger-rod {
                        width: 4px;
                        height: 100%;
                        background: #9ca3af;
                        position: relative;
                        transition: transform 0.06s ease;
                    }

                    .contact-bridge {
                        position: absolute;
                        width: 42px;
                        height: 3.5px;
                        background: #fbbf24;
                        box-shadow: 0 0 4px rgba(251, 191, 36, 0.6);
                        /* Jika NC: menempel di kontak atas saat tidak ditekan; Jika NO: berada di tengah */
                        top: ${isNC ? '8px' : '11px'};
                        transition: transform 0.06s ease;
                    }
                </style>

                <div class="pb-wrapper">
                    <!-- 1. Kepala Tombol & Bezel Krom -->
                    <div class="bezel-outer">
                        <div class="bezel-inner-ring">
                            <div class="btn-cap" id="btnCap" title="Klik & tahan untuk menekan (Double-click untuk kunci posisi ditekan)">
                                <span class="btn-label">${this._label}</span>
                                <span class="lock-dot" id="lockIndicator"></span>
                            </div>
                        </div>
                    </div>

                    <!-- 2. Leher Dudukan -->
                    <div class="mounting-collar"></div>

                    <!-- 3. Blok Kontak Bawah dengan Terminal Sekrup -->
                    <div class="contact-block">
                        <div class="block-header">
                            <span>${tTop}-${tBot}</span>
                            <span>${contactLabel}</span>
                        </div>

                        <!-- Terminal Atas (3 untuk NO / 1 untuk NC) -->
                        <div class="terminal-row" data-terminal="${tTop}">
                            <span class="term-num">${tTop}</span>
                            <div class="screw-terminal" id="term-${tTop}" title="Terminal ${tTop} (${contactLabel})"></div>
                            <span class="term-num">${contactLabel}</span>
                        </div>

                        <!-- Jendela Mekanisme Kontak Tembaga -->
                        <div class="contact-window">
                            ${isNC ? '<div class="fixed-contact-top"></div>' : '<div class="fixed-contact-bot"></div>'}
                            <div class="plunger-rod" id="plungerRod"></div>
                            <div class="contact-bridge" id="contactBridge"></div>
                        </div>

                        <!-- Terminal Bawah (4 untuk NO / 2 untuk NC) -->
                        <div class="terminal-row" data-terminal="${tBot}">
                            <span class="term-num">${tBot}</span>
                            <div class="screw-terminal" id="term-${tBot}" title="Terminal ${tBot} (${contactLabel})"></div>
                            <span class="term-num">${contactLabel}</span>
                        </div>
                    </div>
                </div>
                `;
            }
        }
        customElements.define('industrial-push-button', IndustrialPushButton);


        // =========================================================================
        // CONTOH EVENT LISTENER UNTUK SIMULASI RANGKAIAN KONTROL ANDA
        // =========================================================================
        document.addEventListener('button-change', (e) => {
            // e.detail berisi: { id, label, isPressed, noClosed, ncClosed }
            console.log('Push Button Status:', e.detail);
        });
    
