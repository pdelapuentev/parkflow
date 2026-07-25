// App State and Mock Data
let map;
let markersGroup;
let userMarker = null;
let routingPolyline = null;
let navigationInterval = null;
let currentNavigatingSpot = null;

// Fixed simulated user starting location (Puerta del Sol, Madrid)
const USER_START_LAT = 40.416922;
const USER_START_LNG = -3.703499;

// Mock Parking Zones in Madrid Center
let parkingSpots = [
    {
        id: 1,
        name: "Parking Plaza Mayor",
        type: "garage",
        lat: 40.415363,
        lng: -3.707398,
        capacity: 350,
        available: 64,
        price: 2.40, // €/hour
        evCharging: true,
        disabledFriendly: true,
        free: false
    },
    {
        id: 2,
        name: "Calle de Alcalá - Retiro",
        type: "street",
        lat: 40.419455,
        lng: -3.693121,
        capacity: 18,
        available: 3,
        price: 0, // Free
        evCharging: false,
        disabledFriendly: true,
        free: true
    },
    {
        id: 3,
        name: "Parking Gran Vía",
        type: "garage",
        lat: 40.420132,
        lng: -3.703487,
        capacity: 520,
        available: 18,
        price: 3.10,
        evCharging: true,
        disabledFriendly: false,
        free: false
    },
    {
        id: 4,
        name: "Calle de Serrano (Milla de Oro)",
        type: "street",
        lat: 40.426543,
        lng: -3.688534,
        capacity: 30,
        available: 0,
        price: 1.90,
        evCharging: true,
        disabledFriendly: false,
        free: false
    },
    {
        id: 5,
        name: "Aparcamiento Plaza de España",
        type: "garage",
        lat: 40.423351,
        lng: -3.712128,
        capacity: 450,
        available: 215,
        price: 2.20,
        evCharging: true,
        disabledFriendly: true,
        free: false
    },
    {
        id: 6,
        name: "Calle de Atocha (Estación)",
        type: "street",
        lat: 40.407982,
        lng: -3.692348,
        capacity: 12,
        available: 2,
        price: 0,
        evCharging: false,
        disabledFriendly: false,
        free: true
    },
    {
        id: 7,
        name: "Bulevar Paseo del Prado",
        type: "street",
        lat: 40.414124,
        lng: -3.694212,
        capacity: 22,
        available: 8,
        price: 0,
        evCharging: false,
        disabledFriendly: true,
        free: true
    },
    {
        id: 8,
        name: "Parking La Latina",
        type: "garage",
        lat: 40.411123,
        lng: -3.708892,
        capacity: 180,
        available: 5,
        price: 2.80,
        evCharging: false,
        disabledFriendly: false,
        free: false
    },
    {
        id: 9,
        name: "Calle de Fuencarral",
        type: "street",
        lat: 40.424451,
        lng: -3.701890,
        capacity: 15,
        available: 1,
        price: 1.50,
        evCharging: false,
        disabledFriendly: true,
        free: false
    },
    {
        id: 10,
        name: "Parking Chueca",
        type: "garage",
        lat: 40.422789,
        lng: -3.697412,
        capacity: 240,
        available: 98,
        price: 2.60,
        evCharging: true,
        disabledFriendly: true,
        free: false
    }
];

// Map Markers Lookup to update them in real-time
let spotMarkers = {};
let selectedSpotId = null;

// Initialize Application
document.addEventListener("DOMContentLoaded", () => {
    initMap();
    setupFilters();
    setupSearch();
    setupReportModal();
    updateOverallStats();
    startRealTimeSimulation();
    
    // Initial activity logs
    addNotification("ParkFlow iniciado. Conectando con sensores inteligentes...", "system");
    addNotification("10 zonas de aparcamiento cargadas en el área central.", "system");
});

