const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const { WebcastPushConnection } = require('tiktok-live-connector');
const fs = require('fs');
const path = require('path');

// === 1. SISTEMA DE LOGS PROFESIONAL v21 ===
const C = {
    RESET: "\x1b[0m", BRIGHT: "\x1b[1m", DIM: "\x1b[2m",
    RED: "\x1b[31m", GREEN: "\x1b[32m", YELLOW: "\x1b[33m",
    BLUE: "\x1b[34m", MAGENTA: "\x1b[35m", CYAN: "\x1b[36m", WHITE: "\x1b[37m"
};

function log(source, message, level = 'INFO') {
    const timestamp = new Date().toLocaleTimeString('es-ES', { hour12: false });
    let color = C.WHITE;

    switch (level) {
        case 'INFO': color = C.GREEN; break;
        case 'WARN': color = C.YELLOW; break;
        case 'ERROR': color = C.RED; break;
        case 'DEBUG': color = C.DIM; break;
        case 'CHAT': color = C.CYAN; break;
        case 'GIFT': color = C.MAGENTA; break;
        case 'BLOCK': color = C.RED + C.BRIGHT; break;
        case 'DENIED': color = C.YELLOW + C.BRIGHT; break;
    }

    console.log(`${C.DIM}[${timestamp}]${C.RESET} ${color}[${level.padEnd(6)}] [${source.padEnd(9)}] ${message}${C.RESET}`);
}

console.clear();
console.log(C.BRIGHT + C.CYAN + "========================================================");
console.log("   STREAMLUCK COMMAND - SISTEMA V21 (DONOR PASS)");
console.log("   --> CHAT: Filtro VIP Activo (Solo Subs/Mods)");
console.log("   --> REGALOS: INMUNIDAD (Entran siempre)");
console.log("========================================================" + C.RESET);

// === 2. GESTIÓN DE BASE DE DATOS ===
const DB_FILE = path.join(__dirname, 'asistencias.json');
const BACKUP_FILE = path.join(__dirname, 'asistencias.bak.json');

let dbData = { semanal: {}, anual: {} };
let dbDirty = false;

if (fs.existsSync(DB_FILE)) {
    try {
        fs.copyFileSync(DB_FILE, BACKUP_FILE);
        const rawData = JSON.parse(fs.readFileSync(DB_FILE));
        if (!rawData.semanal && !rawData.anual) {
            dbData.anual = rawData; dbData.semanal = {}; dbDirty = true;
        } else {
            dbData = rawData;
        }
        log('DATABASE', `Registros cargados: ${Object.keys(dbData.anual).length} anuales`, 'INFO');
    } catch (e) {
        log('DATABASE', 'Iniciando DB nueva.', 'WARN');
    }
}

function guardarDBSeguro() {
    try {
        const temp = DB_FILE + '.tmp';
        fs.writeFileSync(temp, JSON.stringify(dbData, null, 2));
        fs.renameSync(temp, DB_FILE);
    } catch (e) { log('DATABASE', `Error guardando: ${e.message}`, 'ERROR'); }
}

setInterval(() => {
    if (dbDirty) {
        log('DATABASE', '💾 Detectados cambios pendientes. Guardando...', 'DEBUG');
        guardarDBSeguro();
        dbDirty = false; // Bajamos la bandera porque ya guardamos
    }
}, 30000);

process.on('SIGINT', () => {
    console.log('\n');
    log('SYSTEM', '🛑 Cerrando servidor...', 'WARN');
    if (dbDirty) {
        log('DATABASE', 'Guardando datos de emergencia...', 'WARN');
        guardarDBSeguro();
    }
    process.exit();
});

function registrarAsistencia(username, platform) {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    let huboCambios = false;
    if (!dbData.semanal[username]) dbData.semanal[username] = { platform, dates: [] };
    if (!dbData.semanal[username].dates.includes(today)) { dbData.semanal[username].dates.push(today); huboCambios = true; }
    if (!dbData.anual[username]) dbData.anual[username] = { platform, dates: [] };
    if (!dbData.anual[username].dates.includes(today)) { dbData.anual[username].dates.push(today); huboCambios = true; }
    if (huboCambios) dbDirty = true;
}

// === 3. SERVIDOR ===
const SESSION_FILE_PATH = path.join(__dirname, 'insta_session.json');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(express.static(__dirname));

let IgApiClient; try { IgApiClient = require('instagram-private-api').IgApiClient; } catch (e) { }

// VARIABLES GLOBALES
let GLOBAL_KEYWORD = "jugar";
let MIN_COINS = 0;
let VIP_MODE = false;
let lecturaActiva = true;

// ANTI-SPAM
let USER_COOLDOWN_MS = 2000;
const userLastAction = new Map();

let tiktokConn = null;
let ig = null;
let instaInterval = null;

async function guardarSesion(igInstance, username) {
    try {
        const s = await igInstance.state.serialize();
        delete s.constants;
        fs.writeFileSync(SESSION_FILE_PATH, JSON.stringify({ username, session: s }, null, 2));
    } catch (e) { log('INSTA', 'Error guardando sesión', 'ERROR'); }
}

