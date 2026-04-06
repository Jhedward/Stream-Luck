// roulette.js - VERSIÓN CORREGIDA (Lectura correcta de tiempo)
import { state } from './state.js';
import * as UI from './ui.js';
import { AudioSystem } from './audio.js'

const canvas = document.getElementById('rouletteCanvas');
const ctx = canvas.getContext('2d');
const BASE_SIZE = 600;
const CENTER = BASE_SIZE / 2;
const RADIUS = BASE_SIZE / 2;

// Callback para avisar al main.js cuando termine
let onWinnerFoundCallback = null;
let lastSoundIndex = -1;

export function setOnWinnerFound(cb) {
    onWinnerFoundCallback = cb;
}

export function initCanvas() {
    const dpr = window.devicePixelRatio || 1;
    // Evita redimensionar infinitamente
    if (canvas.width !== BASE_SIZE * dpr) {
        canvas.width = BASE_SIZE * dpr;
        canvas.height = BASE_SIZE * dpr;
        ctx.scale(dpr, dpr);
    }
    renderFrame();
}

export function renderFrame() {
    // Limpieza del canvas
    ctx.clearRect(0, 0, BASE_SIZE, BASE_SIZE);

    if (state.participants.length === 0) return;

    // Si hay muchos participantes (>50), cambiamos al modo "Cinta Horizontal" para legibilidad
    if (state.participants.length > 50) {
        drawHorizontalMode();
        // Ocultar flecha CSS en modo horizontal
        const arrow = document.querySelector('.pointer-arrow');
        if (arrow) arrow.style.opacity = '0';
    } else {
        drawRoulette();
        const arrow = document.querySelector('.pointer-arrow');
        if (arrow) arrow.style.opacity = '1';
    }
}

// --- UTILIDADES DE COLOR ---
function getColor(index) {
    const colors = ['#00f2ea', '#ff0050', '#a855f7', '#f97316'];
    return colors[index % colors.length];
}

function adjustColorBrightness(hex, percent) {
    let r = parseInt(hex.substring(1, 3), 16), g = parseInt(hex.substring(3, 5), 16), b = parseInt(hex.substring(5, 7), 16);
    r = parseInt(r * (100 + percent) / 100); r = (r < 255) ? r : 255;
    g = parseInt(g * (100 + percent) / 100); g = (g < 255) ? g : 255;
    b = parseInt(b * (100 + percent) / 100); b = (b < 255) ? b : 255;
    return "#" + ((r.toString(16).length == 1) ? "0" + r.toString(16) : r.toString(16)) + ((g.toString(16).length == 1) ? "0" + g.toString(16) : g.toString(16)) + ((b.toString(16).length == 1) ? "0" + b.toString(16) : b.toString(16));
}

function rgba(hex, alpha) {
    let r = parseInt(hex.substring(1, 3), 16), g = parseInt(hex.substring(3, 5), 16), b = parseInt(hex.substring(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// --- DIBUJO CIRCULAR (Estándar) ---
function drawRoulette() {
    const arc = (2 * Math.PI) / state.participants.length;
    const outerRadius = RADIUS - 5;

    ctx.save();
    ctx.translate(CENTER, CENTER);
    ctx.rotate(state.startAngle);

    for (let i = 0; i < state.participants.length; i++) {
        const angle = i * arc;
        const color = getColor(i);

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, outerRadius, angle, angle + arc);
        ctx.lineTo(0, 0);

        // Efecto gradiente simple
        ctx.fillStyle = rgba(adjustColorBrightness(color, -60), 0.5);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.stroke();

        // Texto
        ctx.save();
        ctx.rotate(angle + arc / 2);
        ctx.textAlign = "right";
        ctx.fillStyle = "#fff";
        ctx.font = "600 15px 'Inter'";
        let text = state.participants[i].name;
        // Recorte simple para canvas
        if (ctx.measureText(text).width > (outerRadius - 70)) text = text.substring(0, 10) + "..";
        ctx.fillText(text, outerRadius - 15, 5);
        ctx.restore();
    }

    // Centro Decorativo
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, 2 * Math.PI);
    ctx.fillStyle = "#09090b";
    ctx.fill();
    ctx.strokeStyle = "#3f3f46";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 18px 'Inter'";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SL", 0, 1);
    ctx.restore();
}

