/**
 * <rotary-value-dial> — dial putar penyetel angka untuk kanvas simulator.
 *
 * Diadopsi dari HTML contoh pengguna (komponen Web mandiri), dengan
 * upgrade integrasi repo: listener window diikat sekali dan dilepas di
 * disconnectedCallback, nilai 0 dipertahankan (bukan jatuh ke default).
 *
 * Cara pakai:
 *   <rotary-value-dial value="12" unit="V" size="180px"></rotary-value-dial>
 *   - value : nilai awal (default 12)
 *   - unit  : satuan teks tengah ("V", "A", "s", "W", "kVA", ...)
 *   - size  : ukuran komponen (default "220px")
 * Event 'dial-change' (bubbles+composed) setiap penanda digeser, angka
 * diklik, atau tombol +/- ditekan:
 *   e.detail = { id, value: number, unit: string, formatted: string }
 *
 * Model nilai: satu digit terdepan 1..9 × pengali dekade (10^n). Penanda
 * kuning bisa diseret memutar (langkah halus 0,1 digit); tombol −/+ dan
 * klik angka melompat dalam skala yang sama. Nilai 0 boleh ditampilkan
 * (posisi penanda kembali ke digit 1), tetapi setter programatik tetap
 * menolak nilai ≤ 0 — perubahan dari luar memakai atribut `value`.
 */
