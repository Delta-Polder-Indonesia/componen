// <three-phase-transformer> — Transformator Distribusi 3-Phase + Netral.
// Tampak depan lurus: tangki baja, radiator sirip vertikal, 4 bushing
// porselen coklat berulir di tutup tangki — R, S, T (fasa) dan N (netral).
// Cincin terminal tiap bushing punya data-terminal="R|S|T|N" sebagai titik
// sambung kanvas (skun menempel pada baut terminal kuningan di atasnya).
// Pamflet pelat nama (STARLITE + kode model + spek) tercetak di tengah
// tangki seperti trafo asli; di bawahnya panel saklar fisik di bodi trafo:
// tombol HIJAU "I ON" dan tombol MERAH "O OFF" dengan LED status.
// Klik tombol hijau/merah (atau klik tangki) untuk ON/OFF suplai;
// memancarkan event 'transformer-change'
// (bubbles + composed, detail { id, state, isEnergized, kva, voltage }).

class ThreePhaseTransformer extends HTMLElement {
    static get observedAttributes() {
        return ['kva', 'voltage', 'state', 'width'];
    }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this._kva = this.getAttribute('kva') || '160';
        this._voltage = this.getAttribute('voltage') || '380/220';
        this._state = (this.getAttribute('state') || 'on').toLowerCase();
        this._width = this.getAttribute('width') || '240px';
    }

    connectedCallback() {
        this.render();
        this.setupEvents();
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'kva') this._kva = newValue;
        if (name === 'voltage') this._voltage = newValue;
        if (name === 'state') this._state = newValue.toLowerCase();
        if (name === 'width') this._width = newValue;
        this.render();
        this.setupEvents();
    }

    get isEnergized() {
        return this._state === 'on';
    }

    set state(val) {
        const next = String(val).toLowerCase() === 'on' ? 'on' : 'off';
        if (this._state !== next) {
            this._state = next;
            this.setAttribute('state', next);
            this.updateVisualState();
            this.dispatchChange();
        }
    }

    get state() {
        return this._state;
    }

    // Mengambil koordinat titik terminal R, S, T, N yang sejajar lurus
    getTerminalPoints() {
        const rect = this.getBoundingClientRect();
        const scaleX = rect.width / 260;
        const scaleY = rect.height / 245;
        const coords = {
            R: { x: 74, y: 26 },
            S: { x: 114, y: 26 },
            T: { x: 154, y: 26 },
            N: { x: 194, y: 26 }
        };
        const result = {};
        for (const [k, pt] of Object.entries(coords)) {
            result[k] = {
                x: rect.left + pt.x * scaleX,
                y: rect.top + pt.y * scaleY
            };
        }
        return result;
    }

    dispatchChange() {
        this.dispatchEvent(new CustomEvent('transformer-change', {
            bubbles: true,
            composed: true,
            detail: {
                id: this.id || null,
                state: this._state,
                isEnergized: this.isEnergized,
                kva: this._kva,
                voltage: this._voltage
            }
        }));
    }

    esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    setupEvents() {
        const tankBody = this.shadowRoot.getElementById('trafoTankHitbox');
        if (!tankBody) return;

        tankBody.addEventListener('click', (e) => {
            e.stopPropagation();
            this.state = this.isEnergized ? 'off' : 'on';
        });

        // Saklar fisik di bodi trafo: tombol hijau = ON, tombol merah = OFF.
        // stopPropagation agar klik tombol tidak ikut men-toggle lewat tangki.
        const btnOn = this.shadowRoot.getElementById('saklarOn');
        const btnOff = this.shadowRoot.getElementById('saklarOff');
        if (btnOn) {
            btnOn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.state = 'on';
            });
            btnOn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.state = 'on';
                }
            });
        }
        if (btnOff) {
            btnOff.addEventListener('click', (e) => {
                e.stopPropagation();
                this.state = 'off';
            });
            btnOff.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.state = 'off';
                }
            });
        }
    }

    updateVisualState() {
        const on = this.isEnergized;
        const led = this.shadowRoot.getElementById('statusLed');
        const statusText = this.shadowRoot.getElementById('statusLabel');
        const pinDots = this.shadowRoot.querySelectorAll('.terminal-live-ring');
        const btnOn = this.shadowRoot.getElementById('saklarOn');
        const btnOff = this.shadowRoot.getElementById('saklarOff');

        if (led) {
            led.setAttribute('fill', on ? '#22c55e' : '#ef4444');
        }
        if (statusText) {
            statusText.textContent = on ? 'ON' : 'OFF';
            statusText.setAttribute('fill', on ? '#4ade80' : '#f87171');
        }
        pinDots.forEach(dot => {
            dot.setAttribute('opacity', on ? '1' : '0.25');
        });
        // Tombol aktif terang penuh; tombol non-aktif redup.
        if (btnOn) {
            const r = btnOn.querySelector('rect');
            if (r) {
                r.setAttribute('fill', on ? '#22c55e' : '#14532d');
                r.setAttribute('stroke', on ? '#dcfce7' : '#166534');
                r.setAttribute('opacity', on ? '1' : '0.55');
            }
            btnOn.classList.toggle('aktif', on);
        }
        if (btnOff) {
            const r = btnOff.querySelector('rect');
            if (r) {
                r.setAttribute('fill', on ? '#7f1d1d' : '#ef4444');
                r.setAttribute('stroke', on ? '#991b1b' : '#fee2e2');
                r.setAttribute('opacity', on ? '0.55' : '1');
            }
            btnOff.classList.toggle('aktif', !on);
        }
    }

    // Generator SVG satu unit Bushing Keramik Coklat Berulir (Sheds) tampak depan lurus
    buildBushingSVG(cx, baseY, label, badgeColor, uid, isNeutral = false) {
        const scale = isNeutral ? 0.92 : 1.0;
        const wBase = 12 * scale;
        const shedRadii = [14, 13, 11.8, 10.5, 9];
        const shedStepY = 9 * scale;

        let shedsMarkup = '';
        shedRadii.forEach((rx, idx) => {
            const sy = baseY - 12 * scale - idx * shedStepY;
            const rScaled = rx * scale;
            shedsMarkup += `
                <!-- Bayangan bawah piringan keramik -->
                <rect x="${cx - rScaled}" y="${sy - 1.5 * scale}" width="${rScaled * 2}" height="${4.5 * scale}" rx="${2.2 * scale}" fill="#1f1209" />
                <!-- Piringan keramik coklat berulir tampak depan -->
                <rect x="${cx - rScaled}" y="${sy - 2.6 * scale}" width="${rScaled * 2}" height="${4.6 * scale}" rx="${2.3 * scale}"
                      fill="url(#ceramicGrad_${uid})" stroke="#2a180c" stroke-width="0.8" />
                <!-- Kilau cahaya porselen -->
                <line x1="${cx - rScaled * 0.55}" y1="${sy - 1.1 * scale}" x2="${cx + rScaled * 0.2}" y2="${sy - 1.1 * scale}"
                      stroke="rgba(255, 224, 195, 0.35)" stroke-width="1.1" stroke-linecap="round" />
            `;
        });

        const topCapY = baseY - 12 * scale - shedRadii.length * shedStepY;

        return `
            <g class="bushing-unit" data-pin="${label}">
                <!-- Flensa Dudukan Baut Baja Rata di Tutup Tangki -->
                <rect x="${cx - wBase - 2}" y="${baseY - 3}" width="${(wBase + 2) * 2}" height="3" rx="1" fill="#374151" stroke="#1f2937" stroke-width="0.9" />
                <rect x="${cx - wBase + 1}" y="${baseY - 8}" width="${(wBase - 1) * 2}" height="5" rx="1" fill="#4b5563" stroke="#1f2937" stroke-width="0.9" />

                <!-- Batang Inti Porselen Coklat -->
                <rect x="${cx - 6 * scale}" y="${topCapY + 2}" width="${12 * scale}" height="${baseY - topCapY - 8}"
                      fill="url(#ceramicGrad_${uid})" stroke="#2a180c" stroke-width="0.8" />

                <!-- Piringan Sirip Isolator (5 Tingkat) -->
                ${shedsMarkup}

                <!-- Tutup Kuningan & Baut Terminal Atas -->
                <rect x="${cx - 4.8 * scale}" y="${topCapY - 5}" width="${9.6 * scale}" height="6" rx="1"
                      fill="url(#brassGrad_${uid})" stroke="#422006" stroke-width="0.8" />
                <rect x="${cx - 2.4 * scale}" y="${topCapY - 12}" width="${4.8 * scale}" height="7" rx="1"
                      fill="url(#brassGrad_${uid})" stroke="#422006" stroke-width="0.8" />

                <!-- Cincin Indikator Terminal untuk Koneksi Kabel Skun -->
                <circle class="terminal-live-ring" data-terminal="${label}" cx="${cx}" cy="${topCapY - 12}" r="4.5"
                        fill="none" stroke="${badgeColor}" stroke-width="1.8" opacity="${this.isEnergized ? '1' : '0.25'}" />

                <!-- Label Penanda Fasa / Netral (R, S, T, N) -->
                <g transform="translate(${cx}, ${topCapY - 23})">
                    <rect x="-9" y="-7.5" width="18" height="14" rx="3" fill="#111827" stroke="${badgeColor}" stroke-width="1.2" />
                    <text x="0" y="3" text-anchor="middle" font-family="Arial, sans-serif" font-size="9.5" font-weight="800" fill="#f9fafb">${label}</text>
                </g>
            </g>
        `;
    }

    render() {
        const uid = Math.random().toString(36).substring(2, 8);

        // Generate 15 sirip radiator vertikal sejajar lurus menghadap depan
        let frontFins = '';
        const finCount = 15;
        const startX = 32;
        const endX = 218;
        const finTopY = 114;
        const finHeight = 76;

        for (let i = 0; i < finCount; i++) {
            const t = i / (finCount - 1);
            const fx = startX + t * (endX - startX);
            frontFins += `
                <!-- Sirip pendingin vertikal tegak lurus -->
                <rect x="${fx}" y="${finTopY}" width="8" height="${finHeight}" rx="1"
                      fill="url(#finGrad_${uid})" stroke="#1f2937" stroke-width="0.8" />
                <line x1="${fx + 2}" y1="${finTopY + 1.5}" x2="${fx + 2}" y2="${finTopY + finHeight - 1.5}"
                      stroke="rgba(255,255,255,0.24)" stroke-width="1.1" />
            `;
        }

        const on = this.isEnergized;
        const kvaEsc = this.esc(this._kva);
        const voltEsc = this.esc(this._voltage);
        const kodeModel = `2021-${kvaEsc}-H`;

        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: inline-block;
                width: ${this._width};
                user-select: none;
                -webkit-user-select: none;
                cursor: grab;
            }

            :host(:active) {
                cursor: grabbing;
            }

            .trafo-wrapper {
                width: 100%;
                position: relative;
                cursor: grab;
                transition: filter 0.15s ease;
            }

            .trafo-wrapper:hover {
                filter: drop-shadow(0 8px 18px rgba(0, 0, 0, 0.55)) brightness(1.03);
            }

            .trafo-wrapper:active {
                cursor: grabbing;
            }

            svg.trafo-svg {
                width: 100%;
                height: auto;
                display: block;
                overflow: visible;
            }

            .saklar-btn {
                cursor: pointer;
                outline: none;
            }

            .saklar-btn:hover rect,
            .saklar-btn:focus rect {
                stroke: #ffffff;
                stroke-width: 1.6;
            }

            .saklar-btn.aktif rect {
                stroke-width: 1.6;
            }
        </style>

        <div class="trafo-wrapper" id="trafoTankHitbox" title="Trafo Distribusi 3-Phase + Netral (${this.esc(this._kva)} kVA) - Klik tombol HIJAU (ON) / MERAH (OFF) di bodi trafo, atau klik tangki untuk ON/OFF">
            <svg class="trafo-svg" viewBox="0 0 260 245" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <!-- Gradasi Tangki Utama Abu-abu Baja Industri -->
                    <linearGradient id="tankFront_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#8b929a" />
                        <stop offset="50%" stop-color="#6e757d" />
                        <stop offset="100%" stop-color="#4e545c" />
                    </linearGradient>

                    <!-- Gradasi Tutup Atas Tangki -->
                    <linearGradient id="tankLid_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#9ca3af" />
                        <stop offset="100%" stop-color="#636972" />
                    </linearGradient>

                    <!-- Gradasi Sirip Radiator -->
                    <linearGradient id="finGrad_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stop-color="#838a92" />
                        <stop offset="55%" stop-color="#5d636b" />
                        <stop offset="100%" stop-color="#3e434a" />
                    </linearGradient>

                    <!-- Gradasi Keramik Porselen Coklat Tua Bushing -->
                    <linearGradient id="ceramicGrad_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stop-color="#2b170a" />
                        <stop offset="32%" stop-color="#7c4722" />
                        <stop offset="62%" stop-color="#4e2a12" />
                        <stop offset="100%" stop-color="#221107" />
                    </linearGradient>

                    <!-- Gradasi Kuningan Terminal Atas -->
                    <linearGradient id="brassGrad_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stop-color="#92400e" />
                        <stop offset="40%" stop-color="#fde047" />
                        <stop offset="100%" stop-color="#854d0e" />
                    </linearGradient>

                    <!-- Gradasi Pelat Pamflet Nama (plat logam terang) -->
                    <linearGradient id="plateGrad_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#f9fafb" />
                        <stop offset="55%" stop-color="#e5e7eb" />
                        <stop offset="100%" stop-color="#c9ced6" />
                    </linearGradient>
                </defs>

                <!-- 1. KAKI DUDUKAN BAWAH TRAFO SEJAJAR LURUS (CHANNEL BASE) -->
                <!-- Kaki Kiri -->
                <rect x="44" y="206" width="38" height="12" rx="1.5" fill="#4b5563" stroke="#111827" stroke-width="1.1" />
                <rect x="40" y="215" width="46" height="4" rx="1" fill="#374151" stroke="#111827" stroke-width="1" />
                <!-- Kaki Kanan -->
                <rect x="178" y="206" width="38" height="12" rx="1.5" fill="#4b5563" stroke="#111827" stroke-width="1.1" />
                <rect x="174" y="215" width="46" height="4" rx="1" fill="#374151" stroke="#111827" stroke-width="1" />

                <!-- 2. RADIATOR SAMPING KIRI & KANAN (SIMETRIS TAMPAK DEPAN) -->
                <rect x="15" y="114" width="11" height="76" rx="1.5" fill="#4b5563" stroke="#1f2937" stroke-width="1.1" />
                <line x1="20" y1="115" x2="20" y2="189" stroke="#1f2937" stroke-width="0.9" />

                <rect x="234" y="114" width="11" height="76" rx="1.5" fill="#4b5563" stroke="#1f2937" stroke-width="1.1" />
                <line x1="240" y1="115" x2="240" y2="189" stroke="#1f2937" stroke-width="0.9" />

                <!-- 3. BODI UTAMA TANGKI TRAFO (TEGAK LURUS MENGHADAP DEPAN) -->
                <rect x="25" y="106" width="210" height="100" rx="2"
                      fill="url(#tankFront_${uid})" stroke="#1f2937" stroke-width="1.4" />

                <!-- 4. BLOK RADIATOR SIRIP PENDINGIN DEPAN (LURUS HORIZONTAL & VERTIKAL) -->
                <!-- Header Pipa Atas Radiator -->
                <rect x="29" y="110" width="202" height="5" rx="1" fill="#9ca3af" stroke="#1f2937" stroke-width="0.9" />
                <!-- Deretan 15 Sirip Pendingin Vertikal -->
                ${frontFins}
                <!-- Header Pipa Bawah Radiator -->
                <rect x="29" y="189" width="202" height="5" rx="1" fill="#525860" stroke="#1f2937" stroke-width="0.9" />

                <!-- 5. PELAT TUTUP ATAS TANGKI (TOP COVER FLANGE LURUS + DERETAN BAUT) -->
                <rect x="18" y="99" width="224" height="8" rx="1.5"
                      fill="url(#tankLid_${uid})" stroke="#1f2937" stroke-width="1.2" />
                <!-- Baut-baut pengikat tutup tangki tampak depan -->
                <g fill="#374151" stroke="#111827" stroke-width="0.6">
                    <rect x="24" y="96.5" width="4" height="2.5" />
                    <rect x="54" y="96.5" width="4" height="2.5" />
                    <rect x="94" y="96.5" width="4" height="2.5" />
                    <rect x="134" y="96.5" width="4" height="2.5" />
                    <rect x="174" y="96.5" width="4" height="2.5" />
                    <rect x="214" y="96.5" width="4" height="2.5" />
                    <rect x="232" y="96.5" width="4" height="2.5" />
                </g>

                <!-- Katup Pengisian Oli / Breather Silinder Kecil di Pojok Kiri Atas -->
                <rect x="33" y="81" width="12" height="18" rx="1.5" fill="#6b7280" stroke="#1f2937" stroke-width="1" />
                <rect x="31" y="79" width="16" height="3" rx="1" fill="#9ca3af" stroke="#1f2937" stroke-width="0.9" />

                <!-- 6. PAMFLET PELAT NAMA DI TENGAH TANGKI (seperti trafo asli:
                     pita hitam merek di atas, kode model + tulisan spek di bawah),
                     terpasang di atas sirip radiator dengan 4 sekrup sudut -->
                <g id="pamfletTrafo" class="pamflet-trafo">
                    <rect x="80" y="119" width="100" height="52" rx="2" fill="#1f2937" opacity="0.35" />
                    <rect x="78" y="117" width="104" height="54" rx="2" fill="url(#plateGrad_${uid})" stroke="#111827" stroke-width="1.2" />
                    <!-- Pita hitam merek -->
                    <path d="M78 119 Q78 117 80 117 L180 117 Q182 117 182 119 L182 134 L78 134 Z" fill="#111827" />
                    <text x="130" y="129.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="800" font-style="italic" letter-spacing="1.5" fill="#f9fafb">STARLITE</text>
                    <line x1="78" y1="134" x2="182" y2="134" stroke="#b45309" stroke-width="1.1" />
                    <!-- Kode model persis format pelat asli: 2021-<kVA>-H -->
                    <text x="130" y="147" text-anchor="middle" font-family="Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="0.8" fill="#111827">${kodeModel}</text>
                    <!-- Tulisan spek di pamflet -->
                    <text x="130" y="155.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="6" font-weight="700" letter-spacing="0.6" fill="#374151">TRAFO DISTRIBUSI 3 FASA</text>
                    <text x="130" y="163.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.8" font-weight="800" fill="#111827">${kvaEsc} kVA &#8226; ${voltEsc} V &#8226; 50 Hz</text>
                    <text x="130" y="169.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="5" font-weight="600" fill="#6b7280">Dyn11 &#8226; ONAN &#8226; No. 001</text>
                    <!-- Sekrup sudut pamflet -->
                    <g fill="#9ca3af" stroke="#374151" stroke-width="0.6">
                        <circle cx="83" cy="122" r="1.8" /><circle cx="177" cy="122" r="1.8" />
                        <circle cx="83" cy="166" r="1.8" /><circle cx="177" cy="166" r="1.8" />
                    </g>
                    <g stroke="#4b5563" stroke-width="0.7">
                        <line x1="81.8" y1="122" x2="84.2" y2="122" /><line x1="175.8" y1="122" x2="178.2" y2="122" />
                        <line x1="81.8" y1="166" x2="84.2" y2="166" /><line x1="175.8" y1="166" x2="178.2" y2="166" />
                    </g>
                </g>

                <!-- 7. PANEL SAKLAR ON/OFF FISIK DI BODI TRAFO: tombol HIJAU "I ON"
                     dan tombol MERAH "O OFF" + LED status. Tombol aktif terang,
                     non-aktif redup. Klik tombol = state pasti (bukan toggle). -->
                <g id="panelSaklarTrafo">
                    <rect x="90" y="174" width="84" height="34" rx="3" fill="#1f2937" stroke="#111827" stroke-width="1.2" />
                    <circle id="statusLed" cx="97" cy="181.5" r="3" fill="${on ? '#22c55e' : '#ef4444'}" stroke="#0b0f16" stroke-width="0.7" />
                    <text id="statusLabel" x="103" y="184.2" font-family="Arial, sans-serif" font-size="7.5" font-weight="800" fill="${on ? '#4ade80' : '#f87171'}">${on ? 'ON' : 'OFF'}</text>
                    <text x="168" y="184.2" text-anchor="end" font-family="Arial, sans-serif" font-size="6" font-weight="700" fill="#d1d5db">${kvaEsc}kVA</text>

                    <g id="saklarOn" class="saklar-btn saklar-on${on ? ' aktif' : ''}" tabindex="0" role="button" aria-label="Saklar ON trafo">
                        <rect x="95" y="188" width="34" height="15" rx="2.5" fill="${on ? '#22c55e' : '#14532d'}" stroke="${on ? '#dcfce7' : '#166534'}" stroke-width="${on ? '1.6' : '1'}" opacity="${on ? '1' : '0.55'}" />
                        <text x="112" y="198.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="800" fill="#ffffff" pointer-events="none">I ON</text>
                    </g>
                    <g id="saklarOff" class="saklar-btn saklar-off${on ? '' : ' aktif'}" tabindex="0" role="button" aria-label="Saklar OFF trafo">
                        <rect x="131" y="188" width="34" height="15" rx="2.5" fill="${on ? '#7f1d1d' : '#ef4444'}" stroke="${on ? '#991b1b' : '#fee2e2'}" stroke-width="${on ? '1' : '1.6'}" opacity="${on ? '0.55' : '1'}" />
                        <text x="148" y="198.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" font-weight="800" fill="#ffffff" pointer-events="none">O OFF</text>
                    </g>
                </g>

                <!-- 8. EMPAT BUSHING PORSELEN COKLAT SEJAJAR LURUS (3 PHASA: R, S, T + 1 NETRAL: N) -->
                ${this.buildBushingSVG(74,  99, 'R', '#dc2626', uid, false)}
                ${this.buildBushingSVG(114, 99, 'S', '#eab308', uid, false)}
                ${this.buildBushingSVG(154, 99, 'T', '#9ca3af', uid, false)}
                ${this.buildBushingSVG(194, 99, 'N', '#3b82f6', uid, true)}
            </svg>
        </div>
        `;
    }
}

customElements.define('three-phase-transformer', ThreePhaseTransformer);