// Map Initialization
function initMap() {
    // Madrid center coordinates
    map = L.map('map', {
        zoomControl: true,
        attributionControl: false
    }).setView([USER_START_LAT, USER_START_LNG], 15);

    // CartoDB Dark Matter tiles (premium look)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 20
    }).addTo(map);

    markersGroup = L.layerGroup().addTo(map);

    // Set up right-click handling for direct reporting
    map.on('contextmenu', (e) => {
        openReportModal(e.latlng.lat, e.latlng.lng);
    });

    // Add User Indicator Pin
    const userIcon = L.divIcon({
        className: 'user-location-marker',
        html: `
            <div style="
                width: 16px; 
                height: 16px; 
                background: #00f2fe; 
                border: 3px solid #fff; 
                border-radius: 50%; 
                box-shadow: 0 0 10px #00f2fe;
                position: relative;
            ">
                <span class="pulse-ring" style="border-radius: 50%; border-color: #00f2fe;"></span>
            </div>
        `,
        iconSize: [16, 16],
        iconAnchor: [8, 8]
    });
    userMarker = L.marker([USER_START_LAT, USER_START_LNG], { icon: userIcon }).addTo(map);

    // Initial render of parking spots
    renderParkingSpots();
}

// Map Marker Creator helper
function createMarkerHtml(available, total) {
    const percentage = (available / total) * 100;
    let colorClass = 'bg-success';
    
    if (percentage === 0) {
        colorClass = 'bg-danger';
    } else if (percentage < 30) {
        colorClass = 'bg-warning';
    }

    return `
        <div class="custom-map-marker">
            <div class="marker-pin ${colorClass}">
                <span class="marker-label">${available}</span>
            </div>
        </div>
    `;
}

// Draw/Update markers on map
function renderParkingSpots() {
    markersGroup.clearLayers();
    spotMarkers = {};

    const typeFilter = document.querySelector('.segment-btn.active').dataset.type;
    const evOnly = document.getElementById('filter-ev').checked;
    const disabledOnly = document.getElementById('filter-disabled').checked;
    const freeOnly = document.getElementById('filter-free').checked;

    parkingSpots.forEach(spot => {
        // Apply filters
        if (typeFilter !== 'all' && spot.type !== typeFilter) return;
        if (evOnly && !spot.evCharging) return;
        if (disabledOnly && !spot.disabledFriendly) return;
        if (freeOnly && !spot.free) return;

        const percentage = (spot.available / spot.capacity) * 100;
        
        // Define Custom Marker Icon
        const customIcon = L.divIcon({
            className: 'spot-icon',
            html: createMarkerHtml(spot.available, spot.capacity),
            iconSize: [24, 24],
            iconAnchor: [12, 12]
        });

        const marker = L.marker([spot.lat, spot.lng], { icon: customIcon });

        // Add Popup contents
        const popupContent = `
            <div class="popup-details">
                <h4>${spot.name}</h4>
                <p>${spot.type === 'garage' ? '<i class="fa-solid fa-warehouse"></i> Parking Subterráneo' : '<i class="fa-solid fa-road"></i> Aparcamiento en Calle'}</p>
                <p><strong>Disponibles:</strong> ${spot.available} de ${spot.capacity}</p>
                <button class="btn-pop" onclick="selectSpot(${spot.id})">
                    <i class="fa-solid fa-magnifying-glass-plus"></i> Ver Detalles
                </button>
            </div>
        `;
        marker.bindPopup(popupContent);

        marker.on('click', () => {
            selectSpot(spot.id);
        });

        marker.addTo(markersGroup);
        spotMarkers[spot.id] = marker;
    });
}

