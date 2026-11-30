document.addEventListener('DOMContentLoaded', () => {
    // Official BMKG TEWS API Endpoints (Preserved)
    const API_URL_GEMPA_DIRASAKAN = 'https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json';
    const API_URL_GEMPA_TERKINI = 'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json';
    const API_URL_AUTOGEMPA = 'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json';

    const loadingEl = document.getElementById('loading');
    let currentMapInstance = null;
    let currentQuakeData = null;
    let miniMapInstance = null;
    let allQuakesData = [];
    let currentTip = 0;
    let emergencyInterval = null;
    let tipsInterval = null;

    // ==========================================
    // TOP CENTER MENU BAR NAVIGATION
    // ==========================================
    function setupSidebar() {
        const sidebar = document.getElementById('archive-sidebar');
        const backdrop = document.getElementById('sidebar-backdrop');
        const openBtn = document.getElementById('sidebar-open-btn');
        const closeBtn = document.getElementById('sidebar-close-btn');

        if (!sidebar || !backdrop || !openBtn) return;

        const openSidebar = () => {
            sidebar.classList.add('open');
            backdrop.classList.add('open');
            sidebar.setAttribute('aria-hidden', 'false');
            backdrop.setAttribute('aria-hidden', 'false');
            openBtn.setAttribute('aria-expanded', 'true');
            document.body.style.overflow = 'hidden';
            if (navigator.vibrate) navigator.vibrate(8);
        };

        const closeSidebar = () => {
            sidebar.classList.remove('open');
            backdrop.classList.remove('open');
            sidebar.setAttribute('aria-hidden', 'true');
            backdrop.setAttribute('aria-hidden', 'true');
            openBtn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        };

        openBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (sidebar.classList.contains('open')) {
                closeSidebar();
            } else {
                openSidebar();
            }
        });

        closeBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            closeSidebar();
        });

        backdrop.addEventListener('click', closeSidebar);

        // Tutup menu saat tautan di dalamnya diklik
        sidebar.querySelectorAll('.sidebar-link').forEach((link) => {
            link.addEventListener('click', () => {
                closeSidebar();
            });
        });

        // Tutup menu dengan tombol Escape
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && sidebar.classList.contains('open')) {
                closeSidebar();
            }
        });
    }

    setupSidebar();

    // ==========================================
    // THEME MANAGEMENT
    // ==========================================
    const themeToggle = document.getElementById('theme-toggle');
    const thIco = document.getElementById('themeIcon');

    const applyTheme = (theme) => {
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            if (thIco) thIco.innerHTML = "<i class='fas fa-moon'></i>";
        } else {
            document.documentElement.removeAttribute('data-theme');
            if (thIco) thIco.innerHTML = "<i class='fas fa-sun'></i>";
        }

        if (currentMapInstance && document.getElementById('map')) {
            updateMapTileLayer(theme);
        }
        if (miniMapInstance && document.getElementById('mini-map')) {
            updateMiniMapTileLayer(theme);
        }
    };

    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
        applyTheme(savedTheme);
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        applyTheme('dark');
    } else {
        applyTheme('light');
    }

    themeToggle?.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        applyTheme(newTheme);
        localStorage.setItem('theme', newTheme);
        if (navigator.vibrate) navigator.vibrate(10);
    });

    // ==========================================
    // TOAST NOTIFICATION
    // ==========================================
    function showToast(message, icon = 'check-circle') {
        const toast = document.getElementById('ios-toast');
        const toastMessage = document.getElementById('toast-message');
        if (!toast || !toastMessage) return;

        const toastIcon = toast.querySelector('i');
        toastMessage.textContent = message;
        if (toastIcon) toastIcon.className = `fas fa-${icon}`;
        toast.classList.add('show');

        setTimeout(() => {
            toast.classList.remove('show');
        }, 2500);
    }

    // ==========================================
    // LIVE ACTIVITY DISPATCH
    // ==========================================
    function showLiveActivity(quake) {
        const activity = document.getElementById('live-activity');
        if (!activity || !quake) return;

        const magEl = document.getElementById('live-mag');
        const locEl = document.getElementById('live-loc');
        const timeEl = document.getElementById('live-time');

        if (magEl) magEl.textContent = `${quake.Magnitude} M`;
        if (locEl) locEl.textContent = quake.Wilayah;
        if (timeEl) timeEl.textContent = quake.Jam ? `${quake.Jam}` : 'Baru saja';

        activity.style.display = 'block';

        setTimeout(() => {
            activity.style.opacity = '0';
            setTimeout(() => {
                activity.style.display = 'none';
                activity.style.opacity = '1';
            }, 300);
        }, 10000);
    }

    // ==========================================
    // COLLAPSIBLE SECTIONS
    // ==========================================
    function setupCollapsibles() {
        const headers = document.querySelectorAll('.archive-section-header');

        headers.forEach(header => {
            header.addEventListener('click', () => {
                const targetId = header.dataset.target;
                const content = document.getElementById(targetId);
                const chevron = header.querySelector('.archive-chevron');
                if (!content) return;

                content.classList.toggle('active');
                chevron?.classList.toggle('active');

                if (navigator.vibrate) navigator.vibrate(5);
            });
        });
    }

    // ==========================================
    // MAP TILE LAYER MANAGEMENT
    // ==========================================
    const CARTO_API_KEY = 'cb1_516z_1_bfadf5f1b07195faea497c6d';

    let mainTileLayer = null;
    let miniTileLayer = null;

    function createCartoTileLayer(theme) {
        const style = theme === 'dark' ? 'dark_all' : 'light_all';
        const tileUrl = `https://{s}.basemaps.cartocdn.com/rastertiles/${style}/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`;

        return L.tileLayer(tileUrl, {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
            subdomains: 'abcd',
            minZoom: 3,
            maxZoom: 19,
            keepBuffer: 4,
            updateWhenIdle: true,
            updateWhenZooming: false,
            updateInterval: 200
        });
    }

    function updateMapTileLayer(theme) {
        if (!currentMapInstance) return;
        if (mainTileLayer) currentMapInstance.removeLayer(mainTileLayer);
        mainTileLayer = createCartoTileLayer(theme);
        mainTileLayer.addTo(currentMapInstance);
    }

    function updateMiniMapTileLayer(theme) {
        if (!miniMapInstance) return;
        if (miniTileLayer) miniMapInstance.removeLayer(miniTileLayer);
        miniTileLayer = createCartoTileLayer(theme);
        miniTileLayer.addTo(miniMapInstance);
    }

    // ==========================================
    // STATS CALCULATION
    // ==========================================
    function updateStats(allQuakes) {
        if (!allQuakes || allQuakes.length === 0) return;

        const now = new Date();
        const last24h = allQuakes.filter(q => {
            const quakeTime = new Date(q.DateTime);
            return !Number.isNaN(quakeTime.getTime()) && (now - quakeTime) < 24 * 60 * 60 * 1000;
        });

        const total = last24h.length || allQuakes.length;
        const magnitudes = allQuakes
            .map(q => parseFloat(q.Magnitude))
            .filter(m => !Number.isNaN(m));

        const maxMag = magnitudes.length ? Math.max(...magnitudes) : 0;
        const avgMag = magnitudes.length
            ? (magnitudes.reduce((a, b) => a + b, 0) / magnitudes.length).toFixed(1)
            : '0.0';

        const regions = {};
        allQuakes.forEach(q => {
            const region = detectRegion(q.Wilayah || '');
            regions[region] = (regions[region] || 0) + 1;
        });
        const mostActiveRegion = Object.entries(regions)
            .sort((a, b) => b[1] - a[1])[0]?.[0] || '-';

        animateNumber('stat-total', total);
        animateNumber('stat-max', maxMag.toFixed(1));

        const regionEl = document.getElementById('stat-region');
        if (regionEl) regionEl.textContent = mostActiveRegion;

        animateNumber('stat-avg', avgMag);

        const recordCountEl = document.getElementById('hero-record-count');
        if (recordCountEl) {
            recordCountEl.textContent = `${allQuakes.length} INDEXED RECORDS`;
        }
    }

    function detectRegion(wilayah) {
        const w = wilayah.toLowerCase();
        if (w.includes('sumatera') || w.includes('aceh') || w.includes('padang') || w.includes('medan') || w.includes('bengkulu') || w.includes('lampung') || w.includes('nia')) return 'Sumatera';
        if (w.includes('jawa') || w.includes('jakarta') || w.includes('bandung') || w.includes('yogyakarta') || w.includes('surabaya') || w.includes('semarang') || w.includes('banten') || w.includes('garut') || w.includes('sukabumi')) return 'Jawa';
        if (w.includes('kalimantan') || w.includes('borneo')) return 'Kalimantan';
        if (w.includes('sulawesi') || w.includes('makassar') || w.includes('manado') || w.includes('palu') || w.includes('gorontalo') || w.includes('kendari')) return 'Sulawesi';
        if (w.includes('bali') || w.includes('lombok') || w.includes('ntt') || w.includes('ntb') || w.includes('kupang') || w.includes('sumbawa') || w.includes('flores')) return 'Bali & NT';
        if (w.includes('papua') || w.includes('maluku') || w.includes('ambon') || w.includes('jayapura') || w.includes('seram') || w.includes('halmahera')) return 'Papua & Maluku';
        return 'Lainnya';
    }

    function animateNumber(id, target) {
        const el = document.getElementById(id);
        if (!el) return;

        const numericTarget = parseFloat(target);
        if (Number.isNaN(numericTarget)) {
            el.textContent = target;
            return;
        }

        const start = 0;
        const duration = 700;
        const startTime = performance.now();
        const isDecimal = typeof target === 'string' && target.includes('.');

        function update(currentTime) {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const easeProgress = 1 - Math.pow(1 - progress, 3);
            const current = start + (numericTarget - start) * easeProgress;

            el.textContent = isDecimal ? current.toFixed(1) : Math.floor(current);

            if (progress < 1) {
                requestAnimationFrame(update);
            } else {
                el.textContent = target;
            }
        }

        requestAnimationFrame(update);
    }

    // ==========================================
    // MINI MAP
    // ==========================================
    function initMiniMap(quakes) {
        const container = document.getElementById('mini-map');
        if (!container || typeof L === 'undefined') return;

        if (miniMapInstance) {
            miniMapInstance.remove();
            miniMapInstance = null;
        }

        miniMapInstance = L.map('mini-map', {
            zoomControl: true,
            attributionControl: true,
            scrollWheelZoom: false
        }).setView([-2.5, 118], 4);

        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        updateMiniMapTileLayer(currentTheme);

        quakes.slice(0, 35).forEach(quake => {
            if (!quake.Coordinates) return;
            const parts = quake.Coordinates.split(',');
            if (parts.length < 2) return;
            const lat = parseFloat(parts[0].trim());
            const lon = parseFloat(parts[1].trim());
            if (Number.isNaN(lat) || Number.isNaN(lon)) return;

            const mag = parseFloat(quake.Magnitude) || 3;
            const color = mag >= 6 ? '#9E2A22' : mag >= 5 ? '#B5531E' : mag >= 4 ? '#8F6518' : '#2F6D52';

            L.circleMarker([lat, lon], {
                radius: Math.max(4, Math.min(11, mag * 1.45)),
                fillColor: color,
                color: '#FCFBF8',
                weight: 1.5,
                opacity: 1,
                fillOpacity: 0.88
            })
                .bindTooltip(`<strong>${quake.Magnitude} M</strong> — ${quake.Wilayah}`, {
                    direction: 'top'
                })
                .addTo(miniMapInstance);
        });

        const countEl = document.getElementById('quake-count-map');
        if (countEl) {
            countEl.textContent = `${quakes.length} titik terekam`;
        }
    }

    // ==========================================
    // SAFETY TIPS CAROUSEL
    // ==========================================
    function rotateTips() {
        const tips = document.querySelectorAll('.archive-tip-slide');
        const dots = document.querySelectorAll('.dot');
        if (!tips.length) return;

        tips[currentTip]?.classList.remove('active');
        dots[currentTip]?.classList.remove('active');

        currentTip = (currentTip + 1) % tips.length;

        tips[currentTip]?.classList.add('active');
        dots[currentTip]?.classList.add('active');
    }

    // ==========================================
    // TIMELINE
    // ==========================================
    function renderTimeline(quakes) {
        const container = document.getElementById('activity-timeline');
        if (!container) return;

        const recent = quakes.slice(0, 8);
        if (!recent.length) {
            container.innerHTML = '<div class="archive-empty-state">Tidak ada catatan kronologis.</div>';
            return;
        }

        container.innerHTML = recent.map((quake, i) => {
            const time = new Date(quake.DateTime);
            const now = new Date();
            const diff = Math.floor((now - time) / 60000);

            let timeText;
            if (Number.isNaN(diff)) timeText = quake.Jam || '-';
            else if (diff < 1) timeText = 'Baru saja';
            else if (diff < 60) timeText = `${diff} mnt lalu`;
            else if (diff < 1440) timeText = `${Math.floor(diff / 60)} jam lalu`;
            else timeText = `${Math.floor(diff / 1440)} hr lalu`;

            const magNum = parseFloat(quake.Magnitude);
            const color = magNum >= 6 ? 'var(--seismic-high)' :
                         magNum >= 5 ? 'var(--seismic-med)' :
                         magNum >= 4 ? 'var(--seismic-mod)' : 'var(--seismic-low)';

            return `
                <a href="info-gempa.html?id=${encodeURIComponent(quake.DateTime)}" class="archive-timeline-node" style="animation-delay: ${i * 0.05}s">
                    <div class="node-top">
                        <span class="node-dot" style="background: ${color}"></span>
                        <span class="node-time mono-num">${timeText}</span>
                    </div>
                    <span class="node-mag mono-num">${quake.Magnitude} M</span>
                    <span class="node-loc" title="${quake.Wilayah}">${quake.Wilayah}</span>
                </a>
            `;
        }).join('');
    }

    // ==========================================
    // FILTER & SEARCH
    // ==========================================
    function setupFilters() {
        const filterBtn = document.getElementById('filter-btn');
        const filterPanel = document.getElementById('filter-panel');
        const magRange = document.getElementById('mag-range');
        const magValue = document.getElementById('mag-value');
        const searchInput = document.getElementById('search-input');
        const regionSelect = document.getElementById('region-select');

        filterBtn?.addEventListener('click', () => {
            if (!filterPanel) return;
            const isVisible = filterPanel.style.display !== 'none';
            filterPanel.style.display = isVisible ? 'none' : 'block';
            filterBtn.setAttribute('aria-expanded', String(!isVisible));
            if (!isVisible && navigator.vibrate) navigator.vibrate(5);
        });

        magRange?.addEventListener('input', (e) => {
            if (magValue) magValue.textContent = `${e.target.value} M`;
            filterQuakes();
        });

        searchInput?.addEventListener('input', filterQuakes);
        regionSelect?.addEventListener('change', filterQuakes);
    }

    function filterQuakes() {
        const searchTerm = (document.getElementById('search-input')?.value || '').toLowerCase().trim();
        const minMag = parseFloat(document.getElementById('mag-range')?.value || 0);
        const region = document.getElementById('region-select')?.value || 'all';

        const feltList = document.getElementById('felt-quakes-list-container');
        const majorList = document.getElementById('recent-major-quakes-list-container');

        const filterData = (quakes) => {
            return quakes.filter(q => {
                const matchSearch = !searchTerm || (q.Wilayah || '').toLowerCase().includes(searchTerm);
                const matchMag = parseFloat(q.Magnitude) >= minMag;
                const matchRegion = region === 'all' || detectRegion(q.Wilayah || '') === region;
                return matchSearch && matchMag && matchRegion;
            });
        };

        const feltQuakes = allQuakesData.filter(q => parseFloat(q.Magnitude) < 5);
        const majorQuakes = allQuakesData.filter(q => parseFloat(q.Magnitude) >= 5);

        if (feltList) renderQuakeList(filterData(feltQuakes), feltList);
        if (majorList) renderQuakeList(filterData(majorQuakes), majorList);
    }

    // ==========================================
    // EMERGENCY SIMULATION
    // ==========================================
    function setupEmergency() {
        const btn = document.getElementById('emergency-sim-btn');
        if (!btn) return;

        btn.addEventListener('click', () => {
            const modal = document.getElementById('emergency-modal');
            if (!modal) return;
            modal.style.display = 'flex';

            if (navigator.vibrate) {
                navigator.vibrate([500, 200, 500, 200, 1000, 200, 1000]);
            }

            playAlertSound();
        });
    }

    window.stopEmergency = function() {
        const modal = document.getElementById('emergency-modal');
        if (modal) modal.style.display = 'none';
        if (navigator.vibrate) navigator.vibrate(0);
        if (emergencyInterval) {
            clearInterval(emergencyInterval);
            emergencyInterval = null;
        }
    };

    function playAlertSound() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const audioContext = new AudioCtx();

            if (emergencyInterval) clearInterval(emergencyInterval);

            emergencyInterval = setInterval(() => {
                const oscillator = audioContext.createOscillator();
                const gainNode = audioContext.createGain();

                oscillator.connect(gainNode);
                gainNode.connect(audioContext.destination);

                oscillator.frequency.value = 740;
                oscillator.type = 'sine';

                gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.005, audioContext.currentTime + 0.45);

                oscillator.start(audioContext.currentTime);
                oscillator.stop(audioContext.currentTime + 0.45);
            }, 750);
        } catch (e) {
            console.warn('Web Audio API unavailable:', e);
        }
    }

    // ==========================================
    // HELPER FUNCTIONS
    // ==========================================
    function getMagnitudeClass(mag) {
        const magnitude = parseFloat(mag);
        if (magnitude < 4.0) return 'low';
        if (magnitude < 6.0) return 'medium';
        return 'high';
    }

    function getMagnitudeColor(mag) {
        const m = parseFloat(mag);
        if (m < 4) return 'var(--seismic-low)';
        if (m < 6) return 'var(--seismic-med)';
        return 'var(--seismic-high)';
    }

    // ==========================================
    // RENDER FUNCTIONS
    // ==========================================
    function renderLatestQuakeCard(quake, container) {
        if (!container || !quake) return;

        const hasTsunami = quake.Potensi && quake.Potensi.toLowerCase().includes('tsunami') &&
            !quake.Potensi.toLowerCase().includes('tidak berpotensi');

        container.innerHTML = `
            <div class="dossier-mag-row">
                <div class="dossier-mag-value mono-num">${quake.Magnitude} <span style="font-size: 1.4rem;">M</span></div>
                <div class="dossier-mag-caption">
                    <span class="label-main">MOMENT / RICHTER SCALE</span>
                    <span class="label-sub mono-num">ID: ${quake.DateTime || '-'}</span>
                </div>
            </div>

            <div class="dossier-meta-table">
                <div class="dossier-meta-row">
                    <span class="dossier-meta-key">
                        <i class="far fa-calendar"></i> Waktu Kejadian
                    </span>
                    <span class="dossier-meta-val mono-num">${quake.Tanggal}, ${quake.Jam}</span>
                </div>
                <div class="dossier-meta-row">
                    <span class="dossier-meta-key">
                        <i class="fas fa-location-dot"></i> Wilayah Episenter
                    </span>
                    <span class="dossier-meta-val">${quake.Wilayah}</span>
                </div>
                <div class="dossier-meta-row">
                    <span class="dossier-meta-key">
                        <i class="fas fa-ruler-vertical"></i> Kedalaman
                    </span>
                    <span class="dossier-meta-val mono-num">${quake.Kedalaman}</span>
                </div>
                <div class="dossier-meta-row">
                    <span class="dossier-meta-key">
                        <i class="fas fa-compass"></i> Koordinat
                    </span>
                    <span class="dossier-meta-val mono-num">${quake.Coordinates}</span>
                </div>
                ${quake.Dirasakan ? `
                <div class="dossier-meta-row">
                    <span class="dossier-meta-key">
                        <i class="fas fa-house-crack"></i> Dirasakan
                    </span>
                    <span class="dossier-meta-val">${quake.Dirasakan}</span>
                </div>` : ''}
            </div>

            <div class="dossier-potensi ${hasTsunami ? 'tsunami' : 'no-tsunami'}">
                <i class="fas ${hasTsunami ? 'fa-triangle-exclamation' : 'fa-circle-check'}"></i>
                <span>${quake.Potensi || 'Tidak berpotensi tsunami'}</span>
            </div>

            <a href="info-gempa.html?id=${encodeURIComponent(quake.DateTime)}" class="archive-btn archive-btn-primary archive-dossier-link">
                <span>Buka Lembar Rekaman Lengkap</span>
                <i class="fas fa-arrow-right"></i>
            </a>
        `;
    }

    function renderQuakeList(quakes, container) {
        if (!container) return;
        container.innerHTML = '';
        container.className = 'archive-record-list';

        if (!quakes || quakes.length === 0) {
            container.innerHTML = '<div class="archive-empty-state">Tidak ada rekaman yang sesuai dengan kriteria filter.</div>';
            return;
        }

        quakes.forEach((quake) => {
            const item = document.createElement('a');
            item.className = 'archive-record-item';
            item.href = `info-gempa.html?id=${encodeURIComponent(quake.DateTime)}`;

            const magnitudeClass = getMagnitudeClass(quake.Magnitude);

            item.innerHTML = `
                <div class="record-mag-box ${magnitudeClass}">
                    <span class="record-mag-num mono-num">${quake.Magnitude}</span>
                    <span class="record-mag-unit mono-meta">MAG</span>
                </div>
                <div class="record-main-col">
                    <div class="record-title">${quake.Wilayah}</div>
                    <div class="record-meta-line">
                        <span class="mono-num"><i class="far fa-clock"></i> ${quake.Tanggal} • ${quake.Jam}</span>
                        ${quake.Kedalaman ? `<span class="mono-num">• Kedalaman ${quake.Kedalaman}</span>` : ''}
                        ${quake.Dirasakan ? `<span>• ${quake.Dirasakan}</span>` : ''}
                    </div>
                </div>
                <i class="fas fa-chevron-right record-arrow"></i>
            `;

            container.appendChild(item);
        });
    }

    function renderDetailContent(quake) {
        const container = document.getElementById('quake-detail-container');
        if (!container || !quake) return;

        const magnitudeClass = getMagnitudeClass(quake.Magnitude);
        const colorVar = magnitudeClass === 'low' ? 'var(--seismic-low)' :
                        magnitudeClass === 'medium' ? 'var(--seismic-med)' : 'var(--seismic-high)';

        container.innerHTML = `
            <div class="detail-sheet-head">
                <div>
                    <span class="mono-meta">RECORDED MAGNITUDE</span>
                    <div class="detail-mag-readout mono-num" style="color: ${colorVar}">${quake.Magnitude} M</div>
                </div>
                <div style="flex: 1; min-width: 220px;">
                    <span class="mono-meta">EPICENTER / AFFECTED AREA</span>
                    <h1 class="detail-location-heading">${quake.Wilayah}</h1>
                </div>
            </div>

            <div class="detail-spec-grid">
                <div class="detail-spec-cell">
                    <span class="detail-spec-label"><i class="far fa-calendar"></i> Tanggal Kejadian</span>
                    <span class="detail-spec-val mono-num">${quake.Tanggal}</span>
                </div>
                <div class="detail-spec-cell">
                    <span class="detail-spec-label"><i class="far fa-clock"></i> Waktu Kejadian</span>
                    <span class="detail-spec-val mono-num">${quake.Jam}</span>
                </div>
                <div class="detail-spec-cell">
                    <span class="detail-spec-label"><i class="fas fa-ruler-vertical"></i> Kedalaman</span>
                    <span class="detail-spec-val mono-num">${quake.Kedalaman}</span>
                </div>
                <div class="detail-spec-cell">
                    <span class="detail-spec-label"><i class="fas fa-compass"></i> Koordinat</span>
                    <span class="detail-spec-val mono-num">${quake.Coordinates}</span>
                </div>
                ${quake.Dirasakan ? `
                <div class="detail-spec-cell span-two">
                    <span class="detail-spec-label"><i class="fas fa-house-crack"></i> Wilayah Dirasakan / Skala</span>
                    <span class="detail-spec-val">${quake.Dirasakan}</span>
                </div>` : ''}
                <div class="detail-spec-cell span-two">
                    <span class="detail-spec-label"><i class="fas fa-water"></i> Potensi Tsunami</span>
                    <span class="detail-spec-val">${quake.Potensi || 'Tidak ada informasi tsunami'}</span>
                </div>
            </div>
        `;

        const coordsEl = document.getElementById('map-coords');
        if (coordsEl) coordsEl.textContent = quake.Coordinates;
    }

    // ==========================================
    // LANDING PAGE SPECIMEN PREVIEW (index.html)
    // ==========================================
    async function initLandingPage() {
        try {
            const resAuto = await fetch(API_URL_AUTOGEMPA);
            if (!resAuto.ok) throw new Error('Gagal mengambil data autogempa');
            const data = await resAuto.json();
            const quake = data?.Infogempa?.gempa;
            if (!quake) return;

            const magEl = document.getElementById('landing-mag');
            const wilEl = document.getElementById('landing-wilayah');
            const timeEl = document.getElementById('landing-time');
            const depthEl = document.getElementById('landing-depth');
            const coordsEl = document.getElementById('landing-coords');
            const tsunamiEl = document.getElementById('landing-tsunami');
            const statusEl = document.getElementById('landing-quake-status');

            if (magEl) magEl.textContent = `${quake.Magnitude} M`;
            if (wilEl) wilEl.textContent = quake.Wilayah;
            if (timeEl) timeEl.textContent = `${quake.Tanggal}, ${quake.Jam}`;
            if (depthEl) depthEl.textContent = quake.Kedalaman;
            if (coordsEl) coordsEl.textContent = quake.Coordinates;
            if (tsunamiEl) tsunamiEl.textContent = quake.Potensi || 'Tidak berpotensi tsunami';
            if (statusEl) statusEl.textContent = 'BMKG VERIFIED';
        } catch (err) {
            const statusEl = document.getElementById('landing-quake-status');
            if (statusEl) statusEl.textContent = 'OFFLINE FEED';
            console.warn('Landing specimen fetch notice:', err);
        }
    }

    // ==========================================
    // DASHBOARD PAGE INITIALIZATION (dash.html)
    // ==========================================
    async function loadDashboardData(isManualRefresh = false) {
        const latestCard = document.getElementById('latest-quake-card');
        const feltList = document.getElementById('felt-quakes-list-container');
        const majorList = document.getElementById('recent-major-quakes-list-container');

        try {
            const [resAuto, resFelt, resMajor] = await Promise.all([
                fetch(API_URL_AUTOGEMPA),
                fetch(API_URL_GEMPA_DIRASAKAN),
                fetch(API_URL_GEMPA_TERKINI)
            ]);

            let allQuakes = [];

            if (resAuto.ok) {
                const data = await resAuto.json();
                const quake = data?.Infogempa?.gempa;
                if (quake) {
                    renderLatestQuakeCard(quake, latestCard);
                    allQuakes.push(quake);

                    const quakeTime = new Date(quake.DateTime);
                    if (!Number.isNaN(quakeTime.getTime()) && (new Date() - quakeTime) < 3600000) {
                        showLiveActivity(quake);
                    }
                }
            }

            if (resFelt.ok) {
                const data = await resFelt.json();
                const rawFelt = Array.isArray(data?.Infogempa?.gempa) ? data.Infogempa.gempa : [];
                const felt = rawFelt.slice(0, 15);
                renderQuakeList(felt, feltList);
                const feltBadge = document.getElementById('felt-badge');
                if (feltBadge) feltBadge.textContent = felt.length;
                allQuakes = allQuakes.concat(felt);
            }

            if (resMajor.ok) {
                const data = await resMajor.json();
                const rawMajor = Array.isArray(data?.Infogempa?.gempa) ? data.Infogempa.gempa : [];
                const major = rawMajor.slice(0, 15);
                renderQuakeList(major, majorList);
                const majorBadge = document.getElementById('major-badge');
                if (majorBadge) majorBadge.textContent = major.length;
                allQuakes = allQuakes.concat(major);
            }

            const uniqueMap = new Map();
            allQuakes.forEach(q => {
                if (q && q.DateTime) uniqueMap.set(q.DateTime, q);
            });
            allQuakesData = Array.from(uniqueMap.values());

            updateStats(allQuakesData);
            initMiniMap(allQuakesData);
            renderTimeline(allQuakesData);

            const lastUpdateEl = document.getElementById('last-update');
            if (lastUpdateEl) {
                lastUpdateEl.textContent = new Date().toLocaleTimeString('id-ID');
            }

            if (isManualRefresh) {
                showToast('Arsip tersinkronkan dengan BMKG');
            }
        } catch (error) {
            console.error('Error loading archive data:', error);
            showToast('Gagal memuat data BMKG', 'exclamation-circle');
        } finally {
            if (loadingEl) loadingEl.style.display = 'none';
        }
    }

    async function initIndexPage() {
        setupCollapsibles();
        setupFilters();
        setupEmergency();

        const refreshBtn = document.getElementById('refresh-archive-btn');
        refreshBtn?.addEventListener('click', () => {
            loadDashboardData(true);
        });

        tipsInterval = setInterval(rotateTips, 5500);

        document.querySelectorAll('.dot').forEach((dot, index) => {
            dot.addEventListener('click', () => {
                if (tipsInterval) clearInterval(tipsInterval);
                const tips = document.querySelectorAll('.archive-tip-slide');
                const dots = document.querySelectorAll('.dot');

                tips[currentTip]?.classList.remove('active');
                dots[currentTip]?.classList.remove('active');

                currentTip = index;

                tips[currentTip]?.classList.add('active');
                dots[currentTip]?.classList.add('active');

                tipsInterval = setInterval(rotateTips, 5500);
            });
        });

        await loadDashboardData(false);
    }

    // ==========================================
    // DETAIL PAGE INITIALIZATION (info-gempa.html)
    // ==========================================
    async function initDetailPage() {
        const params = new URLSearchParams(window.location.search);
        const quakeId = params.get('id');
        const detailContainer = document.getElementById('quake-detail-container');

        try {
            const [resDirasakan, resTerkini, resAuto] = await Promise.all([
                fetch(API_URL_GEMPA_DIRASAKAN),
                fetch(API_URL_GEMPA_TERKINI),
                fetch(API_URL_AUTOGEMPA)
            ]);

            let allQuakes = [];

            if (resDirasakan.ok) {
                const data = await resDirasakan.json();
                const list = data?.Infogempa?.gempa;
                if (Array.isArray(list)) allQuakes = allQuakes.concat(list);
            }
            if (resTerkini.ok) {
                const data = await resTerkini.json();
                const list = data?.Infogempa?.gempa;
                if (Array.isArray(list)) allQuakes = allQuakes.concat(list);
            }
            if (resAuto.ok) {
                const data = await resAuto.json();
                const auto = data?.Infogempa?.gempa;
                if (auto) allQuakes.push(auto);
            }

            const quakeMap = new Map();
            allQuakes.forEach(q => {
                if (q && q.DateTime) quakeMap.set(q.DateTime, q);
            });

            const uniqueQuakes = Array.from(quakeMap.values());
            const targetQuake = quakeId
                ? uniqueQuakes.find(q => q.DateTime === decodeURIComponent(quakeId))
                : uniqueQuakes[0];

            if (!targetQuake) {
                throw new Error('Data gempa tidak ditemukan');
            }

            currentQuakeData = targetQuake;
            renderDetailContent(targetQuake);

            if (targetQuake.Coordinates && typeof L !== 'undefined') {
                const [latStr, lonStr] = targetQuake.Coordinates.split(',');
                const lat = parseFloat(latStr);
                const lon = parseFloat(lonStr);

                if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                    if (currentMapInstance) {
                        currentMapInstance.remove();
                    }

                    currentMapInstance = L.map('map', {
                        zoomControl: false,
                        attributionControl: true
                    }).setView([lat, lon], 8);

                    L.control.zoom({ position: 'bottomright' }).addTo(currentMapInstance);

                    const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
                    updateMapTileLayer(currentTheme);

                    const markerColor = getMagnitudeColor(targetQuake.Magnitude);

                    const customIcon = L.divIcon({
                        className: 'custom-marker',
                        html: `<div style="
                            width: 22px;
                            height: 22px;
                            background: ${markerColor};
                            border: 3px solid #FCFBF8;
                            border-radius: 50%;
                            box-shadow: 0 2px 8px rgba(0,0,0,0.35);
                        "></div>`,
                        iconSize: [22, 22],
                        iconAnchor: [11, 11]
                    });

                    L.marker([lat, lon], { icon: customIcon })
                        .addTo(currentMapInstance)
                        .bindPopup(`
                            <div style="font-family: 'Plus Jakarta Sans', sans-serif; text-align: center;">
                                <div style="font-size: 16px; font-weight: 700; color: ${markerColor};">${targetQuake.Magnitude} M</div>
                                <div style="font-size: 12px; color: #4F4B43; margin-top: 3px;">${targetQuake.Wilayah}</div>
                            </div>
                        `, { closeButton: false })
                        .openPopup();
                }
            }

            setupDetailActions(targetQuake);

        } catch (error) {
            console.error('Detail error:', error);
            if (detailContainer) {
                detailContainer.innerHTML = `
                    <div class="archive-empty-state">
                        <i class="fas fa-triangle-exclamation" style="font-size: 1.8rem; margin-bottom: 10px; display: block; color: var(--archive-accent);"></i>
                        <p>Gagal memuat rincian rekaman gempa.</p>
                    </div>
                `;
            }
            showToast('Gagal memuat data', 'exclamation-circle');
        } finally {
            if (loadingEl) loadingEl.style.display = 'none';
        }
    }

    function setupDetailActions(quake) {
        const generateBtn = document.getElementById('generate-info-btn');
        const shareBtn = document.getElementById('share-btn');
        const copyBtn = document.getElementById('copy-text-btn');
        const outputBox = document.getElementById('generated-text-output');
        const textArea = document.getElementById('info-text-area');

        const generateText = () => {
            const coordsParts = (quake.Coordinates || '0,0').split(',');
            const lat = (coordsParts[0] || '').trim();
            const lon = (coordsParts[1] || '').trim();
            const mapsUrl = `https://maps.google.com/?q=${lat},${lon}`;

            return [
                '`INFO GEMPA BUMI — EARTH ARCHIVE`',
                `*Lokasi:* ${quake.Wilayah}`,
                `*Waktu:* ${quake.Tanggal} ${quake.Jam}`,
                `*Magnitudo:* ${quake.Magnitude} M`,
                `*Kedalaman:* ${quake.Kedalaman}`,
                `*Koordinat:* ${quake.Coordinates}`,
                `*Potensi Tsunami:* ${quake.Potensi || 'Tidak ada'}`,
                `*Peta:* ${mapsUrl}`,
                'Sumber: BMKG Indonesia',
                `*Informasi Rinci:* https://infogempa.lexxa.site/info-gempa.html?id=${encodeURIComponent(quake.DateTime)}`,
                '\n*Pantau gempa lainnya pada website INFOGEMPA!*\nhttps://infogempa.lexxa.site/'
            ].join('\n');
        };

        generateBtn?.addEventListener('click', () => {
            if (!textArea || !outputBox) return;
            textArea.value = generateText();
            outputBox.style.display = 'block';
            generateBtn.style.display = 'none';

            setTimeout(() => {
                textArea.select();
                textArea.setSelectionRange(0, 99999);
            }, 100);
        });

        copyBtn?.addEventListener('click', async () => {
            if (!textArea) return;
            try {
                await navigator.clipboard.writeText(textArea.value);
                showToast('Tersalin ke clipboard');
            } catch (err) {
                showToast('Gagal menyalin', 'exclamation-circle');
            }
        });

        shareBtn?.addEventListener('click', async () => {
            const text = generateText();

            if (navigator.share) {
                try {
                    await navigator.share({
                        title: `Gempa ${quake.Magnitude} M — ${quake.Wilayah}`,
                        text
                    });
                } catch (err) {
                    // Cancelled by user
                }
            } else {
                try {
                    await navigator.clipboard.writeText(text);
                    showToast('Ringkasan disalin ke clipboard');
                } catch (err) {
                    showToast('Gagal membagikan', 'exclamation-circle');
                }
            }
        });
    }

    // ==========================================
    // PAGE ROUTING
    // ==========================================
    if (document.getElementById('latest-quake-card')) {
        initIndexPage();
    } else if (document.getElementById('quake-detail-container')) {
        initDetailPage();
    } else if (document.getElementById('landing-latest-specimen')) {
        initLandingPage();
    } else if (loadingEl) {
        loadingEl.style.display = 'none';
    }
});
