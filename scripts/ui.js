// ui.js - VERSIÓN CORREGIDA Y OPTIMIZADA
import { state } from './state.js';

export const DOM = {
    // --- BOTONES Y CONTROLES PRINCIPALES ---
    spinButton: document.getElementById('spinButton'),
    clearButton: document.getElementById('clearButton'),
    btnToggle: document.getElementById('btnToggle'),

    // --- LISTAS Y CONTADORES ---
    participantsList: document.getElementById('participantsList'),
    totalCountUI: document.getElementById('totalCountUI'),
    labelCountTk: document.getElementById('countTk'),
    labelCountIg: document.getElementById('countIg'),

    // --- OVERLAYS Y TOASTS ---
    toastContainer: document.getElementById('toastContainer'),
    winnerOverlay: document.getElementById('winnerOverlay'),
    winnerName: document.getElementById('winnerName'),
    verifyBtn: document.getElementById('verifyBtn'),
    continueBtn: document.getElementById('continueButton'),

    // --- BUSCADOR Y TABS ---
    searchInput: document.getElementById('searchInput'),
    tabPlayers: document.getElementById('tabPlayers'),
    tabWeekly: document.getElementById('tabWeekly'),
    tabHistory: document.getElementById('tabHistory'),

    // --- CONEXIÓN Y ESTADOS ---
    btnConnectTk: document.getElementById('btnConnectTk'),
    btnConnectIg: document.getElementById('btnConnectIg'),
    btnDisconnectTk: document.getElementById('btnDisconnectTk'),
    btnDisconnectIg: document.getElementById('btnDisconnectIg'),
    statusDotTk: document.getElementById('statusDotTk'),
    statusDotIg: document.getElementById('statusDotIg'),

    // --- INPUTS DE CONFIGURACIÓN ---
    tiktokUser: document.getElementById('tiktokUser'),
    tiktokSession: document.getElementById('tiktokSession'),
    tiktokIdc: document.getElementById('tiktokIdc'),
    tiktokMinCoins: document.getElementById('tiktokMinCoins'),
    instaUser: document.getElementById('instaUser'),
    instaPass: document.getElementById('instaPass'),
    targetUser: document.getElementById('targetUser'),
    globalKeyword: document.getElementById('globalKeyword'),
    spinDuration: document.getElementById('spinDuration'),

    // --- EXTRAS (MVP / WEEKLY) ---
    btnTopFan: document.getElementById('btnTopFan'),
    fidelityOverlay: document.getElementById('fidelityOverlay'),
    fidelityName: document.getElementById('fidelityName'),
    fidelityDays: document.getElementById('fidelityDays'),
    closeFidelityBtn: document.getElementById('closeFidelityBtn'),
    btnLoadWeekly: document.getElementById('btnLoadWeekly'),
    btnResetWeek: document.getElementById('btnResetWeek'),
    btnResetYear: document.getElementById('btnResetYear'),

    // --- MODAL PERSONALIZADO ---
    modal: document.getElementById('customModal'),
    modalMsg: document.getElementById('modalMessage'),
    modalConfirm: document.getElementById('modalConfirm'),
    modalCancel: document.getElementById('modalCancel')
};

// Variable privada para callbacks del modal
let confirmCallback = null;
let pendingUsers = [];   // Cola temporal
let frameScheduled = false; // Semáforo para no pedir frames duplicados

// --- FUNCIONES DE UI ---

export function showToast(msg, type = 'info') {
    if (!DOM.toastContainer) return;
    if (DOM.toastContainer.children.length > 5) return;

    const t = document.createElement('div');
    t.className = `toast ${type}`;

    // --- FIX DE SEGURIDAD (XSS) ---
    // Usamos nodos de texto en lugar de innerHTML para neutralizar scripts
    const iconSpan = document.createElement('span');
    iconSpan.textContent = type === 'success' ? '✅' : (type === 'error' ? '❌' : 'ℹ️');

    const msgSpan = document.createElement('span');
    msgSpan.textContent = msg;

    t.appendChild(iconSpan);
    t.appendChild(msgSpan);
    // -----------------------------

    DOM.toastContainer.appendChild(t);

    setTimeout(() => {
        t.style.opacity = '0';
        setTimeout(() => t.remove(), 400);
    }, 4000);
}

