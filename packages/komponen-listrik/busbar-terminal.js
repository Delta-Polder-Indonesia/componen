// <busbar-terminal> — Busbar terminal tembaga 1 batang (adaptasi demo
// HTML pengguna; dari 5 batang per warna di demo, di sini cukup 1 unit
// yang warnanya bisa diganti-ganti seperti warna kabel di panel).
//
// 11 titik baut dari atas ke bawah: b1 (selongsong atas), b2..b10
// (kolom tengah), b11 (selongsong bawah) — semuanya SATU simpul listrik
// (adapter menghubungkannya sebagai rantai kontak yang selalu tertutup).
//
// Warna selongsong mengikuti palet warna kabel kanvas (WARNA_KABEL):
// red | yellow | black | blue | earth (hijau-kuning), diganti dari
// panel properti. Isolator silinder ujung selalu merah seperti demo.
//
// Klik baut memutar kepala bautnya 45° (perilaku demo).
// Atribut: color (red|yellow|black|blue|earth, bawaan red),
//          width (px, tinggi menyusul rasio 54:454)
const BUSBAR_STAGE_W = 54;
const BUSBAR_STAGE_H = 454;
const BUSBAR_TERMINALS = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11'];
const BUSBAR_COLORS = ['red', 'yellow', 'black', 'blue', 'earth'];
const BUSBAR_NATURAL_ANGLES = [12, -25, 42, -10, 18, -38, 8, 30, -15, 22, -8];

