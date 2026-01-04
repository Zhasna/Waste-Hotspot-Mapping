

const INITIAL_LAT = 10.6675;
const INITIAL_LNG = 79.45;
const INITIAL_ZOOM = 14;

const map = L.map('map').setView([INITIAL_LAT, INITIAL_LNG], INITIAL_ZOOM);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© OpenStreetMap'
}).addTo(map);


const markersLayer = L.layerGroup().addTo(map);


async function loadHotspots() {
  
  markersLayer.clearLayers();

  try {
    const res = await fetch('/api/hotspots');
    if (!res.ok) throw new Error('Failed to fetch hotspots');
    const hotspots = await res.json();

    hotspots.forEach(h => {
     
      const marker = L.marker([h.latitude, h.longitude]);

       
        let popup = `
          <strong>${escapeHtml(h.name)}</strong><br/>
          <em>${h.wasteType} — ${h.severity}</em><br/>
          <p>${escapeHtml(h.description || '')}</p>
          <small>Reported: ${new Date(h.createdAt).toLocaleString()}</small>
        `;
        if (h.imagePath) {
          // show a small thumbnail inside the popup; clicking opens the full image in a new tab
          popup += `<div style="margin-top:6px"><a href="${h.imagePath}" target="_blank" rel="noopener noreferrer"><img src="${h.imagePath}" class="popup-thumb" alt="photo"/></a></div>`;
        }

        // Restore default popup behavior (allow Leaflet to manage panning)
        marker.bindPopup(popup);
      markersLayer.addLayer(marker);
    });
  } catch (err) {
    console.error('Error loading hotspots', err);
  }
}

// Helper to escape HTML from user input
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Handle form submission: POST to /api/hotspots
const form = document.getElementById('reportForm');
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const fd = new FormData();
  fd.append('name', document.getElementById('name').value.trim());
  fd.append('latitude', document.getElementById('latitude').value);
  fd.append('longitude', document.getElementById('longitude').value);
  fd.append('wasteType', document.getElementById('wasteType').value);
  fd.append('severity', document.getElementById('severity').value);
  fd.append('description', document.getElementById('description').value.trim());
  const photoInput = document.getElementById('photo');
  if (photoInput && photoInput.files && photoInput.files[0]) {
    fd.append('photo', photoInput.files[0]);
  }

  try {
    const res = await fetch('/api/hotspots', {
      method: 'POST',
      body: fd
    });

    const result = await res.json();
    if (!res.ok || !result.success) throw new Error(result.error || 'Failed to submit');

    // Clear form and reload markers
    form.reset();
    loadHotspots();
  } catch (err) {
    console.error('Submission error', err);
    alert('Could not submit hotspot. Please try again.');
  }
});

// Load markers on page load
loadHotspots();

// Tips modal behavior
const tipsSidebar = document.getElementById('tipsSidebar');
const openTipsBtn = document.getElementById('openTipsBtn');
const openTipsInline = document.getElementById('openTipsInline');
const closeTipsBtn = document.getElementById('closeTips');
const maximizeTipsBtn = document.getElementById('maximizeTips');

function openTips() {
  tipsSidebar.classList.add('open');
  tipsSidebar.setAttribute('aria-hidden', 'false');
}

function closeTips() {
  tipsSidebar.classList.remove('open', 'maximized');
  tipsSidebar.setAttribute('aria-hidden', 'true');
}

function toggleMaximize() {
  tipsSidebar.classList.toggle('maximized');
}

openTipsBtn.addEventListener('click', openTips);
openTipsInline.addEventListener('click', openTips);
closeTipsBtn.addEventListener('click', closeTips);
maximizeTipsBtn.addEventListener('click', toggleMaximize);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeTips();
});


// Close on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeTips();
});

// Click outside to close
if (tipsModal) {
  tipsModal.addEventListener('click', (e) => {
    if (e.target === tipsModal) closeTips();
  });
}