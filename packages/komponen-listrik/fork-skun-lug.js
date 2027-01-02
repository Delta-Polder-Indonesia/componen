// <fork-skun-lug> — skun kabel garpu-Y (fork/spade terminal) berinsulasi.
// Garpu logamnya punya data-terminal="fork" sebagai titik tempel ke baut.
// Kabel kanvas berjangkar di bibir barrel (data-anchor="kabel") — skun
// menjadi jembatan: kabel masuk barrel, garpu logam menjepit ke baut.
// Atribut: color ("yellow"|"black"|"blue"|"red" atau hex), size
// ("large"|"medium"|"small"), angle (derajat), width, attached
// (mode menempel di baut: besi garpu disembunyikan di bawah baut —
// hanya isolasi barrel yang terlihat, memanjang sampai titik baut).
class ForkSkunLug extends HTMLElement {
    static get observedAttributes() {
        return ['color', 'size', 'angle', 'width', 'attached'];
    }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this._color = (this.getAttribute('color') || 'red').toLowerCase();
        this._size = (this.getAttribute('size') || 'medium').toLowerCase();
        this._angle = parseFloat(this.getAttribute('angle') || '0');
        this._width = this.getAttribute('width') || '74px';
    }

    connectedCallback() {
        this.render();
        this.setupEvents();
    }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'color') this._color = newValue.toLowerCase();
        if (name === 'size') this._size = newValue.toLowerCase();
        if (name === 'angle') this._angle = parseFloat(newValue || '0');
        if (name === 'width') this._width = newValue;
        this.render();
        this.setupEvents();
    }

    // Skema warna realistis selongsong vinil skun sesuai gambar referensi
    getPalette(colorKey) {
        const palettes = {
            yellow: {
                light: '#fef08a',
                mid: '#eab308',
                dark: '#a16207',
                rim: '#713f12',
                hole: '#422006'
            },
            black: {
                light: '#475569',
                mid: '#1e293b',
                dark: '#090d16',
                rim: '#020617',
                hole: '#000000'
            },
            blue: {
                light: '#38bdf8',
                mid: '#0284c7',
                dark: '#075985',
                rim: '#0c4a6e',
                hole: '#082f49'
            },
            red: {
                light: '#f87171',
                mid: '#dc2626',
                dark: '#991b1b',
                rim: '#7f1d1d',
                hole: '#450a0a'
            }
        };
        return palettes[colorKey] || palettes.red;
    }

    // Proporsi ukuran laras selongsong (large = 4-6mm², medium = 2.5mm², small = 1.5mm²)
    getDimensions(sizeKey) {
        if (sizeKey === 'large') {
            return { topHalfW: 25, waistHalfW: 21, botHalfW: 23, sleeveTopY: 16, sleeveBotY: 102 };
        }
        if (sizeKey === 'small') {
            return { topHalfW: 19, waistHalfW: 16, botHalfW: 17.5, sleeveTopY: 24, sleeveBotY: 102 };
        }
        // medium (default)
        return { topHalfW: 22, waistHalfW: 18.5, botHalfW: 20, sleeveTopY: 20, sleeveBotY: 102 };
    }

    setupEvents() {
        const container = this.shadowRoot.getElementById('skunRoot');
        if (!container) return;

        // Klik skun untuk memancarkan event pemilihan (berguna saat menyambung ke ujung kabel)
        container.addEventListener('click', (e) => {
            e.stopPropagation();
            this.dispatchEvent(new CustomEvent('skun-select', {
                bubbles: true,
                composed: true,
                detail: {
                    id: this.id || null,
                    color: this._color,
                    size: this._size
                }
            }));
        });
    }

    render() {
        const pal = this.getPalette(this._color);
        const dim = this.getDimensions(this._size);
        const attached = this.hasAttribute('attached');
        const uid = Math.random().toString(36).substring(2, 8);

        const cx = 60;
        const { topHalfW, waistHalfW, botHalfW, sleeveTopY, sleeveBotY } = dim;
        const midY = (sleeveTopY + sleeveBotY) * 0.56;

        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: inline-block;
                width: ${this._width};
                user-select: none;
                -webkit-user-select: none;
                cursor: grab;
            }

            :host(:hover) {
                filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.45)) brightness(1.04);
            }

            :host(:active) {
                cursor: grabbing;
            }

            .skun-container {
                width: 100%;
                display: flex;
                justify-content: center;
                align-items: center;
                transform: rotate(${this._angle}deg);
                transform-origin: center center;
            }

            svg.skun-svg {
                width: 100%;
                height: auto;
                overflow: visible;
                display: block;
            }
        </style>

        <div class="skun-container" id="skunRoot" title="Skun Kabel Garpu-Y (${this._color.toUpperCase()})">
            <svg class="skun-svg" viewBox="0 0 120 190" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <!-- Gradasi Silinder Selongsong Insulasi Vinil -->
                    <linearGradient id="sleeveGrad_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stop-color="${pal.dark}" />
                        <stop offset="28%" stop-color="${pal.light}" />
                        <stop offset="65%" stop-color="${pal.mid}" />
                        <stop offset="100%" stop-color="${pal.dark}" />
                    </linearGradient>

                    <!-- Gradasi Laras Logam Tembaga Lapis Timah (Tin-Plated Barrel) -->
                    <linearGradient id="barrelMetal_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stop-color="#475569" />
                        <stop offset="25%" stop-color="#f8fafc" />
                        <stop offset="52%" stop-color="#94a3b8" />
                        <stop offset="78%" stop-color="#e2e8f0" />
                        <stop offset="100%" stop-color="#334155" />
                    </linearGradient>

                    <!-- Gradasi Permukaan Lidah Garpu Logam (Flat Tin-Plated Fork) -->
                    <linearGradient id="forkFace_${uid}" x1="15%" y1="0%" x2="85%" y2="100%">
                        <stop offset="0%" stop-color="#f1f5f9" />
                        <stop offset="45%" stop-color="#cbd5e1" />
                        <stop offset="85%" stop-color="#94a3b8" />
                        <stop offset="100%" stop-color="#64748b" />
                    </linearGradient>
                </defs>

                <!-- 1. LIDAH GARPU LOGAM (U-SHAPED FORK / SPADE) -->
                <g class="skun-besi"${attached ? ' style="visibility:hidden"' : ''}>
                <!-- Ketebalan sisi samping 3D garpu logam -->
                <path d="M ${cx - 12} 106
                         L ${cx + 12} 106
                         L ${cx + 21} 124
                         L ${cx + 21} 174
                         Q ${cx + 21} 178 ${cx + 17} 178
                         L ${cx + 12} 178
                         Q ${cx + 9} 178 ${cx + 9} 174
                         L ${cx + 9} 142
                         Q ${cx + 9} 133 ${cx} 133
                         Q ${cx - 9} 133 ${cx - 9} 142
                         L ${cx - 9} 174
                         Q ${cx - 9} 178 ${cx - 12} 178
                         L ${cx - 17} 178
                         Q ${cx - 21} 178 ${cx - 21} 174
                         L ${cx - 21} 124 Z"
                      fill="#475569" transform="translate(1.5, 2.5)" />

                <!-- Permukaan utama garpu logam berlapis timah -->
                <path data-terminal="fork" d="M ${cx - 12} 106
                         L ${cx + 12} 106
                         L ${cx + 21} 124
                         L ${cx + 21} 174
                         Q ${cx + 21} 178 ${cx + 17} 178
                         L ${cx + 12} 178
                         Q ${cx + 9} 178 ${cx + 9} 174
                         L ${cx + 9} 142
                         Q ${cx + 9} 133 ${cx} 133
                         Q ${cx - 9} 133 ${cx - 9} 142
                         L ${cx - 9} 174
                         Q ${cx - 9} 178 ${cx - 12} 178
                         L ${cx - 17} 178
                         Q ${cx - 21} 178 ${cx - 21} 174
                         L ${cx - 21} 124 Z"
                      fill="url(#forkFace_${uid})" stroke="#64748b" stroke-width="1" stroke-linejoin="round" />

                <!-- Bevel / kemiringan bahu garpu logam -->
                <path d="M ${cx - 18} 125 L ${cx - 10} 111 L ${cx + 10} 111 L ${cx + 18} 125"
                      fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="1.2" stroke-linecap="round" />

                <!-- 2. LEHER LARAS LOGAM TEMBAGA LAPIS TIMAH (CRIMP BARREL) -->
                <path d="M ${cx - 14.5} ${sleeveBotY - 3}
                         L ${cx + 14.5} ${sleeveBotY - 3}
                         L ${cx + 13} 112
                         Q ${cx} 116 ${cx - 13} 112 Z"
                      fill="url(#barrelMetal_${uid})" stroke="#334155" stroke-width="1" />
                </g>

                <!-- 3. SELONGSONG INSULASI VINIL (INSULATED VINYL SLEEVE) -->
                <!-- Badan silinder berpinggang (flared entry -> crimp waist -> collar) -->
                <path d="M ${cx - topHalfW} ${sleeveTopY}
                         Q ${cx} ${sleeveTopY - 6} ${cx + topHalfW} ${sleeveTopY}
                         C ${cx + topHalfW} ${sleeveTopY + 18} ${cx + waistHalfW} ${midY - 8} ${cx + waistHalfW} ${midY}
                         C ${cx + waistHalfW} ${midY + 10} ${cx + botHalfW} ${sleeveBotY - 12} ${cx + botHalfW} ${sleeveBotY - 3}
                         Q ${cx} ${sleeveBotY + 4} ${cx - botHalfW} ${sleeveBotY - 3}
                         C ${cx - botHalfW} ${sleeveBotY - 12} ${cx - waistHalfW} ${midY + 10} ${cx - waistHalfW} ${midY}
                         C ${cx - waistHalfW} ${midY - 8} ${cx - topHalfW} ${sleeveTopY + 18} ${cx - topHalfW} ${sleeveTopY} Z"
                      fill="url(#sleeveGrad_${uid})" stroke="${pal.rim}" stroke-width="1" />
                ${attached ? `<!-- Perpanjangan isolasi saat menempel di baut: besi garpu
                     tersembunyi di bawah baut, hanya warna skun yang terlihat -->
                <path class="skun-ext" d="M ${cx - botHalfW + 3} ${sleeveBotY - 8}
                         L ${cx + botHalfW - 3} ${sleeveBotY - 8}
                         L ${cx + 9} 152 L ${cx - 9} 152 Z"
                      fill="url(#sleeveGrad_${uid})" stroke="${pal.rim}" stroke-width="1" />` : ''}

                <!-- Bibir lubang masuk kabel di bagian atas selongsong (3D Rim & Inner Cavity) -->
                <g data-anchor="kabel">
                    <ellipse cx="${cx}" cy="${sleeveTopY}" rx="${topHalfW}" ry="5.5"
                             fill="${pal.dark}" stroke="${pal.rim}" stroke-width="1" />
                    <ellipse cx="${cx}" cy="${sleeveTopY + 0.5}" rx="${topHalfW - 4.5}" ry="3.2"
                             fill="${pal.hole}" />
                </g>

                <!-- Cincin lipatan kerah bawah selongsong (menjepit laras logam) -->
                <path d="M ${cx - botHalfW + 1} ${sleeveBotY - 6}
                         Q ${cx} ${sleeveBotY + 1} ${cx + botHalfW - 1} ${sleeveBotY - 6}"
                      fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.3" stroke-linecap="round" />

                <!-- Kilau refleksi vertikal khas plastik PVC selongsong -->
                <path d="M ${cx - topHalfW * 0.45} ${sleeveTopY + 8}
                         C ${cx - waistHalfW * 0.42} ${midY} ${cx - botHalfW * 0.44} ${sleeveBotY - 12} ${cx - botHalfW * 0.44} ${sleeveBotY - 7}"
                      fill="none" stroke="rgba(255,255,255,0.32)" stroke-width="3.2" stroke-linecap="round" />
            </svg>
        </div>
        `;
    }
}
customElements.define('fork-skun-lug', ForkSkunLug);
