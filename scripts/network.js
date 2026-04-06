// network.js
import { state } from './state.js';
import * as UI from './ui.js';
import * as Roulette from './roulette.js';
import { AudioSystem } from './audio.js';

const socket = io();

export function initSocket() {
    socket.on('connect', () => console.log("Socket conectado"));

    socket.on('sync-status', (data) => {
        state.isReadingComments = data.reading;
        UI.updateButtonsState();
        const vipCheck = document.getElementById('vipModeCheck');
        if (vipCheck) vipCheck.checked = data.vip;
        const coinsInput = document.getElementById('tiktokMinCoins');
        if (coinsInput && coinsInput.value == "0" && data.minCoins > 0) coinsInput.value = data.minCoins;
    });

    // --- EL EVENTO IMPORTANTE: RECIBE 1 x 1 ---
    socket.on('nuevo-participante', (data) => {
        // 1. Evitar duplicados globales
        if (state.addedUsers.has(data.name)) return;

        // 2. LÓGICA DE COLA (NUEVO BLOQUE)
        if (state.isSpinning) {
            // Solo agregar si no está ya esperando
            const enCola = state.waitingQueue.some(u => u.name === data.name);
            if (!enCola) {
                state.waitingQueue.push(data);
                state.addedUsers.add(data.name); // Lo marcamos como visto
                console.log(`⏳ Usuario ${data.name} añadido a la cola de espera.`);
            }
            return; // IMPORTANTE: Salir aquí para no pintar nada todavía
        }
        // -------------------------------

        // 3. Flujo normal (si no está girando)
        AudioSystem.play('pop');
        state.participants.push(data);
        state.addedUsers.add(data.name);
        // ... (resto de tu lógica actual) ...
        if (data.platform === 'instagram') state.countIg++; else state.countTk++;
        Roulette.renderFrame();
        UI.renderParticipantsList();
        const icon = data.platform === 'instagram' ? '📸' : '🎵';
        UI.showToast(`${icon} ${data.name}`, 'info');
    });

    socket.on('status-tiktok', (d) => {
        UI.DOM.btnConnectTk.disabled = false;
        UI.DOM.btnConnectTk.textContent = d.connected ? "✅ Conectado" : "Conectar TikTok";
        if (d.connected) {
            AudioSystem.play('connection');
            UI.DOM.statusDotTk.classList.add('active');
            UI.showToast("TikTok OK", "success");
            enableReading();
            UI.DOM.btnConnectTk.style.display = 'none';
            UI.DOM.btnDisconnectTk.style.display = 'block';
        } else {
            UI.DOM.statusDotTk.classList.remove('active');
            if (d.msg && d.msg !== 'Desconectado') UI.showToast(d.msg, "error");
            AudioSystem.play('alert');
            UI.DOM.btnConnectTk.style.display = 'block';
            UI.DOM.btnDisconnectTk.style.display = 'none';
        }
    });

    socket.on('status-insta', (d) => {
        UI.DOM.btnConnectIg.disabled = false;
        UI.DOM.btnConnectIg.textContent = d.connected ? "✅ Conectado" : "Conectar Instagram";
        if (d.connected) {
            AudioSystem.play('connection');
            UI.DOM.statusDotIg.classList.add('active');
            UI.showToast("Insta OK", "success");
            enableReading();
            UI.DOM.btnConnectIg.style.display = 'none';
            UI.DOM.btnDisconnectIg.style.display = 'block';
        } else {
            UI.DOM.statusDotIg.classList.remove('active');
            if (d.msg && d.msg !== 'Desconectado') UI.showToast(d.msg, "error");
            AudioSystem.play('alert');
            UI.DOM.btnConnectIg.style.display = 'block';
            UI.DOM.btnDisconnectIg.style.display = 'none';
        }
    });

    socket.on('recibir-historial', (data) => {
        state.historyData = Object.entries(data.anual).map(([name, d]) => ({
            name: name, platform: d.platform, days: d.dates.length
        })).sort((a, b) => b.days - a.days);

        state.weeklyData = Object.entries(data.semanal).map(([name, d]) => ({
            name: name, platform: d.platform, days: d.dates.length
        })).sort((a, b) => b.days - a.days);

        if (state.currentTab === 'history' || state.currentTab === 'weekly') {
            UI.renderParticipantsList();
        }
    });

    socket.on('lista-semanal', (finalistas) => {
        if (!finalistas || finalistas.length === 0) return UI.showToast("Nadie cumple con 3 asistencias aún.", "error");
        state.participants = finalistas;
        state.addedUsers.clear();
        state.participants.forEach(p => state.addedUsers.add(p.name));
        state.countTk = state.participants.filter(p => p.platform === 'tiktok').length;
        state.countIg = state.participants.filter(p => p.platform === 'instagram').length;
        Roulette.renderFrame();
        UI.renderParticipantsList();
        UI.updateCounters();
        UI.updateButtonsState();
        UI.showToast(`¡Cargados ${state.participants.length} finalistas!`, "success");
        document.querySelector('.wheel-glow').style.background = "#eab308";
    });

    socket.on('resultado-top-fidelidad', (user) => {
        UI.DOM.fidelityName.textContent = user.name;
        UI.DOM.fidelityDays.textContent = user.days;
        UI.DOM.fidelityOverlay.classList.add('show');
        AudioSystem.play('win');
        UI.triggerConfetti(true);
    });
    socket.on('error-top-fidelidad', (msg) => UI.showToast(msg, 'error'));
}

export function connectTiktok(u, k, s, i) { socket.emit('connect-tiktok', { username: u, keyword: k, sessionId: s, tiktokIdc: i }); }
export function connectInsta(u, p, t, k) { socket.emit('connect-insta', { username: u, password: p, targetUser: t, keyword: k }); }
export function disconnectTiktok() { socket.emit('disconnect-tiktok'); }
export function disconnectInsta() { socket.emit('disconnect-insta'); }
export function toggleLectura(status) { socket.emit('toggle-lectura', status); }
export function emitGlobalUpdates(key, value) {
    if (key === 'keyword') socket.emit('update-keyword', value);
    if (key === 'minCoins') socket.emit('update-min-coins', value);
    if (key === 'vip') socket.emit('toggle-vip', value);
    if (key === 'cooldown') socket.emit('update-cooldown', value);
}
export function pedirHistorial() { socket.emit('pedir-historial'); }
export function cargarSemanal() { socket.emit('cargar-semanal'); }
export function resetSemana() { socket.emit('reset-semana'); }
export function resetAnual() { socket.emit('reset-anual'); }
export function calcularMVP() { socket.emit('calcular-top-fidelidad'); }

function enableReading() {
    if (!state.isReadingComments) {
        state.isReadingComments = true;
        socket.emit('toggle-lectura', true);
        UI.updateButtonsState();
    }
}