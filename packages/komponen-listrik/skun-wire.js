// <skun-wire> — diekstrak otomatis dari file demo "Kabel"
// Jangan edit manual: ubah file sumbernya, lalu jalankan
//   python3 tools/extract-components.py
        /**
         * Definisi Custom Web Component: <skun-wire>
         * Kabel listrik NYAF lentur dengan ujung Skun Tembaga Berlapis Timah.
         * Dilengkapi simulasi fisika pegas/gravitasi (Spring-Damper) dan geser badan kabel
         * dengan kompensasi skala bezier 1:1 sehingga tidak melompat saat diklik.
         */
        class SkunWire extends HTMLElement {
            static get observedAttributes() {
                return ['color', 'lug-type', 'x1', 'y1', 'x2', 'y2', 'energized'];
            }

            constructor() {
                super();
                this.attachShadow({ mode: 'open' });
                
                this._color = this.getAttribute('color') || '#dc2626';
                this._lugType = this.getAttribute('lug-type') || 'fork';
                this._x1 = parseFloat(this.getAttribute('x1')) || 150;
                this._y1 = parseFloat(this.getAttribute('y1')) || 150;
                this._x2 = parseFloat(this.getAttribute('x2')) || 420;
                this._y2 = parseFloat(this.getAttribute('y2')) || 220;
                this._energized = this.getAttribute('energized') === 'true';

                // Offset geser manual untuk lengkungan tengah kabel
                this._bendOffset = { x: 0, y: 0 };

                // Variabel fisika kelenturan & ayunan kabel (Spring-Damper Physics)
                this._phys = {
                    cx: (this._x1 + this._x2) / 2,
                    cy: (this._y1 + this._y2) / 2 + 45,
                    vx: 0,
                    vy: 0
                };

                this._draggingMode = null; // 'start' | 'end' | 'bend'
                this._dragStartPointer = { x: 0, y: 0 };
                this._dragStartValue = { x: 0, y: 0 };
                this._animFrame = null;
            }

            connectedCallback() {
                this.render();
                this.setupEvents();
                this.startPhysicsLoop();
            }

            disconnectedCallback() {
                if (this._animFrame) cancelAnimationFrame(this._animFrame);
            }

            attributeChangedCallback(name, oldValue, newValue) {
                if (oldValue === newValue) return;
                if (name === 'color') {
                    this._color = newValue;
                    this.updateAppearance();
                } else if (name === 'lug-type') {
                    this._lugType = newValue;
                    this.render();
                    this.setupEvents();
                } else if (name === 'x1') {
                    this._x1 = parseFloat(newValue);
                } else if (name === 'y1') {
                    this._y1 = parseFloat(newValue);
                } else if (name === 'x2') {
                    this._x2 = parseFloat(newValue);
                } else if (name === 'y2') {
                    this._y2 = parseFloat(newValue);
                } else if (name === 'energized') {
                    this._energized = newValue === 'true';
                    this.updateAppearance();
                }
            }

            get energized() {
                return this._energized;
            }

            set energized(val) {
                const boolVal = Boolean(val);
                this._energized = boolVal;
                this.setAttribute('energized', boolVal ? 'true' : 'false');
                this.updateAppearance();
            }

            get endpoints() {
                return {
                    start: { x: this._x1, y: this._y1 },
                    end: { x: this._x2, y: this._y2 },
                    length: Math.round(Math.hypot(this._x2 - this._x1, this._y2 - this._y1))
                };
            }

            setEndpoints(x1, y1, x2, y2) {
                this._x1 = x1;
                this._y1 = y1;
                this._x2 = x2;
                this._y2 = y2;
            }

            updateAppearance() {
                if (!this.shadowRoot) return;
                const mainWire = this.shadowRoot.getElementById('wireMain');
                const highlightWire = this.shadowRoot.getElementById('wireHighlight');
                const flowWire = this.shadowRoot.getElementById('wireFlow');
                const sleeves = this.shadowRoot.querySelectorAll('.lug-sleeve');

                if (mainWire) mainWire.setAttribute('stroke', this._color);
                if (highlightWire) {
                    highlightWire.setAttribute('stroke', this._color === '#18181b' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.38)');
                }
                sleeves.forEach(s => s.setAttribute('fill', this._color));

                if (flowWire) {
                    flowWire.style.opacity = this._energized ? '1' : '0';
                }
            }

            // Loop animasi fisika kelenturan kabel
            startPhysicsLoop() {
                const step = () => {
                    const dx = this._x2 - this._x1;
                    const dy = this._y2 - this._y1;
                    const dist = Math.hypot(dx, dy);

                    // Kelengkungan gravitasi alami
                    const naturalSag = Math.min(Math.max(dist * 0.24, 30), 110);

                    // Target posisi titik kontrol tengah kabel
                    const targetX = (this._x1 + this._x2) * 0.5 + this._bendOffset.x;
                    const targetY = (this._y1 + this._y2) * 0.5 + naturalSag + this._bendOffset.y;

                    if (this._draggingMode === 'bend') {
                        // Mengikuti langsung target tanpa loncatan atau pegas berlebih saat digeser user
                        this._phys.cx = targetX;
                        this._phys.cy = targetY;
                        this._phys.vx = 0;
                        this._phys.vy = 0;
                    } else {
                        // Simulasi pegas lentur (Spring-Damper) saat ujung skun ditarik/dilepas
                        const stiffness = 0.15;
                        const damping = 0.76;

                        const ax = (targetX - this._phys.cx) * stiffness;
                        const ay = (targetY - this._phys.cy) * stiffness;

                        this._phys.vx = (this._phys.vx + ax) * damping;
                        this._phys.vy = (this._phys.vy + ay) * damping;

                        this._phys.cx += this._phys.vx;
                        this._phys.cy += this._phys.vy;
                    }

                    this.renderGeometry();
                    this._animFrame = requestAnimationFrame(step);
                };
                this._animFrame = requestAnimationFrame(step);
            }

            renderGeometry() {
                if (!this.shadowRoot) return;

                // Hitung arah tangen ujung skun 1 menuju titik lengkung tengah kabel
                const v1x = this._phys.cx - this._x1;
                const v1y = this._phys.cy - this._y1;
                const len1 = Math.hypot(v1x, v1y) || 1;
                const deg1 = Math.atan2(v1y, v1x) * (180 / Math.PI);

                // Hitung arah tangen ujung skun 2 menuju titik lengkung tengah kabel
                const v2x = this._phys.cx - this._x2;
                const v2y = this._phys.cy - this._y2;
                const len2 = Math.hypot(v2x, v2y) || 1;
                const deg2 = Math.atan2(v2y, v2x) * (180 / Math.PI);

                // Titik pangkal keluarnya kabel dari selongsong isolasi skun
                const lugNeck = 32;
                const startNeckX = this._x1 + (v1x / len1) * lugNeck;
                const startNeckY = this._y1 + (v1y / len1) * lugNeck;
                const endNeckX = this._x2 + (v2x / len2) * lugNeck;
                const endNeckY = this._y2 + (v2y / len2) * lugNeck;

                // Titik kontrol Cubic Bezier menggunakan titik tengah lentur (_phys.cx, _phys.cy)
                const cp1x = startNeckX + (this._phys.cx - startNeckX) * 0.65;
                const cp1y = startNeckY + (this._phys.cy - startNeckY) * 0.65;
                const cp2x = endNeckX + (this._phys.cx - endNeckX) * 0.65;
                const cp2y = endNeckY + (this._phys.cy - endNeckY) * 0.65;

                const pathData = `M ${startNeckX.toFixed(1)} ${startNeckY.toFixed(1)} C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${endNeckX.toFixed(1)} ${endNeckY.toFixed(1)}`;

                // Update seluruh layer garis kabel
                ['wireShadow', 'wireOutline', 'wireMain', 'wireHighlight', 'wireFlow', 'wireHitArea'].forEach(id => {
                    const el = this.shadowRoot.getElementById(id);
                    if (el) el.setAttribute('d', pathData);
                });

                // Update posisi & sudut putar kedua kepala skun
                const lug1 = this.shadowRoot.getElementById('lugStart');
                const lug2 = this.shadowRoot.getElementById('lugEnd');
                if (lug1) {
                    lug1.setAttribute('transform', `translate(${this._x1.toFixed(1)}, ${this._y1.toFixed(1)}) rotate(${deg1.toFixed(1)})`);
                }
                if (lug2) {
                    lug2.setAttribute('transform', `translate(${this._x2.toFixed(1)}, ${this._y2.toFixed(1)}) rotate(${deg2.toFixed(1)})`);
                }
            }

            setupEvents() {
                const lugStart = this.shadowRoot.getElementById('lugStart');
                const lugEnd = this.shadowRoot.getElementById('lugEnd');
                const wireHit = this.shadowRoot.getElementById('wireHitArea');

                const startDrag = (mode, e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const pt = this.getPointerPos(e);
                    this._draggingMode = mode;
                    this._dragStartPointer = { x: pt.x, y: pt.y };

                    if (mode === 'start') {
                        this._dragStartValue = { x: this._x1, y: this._y1 };
                        lugStart.classList.add('grabbing');
                    } else if (mode === 'end') {
                        this._dragStartValue = { x: this._x2, y: this._y2 };
                        lugEnd.classList.add('grabbing');
                    } else if (mode === 'bend') {
                        // Kunci posisi bendOffset awal tepat saat diklik agar tidak terjadi loncatan koordinat
                        const dx = this._x2 - this._x1;
                        const dy = this._y2 - this._y1;
                        const dist = Math.hypot(dx, dy);
                        const naturalSag = Math.min(Math.max(dist * 0.24, 30), 110);

                        // Sinkronkan _bendOffset dengan posisi visual aktual kabel saat diklik
                        this._bendOffset = {
                            x: this._phys.cx - (this._x1 + this._x2) * 0.5,
                            y: this._phys.cy - ((this._y1 + this._y2) * 0.5 + naturalSag)
                        };
                        this._dragStartValue = { x: this._bendOffset.x, y: this._bendOffset.y };
                    }

                    this.style.zIndex = '100';
                };

                const onMove = (e) => {
                    if (!this._draggingMode) return;
                    const pt = this.getPointerPos(e);
                    const deltaX = pt.x - this._dragStartPointer.x;
                    const deltaY = pt.y - this._dragStartPointer.y;

                    if (this._draggingMode === 'start') {
                        this._x1 = this._dragStartValue.x + deltaX;
                        this._y1 = this._dragStartValue.y + deltaY;
                    } else if (this._draggingMode === 'end') {
                        this._x2 = this._dragStartValue.x + deltaX;
                        this._y2 = this._dragStartValue.y + deltaY;
                    } else if (this._draggingMode === 'bend') {
                        // Faktor 2.0 membuat titik lengkung tengah kurva Bezier bergerak tepat 1:1 mengikuti kursor
                        this._bendOffset.x = this._dragStartValue.x + deltaX * 2.0;
                        this._bendOffset.y = this._dragStartValue.y + deltaY * 2.0;
                    }

                    this.dispatchEvent(new CustomEvent('wire-drag', {
                        bubbles: true,
                        composed: true,
                        detail: {
                            id: this.id || null,
                            activeHandle: this._draggingMode,
                            ...this.endpoints
                        }
                    }));
                };

                const onEnd = () => {
                    if (!this._draggingMode) return;
                    const releasedHandle = this._draggingMode;
                    this._draggingMode = null;
                    lugStart.classList.remove('grabbing');
                    lugEnd.classList.remove('grabbing');
                    this.style.zIndex = '10';

                    this.dispatchEvent(new CustomEvent('wire-drop', {
                        bubbles: true,
                        composed: true,
                        detail: {
                            id: this.id || null,
                            releasedHandle,
                            ...this.endpoints
                        }
                    }));
                };

                // Tarik ujung skun 1
                lugStart.addEventListener('mousedown', (e) => startDrag('start', e));
                lugStart.addEventListener('touchstart', (e) => startDrag('start', e), { passive: false });

                // Tarik ujung skun 2
                lugEnd.addEventListener('mousedown', (e) => startDrag('end', e));
                lugEnd.addEventListener('touchstart', (e) => startDrag('end', e), { passive: false });

                // Geser lengkungan badan kabel secara langsung
                wireHit.addEventListener('mousedown', (e) => startDrag('bend', e));
                wireHit.addEventListener('touchstart', (e) => startDrag('bend', e), { passive: false });

                // Double-click pada badan kabel untuk mereset lengkungan manual ke posisi gravitasi alami
                wireHit.addEventListener('dblclick', () => {
                    this._bendOffset = { x: 0, y: 0 };
                });

                window.addEventListener('mousemove', onMove);
                window.addEventListener('touchmove', onMove, { passive: false });
                window.addEventListener('mouseup', onEnd);
                window.addEventListener('touchend', onEnd);
            }

            getPointerPos(e) {
                if (e.touches && e.touches.length > 0) {
                    return { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }
                return { x: e.clientX, y: e.clientY };
            }

            getLugSVGTemplate() {
                const isRing = this._lugType === 'ring';
                const metalHead = isRing
                    ? `
                        <path d="M -8 -7.5 L 14 -5.5 L 14 5.5 L -8 7.5 A 8.5 8.5 0 1 1 -8 -7.5 Z" 
                              fill="url(#metalGrad)" stroke="#525866" stroke-width="1.1"/>
                        <circle cx="-6" cy="0" r="4.2" fill="#1e2229" stroke="#475569" stroke-width="1"/>
                      `
                    : `
                        <path d="M -11 -7.5 L 2 -7.5 C 7 -7.5 10 -5.5 14 -5.5 L 14 5.5 C 10 5.5 7 7.5 2 7.5 L -11 7.5 L -11 4.2 L -3 4.2 A 4.2 4.2 0 0 0 -3 -4.2 L -11 -4.2 Z" 
                              fill="url(#metalGrad)" stroke="#525866" stroke-width="1.1" stroke-linejoin="round"/>
                      `;

                return `
                    <g transform="translate(2, 4)" opacity="0.45">
                        <rect x="12" y="-6.5" width="22" height="13" rx="3" fill="#000"/>
                        <circle cx="-4" cy="0" r="7.5" fill="#000"/>
                    </g>
                    ${metalHead}
                    <line x1="10" y1="-4.5" x2="10" y2="4.5" stroke="#64748b" stroke-width="1"/>
                    <rect class="lug-sleeve" x="13" y="-6.2" width="21" height="12.4" rx="2.5" 
                          fill="${this._color}" stroke="#111827" stroke-width="1.1"/>
                    <rect x="14.5" y="-4.3" width="18" height="2.6" rx="1.2" fill="rgba(255,255,255,0.34)"/>
                    <rect x="31" y="-6.5" width="3.5" height="13" rx="1" fill="rgba(0,0,0,0.28)"/>
                `;
            }

            render() {
                const highlightStroke = this._color === '#18181b' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.38)';

                this.shadowRoot.innerHTML = `
                <style>
                    :host {
                        position: fixed;
                        inset: 0;
                        pointer-events: none;
                        z-index: 10;
                    }

                    svg {
                        width: 100%;
                        height: 100%;
                        overflow: visible;
                    }

                    .lug-handle {
                        pointer-events: auto;
                        cursor: grab;
                        transition: filter 0.15s ease;
                    }

                    .lug-handle:hover {
                        filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.55));
                    }

                    .lug-handle.grabbing {
                        cursor: grabbing;
                        filter: drop-shadow(0 0 10px rgba(56, 189, 248, 0.85));
                    }

                    .wire-body-hit {
                        pointer-events: stroke;
                        cursor: grab;
                    }

                    .wire-body-hit:active {
                        cursor: grabbing;
                    }

                    @keyframes currentFlow {
                        to {
                            stroke-dashoffset: -28;
                        }
                    }

                    #wireFlow {
                        animation: currentFlow 0.55s linear infinite;
                        transition: opacity 0.2s ease;
                    }
                </style>

                <svg>
                    <defs>
                        <linearGradient id="metalGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#f8fafc"/>
                            <stop offset="35%" stop-color="#cbd5e1"/>
                            <stop offset="70%" stop-color="#94a3b8"/>
                            <stop offset="100%" stop-color="#e2e8f0"/>
                        </linearGradient>
                    </defs>

                    <!-- 1. Bayangan Kabel -->
                    <path id="wireShadow" fill="none" stroke="rgba(0,0,0,0.52)" stroke-width="9" stroke-linecap="round" transform="translate(3, 6)"/>

                    <!-- 2. Outline Luar Isolasi -->
                    <path id="wireOutline" fill="none" stroke="#0f172a" stroke-width="9.5" stroke-linecap="round"/>

                    <!-- 3. Warna Utama Kabel -->
                    <path id="wireMain" fill="none" stroke="${this._color}" stroke-width="7.5" stroke-linecap="round"/>

                    <!-- 4. Kilau Silinder 3D -->
                    <path id="wireHighlight" fill="none" stroke="${highlightStroke}" stroke-width="2.2" stroke-linecap="round" transform="translate(0, -1.6)"/>

                    <!-- 5. Animasi Aliran Arus Listrik -->
                    <path id="wireFlow" fill="none" stroke="#fef08a" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 8" style="opacity: ${this._energized ? '1' : '0'};"/>

                    <!-- 6. Area Sentuh Badan Kabel (Langsung bisa diklik & digeser ke segala arah tanpa titik) -->
                    <path id="wireHitArea" class="wire-body-hit" fill="none" stroke="transparent" stroke-width="22" stroke-linecap="round"/>

                    <!-- 7. Ujung Skun 1 -->
                    <g id="lugStart" class="lug-handle">
                        ${this.getLugSVGTemplate()}
                    </g>

                    <!-- 8. Ujung Skun 2 -->
                    <g id="lugEnd" class="lug-handle">
                        ${this.getLugSVGTemplate()}
                    </g>
                </svg>
                `;
            }
        }
        customElements.define('skun-wire', SkunWire);
    