// Side Panel Selection Function
window.selectSpot = function(id) {
    const spot = parkingSpots.find(s => s.id === id);
    if (!spot) return;

    selectedSpotId = id;
    
    // Pan map to selection
    map.panTo([spot.lat, spot.lng]);

    // Show popup if not open
    if (spotMarkers[id] && !spotMarkers[id].isPopupOpen()) {
        spotMarkers[id].openPopup();
    }

    // Populate Sidebar Details Panel
    const panel = document.getElementById('spot-details-panel');
    panel.classList.remove('hidden');

    document.getElementById('spot-name').innerText = spot.name;
    
    const typeBadge = document.getElementById('spot-type-badge');
    typeBadge.innerText = spot.type === 'garage' ? 'Parking' : 'Calle';
    typeBadge.className = `badge ${spot.type === 'garage' ? 'bg-secondary' : ''}`;

    const priceBadge = document.getElementById('spot-price-badge');
    if (spot.price === 0) {
        priceBadge.innerText = 'Gratis';
        priceBadge.className = 'badge price text-success';
    } else {
        priceBadge.innerText = `${spot.price.toFixed(2)}€/h`;
        priceBadge.className = 'badge price';
    }

    // Calculate Occupancy percentage and format text
    const pct = (spot.available / spot.capacity) * 100;
    const progressFill = document.getElementById('spot-occupancy-bar');
    document.getElementById('spot-occupancy-text').innerText = `${spot.available}/${spot.capacity} plazas`;
    
    progressFill.style.width = `${pct}%`;
    if (pct === 0) {
        progressFill.style.backgroundColor = 'var(--danger)';
    } else if (pct < 30) {
        progressFill.style.backgroundColor = 'var(--warning)';
    } else {
        progressFill.style.backgroundColor = 'var(--success)';
    }

    // Dynamic Mock Distance & ETA Calculation
    const distanceKm = calculateDistance(USER_START_LAT, USER_START_LNG, spot.lat, spot.lng);
    document.getElementById('spot-distance').innerText = `${distanceKm.toFixed(2)} km`;
    
    const etaMin = Math.ceil(distanceKm * 6); // roughly 10km/h average city navigation + delay
    document.getElementById('spot-eta').innerText = `${etaMin} min`;

    // Populate Features tags
    const featuresContainer = document.getElementById('spot-features-container');
    featuresContainer.innerHTML = '';
    
    if (spot.evCharging) {
        featuresContainer.innerHTML += `<span class="feature-tag"><i class="fa-solid fa-bolt text-ev"></i> Carga VE</span>`;
    }
    if (spot.disabledFriendly) {
        featuresContainer.innerHTML += `<span class="feature-tag"><i class="fa-solid fa-wheelchair text-disabled"></i> Adaptado</span>`;
    }
    if (spot.price === 0) {
        featuresContainer.innerHTML += `<span class="feature-tag"><i class="fa-solid fa-tags text-free"></i> Gratis</span>`;
    } else {
        featuresContainer.innerHTML += `<span class="feature-tag"><i class="fa-solid fa-credit-card"></i> Pago</span>`;
    }

    // If currently navigating somewhere, show stop button if it's the same, or reset
    if (currentNavigatingSpot && currentNavigatingSpot.id === spot.id) {
        document.getElementById('btn-navigate').classList.add('hidden');
        document.getElementById('btn-cancel-nav').classList.remove('hidden');
        document.getElementById('navigation-hud').classList.remove('hidden');
    } else {
        document.getElementById('btn-navigate').classList.remove('hidden');
        document.getElementById('btn-cancel-nav').classList.add('hidden');
        document.getElementById('navigation-hud').classList.add('hidden');
    }
};

