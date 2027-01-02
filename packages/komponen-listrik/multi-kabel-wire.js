/**
 * <multi-kabel-wire> — kabel listrik berisolasi ala kabel pabrikan:
 * selongsong PVC berwarna (dengan kilau silinder + tulisan merek mengikuti
 * belokan) dan kedua ujungnya kupasan inti tembaga pendek.
 *
 * Dua mode pakai:
 * 1) Interaktif (bawaan, demo mandiri): kedua ujung tembaga bisa ditarik;
 *    saat menarik, klik kiri di kanvas menanam titik belokan; klik dua kali
 *    badan kabel meluruskannya. Titik awal dari atribut x1/y1/x2/y2.
 * 2) Tampilan kanvas (`interactive="false"`): ujung tidak bisa ditarik —
 *    geometri sepenuhnya diatur pemakai lewat atribut `points`
 *    (JSON: [{"x":..,"y":..}, ...] termasuk titik belokan), warna lewat
 *    `color` (earth|blue|black|red|yellow), teks pada selongsong lewat
 *    `label`/`brand`, dan cahaya hidup (`live`) saat kabel berarus.
 *    Badan kabel tetap menangkap klik (pointer-events stroke) agar
 *    pemakai kanvas bisa memilihnya; aksi kliknya urusan pemakai.
 *
 * Event: `wire-change` (bubbles+composed) berisi {id, color, points}
 * setiap perubahan geometri selesai (mode interaktif).
 */
class MultiKabelWire extends HTMLElement {
    static get observedAttributes() {
        return ['color', 'x1', 'y1', 'x2', 'y2', 'brand', 'label', 'points', 'live', 'interactive', 'hide-copper-start', 'hide-copper-end'];
    }

    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
        this._color = (this.getAttribute('color') || 'red').toLowerCase();
        this._brand = this.getAttribute('brand') || this.getAttribute('label') || 'MULTI KABEL';

        // Titik ujung 1 (atas) dan ujung 2 (bawah)
        this._p1 = {
            x: parseFloat(this.getAttribute('x1')) || 140,
            y: parseFloat(this.getAttribute('y1')) || 90
        };
        this._p2 = {
            x: parseFloat(this.getAttribute('x2')) || 140,
            y: parseFloat(this.getAttribute('y2')) || 360
        };

        // Daftar titik belokan (waypoints) di antara _p1 dan _p2
        this._waypoints = [];

        // Atribut points (JSON) — dipakai kanvas simulator; menang atas x1..y2.
        const ptsAwal = this._parsePoints(this.getAttribute('points'));
        if (ptsAwal) this._setPointsModel(ptsAwal);

        // Status penarikan ujung kabel: null | 'p1' | 'p2'
        this._draggingEnd = null;
        this._dragMoved = false;