export function addParticipant(user) {
    // 1. Agregamos a la cola de espera
    pendingUsers.push(user);

    // 2. Si ya pedimos turno para pintar, no hacemos nada (esperamos al turno)
    if (frameScheduled) return;

    // 3. Pedimos turno al navegador
    frameScheduled = true;
    requestAnimationFrame(paintPendingUsers);
}

function paintPendingUsers() {
    frameScheduled = false; // Liberamos el semáforo

    // Si cambiaron de pestaña o están buscando, no inyectamos en vivo para no molestar
    if (state.currentTab !== 'players' || (DOM.searchInput && DOM.searchInput.value.trim() !== "")) {
        pendingUsers = []; // Descartamos la cola visual (ya están en memoria state.participants)
        return;
    }

    if (pendingUsers.length === 0) return;

    // --- RENDERING POR LOTES ---
    // Tomamos todos los que llegaron en estos milisegundos (pueden ser 1 o 50)
    const batch = [...pendingUsers];
    pendingUsers = []; // Vaciamos la cola para los siguientes

    const fragment = document.createDocumentFragment();

    // Creamos los elementos HTML en memoria
    batch.forEach(user => {
        const li = createListItem(user);
        fragment.appendChild(li);
    });

    // Inyectamos TODO el lote de una sola vez (1 sola operación DOM)
    if (DOM.participantsList) {
        DOM.participantsList.prepend(fragment);

        // Limpieza: Mantener solo los últimos 100 visibles para no saturar RAM
        while (DOM.participantsList.children.length > 100) {
            DOM.participantsList.lastElementChild.remove();
        }
    }

    // Actualizar contador visual
    if (DOM.totalCountUI) DOM.totalCountUI.textContent = state.participants.length;
    updateCounters();       // Actualizar números Tk/Ig
    updateButtonsState();   // Verificar si se puede girar
    Roulette.renderFrame(); // Pintar la ruleta (Canvas) UNA VEZ
}

function createListItem(p) {
    const li = document.createElement('li');
    li.className = 'list-item';
    li.style.animation = "fadeIn 0.2s ease-out"; // Animación rápida

    let iconClass = p.platform === 'instagram' ? 'icon-ig' : 'icon-tk';
    let iconChar = p.platform === 'instagram' ? '📸' : '🎵';

    const iconSpan = document.createElement('span');
    iconSpan.className = iconClass;
    iconSpan.textContent = iconChar;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'user-name';
    nameSpan.textContent = p.name;

    li.appendChild(iconSpan);
    li.appendChild(nameSpan);

    if (state.currentTab !== 'players') {
        const badge = document.createElement('span');
        badge.className = 'days-badge';
        badge.textContent = `${p.days} días`;
        li.appendChild(badge);
    }
    return li;
}

export function updateCounters() {
    if (DOM.labelCountTk) DOM.labelCountTk.textContent = state.countTk;
    if (DOM.labelCountIg) DOM.labelCountIg.textContent = state.countIg;
}

export function renderParticipantsList() {
    if (!DOM.participantsList) return;
    DOM.participantsList.innerHTML = '';

    let sourceList;
    if (state.currentTab === 'players') sourceList = state.participants;
    else if (state.currentTab === 'weekly') sourceList = state.weeklyData || [];
    else sourceList = state.historyData || [];

    const filterText = DOM.searchInput ? DOM.searchInput.value.toLowerCase() : "";
    let filtered = sourceList;

    // 1. LÓGICA DEL CONTADOR (CORREGIDA)
    // Si hay filtro de búsqueda, el contador muestra los resultados encontrados.
    // Si NO hay filtro, muestra el TOTAL REAL (aunque abajo solo pintemos 100).
    let displayCount = sourceList.length;

    if (filterText) {
        filtered = sourceList.filter(p => p.name.toLowerCase().includes(filterText));
        displayCount = filtered.length;
    } else if (state.currentTab === 'players') {
        // Optimización VISUAL: Solo mostramos los últimos 100 en el HTML
        filtered = sourceList.slice(-100).reverse();
        // PERO mantenemos displayCount como el total original (sourceList.length)
    }

    // Actualizamos el contador con el número correcto
    if (DOM.totalCountUI) DOM.totalCountUI.textContent = displayCount;

    // 2. RENDERIZADO VISUAL
    const fragment = document.createDocumentFragment();

    // Aquí pintamos la lista (que puede estar recortada a 100)
    filtered.slice(0, 100).forEach(p => {
        fragment.appendChild(createListItem(p));
    });

    DOM.participantsList.appendChild(fragment);

    if (filtered.length === 0) {
        DOM.participantsList.innerHTML = '<li class="list-item" style="opacity:0.5; justify-content:center;">Sin resultados</li>';
    }
}