// Calculate Haversine Distance
function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius of Earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat/2) * Math.sin(dLat/2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
        Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// Side Panel Close Button
document.getElementById('close-panel').addEventListener('click', () => {
    document.getElementById('spot-details-panel').classList.add('hidden');
    selectedSpotId = null;
    if (map) {
        map.closePopup();
    }
});

// Setup Searching Box
function setupSearch() {
    const searchInput = document.getElementById('search-input');
    const clearBtn = document.getElementById('clear-search');
    const autocompleteList = document.getElementById('autocomplete-list');

    searchInput.addEventListener('input', (e) => {
        const val = e.target.value.toLowerCase().trim();
        if (val.length > 0) {
            clearBtn.style.display = 'block';
            
            // Filter spots matching search value
            const matches = parkingSpots.filter(spot => 
                spot.name.toLowerCase().includes(val)
            );

            if (matches.length > 0) {
                autocompleteList.innerHTML = '';
                autocompleteList.style.display = 'block';
                
                matches.slice(0, 5).forEach(match => {
                    const div = document.createElement('div');
                    div.className = 'suggestion-item';
                    div.innerHTML = `
                        <i class="${match.type === 'garage' ? 'fa-solid fa-warehouse' : 'fa-solid fa-road'}"></i>
                        <span>${match.name}</span>
                    `;
                    div.addEventListener('click', () => {
                        searchInput.value = match.name;
                        autocompleteList.style.display = 'none';
                        selectSpot(match.id);
                    });
                    autocompleteList.appendChild(div);
                });
            } else {
                autocompleteList.style.display = 'none';
            }
        } else {
            clearBtn.style.display = 'none';
            autocompleteList.style.display = 'none';
        }
    });

    clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearBtn.style.display = 'none';
        autocompleteList.style.display = 'none';
    });

    // Close autocomplete on click outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-box')) {
            autocompleteList.style.display = 'none';
        }
    });
}

// Setup Filters
function setupFilters() {
    // Segmented control buttons
    const segmentButtons = document.querySelectorAll('.segment-btn');
    segmentButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            segmentButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderParkingSpots();
        });
    });

    // Checkboxes
    document.getElementById('filter-ev').addEventListener('change', renderParkingSpots);
    document.getElementById('filter-disabled').addEventListener('change', renderParkingSpots);
    document.getElementById('filter-free').addEventListener('change', renderParkingSpots);
}

// Crowdsourced Report Modals setup
function setupReportModal() {
    const modal = document.getElementById('report-modal');
    const openBtn = document.getElementById('btn-open-report');
    const closeBtn = document.getElementById('close-modal');
    const form = document.getElementById('report-form');

    // Reveal modal
    openBtn.addEventListener('click', () => {
        openReportModal();
    });

    closeBtn.addEventListener('click', () => {
        modal.classList.add('hidden');
    });

    // Close modal on gray overlay click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.add('hidden');
        }
    });

    // Handle Form Submit
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const streetName = document.getElementById('report-street').value;
        const type = document.querySelector('input[name="report-type"]:checked').value;
        const isEv = document.getElementById('report-ev').checked;
        const isDisabled = document.getElementById('report-disabled').checked;
        const isFree = document.getElementById('report-free').checked;

        // Extract coordinates from hidden variables or generate a slight deviation from center
        const mockLat = form.dataset.lat ? parseFloat(form.dataset.lat) : USER_START_LAT + (Math.random() - 0.5) * 0.015;
        const mockLng = form.dataset.lng ? parseFloat(form.dataset.lng) : USER_START_LNG + (Math.random() - 0.5) * 0.015;

        // Create new spot object
        const newSpot = {
            id: parkingSpots.length + 1,
            name: streetName,
            type: type,
            lat: mockLat,
            lng: mockLng,
            capacity: type === 'garage' ? 120 : 8,
            available: type === 'garage' ? Math.floor(Math.random() * 40) + 10 : Math.floor(Math.random() * 3) + 1,
            price: isFree ? 0 : (type === 'garage' ? 2.50 : 1.20),
            evCharging: isEv,
            disabledFriendly: isDisabled,
            free: isFree
        };

        parkingSpots.unshift(newSpot); // Add to beginning of spots array
        renderParkingSpots();
        updateOverallStats();
        
        addNotification(`¡Plaza reportada por usuario! ${streetName}`, "crowd");
        
        // Reset and close
        form.reset();
        delete form.dataset.lat;
        delete form.dataset.lng;
        modal.classList.add('hidden');

        // Pan and select newly created spot
        selectSpot(newSpot.id);
    });
}