async function cargarSesion(igInstance) {
    if (!fs.existsSync(SESSION_FILE_PATH)) return false;
    try {
        const d = JSON.parse(fs.readFileSync(SESSION_FILE_PATH));
        await igInstance.state.deserialize(d.session || d);
        return true;
    } catch (e) { return false; }
}

function esSpam(username) {
    if (USER_COOLDOWN_MS <= 0) return false;

    const now = Date.now();
    const lastTime = userLastAction.get(username) || 0;

    if (now - lastTime < USER_COOLDOWN_MS) return true; // Sigue en cooldown

    userLastAction.set(username, now);
    // ELIMINADO: if (userLastAction.size > 5000) ... (Ya usamos el setInterval)

    return false;
}

// === 4. SOCKETS ===
io.on('connection', (socket) => {
    log('SOCKET', `Conectado: ${socket.id.substr(0, 4)}`, 'INFO');

    socket.emit('sync-status', {
        keyword: GLOBAL_KEYWORD,
        vip: VIP_MODE,
        reading: lecturaActiva,
        minCoins: MIN_COINS,
        cooldown: USER_COOLDOWN_MS / 1000
    });

    socket.on('update-keyword', (w) => { if (w) GLOBAL_KEYWORD = w.toLowerCase().trim(); });
    socket.on('toggle-lectura', (s) => lecturaActiva = s);

    socket.on('toggle-vip', (s) => {
        VIP_MODE = Boolean(s);
        io.emit('sync-status', {
            keyword: GLOBAL_KEYWORD,
            vip: VIP_MODE,
            reading: lecturaActiva,
            minCoins: MIN_COINS,
            cooldown: USER_COOLDOWN_MS / 1000
        });
        if (VIP_MODE) log('CONFIG', '💎 MODO VIP ACTIVADO (Solo Subs en Chat / Regalos Libres)', 'WARN');
        else log('CONFIG', '🔓 MODO VIP DESACTIVADO', 'INFO');
    });

    socket.on('update-min-coins', (v) => MIN_COINS = parseInt(v) || 0);
    socket.on('update-cooldown', (s) => {
        USER_COOLDOWN_MS = parseInt(s) * 1000;
        log('CONFIG', `🛡️ Cooldown: ${s}s`, 'WARN');
    });

    // DB Queries
    socket.on('cargar-semanal', () => {
        const list = Object.entries(dbData.semanal).filter(([, d]) => d.dates.length >= 3).map(([k, v]) => ({ name: k, platform: v.platform }));
        socket.emit('lista-semanal', list);
    });
    socket.on('reset-semana', () => {
        dbData.semanal = {};
        guardarDBSeguro(); // <--- AGREGADO: Guardar YA
        dbDirty = false;   // <--- AGREGADO: Limpiar bandera
        log('DB', 'Semana reiniciada y guardada', 'WARN');
    });
    socket.on('reset-anual', () => {
        dbData.anual = {};
        guardarDBSeguro(); // <--- AGREGADO: Guardar YA
        dbDirty = false;   // <--- AGREGADO: Limpiar bandera
        log('DB', 'Año reiniciado y guardado', 'BLOCK');
    });
    socket.on('pedir-historial', () => socket.emit('recibir-historial', { anual: dbData.anual, semanal: dbData.semanal }));
    socket.on('calcular-top-fidelidad', () => {
        let top = null, max = -1;
        for (const [u, d] of Object.entries(dbData.anual)) { if (d.dates.length > max) { max = d.dates.length; top = { name: u, platform: d.platform, days: max }; } }
        top ? socket.emit('resultado-top-fidelidad', top) : socket.emit('error-top-fidelidad', "Sin datos.");
    });

    // === TIKTOK ===
    socket.on('disconnect-tiktok', () => { if (tiktokConn) try { tiktokConn.disconnect(); } catch (e) { } socket.emit('status-tiktok', { connected: false }); });
    socket.on('connect-tiktok', async (data) => {
        const { username, sessionId, tiktokIdc } = data;
        const cleanUser = username.replace('@', '').trim();
        if (data.keyword) GLOBAL_KEYWORD = data.keyword.toLowerCase().trim();

        log('TIKTOK', `Conectando a @${cleanUser}...`, 'INFO');
        if (tiktokConn) try { tiktokConn.disconnect(); } catch (e) { }

        let opts = { enableExtendedGiftInfo: true, requestOptions: { timeout: 15000 } };
        if (sessionId) { opts.sessionId = sessionId; if (tiktokIdc) opts.ttTargetIdc = tiktokIdc; }

        tiktokConn = new WebcastPushConnection(cleanUser, opts);

        let intentos = 0;
        let conectado = false;
        while (intentos < 3 && !conectado) {
            try {
                if (intentos > 0) log('TIKTOK', `Reintentando... (${intentos})`, 'WARN');
                await tiktokConn.connect();
                conectado = true;
                socket.emit('status-tiktok', { connected: true, msg: 'Conectado' });
                log('TIKTOK', `✅ Conectado`, 'INFO');
            } catch (e) {
                intentos++;
                if (intentos >= 3) {
                    socket.emit('status-tiktok', { connected: false, msg: `Error: ${e.message}` });
                    log('TIKTOK', `Fallo: ${e.message}`, 'ERROR');
                    return;
                }
                await new Promise(r => setTimeout(r, 2000));
            }
        }

        tiktokConn.on('chat', d => {
            if (!lecturaActiva) return;

            // 1. PRIMERO validamos la palabra clave
            const msg = d.comment.toLowerCase();
            const keys = GLOBAL_KEYWORD.split(',').map(k => k.trim()).filter(k => k);

            if (keys.some(k => k === '*' || msg.includes(k))) {
                const esVip = d.isSubscriber || d.isModerator;

                // 2. Filtro VIP Global (Si aplica)
                if (VIP_MODE && !esVip) return;

                // 3. AHORA verificamos el Anti-Spam
                // Solo "gastamos" el turno si realmente intentó jugar.
                if (!esVip && esSpam(d.uniqueId)) {
                    // Opcional: log('BLOCK', `Spam cooldown: ${d.uniqueId}`, 'DEBUG');
                    return;
                }

                // Si pasó los filtros:
                log('TIKTOK', `[CHAT] ${d.uniqueId}`, 'CHAT');
                io.emit('nuevo-participante', { name: d.uniqueId, platform: 'tiktok' });
                registrarAsistencia(d.uniqueId, 'tiktok');
            }
        });

        tiktokConn.on('gift', d => {
            if (!lecturaActiva || d.diamondCount < Math.max(1, MIN_COINS) || !d.repeatEnd) return;
            if (!VIP_MODE) {
                return;
            }

            log('TIKTOK', `[GIFT VIP] ${d.uniqueId} entró por donación`, 'GIFT');

            io.emit('nuevo-participante', { name: d.uniqueId, platform: 'tiktok' });
            registrarAsistencia(d.uniqueId, 'tiktok');
        });

        tiktokConn.on('disconnected', () => { socket.emit('status-tiktok', { connected: false }); log('TIKTOK', 'Desconectado', 'WARN'); });
        tiktokConn.on('error', (e) => log('TIKTOK', `Error: ${e}`, 'ERROR'));
    });

    // === INSTAGRAM ===
    socket.on('disconnect-insta', () => { if (instaInterval) clearTimeout(instaInterval); socket.emit('status-insta', { connected: false }); });
    socket.on('connect-insta', async (data) => {
        const { username, password, targetUser } = data;
        if (data.keyword) GLOBAL_KEYWORD = data.keyword.toLowerCase().trim();

        log('INSTA', `Conectando @${targetUser}...`, 'INFO');
        ig = new IgApiClient();
        ig.state.generateDevice(username);

        const loginStealth = async (retry = false) => {
            if (!retry) await cargarSesion(ig);
            try {
                await ig.account.login(username, password);
                return await ig.user.searchExact(targetUser);
            } catch (e) {
                if (!retry && e.message.includes('login_required')) return await loginStealth(true);
                throw e;
            }
        };

        try {
            const targetInfo = await loginStealth();
            const storyData = await ig.feed.userStory(targetInfo.pk).request();
            const broadcastId = storyData.broadcast?.id || storyData.reel?.broadcast?.id;
            if (!broadcastId) throw new Error("No hay Live");

            socket.emit('status-insta', { connected: true });
            log('INSTA', 'Conectado al Live', 'INFO');

            let lastTs = Date.now() - 5000;
            const runLoop = async () => {
                if (!lecturaActiva) { instaInterval = setTimeout(runLoop, 2000); return; }
                try {
                    const comments = await ig.live.getComment({ broadcastId, lastCommentTs: Math.floor(lastTs / 1000) });
                    if (comments && comments.comments) {
                        comments.comments.forEach(c => {
                            if (c.created_at * 1000 > lastTs) {
                                const msg = c.text.toLowerCase();
                                const keys = GLOBAL_KEYWORD.split(',').map(k => k.trim()).filter(k => k);
                                if (keys.some(k => k === '*' || msg.includes(k))) {

                                    // --- 🛡️ VIP INSTAGRAM (CHAT) 🛡️ ---
                                    if (VIP_MODE) {
                                        return; // Bloqueado en VIP
                                    }

                                    if (!esSpam(c.user.username)) {
                                        log('INSTA', `[CHAT] ${c.user.username}`, 'CHAT');
                                        io.emit('nuevo-participante', { name: c.user.username, platform: 'instagram' });
                                        registrarAsistencia(c.user.username, 'instagram');
                                    }
                                }
                                if (c.created_at * 1000 > lastTs) lastTs = c.created_at * 1000;
                            }
                        });
                    }
                    instaInterval = setTimeout(runLoop, 4000);
                } catch (e) { instaInterval = setTimeout(runLoop, 10000); }
            };
            runLoop();
        } catch (e) {
            socket.emit('status-insta', { connected: false, msg: e.message });
            log('INSTA', `Error: ${e.message}`, 'ERROR');
        }
    });
});

server.listen(3000, () => {
    console.log(`🚀 SERVIDOR LISTO: http://localhost:3000`);
});