// --- DIBUJO HORIZONTAL (Modo +50 participantes) ---
function drawHorizontalMode() {
    const itemWidth = 180;
    const itemHeight = 80;
    const yPos = (BASE_SIZE / 2) - (itemHeight / 2);
    // Multiplicador de velocidad visual para modo cinta
    const globalOffset = state.startAngle * 100;

    // Linea central indicadora
    ctx.beginPath();
    ctx.moveTo(BASE_SIZE / 2, yPos - 30);
    ctx.lineTo(BASE_SIZE / 2, yPos + itemHeight + 30);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ff0050"; // Color de la flecha virtual
    ctx.shadowBlur = 15;
    ctx.shadowColor = "#ff0050";
    ctx.stroke();
    ctx.shadowBlur = 0;

    const totalWidth = state.participants.length * itemWidth;

    for (let i = 0; i < state.participants.length; i++) {
        // Cálculo de posición infinita
        let x = (i * itemWidth) - (globalOffset % totalWidth);

        // Corrección de loop
        if (x < -itemWidth) x += totalWidth;
        while (x > BASE_SIZE) x -= totalWidth;
        while (x < -itemWidth) x += totalWidth;

        // Solo dibujar si está visible en el canvas (Optimización)
        if (x > -itemWidth && x < BASE_SIZE) {
            const p = state.participants[i];
            const color = getColor(i);
            const cardX = x + 5;

            // Fondo tarjeta
            ctx.fillStyle = "rgba(9, 9, 11, 0.9)";
            ctx.fillRect(cardX, yPos, itemWidth - 10, itemHeight);

            // Borde color
            ctx.fillStyle = color;
            ctx.fillRect(cardX, yPos, 4, itemHeight);

            // Borde general
            ctx.strokeStyle = "#27272a";
            ctx.lineWidth = 1;
            ctx.strokeRect(cardX, yPos, itemWidth - 10, itemHeight);

            // Icono
            ctx.font = "14px Arial";
            ctx.fillStyle = "#71717a";
            const iconChar = p.platform === 'instagram' ? "📸" : "🎵";
            ctx.fillText(iconChar, cardX + 15, yPos + 25);

            // Nombre
            ctx.save();
            ctx.fillStyle = "#fff";
            ctx.font = "600 16px 'Inter'";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            let text = p.name;
            if (text.length > 14) text = text.substring(0, 12) + "..";
            ctx.fillText(text, cardX + (itemWidth / 2), yPos + (itemHeight / 2) + 5);
            ctx.restore();
        }
    }

    // Gradientes laterales para suavizar bordes
    const gradient = ctx.createLinearGradient(0, 0, BASE_SIZE, 0);
    gradient.addColorStop(0, "rgba(9,9,11, 1)");
    gradient.addColorStop(0.1, "rgba(9,9,11, 0)");
    gradient.addColorStop(0.9, "rgba(9,9,11, 0)");
    gradient.addColorStop(1, "rgba(9,9,11, 1)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, yPos - 10, BASE_SIZE, itemHeight + 20);
}

// --- LÓGICA DE GIRO (FÍSICA) ---
function easeOut(t, b, c, d) {
    // Cubic Ease Out: Efecto de frenado natural
    return c * ((t = t / d - 1) * t * t + 1) + b;
}

export function startSpin() {
    if (state.isSpinning || state.participants.length === 0) return;

    state.isSpinning = true;
    lastSoundIndex = -1;
    UI.updateButtonsState();

    // 1. OBTENCIÓN ROBUSTA DEL TIEMPO
    let durationSeconds = 8; // Valor por defecto seguro

    // Intentamos leer del DOM centralizado
    if (UI.DOM.spinDuration && UI.DOM.spinDuration.value) {
        durationSeconds = Math.max(1, parseInt(UI.DOM.spinDuration.value));
    }

    console.log(`⏱️ Iniciando giro: ${durationSeconds} segundos`);

    // 2. CÁLCULO DE VELOCIDAD
    // Truco Profesional: Si el tiempo es largo, aumentamos un poco la velocidad inicial 
    // para que no parezca que la ruleta gira "sin ganas".
    // Base 15 vueltas/seg + un extra basado en la duración.
    const extraForce = durationSeconds > 10 ? (durationSeconds / 3) : 0;
    state.spinAngleStart = (Math.random() * 10 + 15) + extraForce;

    state.spinTimeTotal = durationSeconds * 1000;
    state.spinStartTime = null;

    AudioSystem.play('ui');
    state.animationId = requestAnimationFrame(rotateWheel);
}

function rotateWheel(timestamp) {
    if (!state.spinStartTime) state.spinStartTime = timestamp;
    const progress = timestamp - state.spinStartTime;

    if (progress >= state.spinTimeTotal) {
        stopRotateWheel();
        return;
    }

    // Calculamos cuánto debe rotar en este frame exacto
    const spinAngle = state.spinAngleStart - easeOut(progress, 0, state.spinAngleStart, state.spinTimeTotal);
    state.startAngle += (spinAngle * Math.PI / 180);

    syncSoundWithRotation();

    renderFrame();
    state.animationId = requestAnimationFrame(rotateWheel);
}

function syncSoundWithRotation() {
    let currentIndex = 0;

    // 1. DETECTAR MODO (Circular vs Horizontal)
    if (state.participants.length > 50) {
        // --- MODO CINTA HORIZONTAL ---
        // En este modo, el movimiento es lineal (píxeles), no angular.
        // La velocidad visual es: state.startAngle * 100
        // Cada tarjeta mide 180px de ancho.
        const pixelDistance = state.startAngle * 100;
        const itemWidth = 180;

        // Ajustamos +300 (mitad de 600) para que el click suene justo en la flecha central
        // y no en el borde izquierdo del canvas.
        const centerOffset = 300;

        currentIndex = Math.floor((pixelDistance + centerOffset) / itemWidth);

    } else {
        // --- MODO CIRCULAR ESTÁNDAR ---
        const arc = (2 * Math.PI) / state.participants.length;

        // El offset de (Math.PI / 2) alinea el cálculo con la flecha superior (Top)
        currentIndex = Math.floor((state.startAngle + (Math.PI / 2)) / arc);
    }

    // 2. DISPARAR SONIDO SI CAMBIAMOS DE ÍNDICE
    if (currentIndex !== lastSoundIndex) {
        // Evitamos que suene al arrancar (cuando lastSoundIndex es -1)
        if (lastSoundIndex !== -1) {
            AudioSystem.play('tick');
        }
        lastSoundIndex = currentIndex;
    }
}

function stopRotateWheel() {
    state.isSpinning = false;
    cancelAnimationFrame(state.animationId);

    let winnerIndex = 0;

    // Lógica para determinar ganador (Circular vs Horizontal)
    if (state.participants.length > 50) {
        // Lógica cinta horizontal
        const itemWidth = 180;
        const totalWidth = state.participants.length * itemWidth;
        const globalOffset = state.startAngle * 100;

        // Buscamos qué item está en el centro
        // (BASE_SIZE / 2) es el centro de la pantalla
        const centerPoint = (BASE_SIZE / 2) + globalOffset;

        // Usamos modulo para traer la posición al rango del array
        // Invertimos la lógica porque la cinta se mueve a la izquierda
        const positionInStrip = centerPoint % totalWidth;

        winnerIndex = Math.floor(positionInStrip / itemWidth) % state.participants.length;

        // Corrección de índices negativos
        if (winnerIndex < 0) winnerIndex += state.participants.length;

        // Ajuste fino: A veces el cálculo se desfasa por 1 en modo cinta, 
        // invertimos el índice para que coincida con la flecha visual
        winnerIndex = (state.participants.length - 1) - winnerIndex;
        if (winnerIndex < 0) winnerIndex += state.participants.length;

    } else {
        // Lógica circular estándar
        const degrees = (state.startAngle * 180 / Math.PI + 90) % 360;
        const arcDegrees = 360 / state.participants.length;
        let index = Math.floor((360 - degrees) / arcDegrees);
        winnerIndex = (index + state.participants.length) % state.participants.length;
    }

    AudioSystem.play('win');

    const winner = state.participants[winnerIndex];

    console.log("🏆 Ganador index:", winnerIndex, "Nombre:", winner.name);

    if (onWinnerFoundCallback) {
        onWinnerFoundCallback(winner, winnerIndex);
    }
}