class BusbarTerminal extends HTMLElement {
    static get observedAttributes() { return ['color', 'width']; }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        const c = this.getAttribute('color');
        this._color = BUSBAR_COLORS.includes(c) ? c : 'red';
        this._width = this.getAttribute('width') || (BUSBAR_STAGE_W + 'px');
        this._angles = BUSBAR_NATURAL_ANGLES.slice();
    }

    connectedCallback() { this.render(); this.setupEvents(); this._applyColor(); }

    attributeChangedCallback(name, oldValue, newValue) {
        if (oldValue === newValue) return;
        if (name === 'color') {
            this._color = BUSBAR_COLORS.includes(newValue) ? newValue : 'red';
            this._applyColor();
        } else if (name === 'width') {
            this._width = newValue || (BUSBAR_STAGE_W + 'px');
            if (this.shadowRoot.host) this.shadowRoot.host.style.width = this._width;
            this._applyScale();
        }
    }

    get color() { return this._color; }
    set color(val) {
        const next = BUSBAR_COLORS.includes(val) ? val : 'red';
        if (this._color === next) return;
        this._color = next;
        this.setAttribute('color', next);
        this._applyColor();
    }

    _applyColor() {
        this.shadowRoot?.querySelectorAll('.color-sleeve').forEach((s) => {
            s.classList.remove('sleeve-red', 'sleeve-yellow', 'sleeve-black', 'sleeve-blue', 'sleeve-earth');
            s.classList.add('sleeve-' + this._color);
        });
    }

    // Panggung digambar pada ukuran asli demo lalu diskalakan ke lebar atribut.
    _applyScale() {
        const w = parseFloat(this._width) || BUSBAR_STAGE_W;
        const scale = w / BUSBAR_STAGE_W;
        const stage = this.shadowRoot?.querySelector('.busbar-stage');
        if (stage) stage.style.transform = `scale(${scale})`;
        const host = this.shadowRoot?.host;
        if (host) host.style.height = `${BUSBAR_STAGE_H * scale}px`;
    }

    setupEvents() {
        this.shadowRoot.querySelectorAll('.washer').forEach((washer) => {
            washer.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = BUSBAR_TERMINALS.indexOf(washer.dataset.terminal);
                if (idx < 0) return;
                this._angles[idx] += 45;
                const head = washer.querySelector('.bolt-head');
                if (head) head.style.transform = `rotate(${this._angles[idx]}deg)`;
            });
        });
    }

    render() {
        const bolt = (term, idx) =>
            `<div class="washer" data-terminal="${term}" title="Terminal ${term} — Klik untuk memutar baut"><div class="bolt-head" style="transform: rotate(${this._angles[idx]}deg)"></div></div>`;
        const kolomTengah = BUSBAR_TERMINALS.slice(1, 10).map((t, i) => bolt(t, i + 1)).join('');
        this.shadowRoot.innerHTML = `
        <style>
            :host {
                display: block;
                position: relative;
                width: ${this._width};
                user-select: none;
                -webkit-user-select: none;
                -webkit-tap-highlight-color: transparent;
                font-family: Arial, Helvetica, sans-serif;
            }
            .busbar-stage {
                position: absolute;
                left: 0;
                top: 0;
                width: ${BUSBAR_STAGE_W}px;
                height: ${BUSBAR_STAGE_H}px;
                transform-origin: 0 0;
            }

            /* Unit 1 batang busbar */
            .busbar-unit {
                position: relative;
                width: 54px;
                height: 454px;
                display: flex;
                justify-content: center;
                align-items: center;
            }

            /* Isolator silinder merah di ujung atas dan bawah */
            .insulator {
                position: absolute;
                left: 50%;
                transform: translateX(-50%);
                width: 54px;
                height: 54px;
                border-radius: 50%;
                background: radial-gradient(circle at 38% 32%, #d32f2f 0%, #9b1111 58%, #5e0808 100%);
                box-shadow:
                    0 6px 10px rgba(0, 0, 0, 0.35),
                    inset 0 2px 4px rgba(255, 130, 130, 0.45),
                    inset 0 -4px 6px rgba(40, 0, 0, 0.7);
                z-index: 1;
            }

            .insulator::after {
                content: "";
                position: absolute;
                inset: 5px;
                border-radius: 50%;
                border: 2px solid rgba(70, 0, 0, 0.55);
                box-shadow: inset 0 1px 2px rgba(255, 160, 160, 0.3);
            }

            .insulator.top { top: 4px; }
            .insulator.bottom { bottom: 4px; }

            /* Batang tembaga utama */
            .copper-bar {
                position: relative;
                width: 34px;
                height: 448px;
                background: linear-gradient(
                    90deg,
                    #7c4a2d 0%,
                    #b5734c 18%,
                    #ce8960 48%,
                    #a86640 82%,
                    #6e3f24 100%
                );
                border-radius: 2px;
                box-shadow:
                    2px 5px 10px rgba(0, 0, 0, 0.3),
                    -1px 0 3px rgba(0, 0, 0, 0.2),
                    inset 1px 0 1px rgba(255, 215, 185, 0.4);
                z-index: 2;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                align-items: center;
            }

            /* Selongsong isolasi warna di ujung atas dan bawah batang */
            .color-sleeve {
                width: 100%;
                height: 48px;
                display: flex;
                align-items: center;
                justify-content: center;
                position: relative;
                box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.28), inset 0 -1px 2px rgba(0, 0, 0, 0.45);
            }

            .color-sleeve.top {
                border-top-left-radius: 2px;
                border-top-right-radius: 2px;
                border-bottom: 1px solid rgba(0, 0, 0, 0.35);
            }

            .color-sleeve.bottom {
                border-bottom-left-radius: 2px;
                border-bottom-right-radius: 2px;
                border-top: 1px solid rgba(0, 0, 0, 0.35);
            }

            .sleeve-red {
                background: linear-gradient(90deg, #b85656 0%, #dc7373 50%, #a34646 100%);
            }

            .sleeve-yellow {
                background: linear-gradient(90deg, #b8b800 0%, #e6e600 50%, #9e9e00 100%);
            }

            .sleeve-black {
                background: linear-gradient(90deg, #1b1b1b 0%, #363636 50%, #141414 100%);
            }

            .sleeve-blue {
                background: linear-gradient(90deg, #2b4c7e 0%, #3f68a6 50%, #223d66 100%);
            }

            /* Earth: hijau-kuning belang seperti kabel earth */
            .sleeve-earth {
                background: repeating-linear-gradient(45deg, #488726 0 6px, #b6c926 6px 12px);
            }

            /* Deretan 9 baut terminal di bagian tengah batang tembaga */
            .bolts-column {
                flex: 1;
                width: 100%;
                display: flex;
                flex-direction: column;
                justify-content: space-evenly;
                align-items: center;
                padding: 4px 0;
            }

            /* Ring / Washer logam */
            .washer {
                width: 27px;
                height: 27px;
                border-radius: 50%;
                background: radial-gradient(circle at 35% 35%, #e6e8ea 0%, #9ea3a8 65%, #5c6064 100%);
                box-shadow: 0 2px 3px rgba(0, 0, 0, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.8);
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                transition: transform 0.15s ease;
            }

            .washer:active { transform: scale(0.94); }

            /* Kepala baut plus */
            .bolt-head {
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: radial-gradient(circle at 35% 30%, #f5f6f7 0%, #b4b8bd 60%, #73777c 100%);
                border: 1px solid #595d61;
                position: relative;
                box-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
                transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
            }

            .bolt-head::before,
            .bolt-head::after {
                content: "";
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background-color: #3a3d40;
                border-radius: 1px;
            }

            .bolt-head::before { width: 12px; height: 3px; }
            .bolt-head::after { width: 3px; height: 12px; }

            .color-sleeve .washer { width: 29px; height: 29px; }
            .color-sleeve .bolt-head { width: 22px; height: 22px; }
        </style>
        <div class="busbar-stage">
          <div class="busbar-unit">
            <div class="insulator top"></div>
            <div class="insulator bottom"></div>
            <div class="copper-bar">
              <div class="color-sleeve top sleeve-${this._color}">${bolt('b1', 0)}</div>
              <div class="bolts-column">${kolomTengah}</div>
              <div class="color-sleeve bottom sleeve-${this._color}">${bolt('b11', 10)}</div>
            </div>
          </div>
        </div>`;
        this._applyScale();
    }
}

customElements.define('busbar-terminal', BusbarTerminal);