export function updateButtonsState() {
    const hasParticipants = state.participants.length > 0;

    if (DOM.clearButton) DOM.clearButton.disabled = !hasParticipants || state.isSpinning;

    if (DOM.spinButton) {
        if (hasParticipants && !state.isSpinning && !state.isReadingComments) {
            DOM.spinButton.disabled = false;
            DOM.spinButton.innerHTML = "GIRAR<span class='btn-subtext'>¡Buena suerte!</span>";
            DOM.spinButton.classList.remove('disabled-look');
        } else {
            DOM.spinButton.disabled = true;
            DOM.spinButton.classList.add('disabled-look');
            DOM.spinButton.innerHTML = state.isReadingComments
                ? "EN PAUSA...<span class='btn-subtext'>Pausa entradas primero</span>"
                : (state.isSpinning ? "GIRANDO..." : "ESPERANDO...");
        }
    }

    // Lógica del Botón Global (Pausar/Reanudar)
    const btn = DOM.btnToggle;
    const badge = document.getElementById('systemStatusBadge');

    if (btn) {
        if (state.isReadingComments) {
            btn.innerHTML = "⏸️ PAUSAR ENTRADAS";
            btn.className = "btn-system-toggle active";
            if (badge) { badge.textContent = "EN VIVO"; badge.className = "live-badge active"; }
        } else {
            btn.innerHTML = "▶️ REANUDAR ENTRADAS";
            btn.className = "btn-system-toggle paused";
            if (badge) { badge.textContent = "PAUSADO"; badge.className = "live-badge paused"; }
        }
        btn.disabled = state.isSpinning;
    }
}

export function triggerConfetti(gold = false) {
    const duration = 3000;
    const end = Date.now() + duration;
    const colors = gold ? ['#fbbf24', '#ffffff'] : ['#8b5cf6', '#ffffff'];

    (function frame() {
        confetti({ particleCount: 5, angle: 60, spread: 55, origin: { x: 0 }, colors: colors });
        confetti({ particleCount: 5, angle: 120, spread: 55, origin: { x: 1 }, colors: colors });
        if (Date.now() < end) requestAnimationFrame(frame);
    }());
}

// Lógica del Modal Custom
export function confirmAction(message, callback) {
    if (!DOM.modal) {
        if (confirm(message)) callback();
        return;
    }
    DOM.modalMsg.textContent = message;
    DOM.modal.classList.add('active');
    confirmCallback = callback;
}

export function setupModalListeners() {
    if (DOM.modalCancel) {
        DOM.modalCancel.addEventListener('click', () => {
            DOM.modal.classList.remove('active');
            confirmCallback = null;
        });
    }
    if (DOM.modalConfirm) {
        DOM.modalConfirm.addEventListener('click', () => {
            if (confirmCallback) confirmCallback();
            DOM.modal.classList.remove('active');
            confirmCallback = null;
        });
    }
}

export function switchTab(tabName) {
    // 1. APAGAR TODOS (Limpieza total)
    // Usamos el operador ?. por si alguno no existe aún en el DOM
    DOM.tabPlayers?.classList.remove('active');
    DOM.tabWeekly?.classList.remove('active');
    DOM.tabHistory?.classList.remove('active');

    // 2. ENCENDER EL ELEGIDO
    if (tabName === 'players') {
        DOM.tabPlayers?.classList.add('active');
        DOM.searchInput.placeholder = "Buscar jugador activo...";
    } else if (tabName === 'weekly') {
        DOM.tabWeekly?.classList.add('active');
        DOM.searchInput.placeholder = "Buscar en esta semana...";
    } else {
        DOM.tabHistory?.classList.add('active');
        DOM.searchInput.placeholder = "Buscar en historial anual...";
    }
}
