document.addEventListener('DOMContentLoaded', () => {
    // API Endpoints BMKG
    const API_URL_GEMPA_DIRASAKAN = 'https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json';
    const API_URL_GEMPA_TERKINI = 'https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json';
    const API_URL_AUTOGEMPA = 'https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json';

    const loadingEl = document.getElementById('loading');
    let currentMapInstance = null;
    let currentQuakeData = null;

    // ==========================================
    // THEME MANAGEMENT
    // ==========================================
    const themeToggle = document.getElementById('theme-toggle');
    const applyTheme = (theme) => {
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
        
        // Update map tiles if exists
        if (currentMapInstance && document.getElementById('map')) {
            updateMapTileLayer(theme);
        }
    };

    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) applyTheme(savedTheme);

    themeToggle?.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        applyTheme(newTheme);
        localStorage.setItem('theme', newTheme);
        
        // Haptic feedback simulation
        if (navigator.vibrate) navigator.vibrate(10);
    });

    // ==========================================
    // TOAST NOTIFICATION
    // ==========================================
    function showToast(message, icon = 'check-circle') {
        const toast = document.getElementById('ios-toast');
        const toastMessage = document.getElementById('toast-message');
        const toastIcon = toast.querySelector('i');
        
        toastMessage.textContent = message;
        toastIcon.className = `fas fa-${icon}`;
        toast.classList.add('show');
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 2500);
    }

    // ==========================================
    // COLLAPSIBLE SECTIONS (iOS Style)
    // ==========================================
    function setupCollapsibles() {
        const headers = document.querySelectorAll('.ios-section-header');
        
        headers.forEach(header => {
            header.addEventListener('click', () => {
                const targetId = header.dataset.target;
                const content = document.getElementById(targetId);
                const chevron = header.querySelector('.ios-chevron');
                
                // Close others (accordion behavior)
                document.querySelectorAll('.ios-collapsible.active').forEach(openContent => {
                    if (openContent.id !== targetId) {
                        openContent.classList.remove('active');
                        const correspondingHeader = document.querySelector(`[data-target="${openContent.id}"]`);
                        correspondingHeader?.querySelector('.ios-chevron')?.classList.remove('active');
                    }
                });
                
                // Toggle current
                content.classList.toggle('active');
                chevron.classList.toggle('active');
                
                // Haptic feedback
                if (navigator.vibrate) navigator.vibrate(5);
            });
        });
    }

    // ==========================================
    // MAP TILES UPDATE
    // ==========================================
    function updateMapTileLayer(theme) {
        if (!currentMapInstance) return;
        
        const isDark = theme === 'dark';
        const tileUrl = isDark 
            ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
            : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
        
        currentMapInstance.eachLayer(layer => {
            if (layer instanceof L.TileLayer) {
                currentMapInstance.removeLayer(layer);
            }
        });
        
        L.tileLayer(tileUrl, {
            attribution: '&copy; OpenStreetMap &copy; CARTO',
            subdomains: 'abcd',
            maxZoom: 19
        }).addTo(currentMapInstance);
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

    function formatDateTime(dateTimeStr) {
        if (!dateTimeStr) return '-';
        const date = new Date(dateTimeStr);
        return date.toLocaleString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    // ==========================================
    // RENDER FUNCTIONS
    // ==========================================
    function renderLatestQuakeCard(quake, container) {
        const magnitudeClass = getMagnitudeClass(quake.Magnitude);
        const hasTsunami = quake.Potensi && quake.Potensi.toLowerCase().includes('tsunami');
        
        container.innerHTML = `
            <div class="card-magnitude-large">${quake.Magnitude}</div>
            <div class="card-magnitude-label">Magnitudo</div>
            
            <div class="card-info-grid">
                <div class="card-info-row">
                    <span class="card-info-label">
                        <i class="far fa-calendar"></i> Waktu
                    </span>
                    <span class="card-info-value">${quake.Tanggal}, ${quake.Jam}</span>
                </div>
                <div class="card-info-row">
                    <span class="card-info-label">
                        <i class="fas fa-location-dot"></i> Lokasi
                    </span>
                    <span class="card-info-value">${quake.Wilayah}</span>
                </div>
                <div class="card-info-row">
                    <span class="card-info-label">
                        <i class="fas fa-ruler-vertical"></i> Kedalaman
                    </span>
                    <span class="card-info-value">${quake.Kedalaman}</span>
                </div>
                <div class="card-info-row">
                    <span class="card-info-label">
                        <i class="fas fa-compass"></i> Koordinat
                    </span>
                    <span class="card-info-value">${quake.Coordinates}</span>
                </div>
            </div>
            
            <div class="card-potensi ${hasTsunami ? 'tsunami' : 'no-tsunami'}">
                <i class="fas ${hasTsunami ? 'fa-triangle-exclamation' : 'fa-check'}"></i>
                <span>${quake.Potensi || 'Tidak berpotensi tsunami'}</span>
            </div>
            
            <a href="info-gempa.html?id=${encodeURIComponent(quake.DateTime)}" class="ios-detail-btn">
                <span>Lihat Detail</span>
                <i class="fas fa-arrow-right"></i>
            </a>
        `;
    }

    function renderQuakeList(quakes, container) {
        container.innerHTML = '';
        container.className = 'ios-list';
        
        if (!quakes || quakes.length === 0) {
            container.innerHTML = '<div class="ios-list-item"><span class="list-item-subtitle">Tidak ada data</span></div>';
            return;
        }
        
        quakes.forEach((quake, index) => {
            const item = document.createElement('a');
            item.className = 'ios-list-item';
            item.href = `info-gempa.html?id=${encodeURIComponent(quake.DateTime)}`;
            item.style.animationDelay = `${index * 0.05}s`;
            
            const magnitudeClass = getMagnitudeClass(quake.Magnitude);
            
            item.innerHTML = `
                <div class="magnitude-badge ${magnitudeClass}">
                    <span class="magnitude-value">${quake.Magnitude}</span>
                    <span class="magnitude-label">M</span>
                </div>
                <div class="list-item-content">
                    <div class="list-item-title">${quake.Wilayah}</div>
                    <div class="list-item-subtitle">
                        <i class="far fa-clock"></i>
                        ${quake.Tanggal} • ${quake.Jam}
                    </div>
                </div>
            `;
            
            container.appendChild(item);
        });
    }

    function renderDetailContent(quake) {
        const container = document.getElementById('quake-detail-container');
        const magnitudeClass = getMagnitudeClass(quake.Magnitude);
        const colorVar = magnitudeClass === 'low' ? 'var(--ios-green)' : 
                        magnitudeClass === 'medium' ? 'var(--ios-orange)' : 'var(--ios-red)';
        
        container.innerHTML = `
            <div class="ios-detail-header">
                <div class="ios-detail-magnitude" style="color: ${colorVar}">${quake.Magnitude} M</div>
                <div class="ios-detail-location">${quake.Wilayah}</div>
            </div>
            
            <div class="ios-detail-grid">
                <div class="ios-detail-item">
                    <div class="ios-detail-icon"><i class="far fa-calendar"></i></div>
                    <span class="ios-detail-label">Tanggal</span>
                    <span class="ios-detail-value">${quake.Tanggal}</span>
                </div>
                <div class="ios-detail-item">
                    <div class="ios-detail-icon"><i class="far fa-clock"></i></div>
                    <span class="ios-detail-label">Waktu</span>
                    <span class="ios-detail-value">${quake.Jam} WIB</span>
                </div>
                <div class="ios-detail-item">
                    <div class="ios-detail-icon"><i class="fas fa-ruler-vertical"></i></div>
                    <span class="ios-detail-label">Kedalaman</span>
                    <span class="ios-detail-value">${quake.Kedalaman}</span>
                </div>
                <div class="ios-detail-item">
                    <div class="ios-detail-icon"><i class="fas fa-compass"></i></div>
                    <span class="ios-detail-label">Koordinat</span>
                    <span class="ios-detail-value">${quake.Coordinates}</span>
                </div>
                <div class="ios-detail-item full-width">
                    <div class="ios-detail-icon"><i class="fas fa-water"></i></div>
                    <span class="ios-detail-label">Potensi Tsunami</span>
                    <span class="ios-detail-value">${quake.Potensi || 'Tidak ada'}</span>
                </div>
            </div>
        `;
        
        // Update map coordinates pill
        const coordsEl = document.getElementById('map-coords');
        if (coordsEl) coordsEl.textContent = quake.Coordinates;
    }

    // ==========================================
    // PAGE INITIALIZATION
    // ==========================================
    async function initIndexPage() {
        setupCollapsibles();
        
        const latestCard = document.getElementById('latest-quake-card');
        const feltList = document.getElementById('felt-quakes-list-container');
        const majorList = document.getElementById('recent-major-quakes-list-container');
        const lastUpdateEl = document.getElementById('last-update');
        
        try {
            const [resAuto, resFelt, resMajor] = await Promise.all([
                fetch(API_URL_AUTOGEMPA),
                fetch(API_URL_GEMPA_DIRASAKAN),
                fetch(API_URL_GEMPA_TERKINI)
            ]);
            
            // Latest quake
            if (resAuto.ok) {
                const data = await resAuto.json();
                const quake = data.Infogempa.gempa;
                renderLatestQuakeCard(quake, latestCard);
                if (lastUpdateEl) lastUpdateEl.textContent = `${quake.Tanggal} ${quake.Jam}`;
            }
            
            // Felt quakes
            if (resFelt.ok) {
                const data = await resFelt.json();
                renderQuakeList(data.Infogempa.gempa.slice(0, 15), feltList);
            }
            
            // Major quakes
            if (resMajor.ok) {
                const data = await resMajor.json();
                renderQuakeList(data.Infogempa.gempa.slice(0, 15), majorList);
            }
            
        } catch (error) {
            console.error('Error:', error);
            showToast('Gagal memuat data', 'exclamation-circle');
        } finally {
            loadingEl.style.display = 'none';
        }
    }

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
                allQuakes = allQuakes.concat(data.Infogempa.gempa || []);
            }
            if (resTerkini.ok) {
                const data = await resTerkini.json();
                allQuakes = allQuakes.concat(data.Infogempa.gempa || []);
            }
            if (resAuto.ok) {
                const data = await resAuto.json();
                const auto = data.Infogempa.gempa;
                if (auto) allQuakes.push(auto);
            }
            
            // Deduplicate
            const quakeMap = new Map();
            allQuakes.forEach(q => {
                if (q.DateTime) quakeMap.set(q.DateTime, q);
            });
            
            const uniqueQuakes = Array.from(quakeMap.values());
            const targetQuake = quakeId 
                ? uniqueQuakes.find(q => q.DateTime === decodeURIComponent(quakeId))
                : uniqueQuakes[0];
            
            if (!targetQuake) {
                throw new Error('Gempa tidak ditemukan');
            }
            
            currentQuakeData = targetQuake;
            renderDetailContent(targetQuake);
            
            // Initialize Map
            const [lat, lon] = targetQuake.Coordinates.split(',').map(c => parseFloat(c.trim()));
            
            if (currentMapInstance) {
                currentMapInstance.remove();
            }
            
            currentMapInstance = L.map('map', {
                zoomControl: false,
                attributionControl: false
            }).setView([lat, lon], 8);
            
            // Add zoom control to bottom right
            L.control.zoom({ position: 'bottomright' }).addTo(currentMapInstance);
            
            // Set initial tiles
            const currentTheme = document.documentElement.getAttribute('data-theme');
            updateMapTileLayer(currentTheme);
            
            // Custom marker
            const markerColor = getMagnitudeClass(targetQuake.Magnitude) === 'high' ? 'var(--ios-red)' : 'var(--ios-accent)';
            
            const customIcon = L.divIcon({
                className: 'custom-marker',
                html: `<div style="
                    width: 24px; 
                    height: 24px; 
                    background: ${markerColor}; 
                    border: 3px solid white; 
                    border-radius: 50%; 
                    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                "></div>`,
                iconSize: [24, 24],
                iconAnchor: [12, 12]
            });
            
            L.marker([lat, lon], { icon: customIcon })
                .addTo(currentMapInstance)
                .bindPopup(`
                    <div style="font-family: -apple-system, sans-serif; text-align: center;">
                        <div style="font-size: 18px; font-weight: 700; color: ${markerColor};">${targetQuake.Magnitude} M</div>
                        <div style="font-size: 13px; color: #666; margin-top: 4px;">${targetQuake.Wilayah}</div>
                    </div>
                `, { closeButton: false })
                .openPopup();
            
            // Setup action buttons
            setupDetailActions(targetQuake);
            
        } catch (error) {
            console.error('Error:', error);
            detailContainer.innerHTML = `
                <div style="text-align: center; padding: 40px; color: var(--ios-text-secondary);">
                    <i class="fas fa-triangle-exclamation" style="font-size: 48px; margin-bottom: 16px;"></i>
                    <p>Gagal memuat detail gempa</p>
                </div>
            `;
            showToast('Gagal memuat data', 'exclamation-circle');
        } finally {
            loadingEl.style.display = 'none';
        }
    }

    function setupDetailActions(quake) {
        const generateBtn = document.getElementById('generate-info-btn');
        const shareBtn = document.getElementById('share-btn');
        const copyBtn = document.getElementById('copy-text-btn');
        const outputBox = document.getElementById('generated-text-output');
        const textArea = document.getElementById('info-text-area');
        
        const generateText = () => {
            const [lat, lon] = quake.Coordinates.split(',');
            const mapsUrl = `https://maps.google.com/?q=${lat.trim()},${lon.trim()}`;
            
            return `🚨 INFO GEMPA BUMI

📍 Lokasi: ${quake.Wilayah}
🕐 Waktu: ${quake.Tanggal} ${quake.Jam} WIB
📊 Magnitudo: ${quake.Magnitude} M
↕️ Kedalaman: ${quake.Kedalaman}
🌊 Potensi Tsunami: ${quake.Potensi || 'Tidak ada'}

🗺️ Lokasi Peta: ${mapsUrl}

Sumber: BMKG Indonesia
https://update-gempa.vercel.app`;
        };
        
        generateBtn?.addEventListener('click', () => {
            textArea.value = generateText();
            outputBox.style.display = 'block';
            generateBtn.style.display = 'none';
            
            // Auto select text
            setTimeout(() => {
                textArea.select();
                textArea.setSelectionRange(0, 99999);
            }, 100);
        });
        
        copyBtn?.addEventListener('click', async () => {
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
                        title: `Gempa ${quake.Magnitude} M - ${quake.Wilayah}`,
                        text: text
                    });
                } catch (err) {
                    // User cancelled
                }
            } else {
                // Fallback to clipboard
                try {
                    await navigator.clipboard.writeText(text);
                    showToast('Tersalin ke clipboard (Share tidak didukung)');
                } catch (err) {
                    showToast('Gagal membagikan', 'exclamation-circle');
                }
            }
        });
    }

    // ==========================================
    // ROUTING
    // ==========================================
    if (document.getElementById('latest-quake-card')) {
        initIndexPage();
    } else if (document.getElementById('quake-detail-container')) {
        initDetailPage();
    }
});
