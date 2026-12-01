(function () {
    const mapEl = document.getElementById('map');
    if (!mapEl || typeof L === 'undefined') {
        if (mapEl) {
            mapEl.innerHTML = '<div style="padding:120px 24px;text-align:center;color:#991b1b;font-size:13px;">Pustaka Leaflet (<code>L</code>) belum termuat. Periksa koneksi internet lalu tekan <b>Ctrl + F5</b>.</div>';
        }
        return;
    }

    // 1. INISIALISASI PETA & BASEMAP
    const map = L.map('map').setView([-7.485, 110.249], 16);

    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19
    });

    const earthSatelit = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community',
        maxZoom: 19
    });

    const earthHybridLabel = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
        attribution: '&copy; Esri',
        maxZoom: 19
    });

    const earthHybrid = L.layerGroup([earthSatelit, earthHybridLabel]);

    const topoMap = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        attribution: 'Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap (CC-BY-SA)',
        maxZoom: 17
    });

    // Basemap aktif default saat halaman dibuka
    osm.addTo(map);

    // 2. LAYER GROUP
    const layerPL = L.layerGroup().addTo(map);
    const layerBidang = L.layerGroup().addTo(map);
    const layerJalan = L.layerGroup().addTo(map);
    const layerBatas = L.layerGroup().addTo(map);
    const layerToponim = L.layerGroup().addTo(map);
    const layerUkur = L.layerGroup().addTo(map);
    const layerHasilCari = L.layerGroup().addTo(map);
    const layerDigitasiDraft = L.layerGroup().addTo(map);

    let toponimRawData = null;
    let rawLayerData = {};
    let bidangEntries = [];
    let fittedOnce = false;
    let modeUkur = null;     // null | 'jarak' | 'luas'
    let modeDigitasi = null; // null | 'titik' | 'garis' | 'poligon'
    let drafGeoJSON = null;

    // 3. KAMUS LABEL ATRIBUT
    const KAMUS_KBBI = {
        id: 'Nomor Urut',
        fid: 'Nomor Identitas Fitur',
        objectid: 'Nomor Objek',
        nama: 'Nama',
        namobj: 'Nama Unsur',
        toponim: 'Nama Toponimi',
        no_hak: 'Nomor Hak',
        nohak: 'Nomor Hak',
        jenis_hak: 'Jenis Hak Tanah',
        hak: 'Jenis Hak Tanah',
        status_hak: 'Status Hak',
        luas: 'Luas Bidang',
        luas_m2: 'Luas Bidang',
        luas_ha: 'Luas Bidang (Hektare)',
        shape_area: 'Luas Geometri',
        shape_leng: 'Panjang Geometri (m)',
        pemilik: 'Nama Pemilik',
        penggunaan: 'Penggunaan Lahan',
        pl: 'Penggunaan Lahan',
        kls_pl: 'Kelas Penggunaan Lahan',
        fungsi: 'Fungsi',
        jalan: 'Nama Jalan',
        jenis_jalan: 'Jenis Jalan',
        desa: 'Desa atau Kelurahan',
        wadmkd: 'Desa atau Kelurahan',
        kecamatan: 'Kecamatan',
        wadmkc: 'Kecamatan',
        kabupaten: 'Kabupaten atau Kota',
        wadmkk: 'Kabupaten atau Kota',
        remark: 'Catatan',
        keterangan: 'Keterangan',
        ket: 'Keterangan',
        sumber: 'Sumber Data'
    };

    function getLoginUrl() {
        return window.APP_LOGIN_URL || 'login.php';
    }

    function labelKBBI(kunci) {
        const bersih = String(kunci).toLowerCase().trim();
        if (KAMUS_KBBI[bersih]) return KAMUS_KBBI[bersih];
        return bersih
            .replace(/_/g, ' ')
            .replace(/\b\w/g, huruf => huruf.toUpperCase());
    }

    function buatPopupKBBI(namaLayer, atribut) {
        const judul = labelKBBI(namaLayer);
        let baris = '';

        for (const [kunci, nilai] of Object.entries(atribut || {})) {
            const kRendah = kunci.toLowerCase();
            if (kRendah === 'geom' || kRendah === 'gid' || kRendah === 'geometry') continue;
            if (nilai === null || nilai === undefined || String(nilai).trim() === '') continue;

            const label = labelKBBI(kunci);
            let nilaiTampil = nilai;
            if ((kRendah.includes('luas') || kRendah === 'shape_area') && !isNaN(parseFloat(nilai))) {
                nilaiTampil = `${Number(nilai).toLocaleString('id-ID', { maximumFractionDigits: 2 })} m²`;
            }
            baris += `<tr><td>${label}</td><td>${nilaiTampil}</td></tr>`;
        }

        if (!baris) baris = '<tr><td colspan="2">Tidak ada rincian atribut.</td></tr>';

        return `
            <div style="min-width:185px;">
                <b style="color:#1e3a8a; font-size:12px;">${judul}</b>
                <hr style="margin:4px 0;">
                <table class="attr-table">${baris}</table>
            </div>
        `;
    }

    function sedangMenggambar() {
        return Boolean(modeUkur || modeDigitasi);
    }

    map.on('popupopen', (e) => {
        if (sedangMenggambar()) {
            map.closePopup(e.popup);
        }
    });

    function getFeatureText(feature) {
        if (!feature || !feature.properties) return '';
        return Object.values(feature.properties).join(' ').toLowerCase();
    }

    // 4. STYLE BIDANG TANAH
    function getStyleBidang(feature) {
        const text = getFeatureText(feature);
        let strokeColor = '#374151';
        let fillColor = '#6b7280';

        if (text.match(/(hak milik|milik|\bhm\b)/i)) {
            strokeColor = '#d97706';
            fillColor = '#f59e0b';
        } else if (text.match(/(guna usaha|\bhgu\b)/i)) {
            strokeColor = '#65a30d';
            fillColor = '#8c9e00';
        } else if (text.match(/(guna bangunan|\bhgb\b)/i)) {
            strokeColor = '#2563eb';
            fillColor = '#93c5fd';
        } else if (text.match(/(hak pakai|\bhp\b)/i)) {
            strokeColor = '#15803d';
            fillColor = '#22c55e';
        } else if (text.match(/(pengelolaan|\bhpl\b)/i)) {
            strokeColor = '#701a75';
            fillColor = '#c026d3';
        } else if (text.match(/(wakaf)/i)) {
            strokeColor = '#1e3a8a';
            fillColor = '#1d4ed8';
        } else if (text.match(/(adat|tanah adat)/i)) {
            strokeColor = '#0891b2';
            fillColor = '#06b6d4';
        }

        return {
            color: strokeColor,
            weight: 1.2,
            fillColor: fillColor,
            fillOpacity: 0.45
        };
    }

    // 5. STYLE PENGGUNAAN LAHAN
    function getStylePL(feature) {
        const text = getFeatureText(feature);
        let color = '#facc15';

        if (text.match(/(permukiman|pemukiman|bangunan|perumahan|dusun)/i)) {
            color = '#f97316';
        } else if (text.match(/(sawah|padi)/i)) {
            color = '#4ade80';
        } else if (text.match(/(kebun|tegalan|ladang)/i)) {
            color = '#a3e635';
        } else if (text.match(/(hutan|pohon)/i)) {
            color = '#15803d';
        } else if (text.match(/(semak|belukar)/i)) {
            color = '#86efac';
        } else if (text.match(/(sungai|air|kolam)/i)) {
            color = '#3b82f6';
        } else if (text.match(/(fasilitas|sekolah|masjid|kantor)/i)) {
            color = '#ef4444';
        }

        return {
            color: '#ffffff',
            weight: 0.6,
            fillColor: color,
            fillOpacity: 0.55
        };
    }

    // 6. STYLE JALAN & BATAS ADMIN
    function getStyleJalan(feature) {
        const text = getFeatureText(feature);
        let color = '#d97706';
        let weight = 2.2;
        let dashArray = null;

        if (text.match(/(arteri|kolektor|utama|provinsi|kabupaten)/i)) {
            color = '#b91c1c';
            weight = 3.5;
        } else if (text.match(/(lokal|desa)/i)) {
            color = '#ea580c';
            weight = 2.5;
        } else if (text.match(/(lingkungan|gang|setapak)/i)) {
            color = '#6b7280';
            weight = 1.5;
            dashArray = '4, 4';
        }

        return { color, weight, dashArray };
    }

    function getStyleBatas() {
        return {
            color: '#000000',
            weight: 3,
            dashArray: '10, 4, 2, 4',
            fill: false
        };
    }

    const LAYER_GROUP_MAP = {
        penggunaan_lahan: { group: layerPL, style: getStylePL },
        bidang_tanah: { group: layerBidang, style: getStyleBidang },
        jaringan_jalan: { group: layerJalan, style: getStyleJalan },
        batas_admin: { group: layerBatas, style: getStyleBatas },
        toponim: { group: layerToponim, style: null }
    };

    // 7. TOPONIMI
    function getToponimIcon(nama) {
        const text = String(nama).toLowerCase();
        let iconClass = 'fa-solid fa-location-dot';
        let iconColor = '#0284c7';

        if (text.match(/(masjid|mushola|musala)/i)) {
            iconClass = 'fa-solid fa-mosque';
            iconColor = '#16a34a';
        } else if (text.match(/(\bsd\b|\bsdn\b|\btk\b|paud|sekolah|\bsmk\b|\bsmp\b)/i)) {
            iconClass = 'fa-solid fa-graduation-cap';
            iconColor = '#2563eb';
        } else if (text.match(/(posyandu|puskesmas|klinik|bidan|\bdr\b)/i)) {
            iconClass = 'fa-solid fa-kit-medical';
            iconColor = '#dc2626';
        } else if (text.match(/(makam|kuburan)/i)) {
            iconClass = 'fa-solid fa-monument';
            iconColor = '#4b5563';
        } else if (text.match(/(warung|toko|ukm|caffe|angkringan|bakso|mie|kopi|pembuatan|batu bata)/i)) {
            iconClass = 'fa-solid fa-store';
            iconColor = '#d97706';
        } else if (text.match(/(bengkel|servis)/i)) {
            iconClass = 'fa-solid fa-wrench';
            iconColor = '#475569';
        } else if (text.match(/(pos kamling|kamling)/i)) {
            iconClass = 'fa-solid fa-shield-halved';
            iconColor = '#059669';
        } else if (text.match(/(balai|\brt\b|\brw\b|kantor)/i)) {
            iconClass = 'fa-solid fa-landmark';
            iconColor = '#7c3aed';
        }

        const safeTitle = String(nama).replace(/"/g, '&quot;');
        return `<div class="toponim-badge" title="${safeTitle}"><i class="${iconClass}" style="color:${iconColor};"></i><span>${nama}</span></div>`;
    }

    function getLatLngFromGeometry(geom) {
        if (!geom || !geom.type || !geom.coordinates) return null;
        if (geom.type === 'Point') {
            return L.latLng(geom.coordinates[1], geom.coordinates[0]);
        }
        if (geom.type === 'MultiPoint' && geom.coordinates.length > 0) {
            return L.latLng(geom.coordinates[0][1], geom.coordinates[0][0]);
        }
        const tempLayer = L.geoJSON(geom);
        if (tempLayer.getBounds().isValid()) {
            return tempLayer.getBounds().getCenter();
        }
        return null;
    }

    function renderToponimDecluttered() {
        layerToponim.clearLayers();
        if (!toponimRawData || !Array.isArray(toponimRawData.features)) return;

        const zoom = map.getZoom();
        const minDistX = zoom >= 18 ? 70 : zoom >= 17 ? 100 : 135;
        const minDistY = zoom >= 18 ? 22 : zoom >= 17 ? 28 : 34;
        const placedPoints = [];
        const interaktif = !sedangMenggambar();

        toponimRawData.features.forEach(feature => {
            const latlng = getLatLngFromGeometry(feature.geometry);
            if (!latlng) return;

            const pt = map.latLngToContainerPoint(latlng);
            const overlaps = placedPoints.some(p =>
                Math.abs(p.x - pt.x) < minDistX && Math.abs(p.y - pt.y) < minDistY
            );
            if (overlaps) return;
            placedPoints.push(pt);

            const props = feature.properties || {};
            const nama = props.nama || props.toponim || props.namobj || props.keterangan || props.ket || 'Sarana';

            const marker = L.marker(latlng, {
                interactive: interaktif,
                icon: L.divIcon({
                    className: 'custom-toponim-marker',
                    html: getToponimIcon(nama),
                    iconSize: [130, 20],
                    iconAnchor: [65, 10]
                })
            });

            marker.bindPopup(buatPopupKBBI('toponim', props));
            marker.on('click', (e) => {
                if (sedangMenggambar()) {
                    marker.closePopup();
                    map.fire('click', { latlng: e.latlng || latlng });
                }
            });

            layerToponim.addLayer(marker);
        });
    }

    // HITUNG LUAS & PANJANG
    function hitungPanjangMeter(latlngs) {
        let total = 0;
        for (let i = 1; i < latlngs.length; i++) {
            total += latlngs[i - 1].distanceTo(latlngs[i]);
        }
        return total;
    }

    function hitungLuasM2(latlngs) {
        if (!Array.isArray(latlngs) || latlngs.length < 3) return 0;
        const radius = 6378137;
        let area = 0;
        const n = latlngs.length;

        for (let i = 0; i < n; i++) {
            const p1 = latlngs[i];
            const p2 = latlngs[(i + 1) % n];
            const lon1 = (p1.lng * Math.PI) / 180;
            const lon2 = (p2.lng * Math.PI) / 180;
            const lat1 = (p1.lat * Math.PI) / 180;
            const lat2 = (p2.lat * Math.PI) / 180;
            area += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
        }
        return Math.abs((area * radius * radius) / 2);
    }

    function getLuasBidangM2(feature, layer) {
        const props = feature.properties || {};
        for (const [k, v] of Object.entries(props)) {
            const kl = k.toLowerCase();
            if (kl === 'luas' || kl === 'luas_m2' || kl === 'luas_ha' || kl === 'shape_area' || kl.includes('luas') || kl.includes('area')) {
                const angka = parseFloat(String(v).replace(',', '.'));
                if (!isNaN(angka) && angka > 0) {
                    return kl.includes('ha') ? angka * 10000 : angka;
                }
            }
        }

        if (layer && typeof layer.getLatLngs === 'function') {
            const raw = layer.getLatLngs();
            const rings = Array.isArray(raw[0])
                ? (Array.isArray(raw[0][0]) ? raw.flat() : raw)
                : [raw];
            let total = 0;
            rings.forEach(ring => {
                if (Array.isArray(ring) && ring.length >= 3) {
                    total += hitungLuasM2(ring);
                }
            });
            return total;
        }
        return 0;
    }

    // 8. LOAD LAYER (MENDUKUNG PHP & GITHUB PAGES STATIS)
    const STORAGE_PREFIX = 'sitami_custom_';
    let sqlJsPromise = null;

    function getSqlJs() {
        if (sqlJsPromise) return sqlJsPromise;
        if (typeof window.initSqlJs !== 'function') {
            return Promise.reject(new Error('Pustaka sql.js tidak tersedia.'));
        }
        sqlJsPromise = window.initSqlJs({
            locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${file}`
        });
        return sqlJsPromise;
    }

    function utm49SToWgs84(easting, northing) {
        const a = 6378137.0;
        const f = 1 / 298.257223563;
        const e2 = 2 * f - f * f;
        const ep2 = e2 / (1 - e2);
        const k0 = 0.9996;
        const lon0 = 111 * Math.PI / 180; // UTM Zone 49 central meridian

        const x = easting - 500000.0;
        const y = northing - 10000000.0; // Southern hemisphere

        const M = y / k0;
        const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * Math.pow(e2, 3) / 256));
        const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));

        const J1 = 3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32;
        const J2 = 21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32;
        const J3 = 151 * Math.pow(e1, 3) / 96;
        const J4 = 1097 * Math.pow(e1, 4) / 512;

        const fp = mu + J1 * Math.sin(2 * mu) + J2 * Math.sin(4 * mu) + J3 * Math.sin(6 * mu) + J4 * Math.sin(8 * mu);
        const sinFp = Math.sin(fp);
        const cosFp = Math.cos(fp);
        const tanFp = Math.tan(fp);

        const C1 = ep2 * cosFp * cosFp;
        const T1 = tanFp * tanFp;
        const R1 = a * (1 - e2) / Math.pow(1 - e2 * sinFp * sinFp, 1.5);
        const N1 = a / Math.sqrt(1 - e2 * sinFp * sinFp);
        const D = x / (N1 * k0);

        const lat = fp - (N1 * tanFp / R1) * (
            D * D / 2
            - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4) / 24
            + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6) / 720
        );

        const lon = lon0 + (
            D
            - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6
            + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5) / 120
        ) / cosFp;

        return [lon * 180 / Math.PI, lat * 180 / Math.PI];
    }

    function reprojectCoords(coords) {
        if (!Array.isArray(coords)) return coords;
        if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
            if (Math.abs(coords[0]) > 180 || Math.abs(coords[1]) > 90) {
                return utm49SToWgs84(coords[0], coords[1]);
            }
            return [coords[0], coords[1]];
        }
        return coords.map(reprojectCoords);
    }

    function normalizeGeoJSONToWgs84(fc) {
        if (!fc || !Array.isArray(fc.features)) return { type: 'FeatureCollection', features: [] };
        fc.features = fc.features.map(fitur => {
            if (!fitur || !fitur.geometry || !fitur.geometry.coordinates) return fitur;
            return {
                ...fitur,
                geometry: {
                    ...fitur.geometry,
                    coordinates: reprojectCoords(fitur.geometry.coordinates)
                }
            };
        });
        return fc;
    }

    function parseWkb(view, offset) {
        const le = view.getUint8(offset) === 1;
        offset += 1;
        let rawType = view.getUint32(offset, le);
        offset += 4;

        let hasZ = false;
        let hasM = false;
        if (rawType >= 1000 && rawType < 2000) {
            hasZ = true;
            rawType -= 1000;
        } else if (rawType >= 2000 && rawType < 3000) {
            hasM = true;
            rawType -= 2000;
        } else if (rawType >= 3000 && rawType < 4000) {
            hasZ = true;
            hasM = true;
            rawType -= 3000;
        } else {
            if (rawType & 0x80000000) hasZ = true;
            if (rawType & 0x40000000) hasM = true;
            rawType = rawType & 0xFF;
        }

        const dims = 2 + (hasZ ? 1 : 0) + (hasM ? 1 : 0);

        function readPoint() {
            const x = view.getFloat64(offset, le);
            const y = view.getFloat64(offset + 8, le);
            offset += dims * 8;
            return [x, y];
        }

        function readRing() {
            const count = view.getUint32(offset, le);
            offset += 4;
            const pts = [];
            for (let i = 0; i < count; i++) pts.push(readPoint());
            return pts;
        }

        if (rawType === 1) {
            return { geometry: { type: 'Point', coordinates: readPoint() }, offset };
        }
        if (rawType === 2) {
            return { geometry: { type: 'LineString', coordinates: readRing() }, offset };
        }
        if (rawType === 3) {
            const ringCount = view.getUint32(offset, le);
            offset += 4;
            const rings = [];
            for (let i = 0; i < ringCount; i++) rings.push(readRing());
            return { geometry: { type: 'Polygon', coordinates: rings }, offset };
        }
        if (rawType === 4 || rawType === 5 || rawType === 6) {
            const geomCount = view.getUint32(offset, le);
            offset += 4;
            const coords = [];
            for (let i = 0; i < geomCount; i++) {
                const sub = parseWkb(view, offset);
                offset = sub.offset;
                if (sub.geometry) coords.push(sub.geometry.coordinates);
            }
            const typeMap = { 4: 'MultiPoint', 5: 'MultiLineString', 6: 'MultiPolygon' };
            return { geometry: { type: typeMap[rawType], coordinates: coords }, offset };
        }
        return { geometry: null, offset };
    }

    function parseGpkgGeometry(bytes) {
        if (!bytes || bytes.length < 8) return null;
        if (bytes[0] !== 0x47 || bytes[1] !== 0x50) return null; // 'GP'
        const flags = bytes[3];
        const envIndicator = (flags >> 1) & 0x07;
        const envBytesMap = { 0: 0, 1: 32, 2: 48, 3: 48, 4: 64 };
        const headerLen = 8 + (envBytesMap[envIndicator] || 0);
        if (bytes.length <= headerLen + 5) return null;

        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return parseWkb(view, headerLen).geometry;
    }

    async function loadGeoPackageBuffer(buffer) {
        const SQL = await getSqlJs();
        const db = new SQL.Database(new Uint8Array(buffer));
        try {
            const meta = db.exec('SELECT table_name, column_name FROM gpkg_geometry_columns LIMIT 1');
            if (!meta.length || !meta[0].values.length) {
                return { type: 'FeatureCollection', features: [] };
            }
            const tableName = meta[0].values[0][0];
            const geomCol = meta[0].values[0][1];
            const res = db.exec(`SELECT * FROM "${tableName.replace(/"/g, '""')}"`);
            if (!res.length) return { type: 'FeatureCollection', features: [] };

            const cols = res[0].columns;
            const geomIdx = cols.indexOf(geomCol);
            const features = [];

            res[0].values.forEach(row => {
                if (geomIdx < 0 || !row[geomIdx]) return;
                const geom = parseGpkgGeometry(row[geomIdx]);
                if (!geom) return;
                const props = {};
                cols.forEach((col, i) => {
                    if (i !== geomIdx) props[col] = row[i];
                });
                features.push({ type: 'Feature', properties: props, geometry: geom });
            });

            return normalizeGeoJSONToWgs84({ type: 'FeatureCollection', features });
        } finally {
            db.close();
        }
    }

    function loadCustomFeatures(layerName) {
        try {
            const raw = localStorage.getItem(STORAGE_PREFIX + layerName);
            const arr = JSON.parse(raw || '[]');
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    }

    function saveCustomFeatures(layerName, newFeatures) {
        try {
            const existing = loadCustomFeatures(layerName);
            const merged = existing.concat(newFeatures);
            localStorage.setItem(STORAGE_PREFIX + layerName, JSON.stringify(merged));
            return true;
        } catch (_) {
            return false;
        }
    }

    function renderLayerData(layerName, leafletGroup, styleConfig, data) {
        leafletGroup.clearLayers();
        if (!data || !Array.isArray(data.features) || data.features.length === 0) return;

        rawLayerData[layerName] = data;

        if (layerName === 'toponim') {
            toponimRawData = data;
            renderToponimDecluttered();
            return;
        }

        if (layerName === 'bidang_tanah') {
            bidangEntries = [];
        }

        const geojsonLayer = L.geoJSON(data, {
            style: typeof styleConfig === 'function' ? styleConfig : function () { return styleConfig; },
            onEachFeature: function (feature, layer) {
                if (feature.properties) {
                    layer.bindPopup(buatPopupKBBI(layerName, feature.properties));
                    layer.on('click', (e) => {
                        if (sedangMenggambar()) {
                            layer.closePopup();
                            if (e.latlng) {
                                map.fire('click', { latlng: e.latlng });
                            }
                        }
                    });
                }

                if (layerName === 'bidang_tanah') {
                    const luasM2 = getLuasBidangM2(feature, layer);
                    const p = feature.properties || {};
                    const label = p.no_hak || p.nohak || p.nama || p.pemilik || p.id || `Persil #${bidangEntries.length + 1}`;
                    bidangEntries.push({ feature, layer, luasM2, label });
                }
            }
        });

        leafletGroup.addLayer(geojsonLayer);

        if (layerName === 'batas_admin' && !fittedOnce && geojsonLayer.getBounds().isValid()) {
            map.fitBounds(geojsonLayer.getBounds(), { padding: [20, 20] });
            fittedOnce = true;
        }
    }

    async function fetchStaticLayer(layerName) {
        try {
            const geoRes = await fetch(`./data/${encodeURIComponent(layerName)}.geojson`);
            if (geoRes.ok) {
                const ct = (geoRes.headers.get('content-type') || '').toLowerCase();
                if (ct.includes('json') || ct.includes('geo')) {
                    return await geoRes.json();
                }
                const text = await geoRes.text();
                return JSON.parse(text);
            }
        } catch (_) {
            // Fall through to raw root layer file
        }

        const res = await fetch(`./${encodeURIComponent(layerName)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const header = String.fromCharCode(...bytes.slice(0, 15));

        if (header.startsWith('SQLite format 3')) {
            return await loadGeoPackageBuffer(buf);
        }

        const text = new TextDecoder('utf-8').decode(bytes);
        return normalizeGeoJSONToWgs84(JSON.parse(text));
    }

    function loadLayer(layerName, leafletGroup, styleConfig) {
        const custom = loadCustomFeatures(layerName);

        const fetcher = window.APP_STATIC_MODE
            ? fetchStaticLayer(layerName)
            : fetch(`get_geojson.php?layer=${encodeURIComponent(layerName)}`)
                .then(async (response) => {
                    const ct = (response.headers.get('content-type') || '').toLowerCase();
                    if (!response.ok || !ct.includes('json')) {
                        throw new Error('Fallback ke berkas statis');
                    }
                    return response.json();
                })
                .catch(() => fetchStaticLayer(layerName));

        fetcher
            .then(data => {
                const fc = (data && Array.isArray(data.features))
                    ? data
                    : { type: 'FeatureCollection', features: [] };
                if (custom.length > 0) {
                    fc.features = fc.features.concat(custom);
                }
                renderLayerData(layerName, leafletGroup, styleConfig, fc);
            })
            .catch(err => console.error(`Gagal memuat ${layerName}:`, err));
    }

    Object.entries(LAYER_GROUP_MAP).forEach(([nama, cfg]) => {
        loadLayer(nama, cfg.group, cfg.style);
    });
    map.on('zoomend moveend', renderToponimDecluttered);

    // 9. CARI LUAS LAHAN
    const luasMinEl = document.getElementById('luasMin');
    const luasMaxEl = document.getElementById('luasMax');
    const btnCariLuas = document.getElementById('btnCariLuas');
    const btnResetLuas = document.getElementById('btnResetLuas');
    const infoCariLuasEl = document.getElementById('infoCariLuas');
    const hasilCariLuasEl = document.getElementById('hasilCariLuas');

    function resetPencarianLuas() {
        if (luasMinEl) luasMinEl.value = '';
        if (luasMaxEl) luasMaxEl.value = '';
        if (infoCariLuasEl) infoCariLuasEl.innerHTML = '';
        if (hasilCariLuasEl) {
            hasilCariLuasEl.innerHTML = '';
            hasilCariLuasEl.style.display = 'none';
        }
        layerHasilCari.clearLayers();
    }

    if (btnCariLuas && luasMinEl && luasMaxEl && infoCariLuasEl && hasilCariLuasEl) {
        btnCariLuas.addEventListener('click', () => {
            layerHasilCari.clearLayers();
            hasilCariLuasEl.innerHTML = '';

            const minVal = luasMinEl.value.trim() !== '' ? parseFloat(luasMinEl.value) : -Infinity;
            const maxVal = luasMaxEl.value.trim() !== '' ? parseFloat(luasMaxEl.value) : Infinity;

            if (isNaN(minVal) || isNaN(maxVal)) {
                infoCariLuasEl.innerHTML = '<span style="color:#dc2626;">Masukkan angka luas yang valid.</span>';
                hasilCariLuasEl.style.display = 'none';
                return;
            }

            if (minVal > maxVal) {
                infoCariLuasEl.innerHTML = '<span style="color:#dc2626;">Luas minimum tidak boleh melebihi maksimum.</span>';
                hasilCariLuasEl.style.display = 'none';
                return;
            }

            const cocok = bidangEntries.filter(item => item.luasM2 >= minVal && item.luasM2 <= maxVal);

            if (cocok.length === 0) {
                infoCariLuasEl.innerHTML = 'Tidak ada bidang tanah pada rentang luas tersebut.';
                hasilCariLuasEl.style.display = 'none';
                return;
            }

            infoCariLuasEl.innerHTML = `Ditemukan <b>${cocok.length}</b> bidang tanah:`;
            hasilCariLuasEl.style.display = 'block';

            const boundsSemua = L.latLngBounds();

            cocok.forEach(item => {
                const highlight = L.geoJSON(item.feature, {
                    style: {
                        color: '#2563eb',
                        weight: 2.5,
                        fillColor: '#38bdf8',
                        fillOpacity: 0.55
                    }
                });
                highlight.bindPopup(buatPopupKBBI('bidang_tanah', item.feature.properties));
                layerHasilCari.addLayer(highlight);

                if (highlight.getBounds().isValid()) {
                    boundsSemua.extend(highlight.getBounds());
                }

                const divItem = document.createElement('div');
                divItem.className = 'search-item';
                divItem.innerHTML = `<b>${item.label}</b><br>Luas: ${item.luasM2.toLocaleString('id-ID', { maximumFractionDigits: 2 })} m²`;
                divItem.addEventListener('click', () => {
                    if (highlight.getBounds().isValid()) {
                        map.fitBounds(highlight.getBounds(), { padding: [30, 30], maxZoom: 18 });
                    }
                    highlight.openPopup();
                });
                hasilCariLuasEl.appendChild(divItem);
            });

            if (boundsSemua.isValid()) {
                map.fitBounds(boundsSemua, { padding: [25, 25], maxZoom: 18 });
            }
        });
    }

    if (btnResetLuas) {
        btnResetLuas.addEventListener('click', resetPencarianLuas);
    }

    // 10. DIGITASI & UNGGAH FILE
    const pilihLayerDigitasiEl = document.getElementById('pilihLayerDigitasi');
    const namaDigitasiEl = document.getElementById('namaDigitasi');
    const jenisHakDigitasiEl = document.getElementById('jenisHakDigitasi');
    const btnMulaiDigitasi = document.getElementById('btnMulaiDigitasi');
    const btnSimpanDigitasi = document.getElementById('btnSimpanDigitasi');
    const btnUnduhDigitasiGeoJSON = document.getElementById('btnUnduhDigitasiGeoJSON');
    const btnUnduhDigitasiKML = document.getElementById('btnUnduhDigitasiKML');
    const btnBatalDigitasi = document.getElementById('btnBatalDigitasi');
    const infoDigitasiEl = document.getElementById('infoDigitasi');

    let titikDigitasi = [];
    let previewDigitasi = null;

    function bentukGeometriDigitasi(layerName) {
        if (layerName === 'toponim') return 'titik';
        if (layerName === 'jaringan_jalan') return 'garis';
        return 'poligon';
    }

    function resetDigitasi(bersihkanDraft = true) {
        modeDigitasi = null;
        titikDigitasi = [];
        if (previewDigitasi && map.hasLayer(previewDigitasi)) {
            map.removeLayer(previewDigitasi);
        }
        previewDigitasi = null;
        if (bersihkanDraft) {
            layerDigitasiDraft.clearLayers();
            drafGeoJSON = null;
        }
        if (btnMulaiDigitasi) btnMulaiDigitasi.classList.remove('active-mode');
        map.doubleClickZoom.enable();
        map.getContainer().style.cursor = '';
        renderToponimDecluttered();
    }

    function susunFiturDigitasi() {
        if (!drafGeoJSON || !drafGeoJSON.geometry) {
            return null;
        }

        const namaInput = namaDigitasiEl ? namaDigitasiEl.value.trim() : '';
        const jenisInput = jenisHakDigitasiEl ? jenisHakDigitasiEl.value.trim() : '';
        const layerTarget = pilihLayerDigitasiEl ? pilihLayerDigitasiEl.value : 'bidang_tanah';

        const props = {
            layer: layerTarget
        };

        if (namaInput !== '') {
            props.nama = namaInput;
            props.namobj = namaInput;
            props.toponim = namaInput;
            props.pemilik = namaInput;
            props.jalan = namaInput;
            props.keterangan = namaInput;
        }
        if (jenisInput !== '') {
            props.jenis_hak = jenisInput;
            props.status_hak = jenisInput;
            props.penggunaan = jenisInput;
            props.jenis_jalan = jenisInput;
        }

        return {
            type: 'Feature',
            properties: props,
            geometry: drafGeoJSON.geometry
        };
    }

    function escapeXML(teks) {
        return String(teks ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    function koordinatKeKML(geom) {
        if (!geom || !geom.type || !geom.coordinates) return '';

        const formatTitik = (pt) => `${pt[0]},${pt[1]},0`;

        if (geom.type === 'Point') {
            return `<Point><coordinates>${formatTitik(geom.coordinates)}</coordinates></Point>`;
        }
        if (geom.type === 'LineString') {
            const coords = geom.coordinates.map(formatTitik).join(' ');
            return `<LineString><tessellate>1</tessellate><coordinates>${coords}</coordinates></LineString>`;
        }
        if (geom.type === 'Polygon') {
            const rings = geom.coordinates.map((ring, idx) => {
                const coords = ring.map(formatTitik).join(' ');
                const tag = idx === 0 ? 'outerBoundaryIs' : 'innerBoundaryIs';
                return `<${tag}><LinearRing><coordinates>${coords}</coordinates></LinearRing></${tag}>`;
            }).join('');
            return `<Polygon>${rings}</Polygon>`;
        }
        return '';
    }

    function fiturKeKML(fitur, namaDefault) {
        const props = fitur.properties || {};
        const judul = props.nama || props.pemilik || props.jalan || props.toponim || namaDefault;
        const deskripsiBagian = [];

        Object.entries(props).forEach(([k, v]) => {
            if (k === 'layer' || v === undefined || v === null || String(v).trim() === '') return;
            deskripsiBagian.push(`${labelKBBI(k)}: ${v}`);
        });

        const kmlGeom = koordinatKeKML(fitur.geometry);
        if (!kmlGeom) return '';

        return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXML(judul)}</name>
    <Placemark>
      <name>${escapeXML(judul)}</name>
      <description>${escapeXML(deskripsiBagian.join(' | '))}</description>
      ${kmlGeom}
    </Placemark>
  </Document>
</kml>`;
    }

    if (btnMulaiDigitasi && pilihLayerDigitasiEl && infoDigitasiEl) {
        btnMulaiDigitasi.addEventListener('click', () => {
            if (!window.APP_AUTH || !window.APP_AUTH.loggedIn) {
                infoDigitasiEl.innerHTML = `<span style="color:#dc2626;">Silakan <a href="${getLoginUrl()}">masuk</a> terlebih dahulu untuk mendigitasi.</span>`;
                return;
            }

            resetModeUkur();
            resetDigitasi(true);
            map.closePopup();

            const layerDipilih = pilihLayerDigitasiEl.value;
            modeDigitasi = bentukGeometriDigitasi(layerDipilih);
            map.doubleClickZoom.disable();
            map.getContainer().style.cursor = 'crosshair';
            btnMulaiDigitasi.classList.add('active-mode');
            renderToponimDecluttered();

            if (modeDigitasi === 'titik') {
                infoDigitasiEl.innerHTML = 'Klik 1 lokasi di peta untuk menaruh titik.';
            } else if (modeDigitasi === 'garis') {
                infoDigitasiEl.innerHTML = 'Klik titik-titik jalur. <b>Klik ganda</b> untuk mengakhiri.';
            } else {
                infoDigitasiEl.innerHTML = 'Klik sudut area (min. 3 titik). <b>Klik ganda</b> untuk mengakhiri.';
            }
        });
    }

    if (btnBatalDigitasi && infoDigitasiEl) {
        btnBatalDigitasi.addEventListener('click', () => {
            resetDigitasi(true);
            infoDigitasiEl.innerHTML = 'Digitasi dibatalkan.';
        });
    }

    if (btnSimpanDigitasi && pilihLayerDigitasiEl && namaDigitasiEl && jenisHakDigitasiEl && infoDigitasiEl) {
        btnSimpanDigitasi.addEventListener('click', () => {
            if (!window.APP_AUTH || !window.APP_AUTH.loggedIn) {
                infoDigitasiEl.innerHTML = `<span style="color:#dc2626;">Silakan <a href="${getLoginUrl()}">masuk</a> terlebih dahulu.</span>`;
                return;
            }

            if (!drafGeoJSON || !drafGeoJSON.geometry) {
                infoDigitasiEl.innerHTML = '<span style="color:#dc2626;">Gambar unsur di peta terlebih dahulu sebelum menyimpan.</span>';
                return;
            }

            const layerTarget = pilihLayerDigitasiEl.value;
            const namaInput = namaDigitasiEl.value.trim();
            const jenisInput = jenisHakDigitasiEl.value.trim();

            const props = {};
            if (namaInput !== '') {
                props.nama = namaInput;
                props.namobj = namaInput;
                props.toponim = namaInput;
                props.pemilik = namaInput;
                props.jalan = namaInput;
                props.keterangan = namaInput;
            }
            if (jenisInput !== '') {
                props.jenis_hak = jenisInput;
                props.status_hak = jenisInput;
                props.penggunaan = jenisInput;
                props.jenis_jalan = jenisInput;
            }

            function simpanLokalDigitasi() {
                const fiturBaru = {
                    type: 'Feature',
                    properties: { ...props },
                    geometry: drafGeoJSON.geometry
                };
                if (layerTarget === 'bidang_tanah' && drafGeoJSON.geometry.type === 'Polygon') {
                    const ring = (drafGeoJSON.geometry.coordinates[0] || []).map(pt => L.latLng(pt[1], pt[0]));
                    fiturBaru.properties.luas_m2 = Math.round(hitungLuasM2(ring) * 100) / 100;
                }
                fiturBaru.properties.sumber = 'Digitasi Pengguna';

                saveCustomFeatures(layerTarget, [fiturBaru]);
                const existing = rawLayerData[layerTarget] || { type: 'FeatureCollection', features: [] };
                existing.features = existing.features.concat([fiturBaru]);
                const cfg = LAYER_GROUP_MAP[layerTarget];
                if (cfg) {
                    renderLayerData(layerTarget, cfg.group, cfg.style, existing);
                }

                infoDigitasiEl.innerHTML = '<span style="color:#15803d;">Unsur berhasil disimpan ke peta (penyimpanan peramban).</span>';
                namaDigitasiEl.value = '';
                jenisHakDigitasiEl.value = '';
                resetDigitasi(true);
            }

            if (window.APP_STATIC_MODE) {
                simpanLokalDigitasi();
                return;
            }

            infoDigitasiEl.innerHTML = 'Menyimpan ke basis data...';

            fetch('simpan_digitasi.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    layer: layerTarget,
                    geometry: drafGeoJSON.geometry,
                    properties: props
                })
            })
                .then(async (res) => {
                    const ct = (res.headers.get('content-type') || '').toLowerCase();
                    if (!res.ok || !ct.includes('json')) {
                        throw new Error('NON_JSON');
                    }
                    return res.json();
                })
                .then((hasil) => {
                    if (hasil && hasil.sukses) {
                        infoDigitasiEl.innerHTML = `<span style="color:#15803d;">${hasil.pesan}</span>`;
                        namaDigitasiEl.value = '';
                        jenisHakDigitasiEl.value = '';
                        resetDigitasi(true);
                        const cfg = LAYER_GROUP_MAP[layerTarget];
                        if (cfg) loadLayer(layerTarget, cfg.group, cfg.style);
                    } else {
                        infoDigitasiEl.innerHTML = `<span style="color:#dc2626;">${hasil ? hasil.pesan : 'Gagal menyimpan.'}</span>`;
                    }
                })
                .catch((err) => {
                    if (err && err.message === 'NON_JSON') {
                        simpanLokalDigitasi();
                        return;
                    }
                    const ringkas = String(err && err.message ? err.message : '').replace(/<[^>]+>/g, ' ').trim();
                    infoDigitasiEl.innerHTML = `<span style="color:#dc2626;">Gagal menyimpan: ${ringkas || 'periksa koneksi atau berkas simpan_digitasi.php.'}</span>`;
                });
        });
    }

    if (btnUnduhDigitasiGeoJSON && infoDigitasiEl) {
        btnUnduhDigitasiGeoJSON.addEventListener('click', () => {
            const fitur = susunFiturDigitasi();
            if (!fitur) {
                infoDigitasiEl.innerHTML = '<span style="color:#dc2626;">Gambar unsur di peta terlebih dahulu sebelum mengunduh.</span>';
                return;
            }

            const layerTarget = pilihLayerDigitasiEl ? pilihLayerDigitasiEl.value : 'digitasi';
            const fc = {
                type: 'FeatureCollection',
                features: [fitur]
            };

            picuUnduhFile(
                JSON.stringify(fc, null, 2),
                `digitasi_${layerTarget}.geojson`,
                'application/geo+json;charset=utf-8'
            );
            infoDigitasiEl.innerHTML = `<span style="color:#0369a1;">Mengunduh <b>digitasi_${layerTarget}.geojson</b>.</span>`;
        });
    }

    if (btnUnduhDigitasiKML && infoDigitasiEl) {
        btnUnduhDigitasiKML.addEventListener('click', () => {
            const fitur = susunFiturDigitasi();
            if (!fitur) {
                infoDigitasiEl.innerHTML = '<span style="color:#dc2626;">Gambar unsur di peta terlebih dahulu sebelum mengunduh.</span>';
                return;
            }

            const layerTarget = pilihLayerDigitasiEl ? pilihLayerDigitasiEl.value : 'digitasi';
            const kmlContent = fiturKeKML(fitur, `Unsur ${layerTarget}`);
            if (!kmlContent) {
                infoDigitasiEl.innerHTML = '<span style="color:#dc2626;">Jenis geometri belum didukung untuk ekspor KML.</span>';
                return;
            }

            picuUnduhFile(
                kmlContent,
                `digitasi_${layerTarget}.kml`,
                'application/vnd.google-earth.kml+xml;charset=utf-8'
            );
            infoDigitasiEl.innerHTML = `<span style="color:#0369a1;">Mengunduh <b>digitasi_${layerTarget}.kml</b>.</span>`;
        });
    }

    const pilihLayerUnggahEl = document.getElementById('pilihLayerUnggah');
    const inputFileUnggahEl = document.getElementById('inputFileUnggah');
    const btnUnggahFile = document.getElementById('btnUnggahFile');
    const infoUnggahEl = document.getElementById('infoUnggah');

    function parseKmlCoords(text) {
        return String(text || '')
            .trim()
            .split(/\s+/)
            .map(token => {
                const parts = token.split(',').map(Number);
                if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
                    return [parts[0], parts[1]];
                }
                return null;
            })
            .filter(Boolean);
    }

    function parseKmlToGeoJSON(kmlText) {
        const doc = new DOMParser().parseFromString(kmlText, 'text/xml');
        const placemarks = Array.from(doc.getElementsByTagName('Placemark'));
        const features = [];

        placemarks.forEach(pm => {
            const props = { sumber: 'Impor KML' };
            const nameEl = pm.getElementsByTagName('name')[0];
            if (nameEl && nameEl.textContent.trim()) props.nama = nameEl.textContent.trim();
            const descEl = pm.getElementsByTagName('description')[0];
            if (descEl && descEl.textContent.trim()) props.keterangan = descEl.textContent.trim();

            Array.from(pm.getElementsByTagName('SimpleData')).forEach(sd => {
                const k = sd.getAttribute('name');
                if (k) props[k] = sd.textContent.trim();
            });
            Array.from(pm.getElementsByTagName('Data')).forEach(dt => {
                const k = dt.getAttribute('name');
                const vEl = dt.getElementsByTagName('value')[0];
                if (k && vEl) props[k] = vEl.textContent.trim();
            });

            const polyEl = pm.getElementsByTagName('Polygon')[0];
            const lineEl = pm.getElementsByTagName('LineString')[0];
            const pointEl = pm.getElementsByTagName('Point')[0];

            let geometry = null;
            if (polyEl) {
                const outerEl = polyEl.getElementsByTagName('outerBoundaryIs')[0] || polyEl;
                const coordsEl = outerEl.getElementsByTagName('coordinates')[0];
                const ring = coordsEl ? parseKmlCoords(coordsEl.textContent) : [];
                if (ring.length >= 3) {
                    geometry = { type: 'Polygon', coordinates: [ring] };
                }
            } else if (lineEl) {
                const coordsEl = lineEl.getElementsByTagName('coordinates')[0];
                const line = coordsEl ? parseKmlCoords(coordsEl.textContent) : [];
                if (line.length >= 2) {
                    geometry = { type: 'LineString', coordinates: line };
                }
            } else if (pointEl) {
                const coordsEl = pointEl.getElementsByTagName('coordinates')[0];
                const pts = coordsEl ? parseKmlCoords(coordsEl.textContent) : [];
                if (pts.length >= 1) {
                    geometry = { type: 'Point', coordinates: pts[0] };
                }
            }

            if (geometry) {
                features.push({ type: 'Feature', properties: props, geometry });
            }
        });

        return normalizeGeoJSONToWgs84({ type: 'FeatureCollection', features });
    }

    function splitCsvRow(row, delim) {
        const out = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < row.length; i++) {
            const ch = row[i];
            if (ch === '"') {
                if (inQuotes && row[i + 1] === '"') {
                    cur += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === delim && !inQuotes) {
                out.push(cur.trim());
                cur = '';
            } else {
                cur += ch;
            }
        }
        out.push(cur.trim());
        return out;
    }

    function parseCsvToGeoJSON(csvText) {
        const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '');
        if (lines.length < 2) return { type: 'FeatureCollection', features: [] };

        const delim = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
        const headers = splitCsvRow(lines[0], delim);
        const lowerHeaders = headers.map(h => h.toLowerCase().trim());

        const latIdx = lowerHeaders.findIndex(h => ['lat', 'latitude', 'lintang', 'y'].includes(h));
        const lonIdx = lowerHeaders.findIndex(h => ['lon', 'lng', 'longitude', 'bujur', 'x'].includes(h));
        if (latIdx < 0 || lonIdx < 0) {
            throw new Error('Kolom koordinat (lat/lon atau x/y) tidak ditemukan pada CSV.');
        }

        const features = [];
        for (let i = 1; i < lines.length; i++) {
            const cols = splitCsvRow(lines[i], delim);
            const lat = parseFloat(cols[latIdx]);
            const lon = parseFloat(cols[lonIdx]);
            if (isNaN(lat) || isNaN(lon)) continue;

            const props = { sumber: 'Impor CSV' };
            headers.forEach((h, idx) => {
                if (idx !== latIdx && idx !== lonIdx && cols[idx] !== undefined && cols[idx] !== '') {
                    props[h] = cols[idx];
                }
            });
            features.push({
                type: 'Feature',
                properties: props,
                geometry: { type: 'Point', coordinates: [lon, lat] }
            });
        }

        return normalizeGeoJSONToWgs84({ type: 'FeatureCollection', features });
    }

    if (btnUnggahFile && pilihLayerUnggahEl && inputFileUnggahEl && infoUnggahEl) {
        btnUnggahFile.addEventListener('click', () => {
            if (!window.APP_AUTH || !window.APP_AUTH.loggedIn) {
                infoUnggahEl.innerHTML = `<span style="color:#dc2626;">Silakan <a href="${getLoginUrl()}">masuk</a> terlebih dahulu untuk mengunggah berkas.</span>`;
                return;
            }

            const berkas = inputFileUnggahEl.files[0];
            if (!berkas) {
                infoUnggahEl.innerHTML = '<span style="color:#dc2626;">Pilih berkas .geojson, .kml, atau .csv terlebih dahulu.</span>';
                return;
            }

            if (berkas.size > 5 * 1024 * 1024) {
                infoUnggahEl.innerHTML = '<span style="color:#dc2626;">Ukuran berkas melebihi batas 5 MB.</span>';
                return;
            }

            const layerTarget = pilihLayerUnggahEl.value;

            function imporLokalBerkas() {
                infoUnggahEl.innerHTML = 'Membaca dan mengimpor berkas...';
                const reader = new FileReader();
                reader.onload = () => {
                    try {
                        const isi = String(reader.result || '');
                        const namaLower = berkas.name.toLowerCase();
                        let fc;

                        if (namaLower.endsWith('.geojson') || namaLower.endsWith('.json')) {
                            const parsed = JSON.parse(isi);
                            if (parsed.type === 'Feature') {
                                fc = { type: 'FeatureCollection', features: [parsed] };
                            } else if (parsed.type === 'FeatureCollection') {
                                fc = parsed;
                            } else {
                                throw new Error('Format GeoJSON tidak valid.');
                            }
                            fc = normalizeGeoJSONToWgs84(fc);
                        } else if (namaLower.endsWith('.kml')) {
                            fc = parseKmlToGeoJSON(isi);
                        } else if (namaLower.endsWith('.csv')) {
                            fc = parseCsvToGeoJSON(isi);
                        } else {
                            throw new Error('Format berkas tidak didukung. Gunakan .geojson, .kml, atau .csv.');
                        }

                        if (!fc.features || fc.features.length === 0) {
                            infoUnggahEl.innerHTML = '<span style="color:#dc2626;">Tidak ada unsur geometri yang ditemukan dalam berkas.</span>';
                            return;
                        }

                        saveCustomFeatures(layerTarget, fc.features);
                        const existing = rawLayerData[layerTarget] || { type: 'FeatureCollection', features: [] };
                        existing.features = existing.features.concat(fc.features);
                        const cfg = LAYER_GROUP_MAP[layerTarget];
                        if (cfg) {
                            renderLayerData(layerTarget, cfg.group, cfg.style, existing);
                            const tempBounds = L.geoJSON(fc).getBounds();
                            if (tempBounds.isValid()) {
                                map.fitBounds(tempBounds, { padding: [30, 30], maxZoom: 18 });
                            }
                        }

                        infoUnggahEl.innerHTML = `<span style="color:#15803d;">Berhasil mengimpor <b>${fc.features.length}</b> unsur dari <b>${berkas.name}</b>.</span>`;
                        inputFileUnggahEl.value = '';
                    } catch (err) {
                        infoUnggahEl.innerHTML = `<span style="color:#dc2626;">Gagal mengimpor: ${err && err.message ? err.message : 'berkas tidak valid.'}</span>`;
                    }
                };
                reader.onerror = () => {
                    infoUnggahEl.innerHTML = '<span style="color:#dc2626;">Gagal membaca berkas.</span>';
                };
                reader.readAsText(berkas);
            }

            if (window.APP_STATIC_MODE) {
                imporLokalBerkas();
                return;
            }

            const formData = new FormData();
            formData.append('layer', layerTarget);
            formData.append('file_data', berkas);

            infoUnggahEl.innerHTML = 'Mengunggah dan mengimpor data...';

            fetch('upload_layer.php', {
                method: 'POST',
                body: formData
            })
                .then(async (res) => {
                    const ct = (res.headers.get('content-type') || '').toLowerCase();
                    if (!res.ok || !ct.includes('json')) {
                        throw new Error('NON_JSON');
                    }
                    return res.json();
                })
                .then(hasil => {
                    if (hasil && hasil.sukses) {
                        infoUnggahEl.innerHTML = `<span style="color:#15803d;">${hasil.pesan}</span>`;
                        inputFileUnggahEl.value = '';
                        const cfg = LAYER_GROUP_MAP[layerTarget];
                        if (cfg) loadLayer(layerTarget, cfg.group, cfg.style);
                    } else {
                        infoUnggahEl.innerHTML = `<span style="color:#dc2626;">${hasil ? hasil.pesan : 'Gagal mengunggah berkas.'}</span>`;
                    }
                })
                .catch((err) => {
                    if (err && err.message === 'NON_JSON') {
                        imporLokalBerkas();
                        return;
                    }
                    infoUnggahEl.innerHTML = '<span style="color:#dc2626;">Terjadi kesalahan saat mengunggah berkas.</span>';
                });
        });
    }

    // 11. CETAK & UNDUH DATA
    const pilihLayerEksporEl = document.getElementById('pilihLayerEkspor');
    const btnUnduhGeoJSON = document.getElementById('btnUnduhGeoJSON');
    const btnUnduhCSV = document.getElementById('btnUnduhCSV');
    const btnCetakPeta = document.getElementById('btnCetakPeta');
    const infoEksporEl = document.getElementById('infoEkspor');

    function picuUnduhFile(konten, namaFile, tipeMime) {
        const blob = new Blob([konten], { type: tipeMime });
        const url = URL.createObjectURL(blob);
        const tautan = document.createElement('a');
        tautan.href = url;
        tautan.download = namaFile;
        document.body.appendChild(tautan);
        tautan.click();
        document.body.removeChild(tautan);
        URL.revokeObjectURL(url);
    }

    function escapeCSV(nilai) {
        if (nilai === null || nilai === undefined) return '';
        const str = String(nilai).replace(/"/g, '""');
        return /[",\n\r;]/.test(str) ? `"${str}"` : str;
    }

    if (btnUnduhGeoJSON && pilihLayerEksporEl && infoEksporEl) {
        btnUnduhGeoJSON.addEventListener('click', () => {
            const namaLayer = pilihLayerEksporEl.value;
            const data = rawLayerData[namaLayer];
            if (!data || !Array.isArray(data.features) || data.features.length === 0) {
                infoEksporEl.innerHTML = '<span style="color:#dc2626;">Data layer belum tersedia.</span>';
                return;
            }
            picuUnduhFile(
                JSON.stringify(data, null, 2),
                `${namaLayer}_tampingan.geojson`,
                'application/geo+json;charset=utf-8'
            );
            infoEksporEl.innerHTML = `Mengunduh <b>${namaLayer}_tampingan.geojson</b> (${data.features.length} unsur).`;
        });
    }

    if (btnUnduhCSV && pilihLayerEksporEl && infoEksporEl) {
        btnUnduhCSV.addEventListener('click', () => {
            const namaLayer = pilihLayerEksporEl.value;
            const data = rawLayerData[namaLayer];
            if (!data || !Array.isArray(data.features) || data.features.length === 0) {
                infoEksporEl.innerHTML = '<span style="color:#dc2626;">Data layer belum tersedia.</span>';
                return;
            }

            const daftarKunci = [];
            const setKunci = new Set();

            data.features.forEach(fitur => {
                const props = fitur.properties || {};
                Object.keys(props).forEach(k => {
                    const kl = k.toLowerCase();
                    if (kl === 'geom' || kl === 'gid' || kl === 'geometry') return;
                    if (!setKunci.has(k)) {
                        setKunci.add(k);
                        daftarKunci.push(k);
                    }
                });
            });

            const barisHeader = daftarKunci.map(k => escapeCSV(labelKBBI(k))).join(',');
            const barisData = data.features.map(fitur => {
                const props = fitur.properties || {};
                return daftarKunci.map(k => escapeCSV(props[k])).join(',');
            });

            const csvKonten = '\uFEFF' + [barisHeader, ...barisData].join('\n');
            picuUnduhFile(
                csvKonten,
                `${namaLayer}_tampingan.csv`,
                'text/csv;charset=utf-8'
            );
            infoEksporEl.innerHTML = `Mengunduh <b>${namaLayer}_tampingan.csv</b> (${data.features.length} baris).`;
        });
    }

    if (btnCetakPeta) {
        btnCetakPeta.addEventListener('click', () => {
            map.closePopup();
            window.print();
        });
    }

    // 12. GARIS UKUR
    let titikUkur = [];
    let previewLayer = null;

    const btnJarak = document.getElementById('btnUkurJarak');
    const btnLuas = document.getElementById('btnUkurLuas');
    const btnHapus = document.getElementById('btnHapusUkur');
    const hasilUkurEl = document.getElementById('hasilUkur');

    function resetModeUkur() {
        modeUkur = null;
        titikUkur = [];
        if (previewLayer && map.hasLayer(previewLayer)) {
            map.removeLayer(previewLayer);
        }
        previewLayer = null;
        if (btnJarak) btnJarak.classList.remove('active-mode');
        if (btnLuas) btnLuas.classList.remove('active-mode');
        map.doubleClickZoom.enable();
        map.getContainer().style.cursor = '';
        renderToponimDecluttered();
    }

    function mulaiUkur(mode) {
        resetDigitasi(false);
        resetModeUkur();
        map.closePopup();
        modeUkur = mode;
        map.doubleClickZoom.disable();
        map.getContainer().style.cursor = 'crosshair';
        renderToponimDecluttered();

        if (hasilUkurEl) {
            hasilUkurEl.innerHTML = mode === 'jarak'
                ? 'Klik titik-titik di peta. <b>Klik ganda</b> untuk selesai.'
                : 'Klik sudut area (min. 3 titik). <b>Klik ganda</b> untuk selesai.';
        }
        if (mode === 'jarak' && btnJarak) btnJarak.classList.add('active-mode');
        if (mode === 'luas' && btnLuas) btnLuas.classList.add('active-mode');
    }

    if (btnJarak) btnJarak.addEventListener('click', () => mulaiUkur('jarak'));
    if (btnLuas) btnLuas.addEventListener('click', () => mulaiUkur('luas'));
    if (btnHapus) {
        btnHapus.addEventListener('click', () => {
            resetModeUkur();
            layerUkur.clearLayers();
            if (hasilUkurEl) hasilUkurEl.innerHTML = '';
        });
    }

    map.on('click', (e) => {
        map.closePopup();

        if (modeDigitasi === 'titik') {
            layerDigitasiDraft.clearLayers();
            const marker = L.circleMarker(e.latlng, {
                radius: 6,
                color: '#991b1b',
                fillColor: '#ef4444',
                fillOpacity: 0.9
            }).addTo(layerDigitasiDraft);
            drafGeoJSON = marker.toGeoJSON();
            resetDigitasi(false);
            if (infoDigitasiEl) {
                infoDigitasiEl.innerHTML = 'Titik siap. Isi nama/keterangan lalu klik <b>Simpan</b> atau <b>Unduh</b>.';
            }
            return;
        }

        if (modeDigitasi === 'garis' || modeDigitasi === 'poligon') {
            const last = titikDigitasi[titikDigitasi.length - 1];
            if (last && last.distanceTo(e.latlng) < 0.2) return;
            titikDigitasi.push(e.latlng);

            if (previewDigitasi && map.hasLayer(previewDigitasi)) {
                map.removeLayer(previewDigitasi);
            }

            if (modeDigitasi === 'garis') {
                previewDigitasi = L.polyline(titikDigitasi, {
                    color: '#0f766e',
                    weight: 3,
                    interactive: false
                }).addTo(map);
            } else {
                previewDigitasi = L.polygon(titikDigitasi, {
                    color: '#0f766e',
                    weight: 2.5,
                    fillColor: '#14b8a6',
                    fillOpacity: 0.3,
                    interactive: false
                }).addTo(map);
            }
            return;
        }

        if (!modeUkur) return;
        const last = titikUkur[titikUkur.length - 1];
        if (last && last.distanceTo(e.latlng) < 0.2) return;

        titikUkur.push(e.latlng);

        if (previewLayer && map.hasLayer(previewLayer)) {
            map.removeLayer(previewLayer);
        }

        if (modeUkur === 'jarak') {
            previewLayer = L.polyline(titikUkur, {
                color: '#dc2626',
                weight: 3,
                dashArray: '5,5',
                interactive: false
            }).addTo(map);
            if (hasilUkurEl) {
                const meter = hitungPanjangMeter(titikUkur);
                hasilUkurEl.innerHTML = `Panjang sementara: <b>${meter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} m</b>`;
            }
        } else if (modeUkur === 'luas') {
            previewLayer = L.polygon(titikUkur, {
                color: '#1d4ed8',
                weight: 2,
                fillOpacity: 0.25,
                interactive: false
            }).addTo(map);
            if (hasilUkurEl) {
                const m2 = hitungLuasM2(titikUkur);
                hasilUkurEl.innerHTML = `Luas sementara: <b>${m2.toLocaleString('id-ID', { maximumFractionDigits: 2 })} m²</b>`;
            }
        }
    });

    map.on('dblclick', (e) => {
        if (!sedangMenggambar()) return;
        L.DomEvent.stop(e);
        map.closePopup();

        if (modeDigitasi === 'garis' || modeDigitasi === 'poligon') {
            if (previewDigitasi && map.hasLayer(previewDigitasi)) {
                map.removeLayer(previewDigitasi);
            }
            layerDigitasiDraft.clearLayers();

            if (modeDigitasi === 'garis' && titikDigitasi.length >= 2) {
                const garisFinal = L.polyline(titikDigitasi, { color: '#0f766e', weight: 3.5 }).addTo(layerDigitasiDraft);
                drafGeoJSON = garisFinal.toGeoJSON();
                if (infoDigitasiEl) infoDigitasiEl.innerHTML = 'Garis draf siap. Isi nama/keterangan lalu klik <b>Simpan</b> atau <b>Unduh</b>.';
            } else if (modeDigitasi === 'poligon' && titikDigitasi.length >= 3) {
                const poligonFinal = L.polygon(titikDigitasi, {
                    color: '#0f766e',
                    weight: 2.5,
                    fillColor: '#14b8a6',
                    fillOpacity: 0.35
                }).addTo(layerDigitasiDraft);
                drafGeoJSON = poligonFinal.toGeoJSON();
                if (infoDigitasiEl) infoDigitasiEl.innerHTML = 'Poligon draf siap. Isi nama/keterangan lalu klik <b>Simpan</b> atau <b>Unduh</b>.';
            } else if (infoDigitasiEl) {
                infoDigitasiEl.innerHTML = '<span style="color:#dc2626;">Titik belum cukup untuk membentuk unsur.</span>';
            }
            resetDigitasi(false);
            return;
        }

        if (previewLayer && map.hasLayer(previewLayer)) {
            map.removeLayer(previewLayer);
        }

        if (modeUkur === 'jarak' && titikUkur.length >= 2) {
            const meter = hitungPanjangMeter(titikUkur);
            const km = meter / 1000;
            const teks = meter >= 1000
                ? `<b>Panjang Garis:</b> ${km.toLocaleString('id-ID', { maximumFractionDigits: 3 })} km (${meter.toLocaleString('id-ID', { maximumFractionDigits: 1 })} m)`
                : `<b>Panjang Garis:</b> ${meter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} m`;
            const garisFinal = L.polyline(titikUkur, { color: '#dc2626', weight: 3 }).addTo(layerUkur);
            garisFinal.bindPopup(teks).openPopup();
            if (hasilUkurEl) hasilUkurEl.innerHTML = teks;
        } else if (modeUkur === 'luas' && titikUkur.length >= 3) {
            const m2 = hitungLuasM2(titikUkur);
            const ha = m2 / 10000;
            const teks = `<b>Luas Area:</b> ${m2.toLocaleString('id-ID', { maximumFractionDigits: 2 })} m² (${ha.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ha)`;
            const poligonFinal = L.polygon(titikUkur, {
                color: '#1d4ed8',
                weight: 2.5,
                fillColor: '#3b82f6',
                fillOpacity: 0.3
            }).addTo(layerUkur);
            poligonFinal.bindPopup(teks).openPopup();
            if (hasilUkurEl) hasilUkurEl.innerHTML = teks;
        }

        resetModeUkur();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (modeDigitasi) {
                resetDigitasi(true);
                if (infoDigitasiEl) infoDigitasiEl.innerHTML = 'Digitasi dibatalkan.';
            }
            if (modeUkur) {
                resetModeUkur();
                if (hasilUkurEl) hasilUkurEl.innerHTML = 'Mode ukur dibatalkan.';
            }
        }
    });

    // 13. KONTROL LAYER & LEGENDA DINAMIS
    const baseMaps = {
        "OpenStreetMap": osm,
        "Earth (Citra Satelit)": earthSatelit,
        "Earth Hybrid (Satelit + Label)": earthHybrid,
        "Topografi (OpenTopoMap)": topoMap
    };

    const overlayMaps = {
        "Batas Admin Desa": layerBatas,
        "Bidang Tanah (Persil)": layerBidang,
        "Jaringan Jalan": layerJalan,
        "Penggunaan Lahan (PGT 2019)": layerPL,
        "Toponimi & Sarana": layerToponim
    };

    L.control.layers(baseMaps, overlayMaps).addTo(map);

    const legend = L.control({ position: 'bottomleft' });
    const legendDiv = L.DomUtil.create('div', 'legend-box');
    let legendaTersembunyi = false;

    L.DomEvent.disableClickPropagation(legendDiv);
    L.DomEvent.disableScrollPropagation(legendDiv);

    function renderLegend() {
        const sections = [];

        if (map.hasLayer(layerBidang)) {
            sections.push(`
                <div class="legend-group">
                    <div class="legend-title">Bidang Tanah (ATR/BPN)</div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#f59e0b;border:1px solid #d97706;"></span><span>Hak Milik</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#93c5fd;border:1px solid #2563eb;"></span><span>Hak Guna Bangunan</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#22c55e;border:1px solid #15803d;"></span><span>Hak Pakai</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#8c9e00;border:1px solid #65a30d;"></span><span>Hak Guna Usaha</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#c026d3;border:1px solid #701a75;"></span><span>Hak Pengelolaan</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#1d4ed8;border:1px solid #1e3a8a;"></span><span>Wakaf</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#06b6d4;border:1px solid #0891b2;"></span><span>Tanah Adat</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#6b7280;border:1px solid #374151;"></span><span>Belum Terdaftar / Lainnya</span></div>
                </div>
            `);
        }

        if (map.hasLayer(layerPL)) {
            sections.push(`
                <div class="legend-group">
                    <div class="legend-title">Penggunaan Lahan (PGT 2019)</div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#f97316;border:1px solid #cbd5e1;"></span><span>Permukiman / Bangunan</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#4ade80;border:1px solid #cbd5e1;"></span><span>Sawah</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#a3e635;border:1px solid #cbd5e1;"></span><span>Kebun / Tegalan</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#15803d;border:1px solid #cbd5e1;"></span><span>Hutan</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#86efac;border:1px solid #cbd5e1;"></span><span>Semak / Belukar</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#3b82f6;border:1px solid #cbd5e1;"></span><span>Sungai / Air / Kolam</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#ef4444;border:1px solid #cbd5e1;"></span><span>Fasilitas</span></div>
                    <div class="legend-item"><span class="legend-swatch" style="background:#facc15;border:1px solid #cbd5e1;"></span><span>Lainnya</span></div>
                </div>
            `);
        }

        if (map.hasLayer(layerJalan)) {
            sections.push(`
                <div class="legend-group">
                    <div class="legend-title">Jaringan Jalan</div>
                    <div class="legend-item"><span class="legend-line" style="border-top:3.5px solid #b91c1c;"></span><span>Arteri / Kolektor / Utama</span></div>
                    <div class="legend-item"><span class="legend-line" style="border-top:2.5px solid #ea580c;"></span><span>Lokal / Desa</span></div>
                    <div class="legend-item"><span class="legend-line" style="border-top:2px dashed #6b7280;"></span><span>Lingkungan / Gang</span></div>
                    <div class="legend-item"><span class="legend-line" style="border-top:2.2px solid #d97706;"></span><span>Jalan Lainnya</span></div>
                </div>
            `);
        }

        if (map.hasLayer(layerBatas)) {
            sections.push(`
                <div class="legend-group">
                    <div class="legend-title">Batas Administrasi</div>
                    <div class="legend-item"><span class="legend-line" style="border-top:3px dashed #000000;"></span><span>Batas Desa</span></div>
                </div>
            `);
        }

        if (map.hasLayer(layerToponim)) {
            sections.push(`
                <div class="legend-group">
                    <div class="legend-title">Toponimi &amp; Sarana</div>
                    <div class="legend-item"><i class="fa-solid fa-mosque" style="color:#16a34a;width:12px;text-align:center;"></i><span>Ibadah</span></div>
                    <div class="legend-item"><i class="fa-solid fa-graduation-cap" style="color:#2563eb;width:12px;text-align:center;"></i><span>Pendidikan</span></div>
                    <div class="legend-item"><i class="fa-solid fa-kit-medical" style="color:#dc2626;width:12px;text-align:center;"></i><span>Kesehatan</span></div>
                    <div class="legend-item"><i class="fa-solid fa-monument" style="color:#4b5563;width:12px;text-align:center;"></i><span>Makam</span></div>
                    <div class="legend-item"><i class="fa-solid fa-store" style="color:#d97706;width:12px;text-align:center;"></i><span>Usaha / Toko</span></div>
                    <div class="legend-item"><i class="fa-solid fa-wrench" style="color:#475569;width:12px;text-align:center;"></i><span>Bengkel</span></div>
                    <div class="legend-item"><i class="fa-solid fa-shield-halved" style="color:#059669;width:12px;text-align:center;"></i><span>Pos Kamling</span></div>
                    <div class="legend-item"><i class="fa-solid fa-landmark" style="color:#7c3aed;width:12px;text-align:center;"></i><span>Balai / Kantor</span></div>
                    <div class="legend-item"><i class="fa-solid fa-location-dot" style="color:#0284c7;width:12px;text-align:center;"></i><span>Lokasi Umum</span></div>
                </div>
            `);
        }

        const isiBody = sections.length === 0
            ? '<div style="color:#64748b;">Tidak ada layer overlay yang aktif.</div>'
            : sections.join('');

        legendDiv.classList.toggle('collapsed', legendaTersembunyi);
        legendDiv.innerHTML = `
            <div class="legend-header">
                <span><i class="fa-solid fa-list"></i> Legenda</span>
                <button type="button" class="legend-toggle-btn" id="btnToggleLegenda" title="${legendaTersembunyi ? 'Tampilkan legenda' : 'Sembunyikan legenda'}">${legendaTersembunyi ? 'Buka' : 'Sembunyikan'}</button>
            </div>
            <div class="legend-body">${isiBody}</div>
        `;

        const btnToggle = legendDiv.querySelector('#btnToggleLegenda');
        if (btnToggle) {
            btnToggle.addEventListener('click', (ev) => {
                ev.stopPropagation();
                legendaTersembunyi = !legendaTersembunyi;
                renderLegend();
            });
        }
    }

    legend.onAdd = function () {
        renderLegend();
        return legendDiv;
    };
    legend.addTo(map);

    map.on('overlayadd overlayremove', renderLegend);
})();