(function () {
    'use strict';

    class RotaryValueDial extends HTMLElement {
        static get observedAttributes() {
            return ['value', 'unit', 'size', 'mode'];
        }

        constructor() {
            super();
            this.attachShadow({ mode: 'open' });
            const nilaiAwal = parseFloat(this.getAttribute('value'));
            this._value = Number.isFinite(nilaiAwal) ? nilaiAwal : 12;
            this._unit = this.getAttribute('unit') || 'V';
            this._size = this.getAttribute('size') || '220px';
            this._mode = this.getAttribute('mode') || 'value';

            // Menentukan pengali (decade multiplier) dan angka aktif (1..9) dari nilai awal
            this._syncStateFromValue(this._value);
            this._isDragging = false;
            this._windowEventsBound = false;

            // Handler window diikat sekali (bukan tiap render) agar tidak
            // menumpuk listener; dilepas di disconnectedCallback.
            this._onWindowMove = (e) => {
                if (!this._isDragging) return;
                const pt = e.touches ? e.touches[0] : e;
                if (!pt) return;
                this._applyAngleSelection(this._angleFromEvent(pt.clientX, pt.clientY));
            };
            this._onWindowUp = () => {
                this._isDragging = false;
            };
        }

        _syncStateFromValue(val) {
            const absVal = Math.max(0.001, Math.abs(val) || 1);
            const exp = Math.floor(Math.log10(absVal));
            this._multiplier = Math.pow(10, exp);
            // Ambil angka terdepan (1..9), misal 12 -> 1 (multiplier 10)
            const leading = Math.round(absVal / this._multiplier);
            this._digit = Math.min(9, Math.max(1, leading));
        }

        connectedCallback() {
            this.render();
            this.setupEvents();
            this.updateVisuals();
        }

        disconnectedCallback() {
            if (this._windowEventsBound) {
                window.removeEventListener('mousemove', this._onWindowMove);
                window.removeEventListener('touchmove', this._onWindowMove);
                window.removeEventListener('mouseup', this._onWindowUp);
                window.removeEventListener('touchend', this._onWindowUp);
                this._windowEventsBound = false;
            }
            this._isDragging = false;
        }

        attributeChangedCallback(name, oldVal, newVal) {
            if (oldVal === newVal) return;
            if (name === 'value') {
                const num = parseFloat(newVal);
                if (Number.isFinite(num)) {
                    this._value = num;
                    this._syncStateFromValue(this._value);
                }
            }
            if (name === 'unit') this._unit = newVal;
            if (name === 'size') this._size = newVal;
            if (name === 'mode') this._mode = newVal || 'value';
            if (this.shadowRoot.innerHTML) {
                this.render();
                this.setupEvents();
                this.updateVisuals();
            }
        }

        get value() {
            return this._value;
        }

        set value(val) {
            const num = parseFloat(val);
            if (isNaN(num)) return;
            if (this._mode === 'direction') {
                // Mode arah menerima 0° (ke atas) dan dinormalisasi 0..360;
                // setter tidak boleh menolak 0 seperti mode nilai.
                this._value = ((num % 360) + 360) % 360;
                this.updateVisuals();
                return;
            }
            if (num > 0) {
                this._value = num;
                this._syncStateFromValue(num);
                this.updateVisuals();
            }
        }

        // Sudut untuk tiap angka 1..9 (9 berada tepat di jam 12 = -90 derajat, 1 di -50 derajat, dst. tiap +40 derajat)
        _getAngleForDigit(digit) {
            // Urutan melingkar searah jarum jam mulai dari puncak atas: 9, 1, 2, 3, 4, 5, 6, 7, 8
            const indexFromTop = digit === 9 ? 0 : digit;
            return -90 + indexFromTop * 40;
        }

        _formatNumber(num) {
            // Hindari galat floating point seperti 1.2000000000000002
            const clean = Number(num.toPrecision(6));
            return String(clean);
        }

        _emitChange() {
            const formatted = `${this._formatNumber(this._value)} ${this._unit}`.trim();
            this.dispatchEvent(new CustomEvent('dial-change', {
                bubbles: true,
                composed: true,
                detail: {
                    id: this.id || null,
                    value: this._value,
                    unit: this._unit,
                    formatted
                }
            }));
        }

        render() {
            if (this._mode === 'direction') {
                this.shadowRoot.innerHTML = `
                    <style>
                        :host { display:inline-block; width:${this._size}; height:${this._size}; user-select:none; -webkit-user-select:none; touch-action:none; }
                        svg { width:100%; height:100%; display:block; overflow:visible; }
                        .direction-hit { cursor:pointer; }
                        .direction-hit text { fill:#7f858d; font:400 24px 'Segoe UI',Arial,sans-serif; }
                        .direction-hit.aktif text { fill:#b7b315; font-weight:700; }
                        .scale-btn { cursor:pointer; }
                        .scale-btn:hover circle { fill:#2f3339; }
                        .yellow-pointer-group { cursor:grab; }
                        .yellow-pointer-group:active { cursor:grabbing; }
                    </style>
                    <svg id="dialSvg" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg">
                        <g class="scale-btn" id="btnMinus" transform="translate(110,23)">
                            <circle cx="0" cy="0" r="20" fill="#23262b"/>
                            <rect x="-11.5" y="-2.2" width="23" height="4.4" rx=".6" fill="#7c828a"/>
                        </g>
                        <g class="scale-btn" id="btnPlus" transform="translate(201,134)">
                            <circle cx="0" cy="0" r="20" fill="#23262b"/>
                            <rect x="-11.5" y="-2.2" width="23" height="4.4" rx=".6" fill="#7c828a"/>
                            <rect x="-2.2" y="-11.5" width="4.4" height="23" rx=".6" fill="#7c828a"/>
                        </g>
                        <circle id="outerRing" cx="110" cy="118" r="75" fill="#26292e"/>
                        <circle cx="110" cy="118" r="36" fill="#17191d"/>
                        <text id="centerValueText" x="110" y="118" text-anchor="middle" dominant-baseline="central"
                            font-family="'Segoe UI',Arial,sans-serif" font-size="14.5" font-weight="500" fill="#828890">0°</text>
                        <g class="direction-hit" data-angle="0" transform="translate(110 49)"><circle r="17" fill="transparent"/><text text-anchor="middle" dominant-baseline="central">↑</text></g>
                        <g class="direction-hit" data-angle="90" transform="translate(179 118)"><circle r="17" fill="transparent"/><text text-anchor="middle" dominant-baseline="central">→</text></g>
                        <g class="direction-hit" data-angle="180" transform="translate(110 187)"><circle r="17" fill="transparent"/><text text-anchor="middle" dominant-baseline="central">↓</text></g>
                        <g class="direction-hit" data-angle="270" transform="translate(41 118)"><circle r="17" fill="transparent"/><text text-anchor="middle" dominant-baseline="central">←</text></g>
                        <g id="yellowPointerGroup" class="yellow-pointer-group" transform="translate(110 118) rotate(-90)">
                            <circle cx="94" cy="0" r="26" fill="transparent"/>
                            <polygon points="75,0 113,-21 113,21" fill="#b7b315"/>
                        </g>
                    </svg>`;
                return;
            }
            // Hitung koordinat angka 1..9 di cincin luar
            const cx = 110;
            const cy = 118;
            const digitRadius = 56;
            const order = [9, 1, 2, 3, 4, 5, 6, 7, 8];

            let digitsSVG = '';
            order.forEach((num) => {
                const deg = this._getAngleForDigit(num);
                const rad = (deg * Math.PI) / 180;
                const x = cx + digitRadius * Math.cos(rad);
                const y = cy + digitRadius * Math.sin(rad);
                digitsSVG += `
                    <g class="digit-hit" data-digit="${num}" style="cursor: pointer;">
                        <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="15" fill="transparent" />
                        <text class="digit-text" data-digit-label="${num}"
                              x="${x.toFixed(2)}" y="${y.toFixed(2)}"
                              text-anchor="middle" dominant-baseline="central"
                              font-family="'Segoe UI', Arial, sans-serif"
                              font-size="18.5" font-weight="400"
                              fill="#7f858d">${num}</text>
                    </g>
                `;
            });

            this.shadowRoot.innerHTML = `
            <style>
                :host {
                    display: inline-block;
                    width: ${this._size};
                    height: ${this._size};
                    user-select: none;
                    -webkit-user-select: none;
                    touch-action: none;
                }

                svg {
                    width: 100%;
                    height: 100%;
                    display: block;
                    overflow: visible;
                }

                .scale-btn {
                    cursor: pointer;
                }

                .scale-btn:hover circle {
                    fill: #2f3339;
                }

                .scale-btn:active circle {
                    fill: #3a3f47;
                }

                .yellow-pointer-group {
                    cursor: grab;
                }

                .yellow-pointer-group:active {
                    cursor: grabbing;
                }
            </style>

            <svg id="dialSvg" viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg">
                <!-- 1. TOMBOL MINUS (-) DI PUNCAK ATAS -->
                <g class="scale-btn" id="btnMinus" transform="translate(110, 23)">
                    <circle cx="0" cy="0" r="20" fill="#23262b" />
                    <rect x="-11.5" y="-2.2" width="23" height="4.4" rx="0.6" fill="#7c828a" />
                </g>

                <!-- 2. TOMBOL PLUS (+) DI SISI KANAN BAWAH -->
                <g class="scale-btn" id="btnPlus" transform="translate(201, 134)">
                    <circle cx="0" cy="0" r="20" fill="#23262b" />
                    <rect x="-11.5" y="-2.2" width="23" height="4.4" rx="0.6" fill="#7c828a" />
                    <rect x="-2.2" y="-11.5" width="4.4" height="23" rx="0.6" fill="#7c828a" />
                </g>

                <!-- 3. CINCIN UTAMA DIAL (ABU-ABU GELAP) -->
                <circle id="outerRing" cx="${cx}" cy="${cy}" r="75" fill="#26292e" />

                <!-- 4. LINGKARAN DALAM LEBIH GELAP (PEMBACAAN NILAI TENGAH) -->
                <circle cx="${cx}" cy="${cy}" r="36" fill="#17191d" />

                <!-- Teks Nilai Tengah (misal: 12 V) -->
                <text id="centerValueText"
                      x="${cx}" y="${cy}"
                      text-anchor="middle" dominant-baseline="central"
                      font-family="'Segoe UI', Arial, sans-serif"
                      font-size="14.5" font-weight="500"
                      fill="#828890">12 V</text>

                <!-- 5. DERETAN ANGKA 9, 1, 2, 3, 4, 5, 6, 7, 8 -->
                ${digitsSVG}

                <!-- 6. PENANDA SEGITIGA KUNING LEBAR (DAPAT DIGESER MEMUTAR) -->
                <!-- Ujung lancip menyentuh tepi luar lingkaran di r = 75 -->
                <g id="yellowPointerGroup" class="yellow-pointer-group" transform="translate(${cx}, ${cy}) rotate(-50)">
                    <!-- Hitbox tak terlihat agar mudah ditarik dengan mouse/jari -->
                    <circle cx="94" cy="0" r="26" fill="transparent" />
                    <!-- Segitiga Kuning Lebar Persis Seperti Gambar -->
                    <polygon points="75,0 113,-21 113,21" fill="#b7b315" />
                </g>
            </svg>
            `;
        }

        updateVisuals() {
            if (this._mode === 'direction') {
                const centerText = this.shadowRoot.getElementById('centerValueText');
                const pointerGroup = this.shadowRoot.getElementById('yellowPointerGroup');
                const angle = ((Math.round(this._value / 90) * 90) % 360 + 360) % 360;
                if (centerText) centerText.textContent = `${angle}°`;
                if (pointerGroup) pointerGroup.setAttribute('transform', `translate(110, 118) rotate(${angle - 90})`);
                this.shadowRoot.querySelectorAll('.direction-hit').forEach((hit) => {
                    hit.classList.toggle('aktif', Number(hit.getAttribute('data-angle')) === angle);
                });
                return;
            }
            const centerText = this.shadowRoot.getElementById('centerValueText');
            const pointerGroup = this.shadowRoot.getElementById('yellowPointerGroup');
            const digitLabels = this.shadowRoot.querySelectorAll('.digit-text');

            if (centerText) {
                centerText.textContent = `${this._formatNumber(this._value)} ${this._unit}`.trim();
            }

            // Tentukan sudut penanda kuning: tepat di angka bila kelipatan bulat,
            // proporsional bila di antara dua angka (mis. 12 sedikit setelah 1 ke 2).
            const exactRatio = Math.abs(this._value) / this._multiplier;
            const clampedRatio = Math.min(9.99, Math.max(1, exactRatio));
            const baseDigit = Math.floor(clampedRatio);
            const fraction = clampedRatio - baseDigit; // 0.0 .. 0.99

            const baseAngle = this._getAngleForDigit(baseDigit);
            // Tiap 1 satuan angka berjarak +40 derajat searah jarum jam
            const interpolatedAngle = baseAngle + fraction * 40;

            if (pointerGroup) {
                pointerGroup.setAttribute('transform', `translate(110, 118) rotate(${interpolatedAngle.toFixed(2)})`);
            }

            digitLabels.forEach((lbl) => {
                const d = parseInt(lbl.getAttribute('data-digit-label'), 10);
                if (d === baseDigit) {
                    lbl.setAttribute('fill', '#9da3ab');
                    lbl.setAttribute('font-weight', '600');
                } else {
                    lbl.setAttribute('fill', '#7a8088');
                    lbl.setAttribute('font-weight', '400');
                }
            });
        }

        // Konversi koordinat layar ke sudut SVG (viewBox 0 0 220 220).
        // Mengambil elemen svg TERKINI setiap panggilan karena render()
        // mengganti seluruh isi shadow DOM saat atribut berubah.
        _angleFromEvent(clientX, clientY) {
            const svg = this.shadowRoot.getElementById('dialSvg');
            if (!svg) return 0;
            const rect = svg.getBoundingClientRect();
            if (!rect.width || !rect.height) return 0;
            const scaleX = 220 / rect.width;
            const scaleY = 220 / rect.height;
            const svgX = (clientX - rect.left) * scaleX;
            const svgY = (clientY - rect.top) * scaleY;
            const dx = svgX - 110;
            const dy = svgY - 118;
            return (Math.atan2(dy, dx) * 180) / Math.PI;
        }

        _applyAngleSelection(angleDeg) {
            if (this._mode === 'direction') {
                const relative = (angleDeg + 90 + 360) % 360;
                this._value = (Math.round(relative / 90) % 4) * 90;
                this.updateVisuals();
                this._emitChange();
                return;
            }
            // Posisi kontinu 1.0 sampai 9.9 berdasarkan sudut dari puncak atas (-90 deg)
            let rel = (angleDeg - (-90)) % 360;
            if (rel < 0) rel += 360;

            // Puncak atas (-90 deg) adalah 9.0, lalu +40 deg adalah 1.0, +80 deg adalah 2.0, dst.
            const stepFloat = rel / 40; // 0.0 .. 9.0
            let continuousDigit;
            if (stepFloat < 0.5) {
                continuousDigit = 9;
            } else if (stepFloat >= 8.5) {
                continuousDigit = 9;
            } else {
                continuousDigit = Math.round(stepFloat * 10) / 10; // langkah halus 0.1 (misal 1.0, 1.2, 1.5, 2.0)
            }

            const newVal = Number((continuousDigit * this._multiplier).toPrecision(4));
            if (newVal !== this._value) {
                this._value = newVal;
                this._digit = Math.floor(continuousDigit);
                this.updateVisuals();
                this._emitChange();
            }
        }

        setupEvents() {
            const pointerGroup = this.shadowRoot.getElementById('yellowPointerGroup');
            if (this._mode === 'direction') {
                const outerRing = this.shadowRoot.getElementById('outerRing');
                const btnMinus = this.shadowRoot.getElementById('btnMinus');
                const btnPlus = this.shadowRoot.getElementById('btnPlus');
                const mulaiDrag = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this._isDragging = true;
                    if (e.type === 'touchstart' && e.touches[0]) {
                        this._applyAngleSelection(this._angleFromEvent(e.touches[0].clientX, e.touches[0].clientY));
                    }
                };
                pointerGroup?.addEventListener('mousedown', mulaiDrag);
                pointerGroup?.addEventListener('touchstart', mulaiDrag, { passive: false });
                outerRing?.addEventListener('mousedown', (e) => {
                    this._isDragging = true;
                    this._applyAngleSelection(this._angleFromEvent(e.clientX, e.clientY));
                });
                outerRing?.addEventListener('touchstart', (e) => {
                    this._isDragging = true;
                    const pt = e.touches[0];
                    this._applyAngleSelection(this._angleFromEvent(pt.clientX, pt.clientY));
                }, { passive: true });
                this.shadowRoot.querySelectorAll('.direction-hit').forEach((hit) => {
                    hit.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this._value = Number(hit.getAttribute('data-angle'));
                        this.updateVisuals();
                        this._emitChange();
                    });
                });
                const putar = (delta) => {
                    const dasar = ((Math.round(this._value / 90) * 90) % 360 + 360) % 360;
                    this._value = ((dasar + delta) % 360 + 360) % 360;
                    this.updateVisuals();
                    this._emitChange();
                };
                btnMinus?.addEventListener('click', (e) => { e.stopPropagation(); putar(-90); });
                btnPlus?.addEventListener('click', (e) => { e.stopPropagation(); putar(90); });
                if (!this._windowEventsBound) {
                    window.addEventListener('mousemove', this._onWindowMove);
                    window.addEventListener('touchmove', this._onWindowMove, { passive: true });
                    window.addEventListener('mouseup', this._onWindowUp);
                    window.addEventListener('touchend', this._onWindowUp);
                    this._windowEventsBound = true;
                }
                return;
            }
            const outerRing = this.shadowRoot.getElementById('outerRing');
            const btnMinus = this.shadowRoot.getElementById('btnMinus');
            const btnPlus = this.shadowRoot.getElementById('btnPlus');
            const digitHits = this.shadowRoot.querySelectorAll('.digit-hit');

            // 1. Tekan penanda kuning / cincin abu-abu untuk mulai geser memutar.
            // Listener node ini menempel pada elemen hasil render terbaru;
            // elemen lama ikut terbuang bersama innerHTML pada render berikutnya.
            const onPointerDown = (e) => {
                e.preventDefault();
                e.stopPropagation();
                this._isDragging = true;
            };

            if (pointerGroup) {
                pointerGroup.addEventListener('mousedown', onPointerDown);
                pointerGroup.addEventListener('touchstart', onPointerDown, { passive: false });
            }

            if (outerRing) {
                outerRing.addEventListener('mousedown', (e) => {
                    this._isDragging = true;
                    this._applyAngleSelection(this._angleFromEvent(e.clientX, e.clientY));
                });
                outerRing.addEventListener('touchstart', (e) => {
                    this._isDragging = true;
                    const pt = e.touches[0];
                    this._applyAngleSelection(this._angleFromEvent(pt.clientX, pt.clientY));
                }, { passive: true });
            }

            // Listener window cukup sekali seumur elemen (flag), handler
            // membaca svg terkini — tidak menumpuk pada tiap re-render.
            if (!this._windowEventsBound) {
                window.addEventListener('mousemove', this._onWindowMove);
                window.addEventListener('touchmove', this._onWindowMove, { passive: true });
                window.addEventListener('mouseup', this._onWindowUp);
                window.addEventListener('touchend', this._onWindowUp);
                this._windowEventsBound = true;
            }

            // 2. Klik langsung pada angka 1..9 untuk melompat tepat ke nilai tersebut
            digitHits.forEach((hit) => {
                hit.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const d = parseInt(hit.getAttribute('data-digit'), 10);
                    this._digit = d;
                    this._value = Number((d * this._multiplier).toPrecision(4));
                    this.updateVisuals();
                    this._emitChange();
                });
            });

            // 3. Tombol (-) di atas: turunkan nilai / skala
            if (btnMinus) btnMinus.addEventListener('click', (e) => {
                e.stopPropagation();
                const step = this._multiplier >= 10 ? 1 : this._multiplier * 0.1;
                if (this._value - step <= 0) {
                    this._multiplier = Math.max(0.1, this._multiplier / 10);
                    this._value = Number((9 * this._multiplier).toPrecision(4));
                } else {
                    this._value = Number((this._value - step).toPrecision(4));
                }
                this._syncStateFromValue(this._value);
                this.updateVisuals();
                this._emitChange();
            });

            // 4. Tombol (+) di kanan bawah: naikkan nilai / skala
            if (btnPlus) btnPlus.addEventListener('click', (e) => {
                e.stopPropagation();
                const step = this._multiplier >= 10 ? 1 : this._multiplier * 0.1;
                this._value = Number((this._value + step).toPrecision(4));
                this._syncStateFromValue(this._value);
                this.updateVisuals();
                this._emitChange();
            });
        }
    }

    if (!customElements.get('rotary-value-dial')) {
        customElements.define('rotary-value-dial', RotaryValueDial);
    }
})();