function openReportModal(lat = null, lng = null) {
    const modal = document.getElementById('report-modal');
    const streetInput = document.getElementById('report-street');
    const form = document.getElementById('report-form');

    if (lat && lng) {
        streetInput.value = `Punto en Mapa (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
        form.dataset.lat = lat;
        form.dataset.lng = lng;
    } else {
        streetInput.placeholder = "Ej. Calle de Alcalá, 45";
    }

    modal.classList.remove('hidden');
}

// Activity Notification Ticker Logger
function addNotification(text, type = 'update') {
    const container = document.getElementById('feed-container');
    
    // Clear initial loading placeholder
    const placeholder = container.querySelector('.placeholder');
    if (placeholder) {
        placeholder.remove();
    }

    const time = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const feedItem = document.createElement('div');
    feedItem.className = 'feed-item new-update';
    
    let icon = '<i class="fa-solid fa-wifi text-accent"></i>';
    if (type === 'crowd') {
        icon = '<i class="fa-solid fa-bullhorn text-warning animate-wiggle"></i>';
        feedItem.style.borderLeft = '3px solid var(--warning)';
    } else if (type === 'system') {
        icon = '<i class="fa-solid fa-shield text-info"></i>';
        feedItem.style.borderLeft = '3px solid var(--info)';
    } else if (type === 'vacated') {
        icon = '<i class="fa-solid fa-circle-check text-success"></i>';
        feedItem.style.borderLeft = '3px solid var(--success)';
    } else if (type === 'occupied') {
        icon = '<i class="fa-solid fa-circle-xmark text-danger"></i>';
        feedItem.style.borderLeft = '3px solid var(--danger)';
    }

    feedItem.innerHTML = `
        <span class="feed-time">${time} &nbsp;&nbsp; ${icon}</span>
        <p class="feed-text">${text}</p>
    `;

    container.insertBefore(feedItem, container.firstChild);

    // Cap container size to 15 items
    if (container.children.length > 15) {
        container.removeChild(container.lastChild);
    }
}

// Math metrics updates for sidebar stats
function updateOverallStats() {
    let totalAvail = 0;
    let totalCap = 0;

    parkingSpots.forEach(s => {
        totalAvail += s.available;
        totalCap += s.capacity;
    });

    const totalAvailableEl = document.getElementById('total-available');
    const occupancyRateEl = document.getElementById('occupancy-rate');
    const timeSavedEl = document.getElementById('time-saved');

    // Animate stats number transitions
    animateNumber(totalAvailableEl, totalAvail);
    
    const occupancyPct = Math.round(((totalCap - totalAvail) / totalCap) * 100);
    occupancyRateEl.innerText = `${occupancyPct}%`;

    // Simple estimation of hours saved based on availability
    const calculatedMinutes = Math.round(totalAvail * 0.4 + 5);
    timeSavedEl.innerText = `${calculatedMinutes} min`;
}

function animateNumber(element, targetVal) {
    const currentVal = parseInt(element.innerText) || 0;
    if (currentVal === targetVal) {
        element.innerText = targetVal;
        return;
    }
    
    let start = currentVal;
    const duration = 800;
    const steps = 20;
    const increment = (targetVal - currentVal) / steps;
    let stepCount = 0;

    const timer = setInterval(() => {
        start += increment;
        stepCount++;
        element.innerText = Math.round(start);
        
        if (stepCount >= steps) {
            clearInterval(timer);
            element.innerText = targetVal;
        }
    }, duration / steps);
}

// REAL-TIME TRAFFIC SIMULATION ENGINE (Fluctuating occupancy dynamically)
function startRealTimeSimulation() {
    setInterval(() => {
        // Select random spot to modify occupancy
        const randomIndex = Math.floor(Math.random() * parkingSpots.length);
        const spot = parkingSpots[randomIndex];
        
        // Random choose to vacate or occupy (60% occupy since city is busy)
        const isVacating = Math.random() > 0.65;
        const amount = Math.floor(Math.random() * 2) + 1; // 1 or 2 spots change
        
        let previousAvailable = spot.available;

        if (isVacating) {
            // Vacating spots
            if (spot.available + amount <= spot.capacity) {
                spot.available += amount;
                if (spot.available !== previousAvailable) {
                    addNotification(`Calle/Parking "${spot.name}": Se han liberado ${amount} plaza(s).`, "vacated");
                    flashMarkerBorder(spot.id, true);
                }
            }
        } else {
            // Occupying spots
            if (spot.available - amount >= 0) {
                spot.available -= amount;
                if (spot.available !== previousAvailable) {
                    addNotification(`Calle/Parking "${spot.name}": Se ha ocupado ${amount} plaza(s).`, "occupied");
                    flashMarkerBorder(spot.id, false);
                }
            }
        }

        // Re-render and calculate
        renderParkingSpots();
        updateOverallStats();

        // If the updated spot is the one being viewed currently, refresh UI details
        if (selectedSpotId === spot.id) {
            selectSpot(spot.id);
        }
    }, 4500);
}

// Flash visual feed when occupancy updates
function flashMarkerBorder(spotId, isSuccess) {
    const marker = spotMarkers[spotId];
    if (!marker) return;

    const element = marker.getElement();
    if (!element) return;

    const pin = element.querySelector('.marker-pin');
    if (!pin) return;

    const flashClass = isSuccess ? 'flash-green-animation' : 'flash-red-animation';
    pin.classList.add(flashClass);

    setTimeout(() => {
        pin.classList.remove(flashClass);
    }, 2000);
}

// SIMULATE NAVIGATION ROUTING (Waze/Google Maps style routing polyline animation)
document.getElementById('btn-navigate').addEventListener('click', () => {
    if (!selectedSpotId) return;
    
    const spot = parkingSpots.find(s => s.id === selectedSpotId);
    if (!spot) return;

    // Reset previous route if any
    cancelNavigation();

    currentNavigatingSpot = spot;

    // Toggle navigation button visible states
    document.getElementById('btn-navigate').classList.add('hidden');
    document.getElementById('btn-cancel-nav').classList.remove('hidden');
    
    const navHud = document.getElementById('navigation-hud');
    navHud.classList.remove('hidden');
    
    const nextStepText = document.getElementById('nav-next-step');
    const remainingText = document.getElementById('nav-remaining');
    const navBarFill = document.getElementById('nav-bar');

    // Create custom routing line (simple intermediate points simulation)
    const startPoint = [USER_START_LAT, USER_START_LNG];
    const destinationPoint = [spot.lat, spot.lng];
    
    // Generate beautiful curved mock pathway
    const midPoint1 = [
        startPoint[0] + (destinationPoint[0] - startPoint[0]) * 0.3 + (Math.random() - 0.5) * 0.002,
        startPoint[1] + (destinationPoint[1] - startPoint[1]) * 0.3 + (Math.random() - 0.5) * 0.002
    ];
    const midPoint2 = [
        startPoint[0] + (destinationPoint[0] - startPoint[0]) * 0.7 + (Math.random() - 0.5) * 0.002,
        startPoint[1] + (destinationPoint[1] - startPoint[1]) * 0.7 + (Math.random() - 0.5) * 0.002
    ];

    const routeCoordinates = [startPoint, midPoint1, midPoint2, destinationPoint];

    // Draw route polyline with neon cyan glow
    routingPolyline = L.polyline(routeCoordinates, {
        color: '#00f2fe',
        weight: 5,
        opacity: 0.8,
        dashArray: '10, 10',
        lineJoin: 'round'
    }).addTo(map);

    // Fit map view bounds
    map.fitBounds(routingPolyline.getBounds(), { padding: [50, 50] });

    addNotification(`Iniciando simulación de ruta hacia ${spot.name}...`, "system");

    // Simulated Navigation Steps
    const steps = [
        { pct: 0, text: "Sal de Puerta del Sol hacia Calle Mayor.", dist: "2.1 km", time: "11 min" },
        { pct: 25, text: "En la rotonda, toma la segunda salida hacia Carrera de S. Jerónimo.", dist: "1.6 km", time: "8 min" },
        { pct: 50, text: "Gira a la izquierda con dirección a Calle de Alcalá.", dist: "0.9 km", time: "4 min" },
        { pct: 75, text: "Te aproximas al destino. Prepárate para aparcar.", dist: "0.2 km", time: "1 min" },
        { pct: 100, text: "Has llegado a tu destino. Plaza libre localizada.", dist: "0.0 km", time: "0 min" }
    ];

    let currentStepIdx = 0;
    let progress = 0;

    navigationInterval = setInterval(() => {
        progress += 5;
        navBarFill.style.width = `${progress}%`;

        // Update routing line dash offset to animate flow
        if (routingPolyline) {
            const dashOffset = (100 - progress) * 2;
            routingPolyline.setStyle({ dashOffset: dashOffset.toString() });
        }

        // Interpolate user marker position along path
        const currentCoord = interpolatePointOnRoute(routeCoordinates, progress / 100);
        if (userMarker) {
            userMarker.setLatLng(currentCoord);
            map.panTo(currentCoord);
        }

        // Trigger next instruction step text
        const step = steps.find(s => progress >= s.pct && (currentStepIdx < steps.length - 1 ? progress < steps[currentStepIdx + 1].pct : true));
        if (step && steps.indexOf(step) !== currentStepIdx) {
            currentStepIdx = steps.indexOf(step);
            nextStepText.innerText = step.text;
            addNotification(`GPS: ${step.text}`, "system");
        }
        
        // Update countdown distance HUD
        const currentProgressStep = steps[currentStepIdx];
        remainingText.innerText = `Distancia: ${currentProgressStep.dist} | ETA: ${currentProgressStep.time}`;

        if (progress >= 100) {
            clearInterval(navigationInterval);
            navigationInterval = null;
            addNotification(`Ruta completada. ¡Has aparcado con éxito en ${spot.name}!`, "vacated");
            
            // Mark spot as occupied in simulation
            if (spot.available > 0) {
                spot.available--;
                renderParkingSpots();
                updateOverallStats();
                selectSpot(spot.id);
            }

            setTimeout(() => {
                alert(`¡Has llegado a tu destino!\nPlaza de aparcamiento en "${spot.name}" ocupada.`);
                cancelNavigation();
            }, 600);
        }
    }, 600); // Route completes in about ~12 seconds
});

// Linear interpolation between coordinate path points
function interpolatePointOnRoute(coords, fraction) {
    if (fraction <= 0) return coords[0];
    if (fraction >= 1) return coords[coords.length - 1];

    const totalSegments = coords.length - 1;
    const rawIndex = fraction * totalSegments;
    const segmentIndex = Math.floor(rawIndex);
    const segmentFraction = rawIndex - segmentIndex;

    const p1 = coords[segmentIndex];
    const p2 = coords[segmentIndex + 1];

    const lat = p1[0] + (p2[0] - p1[0]) * segmentFraction;
    const lng = p1[1] + (p2[1] - p1[1]) * segmentFraction;

    return [lat, lng];
}

// Cancel navigation setup
document.getElementById('btn-cancel-nav').addEventListener('click', () => {
    cancelNavigation();
    addNotification("Navegación cancelada por el usuario.", "system");
});

function cancelNavigation() {
    if (navigationInterval) {
        clearInterval(navigationInterval);
        navigationInterval = null;
    }

    if (routingPolyline) {
        map.removeLayer(routingPolyline);
        routingPolyline = null;
    }

    // Reset user marker to start
    if (userMarker) {
        userMarker.setLatLng([USER_START_LAT, USER_START_LNG]);
        map.panTo([USER_START_LAT, USER_START_LNG]);
    }

    currentNavigatingSpot = null;

    document.getElementById('btn-navigate').classList.remove('hidden');
    document.getElementById('btn-cancel-nav').classList.add('hidden');
    document.getElementById('navigation-hud').classList.add('hidden');
}