        // Bind global event handlers (ikat sekali; dilepas di disconnectedCallback
        // atau saat interactive="false").
        this._windowBound = false;
        this._onWindowMouseMove = this._handleWindowMouseMove.bind(this);
        this._onWindowMouseUp = this._handleWindowMouseUp.bind(this);
        this._onWindowMouseDown = this._handleWindowMouseDown.bind(this);
        this._onWindowTouchMove = this._handleWindowTouchMove.bind(this);
        this._onWindowTouchEnd = this._handleWindowTouchEnd.bind(this);
    }

    connectedCallback() {
        this.render();
        this._bindComponentEvents();
        if (this._interactive()) this._bindWindow();
        this._redrawGeometry();
    }

    disconnectedCallback() {
        this._unbindWindow();
        this._draggingEnd = null;
        this._dragMoved = false;
    }

    attributeChangedCallback(name, oldVal, newVal) {
        if (oldVal === newVal) return;
        const sudahRender = this.shadowRoot.innerHTML !== '';
        if (name === 'color') {
            this._color = (newVal || 'red').toLowerCase();
            if (sudahRender) { this.render(); this._bindComponentEvents(); this._redrawGeometry(); }
        } else if (name === 'brand' || name === 'label') {
            this._brand = newVal || 'MULTI KABEL';
            if (sudahRender) { this.render(); this._bindComponentEvents(); this._redrawGeometry(); }
        } else if (name === 'x1' || name === 'y1' || name === 'x2' || name === 'y2') {
            if (name === 'x1') this._p1.x = parseFloat(newVal) || 0;
            if (name === 'y1') this._p1.y = parseFloat(newVal) || 0;
            if (name === 'x2') this._p2.x = parseFloat(newVal) || 0;
            if (name === 'y2') this._p2.y = parseFloat(newVal) || 0;
            if (sudahRender) this._redrawGeometry();
        } else if (name === 'points') {
            // Perubahan geometri saja: gambar ulang jalur tanpa render penuh
            // (dipanggil terus-menerus saat komponen pemilik kabel digeser).
            const pts = this._parsePoints(newVal);
            if (pts) this._setPointsModel(pts);
            if (sudahRender) this._redrawGeometry();
        } else if (name === 'live') {
            const svg = this.shadowRoot.querySelector('svg');
            if (svg) svg.classList.toggle('live', this._isLive());
        } else if (name === 'hide-copper-start' || name === 'hide-copper-end') {
            this._syncCopperVisibility();
            // Panjang selongsong harus dihitung ulang: saat skun menutup
            // kupasan, isolasi memanjang sampai tepat ke titik sambungan.
            if (sudahRender) this._redrawGeometry();
        } else if (name === 'interactive') {
            if (this._interactive()) {
                this._bindWindow();
                this._bindComponentEvents();
            } else {
                this._finishDragging();
                this._unbindWindow();
            }
        }
    }

    _syncCopperVisibility() {
        const start = this.shadowRoot.getElementById('endHandle1');
        const end = this.shadowRoot.getElementById('endHandle2');
        if (start) start.style.display = this.hasAttribute('hide-copper-start') ? 'none' : '';
        if (end) end.style.display = this.hasAttribute('hide-copper-end') ? 'none' : '';
    }

    _interactive() {
        return this.getAttribute('interactive') !== 'false';
    }

    _isLive() {
        const v = this.getAttribute('live');
        return v !== null && v !== 'false' && v !== '0';
    }

    _bindWindow() {
        if (this._windowBound) return;
        this._windowBound = true;
        window.addEventListener('mousemove', this._onWindowMouseMove);
        window.addEventListener('mouseup', this._onWindowMouseUp);
        window.addEventListener('mousedown', this._onWindowMouseDown, true);
        window.addEventListener('touchmove', this._onWindowTouchMove, { passive: false });
        window.addEventListener('touchend', this._onWindowTouchEnd);
    }

    _unbindWindow() {
        if (!this._windowBound) return;
        this._windowBound = false;
        window.removeEventListener('mousemove', this._onWindowMouseMove);
        window.removeEventListener('mouseup', this._onWindowMouseUp);
        window.removeEventListener('mousedown', this._onWindowMouseDown, true);
        window.removeEventListener('touchmove', this._onWindowTouchMove);
        window.removeEventListener('touchend', this._onWindowTouchEnd);
    }

    _parsePoints(teks) {
        if (!teks) return null;
        try {
            const arr = JSON.parse(teks);
            if (!Array.isArray(arr) || arr.length === 0) return null;
            return arr.map((p) => ({ x: Number(p?.x) || 0, y: Number(p?.y) || 0 }));
        } catch {
            return null;
        }
    }

    _setPointsModel(pts) {
        if (!pts || pts.length === 0) return;
        const salin = pts.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }));
        this._p1 = salin[0];
        this._waypoints = salin.slice(1, -1);
        this._p2 = salin.length > 1 ? salin[salin.length - 1] : { ...salin[0] };
    }

    /** API programatik: tetapkan seluruh geometri ([ujung1, ...belokan, ujung2]). */
    setPoints(pts) {
        this._setPointsModel(pts);
        this._redrawGeometry();
    }

    setColor(warna) {
        this.setAttribute('color', warna);
    }

    /** Teks merek/label yang tercetak pada selongsong isolasi. */
    setLabel(teks) {
        this.setAttribute('label', teks);
    }

    getPoints() {
        return [
            { x: this._p1.x, y: this._p1.y },
            ...this._waypoints.map(pt => ({ x: pt.x, y: pt.y })),
            { x: this._p2.x, y: this._p2.y }
        ];
    }

    clearBends() {
        this._waypoints = [];
        this._redrawGeometry();
        this._emitWireUpdate();
    }

    _getLocalCoords(clientX, clientY) {
        const parent = this.parentElement || document.body;
        const rect = parent.getBoundingClientRect();
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    }

    _startDraggingEnd(endKey, e) {
        if (!this._interactive()) return;
        e.preventDefault();
        e.stopPropagation();

        // Jika sedang dalam mode tarik-klik dan pengguna mengklik ulang ujung yang sama untuk selesai menempelkan
        if (this._draggingEnd === endKey) {
            this._finishDragging();
            return;
        }

        this._draggingEnd = endKey;
        this._dragMoved = false;

        // Angkat z-index kabel yang sedang ditarik agar berada di lapisan paling atas
        this.style.zIndex = '50';
    }

    _finishDragging() {
        if (!this._draggingEnd) return;
        this._draggingEnd = null;
        this._dragMoved = false;
        this.style.zIndex = '10';
        this._emitWireUpdate();
    }

    _handleWindowMouseMove(e) {
        if (!this._draggingEnd) return;
        const pos = this._getLocalCoords(e.clientX, e.clientY);
        this._dragMoved = true;

        if (this._draggingEnd === 'p1') {
            this._p1.x = pos.x;
            this._p1.y = pos.y;
        } else if (this._draggingEnd === 'p2') {
            this._p2.x = pos.x;
            this._p2.y = pos.y;
        }
        this._redrawGeometry();
    }

    _handleWindowTouchMove(e) {
        if (!this._draggingEnd || !e.touches || !e.touches[0]) return;
        e.preventDefault();
        const touch = e.touches[0];
        const pos = this._getLocalCoords(touch.clientX, touch.clientY);
        this._dragMoved = true;

        if (this._draggingEnd === 'p1') {
            this._p1.x = pos.x;
            this._p1.y = pos.y;
        } else if (this._draggingEnd === 'p2') {
            this._p2.x = pos.x;
            this._p2.y = pos.y;
        }
        this._redrawGeometry();
    }

    _handleWindowMouseUp(e) {
        if (!this._draggingEnd) return;
        // Jika pengguna melakukan klik-dan-tarik (drag & release), langsung lepas saat tombol mouse dilepas.
        // Namun jika pengguna hanya melakukan klik sekali (tanpa drag jauh) lalu menggerakkan mouse,
        // kabel tetap mengikuti kursor dan setiap klik di kanvas akan membelokkan kabel!
        if (this._dragMoved) {
            this._finishDragging();
        }
    }

    _handleWindowTouchEnd() {
        if (this._draggingEnd && this._dragMoved) {
            this._finishDragging();
        }
    }

    // Menangani klik pada kanvas saat kabel sedang ditarik untuk menambahkan titik belokan
    _handleWindowMouseDown(e) {
        if (!this._draggingEnd) return;

        // Klik kanan membatalkan/mengakhiri penarikan kabel
        if (e.button === 2) {
            e.preventDefault();
            e.stopPropagation();
            this._finishDragging();
            return;
        }

        // Cek apakah klik mengenai ujung kabel ini sendiri (untuk melepas/mengakhiri penarikan)
        const path = e.composedPath ? e.composedPath() : [];
        const hitEnd1 = this.shadowRoot.getElementById('endHandle1');
        const hitEnd2 = this.shadowRoot.getElementById('endHandle2');
        if (path.includes(hitEnd1) || path.includes(hitEnd2)) {
            return;
        }

        // Klik kiri di kanvas saat kabel sedang ditarik -> tambahkan titik belokan di posisi klik!
        if (e.button === 0) {
            e.stopPropagation();
            const pos = this._getLocalCoords(e.clientX, e.clientY);

            if (this._draggingEnd === 'p2') {
                // Tambahkan waypoint tepat sebelum p2
                const lastPt = this._waypoints.length > 0
                    ? this._waypoints[this._waypoints.length - 1]
                    : this._p1;
                if (Math.hypot(pos.x - lastPt.x, pos.y - lastPt.y) > 8) {
                    this._waypoints.push({ x: pos.x, y: pos.y });
                }
                this._p2.x = pos.x;
                this._p2.y = pos.y;
            } else if (this._draggingEnd === 'p1') {
                // Tambahkan waypoint tepat setelah p1
                const nextPt = this._waypoints.length > 0
                    ? this._waypoints[0]
                    : this._p2;
                if (Math.hypot(pos.x - nextPt.x, pos.y - nextPt.y) > 8) {
                    this._waypoints.unshift({ x: pos.x, y: pos.y });
                }
                this._p1.x = pos.x;
                this._p1.y = pos.y;
            }

            // Pertahankan mode penarikan aktif setelah belokan dibuat agar user bisa terus menarik atau klik belokan lagi
            this._dragMoved = false;
            this._redrawGeometry();
            this._emitWireUpdate();
        }
    }

    _emitWireUpdate() {
        this.dispatchEvent(new CustomEvent('wire-change', {
            bubbles: true,
            composed: true,
            detail: {
                id: this.id || null,
                color: this._color,
                points: this.getPoints()
            }
        }));
    }

    _bindComponentEvents() {
        // Mode tampilan kanvas: geometri & klik diatur pemakai luar;
        // badan kabel hanya menjadi sasaran klik (pointer-events stroke).
        if (!this._interactive()) return;
        const handle1 = this.shadowRoot.getElementById('endHandle1');
        const handle2 = this.shadowRoot.getElementById('endHandle2');
        const jacketHit = this.shadowRoot.getElementById('jacketHitPath');

        if (handle1) {
            handle1.addEventListener('mousedown', (e) => {
                if (e.button === 0) this._startDraggingEnd('p1', e);
            });
            handle1.addEventListener('touchstart', (e) => {
                this._startDraggingEnd('p1', e);
            }, { passive: false });
        }

        if (handle2) {
            handle2.addEventListener('mousedown', (e) => {
                if (e.button === 0) this._startDraggingEnd('p2', e);
            });
            handle2.addEventListener('touchstart', (e) => {
                this._startDraggingEnd('p2', e);
            }, { passive: false });
        }

        // Klik dua kali pada badan kabel untuk meluruskan kembali semua belokan
        if (jacketHit) {
            jacketHit.addEventListener('dblclick', (e) => {
                e.stopPropagation();
                this.clearBends();
            });
            jacketHit.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.clearBends();
            });
        }
    }

    _getColorPalette() {
        const palettes = {
            earth: {
                main: '#488726',
                highlight: '#6ab040',
                shadow: '#2b5714',
                stripe: '#b6c926',
                text: 'rgba(235, 248, 215, 0.88)'
            },
            blue: {
                main: '#145da8',
                highlight: '#2d7fd4',
                shadow: '#093463',
                stripe: null,
                text: 'rgba(220, 236, 252, 0.85)'
            },
            black: {
                main: '#1c1e22',
                highlight: '#3b4047',
                shadow: '#08090a',
                stripe: null,
                text: 'rgba(212, 216, 222, 0.85)'
            },
            red: {
                main: '#b51d22',
                highlight: '#de3b40',
                shadow: '#6e0d10',
                stripe: null,
                text: 'rgba(252, 220, 220, 0.85)'
            },
            yellow: {
                main: '#b4c421',
                highlight: '#d6e63c',
                shadow: '#7c8712',
                stripe: null,
                text: 'rgba(248, 252, 205, 0.85)'
            }
        };
        return palettes[this._color] || palettes.red;
    }

    /**
     * Membangun path SVG mulus dengan sudut belokan membulat (fillet radius)
     * untuk daftar titik [P1, ...waypoints, P2]
     */
    _buildRoundedPolylinePath(pts, cornerRadius = 16) {
        if (pts.length < 2) return '';
        if (pts.length === 2) {
            return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} L ${pts[1].x.toFixed(2)} ${pts[1].y.toFixed(2)}`;
        }

        let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;

        for (let i = 1; i < pts.length - 1; i++) {
            const prev = pts[i - 1];
            const curr = pts[i];
            const next = pts[i + 1];

            const v1x = prev.x - curr.x;
            const v1y = prev.y - curr.y;
            const len1 = Math.hypot(v1x, v1y);

            const v2x = next.x - curr.x;
            const v2y = next.y - curr.y;
            const len2 = Math.hypot(v2x, v2y);

            if (len1 < 1 || len2 < 1) {
                d += ` L ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`;
                continue;
            }

            const r = Math.min(cornerRadius, len1 * 0.45, len2 * 0.45);
            const startX = curr.x + (v1x / len1) * r;
            const startY = curr.y + (v1y / len1) * r;
            const endX = curr.x + (v2x / len2) * r;
            const endY = curr.y + (v2y / len2) * r;

            d += ` L ${startX.toFixed(2)} ${startY.toFixed(2)} Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)}`;
        }

        const last = pts[pts.length - 1];
        d += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
        return d;
    }

    /**
     * Memotong ujung awal dan ujung akhir polyline sepanjang `trimLen` (22px)
     * agar bagian ujung menjadi kupasan inti tembaga pendek yang identik di kedua sisi.
     */
    _trimEndsOfPoints(pts, trimLen, trimStart = true, trimEnd = true) {
        const cloned = pts.map(p => ({ x: p.x, y: p.y }));
        if (cloned.length < 2) return cloned;

        // Potong awal hanya jika ujung masih berupa kupasan tembaga.
        if (trimStart) {
            let remStart = trimLen;
            while (cloned.length > 2 && remStart > 0) {
                const segLen = Math.hypot(cloned[1].x - cloned[0].x, cloned[1].y - cloned[0].y);
                if (segLen <= remStart) {
                    remStart -= segLen;
                    cloned.shift();
                } else {
                    break;
                }
            }
            if (cloned.length >= 2) {
                const dx = cloned[1].x - cloned[0].x;
                const dy = cloned[1].y - cloned[0].y;
                const segLen = Math.hypot(dx, dy);
                if (segLen > 0.1) {
                    const actualTrim = Math.min(remStart, segLen * 0.42);
                    cloned[0].x += (dx / segLen) * actualTrim;
                    cloned[0].y += (dy / segLen) * actualTrim;
                }
            }
        }

        // Potong akhir hanya jika ujung masih berupa kupasan tembaga.
        if (trimEnd) {
            let remEnd = trimLen;
            while (cloned.length > 2 && remEnd > 0) {
                const n = cloned.length;
                const segLen = Math.hypot(cloned[n - 1].x - cloned[n - 2].x, cloned[n - 1].y - cloned[n - 2].y);
                if (segLen <= remEnd) {
                    remEnd -= segLen;
                    cloned.pop();
                } else {
                    break;
                }
            }
            if (cloned.length >= 2) {
                const n = cloned.length;
                const dx = cloned[n - 2].x - cloned[n - 1].x;
                const dy = cloned[n - 2].y - cloned[n - 1].y;
                const segLen = Math.hypot(dx, dy);
                if (segLen > 0.1) {
                    const actualTrim = Math.min(remEnd, segLen * 0.42);
                    cloned[n - 1].x += (dx / segLen) * actualTrim;
                    cloned[n - 1].y += (dy / segLen) * actualTrim;
                }
            }
        }

        return cloned;
    }

    _redrawGeometry() {
        if (!this.shadowRoot.innerHTML) return;
        const pts = this.getPoints();
        const copperLen = 22; // Kupasan ujung tembaga pendek yang sama di kedua ujung

        const jacketPts = this._trimEndsOfPoints(
            pts,
            copperLen,
            !this.hasAttribute('hide-copper-start'),
            !this.hasAttribute('hide-copper-end'),
        );
        const jacketD = this._buildRoundedPolylinePath(jacketPts, 16);

        // Update seluruh layer path selongsong isolasi
        const shadowPath = this.shadowRoot.getElementById('jacketShadowPath');
        const basePath = this.shadowRoot.getElementById('jacketBasePath');
        const highlightPath = this.shadowRoot.getElementById('jacketHighlightPath');
        const stripePath = this.shadowRoot.getElementById('jacketStripePath');
        const hitPath = this.shadowRoot.getElementById('jacketHitPath');
        const brandTextPath = this.shadowRoot.getElementById('brandTextPath');

        [shadowPath, basePath, highlightPath, stripePath, hitPath].forEach((el) => {
            if (el) el.setAttribute('d', jacketD);
        });

        // Atur teks merek "MULTI KABEL" di sepanjang jalur selongsong tengah
        if (brandTextPath && jacketPts.length >= 2) {
            // Pastikan teks tidak terbalik jika kabel ditarik dari kanan ke kiri
            const firstJ = jacketPts[0];
            const lastJ = jacketPts[jacketPts.length - 1];
            const textPts = firstJ.x > lastJ.x ? [...jacketPts].reverse() : jacketPts;
            brandTextPath.setAttribute('d', this._buildRoundedPolylinePath(textPts, 16));
        }

        // Update posisi & sudut kupasan tembaga Ujung 1 (p1 -> jacketPts[0])
        const end1Group = this.shadowRoot.getElementById('endHandle1');
        if (end1Group && jacketPts.length >= 1) {
            const tip = pts[0];
            const shoulder = jacketPts[0];
            const angle = (Math.atan2(tip.y - shoulder.y, tip.x - shoulder.x) * 180) / Math.PI;
            const actualCopper = Math.max(10, Math.hypot(tip.x - shoulder.x, tip.y - shoulder.y));
            end1Group.setAttribute('transform', `translate(${shoulder.x.toFixed(2)}, ${shoulder.y.toFixed(2)}) rotate(${angle.toFixed(2)})`);
            this._updateCopperTipLength('copper1', actualCopper);
        }

        // Update posisi & sudut kupasan tembaga Ujung 2 (p2 -> jacketPts[last])
        const end2Group = this.shadowRoot.getElementById('endHandle2');
        if (end2Group && jacketPts.length >= 1) {
            const tip = pts[pts.length - 1];
            const shoulder = jacketPts[jacketPts.length - 1];
            const angle = (Math.atan2(tip.y - shoulder.y, tip.x - shoulder.x) * 180) / Math.PI;
            const actualCopper = Math.max(10, Math.hypot(tip.x - shoulder.x, tip.y - shoulder.y));
            end2Group.setAttribute('transform', `translate(${shoulder.x.toFixed(2)}, ${shoulder.y.toFixed(2)}) rotate(${angle.toFixed(2)})`);
            this._updateCopperTipLength('copper2', actualCopper);
        }
    }

    _updateCopperTipLength(prefix, len) {
        const body = this.shadowRoot.getElementById(`${prefix}_body`);
        const cap = this.shadowRoot.getElementById(`${prefix}_cap`);
        const hit = this.shadowRoot.getElementById(`${prefix}_hit`);
        const copperR = 6.2;

        if (body) {
            body.setAttribute('d', `
                M -2 ${-copperR}
                L ${(len - 2.5).toFixed(2)} ${-copperR}
                Q ${len.toFixed(2)} ${-copperR} ${len.toFixed(2)} ${(-copperR + 2.5).toFixed(2)}
                L ${len.toFixed(2)} ${(copperR - 2.5).toFixed(2)}
                Q ${len.toFixed(2)} ${copperR} ${(len - 2.5).toFixed(2)} ${copperR}
                L -2 ${copperR} Z
            `);
        }
        if (cap) {
            cap.setAttribute('cx', (len - 1).toFixed(2));
        }
        if (hit) {
            hit.setAttribute('cx', (len * 0.6).toFixed(2));
        }

        [-3.6, -1.8, 0, 1.8, 3.6].forEach((_, idx) => {
            const strand = this.shadowRoot.getElementById(`${prefix}_s${idx}`);
            if (strand) {
                strand.setAttribute('x2', (len - 1.2).toFixed(2));
            }
        });
    }

    render() {
        const uid = Math.random().toString(36).substring(2, 8);
        const pal = this._getColorPalette();

        const buildCopperTipMarkup = (prefix) => {
            const copperR = 6.2;
            const jacketR = 9.2;
            const strandYs = [-3.6, -1.8, 0, 1.8, 3.6];
            const strandsSVG = strandYs.map((sy, idx) => `
                <line id="${prefix}_s${idx}" x1="0" y1="${sy}" x2="20" y2="${sy}"
                      stroke="${idx % 2 === 0 ? 'rgba(65, 28, 6, 0.45)' : 'rgba(255, 205, 130, 0.38)'}"
                      stroke-width="0.9" />
            `).join('');

            return `
                <!-- Kupasan inti tembaga pendek (dapat ditarik) -->
                <path id="${prefix}_body"
                      d="M -2 ${-copperR} L 19.5 ${-copperR} Q 22 ${-copperR} 22 ${-copperR + 2.5} L 22 ${copperR - 2.5} Q 22 ${copperR} 19.5 ${copperR} L -2 ${copperR} Z"
                      fill="url(#copperGrad_${uid})" stroke="#5e2c0a" stroke-width="0.6" />
                ${strandsSVG}
                <ellipse id="${prefix}_cap" cx="21" cy="0" rx="1.4" ry="${copperR - 0.4}"
                         fill="#8c4716" stroke="#5c2b09" stroke-width="0.5" />

                <!-- Bibir potongan selongsong isolasi bertemu tembaga -->
                <ellipse cx="0" cy="0" rx="2.2" ry="${jacketR}"
                         fill="${pal.main}" stroke="rgba(0, 0, 0, 0.35)" stroke-width="0.7" />
                <ellipse cx="0" cy="0" rx="1.2" ry="${copperR + 0.3}"
                         fill="#3d1c06" />

                <!-- Area tangkap pointer yang luas agar mudah diklik/ditarik -->
                <circle id="${prefix}_hit" cx="13" cy="0" r="18" fill="transparent" />
            `;
        };

        this.shadowRoot.innerHTML = `
        <style>
            :host {
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                pointer-events: none;
                z-index: 10;
            }

            svg {
                width: 100%;
                height: 100%;
                display: block;
                overflow: visible;
            }

            /* Kabel berarus: pendaran oranye di sekeliling selongsong */
            svg.live {
                filter: drop-shadow(0 0 6px rgba(234, 88, 12, 0.9));
            }

            .copper-end-handle {
                pointer-events: auto;
                cursor: grab;
            }

            .copper-end-handle:active {
                cursor: grabbing;
            }

            /* Mode tampilan kanvas: ujung tidak bisa ditarik,
               badan kabel tetap menangkap klik untuk pemilihan. */
            :host([interactive="false"]) .copper-end-handle {
                pointer-events: none;
            }

            .jacket-hit {
                pointer-events: stroke;
                cursor: pointer;
            }
        </style>

        <svg xmlns="http://www.w3.org/2000/svg" class="${this._isLive() ? 'live' : ''}">
            <defs>
                <!-- Gradasi Tembaga Murni -->
                <linearGradient id="copperGrad_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stop-color="#874212" />
                            <stop offset="30%" stop-color="#cc7735" />
                            <stop offset="58%" stop-color="#a8581d" />
                            <stop offset="86%" stop-color="#7c3b0e" />
                            <stop offset="100%" stop-color="#5c2907" />
                </linearGradient>

                <!-- Path tersembunyi untuk teks "MULTI KABEL" mengikuti belokan -->
                <path id="brandTextPath" d="" fill="none" />
            </defs>

            <!-- 1. BAYANGAN HALUS SELONGSONG KABEL -->
            <path id="jacketShadowPath"
                  fill="none"
                  stroke="rgba(0, 0, 0, 0.18)"
                  stroke-width="18.4"
                  stroke-linecap="butt"
                  stroke-linejoin="round"
                  transform="translate(2.5, 3)" />

            <!-- 2. BADAN UTAMA SELONGSONG ISOLASI PVC -->
            <path id="jacketBasePath"
                  fill="none"
                  stroke="${pal.main}"
                  stroke-width="18.4"
                  stroke-linecap="butt"
                  stroke-linejoin="round" />

            <!-- Strip kuning untuk kabel ground (earth) -->
            <path id="jacketStripePath"
                  fill="none"
                  stroke="${pal.stripe || 'transparent'}"
                  stroke-width="${pal.stripe ? '6.5' : '0'}"
                  stroke-dasharray="28 16"
                  stroke-linecap="butt"
                  stroke-linejoin="round" />

            <!-- Kilau silinder halus sepanjang bagian atas isolasi -->
            <path id="jacketHighlightPath"
                  fill="none"
                  stroke="${pal.highlight}"
                  stroke-width="4.5"
                  stroke-opacity="0.45"
                  stroke-linecap="butt"
                  stroke-linejoin="round" />

            <!-- 3. TULISAN MEREK "MULTI KABEL" MENGIKUTI JALUR & BELOKAN KABEL -->
            <text font-family="'Segoe UI', Arial, Helvetica, sans-serif"
                  font-size="8.2" font-weight="600" letter-spacing="0.85"
                  fill="${pal.text}" dy="3" style="pointer-events: none">
                <textPath href="#brandTextPath" startOffset="50%" text-anchor="middle">${this._brand}</textPath>
            </text>

            <!-- Hitbox stroke selongsong untuk double-click meluruskan belokan
                 (mode interaktif) / sasaran klik pemilihan (mode tampilan) -->
            <path id="jacketHitPath" class="jacket-hit"
                  fill="none"
                  stroke="transparent"
                  stroke-width="22"
                  stroke-linecap="butt"
                  stroke-linejoin="round" />

            <!-- 4. UJUNG TEMBAGA PENDEK 1 (DAPAT DITARIK) -->
            <g id="endHandle1" class="copper-end-handle">
                ${buildCopperTipMarkup('copper1')}
            </g>

            <!-- 5. UJUNG TEMBAGA PENDEK 2 (DAPAT DITARIK) -->
            <g id="endHandle2" class="copper-end-handle">
                ${buildCopperTipMarkup('copper2')}
            </g>
        </svg>
        `;
        this._syncCopperVisibility();
    }
}

customElements.define('multi-kabel-wire', MultiKabelWire);
