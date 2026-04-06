import { state, resetParticipants } from './scripts/state.js';
import * as UI from './scripts/ui.js';
import * as Roulette from './scripts/roulette.js';
import * as Network from './scripts/network.js';
import { AudioSystem } from './scripts/audio.js';

document.addEventListener('DOMContentLoaded', () => {
    // 1. Inicializaciones
    AudioSystem.init();
    Network.initSocket();
    Roulette.initCanvas();
    window.addEventListener('resize', Roulette.initCanvas);
    UI.setupModalListeners();
    UI.updateButtonsState();

    // 2. Referencias del DOM y Configuración
    const inputs = [
        'tiktokUser', 'tiktokSession', 'tiktokIdc', 'tiktokMinCoins',
        'instaUser', 'instaPass', 'targetUser', 'globalKeyword',
        'spinDuration', 'userCooldown'
    ];

    // Referencias MODO OBS
    const btnObsMode = document.getElementById('btnObsMode');
    const btnObsSpin = document.getElementById('btnObsSpin');
    const btnObsPause = document.getElementById('btnObsPause');
    const btnObsExit = document.getElementById('btnObsExit');
    const obsKeyword = document.getElementById('obsKeyword');
    const obsDuration = document.getElementById('obsDuration');

    // 3. Sincronización Inicial (Anti-Spam Cooldown)
    setTimeout(() => {
        const savedCooldown = localStorage.getItem('userCooldown');
        if (savedCooldown) {
            console.log("Sincronizando Cooldown guardado:", savedCooldown);
            Network.emitGlobalUpdates('cooldown', savedCooldown);
        }
    }, 1000);

    // 4. Manejo de Inputs Generales (Guardado y Sockets)
    inputs.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            // Cargar valor guardado
            const savedVal = localStorage.getItem(id);
            if (savedVal) el.value = savedVal;

            // Escuchar cambios
            el.addEventListener('input', (e) => {
                localStorage.setItem(id, e.target.value);

                // Enviar actualizaciones al servidor
                if (id === 'globalKeyword') Network.emitGlobalUpdates('keyword', e.target.value.trim());
                if (id === 'tiktokMinCoins') Network.emitGlobalUpdates('minCoins', e.target.value);
                if (id === 'userCooldown') Network.emitGlobalUpdates('cooldown', e.target.value);
            });
        }
    });

    // 5. Checkbox VIP
    const vipCheck = document.getElementById('vipModeCheck');
    if (vipCheck) {
        vipCheck.addEventListener('change', (e) => {
            Network.emitGlobalUpdates('vip', e.target.checked);
            UI.showToast(e.target.checked ? "💎 VIP Activado" : "VIP Desactivado", e.target.checked ? "success" : "info");
        });
    }

    // 6. Buscador y Pestañas
    if (UI.DOM.searchInput) UI.DOM.searchInput.addEventListener('input', UI.renderParticipantsList);

    // 1. Pestaña JUGADORES (En vivo)
    UI.DOM.tabPlayers?.addEventListener('click', () => {
        state.currentTab = 'players';
        UI.switchTab('players'); // <--- Usa la función maestra
        UI.renderParticipantsList();
    });

    // 2. Pestaña SEMANAL (Nueva)
    // Nota: Usamos getElementById directo por seguridad si UI.DOM.tabWeekly falla
    const tabWeeklyBtn = document.getElementById('tabWeekly');
    if (tabWeeklyBtn) {
        tabWeeklyBtn.addEventListener('click', () => {
            state.currentTab = 'weekly';
            UI.switchTab('weekly'); // <--- Usa la función maestra
            Network.pedirHistorial();
            // Feedback visual de carga
            UI.DOM.participantsList.innerHTML = '<li class="list-item" style="justify-content:center; opacity:0.5;">Cargando semana...</li>';
        });
    }

    // 3. Pestaña ANUAL (Historial)
    UI.DOM.tabHistory?.addEventListener('click', () => {
        state.currentTab = 'history';
        UI.switchTab('history'); // <--- Usa la función maestra
        Network.pedirHistorial();
        UI.DOM.participantsList.innerHTML = '<li class="list-item" style="justify-content:center; opacity:0.5;">Cargando historial...</li>';
    });

    // 7. Botones de Conexión (Redes Sociales)
    UI.DOM.btnConnectTk.addEventListener('click', () => {
        const u = UI.DOM.tiktokUser.value.trim();
        if (!u) return UI.showToast("Falta usuario TikTok", "error");
        UI.DOM.btnConnectTk.textContent = "⏳...";
        UI.DOM.btnConnectTk.disabled = true;
        Network.connectTiktok(u, UI.DOM.globalKeyword.value, UI.DOM.tiktokSession.value, UI.DOM.tiktokIdc.value);
    });

    UI.DOM.btnConnectIg.addEventListener('click', () => {
        const u = UI.DOM.instaUser.value;
        const p = UI.DOM.instaPass.value;
        const t = UI.DOM.targetUser.value;
        if (!u || !p || !t) return UI.showToast("Faltan datos IG", "error");
        UI.DOM.btnConnectIg.textContent = "⏳...";
        UI.DOM.btnConnectIg.disabled = true;
        Network.connectInsta(u, p, t, UI.DOM.globalKeyword.value);
    });

    UI.DOM.btnDisconnectTk?.addEventListener('click', Network.disconnectTiktok);
    UI.DOM.btnDisconnectIg?.addEventListener('click', Network.disconnectInsta);


    // 8. CONTROLES DEL JUEGO (LÓGICA UNIFICADA OBS/PANEL)

    // Función auxiliar: Sincroniza botones OBS con el estado real (Lectura Y Cantidad de jugadores)

    function syncObsButtons() {
        // Variables de estado comunes
        const listaVacia = state.participants.length === 0;
        const isSpinning = state.isSpinning; // ¿Está girando la ruleta?
        const leyendo = state.isReadingComments;

        // 1. Sincronizar Botón GIRAR
        if (btnObsSpin) {
            // Bloqueado si: Está leyendo O la lista está vacía O ya está girando
            const bloqueado = leyendo || listaVacia || isSpinning;

            btnObsSpin.disabled = bloqueado;
            btnObsSpin.style.opacity = bloqueado ? "0.5" : "1";
            btnObsSpin.style.cursor = bloqueado ? "not-allowed" : "pointer";
        }

        // 2. Sincronizar Botón PAUSA (CORREGIDO)
        if (btnObsPause) {
            // Bloquear si la ruleta está girando
            btnObsPause.disabled = isSpinning;

            if (isSpinning) {
                // Estado: BLOQUEADO (Gris y transparente)
                btnObsPause.style.opacity = "0.3";
                btnObsPause.style.cursor = "not-allowed";
                btnObsPause.style.borderColor = "#3f3f46";
                btnObsPause.style.color = "#71717a";
                // Mantenemos el icono actual pero apagado
                btnObsPause.textContent = leyendo ? "⏸️" : "▶️";
            } else {
                // Estado: ACTIVO (Normal)
                btnObsPause.style.opacity = "1";
                btnObsPause.style.cursor = "pointer";

                // Lógica de colores normal (Rojo = Pausar, Verde = Reanudar)
                btnObsPause.textContent = leyendo ? "⏸️" : "▶️";
                btnObsPause.style.borderColor = leyendo ? "#ffffff" : "#10b981";
                btnObsPause.style.color = leyendo ? "#ffffff" : "#10b981";
            }
        }

        // 3. Sincronizar SEÑAL (Iconos)
        const obsDotTk = document.getElementById('obsDotTk');
        const obsDotIg = document.getElementById('obsDotIg');
        const realDotTk = document.getElementById('statusDotTk');
        const realDotIg = document.getElementById('statusDotIg');

        if (obsDotTk && realDotTk) {
            if (realDotTk.classList.contains('active')) obsDotTk.classList.add('active');
            else obsDotTk.classList.remove('active');
        }
        if (obsDotIg && realDotIg) {
            if (realDotIg.classList.contains('active')) obsDotIg.classList.add('active');
            else obsDotIg.classList.remove('active');
        }

        // 4. Sincronizar CONTADOR
        const obsCounter = document.getElementById('obsTotalCount');
        if (obsCounter) {
            obsCounter.textContent = state.participants.length;
        }

        // 5. Sincronizar AUDIO (Mute)
        const btnObsMute = document.getElementById('btnObsMute');
        if (btnObsMute) {
            const isMuted = AudioSystem.muted;
            btnObsMute.textContent = isMuted ? "🔇" : "🔊";
            if (isMuted) {
                btnObsMute.style.borderColor = "#ef4444";
                btnObsMute.style.color = "#ef4444";
            } else {
                btnObsMute.style.borderColor = "#3f3f46";
                btnObsMute.style.color = "#e4e4e7";
            }
        }

        // 6. Sincronizar LIMPIAR LISTA
        const btnObsClear = document.getElementById('btnObsClear');
        if (btnObsClear) {
            // Bloquear si lista vacía O girando
            const deshabilitarBorrar = listaVacia || isSpinning;

            btnObsClear.disabled = deshabilitarBorrar;
            btnObsClear.style.opacity = deshabilitarBorrar ? "0.3" : "1";
            btnObsClear.style.cursor = deshabilitarBorrar ? "not-allowed" : "pointer";

            if (deshabilitarBorrar) {
                btnObsClear.style.borderColor = "#3f3f46";
                btnObsClear.style.color = "#71717a";
            } else {
                btnObsClear.style.borderColor = "";
                btnObsClear.style.color = "";
            }
        }
    }

    // A. Botón Principal (Panel Lateral)
    UI.DOM.btnToggle.addEventListener('click', () => {
        state.isReadingComments = !state.isReadingComments;
        Network.toggleLectura(state.isReadingComments);

        UI.updateButtonsState(); // Actualiza panel
        syncObsButtons();        // Actualiza OBS

        UI.showToast(
            state.isReadingComments ? "▶️ Entradas Reanudadas" : "⏸️ Entradas Pausadas",
            state.isReadingComments ? "success" : "info"
        );
    });

    // B. Botón Girar (Panel Lateral)
    UI.DOM.spinButton.addEventListener('click', () => {
        if (state.isReadingComments) return UI.showToast("Pausa las entradas primero", "error");
        if (state.participants.length === 0) return UI.showToast("¡La lista está vacía!", "error");
        Roulette.startSpin();
    });

    // C. Botón Borrar Lista
    UI.DOM.clearButton.addEventListener('click', () => {
        if (state.isSpinning) return;
        UI.confirmAction("¿Borrar TODOS?", () => {
            resetParticipants();
            Roulette.renderFrame();
            UI.renderParticipantsList();
            UI.updateCounters();
            UI.updateButtonsState();
            syncObsButtons(); // Actualizar OBS al borrar
            UI.showToast("Lista borrada", "success");
        });
    });

    // 9. Callbacks Ruleta (Cuando hay ganador)
    Roulette.setOnWinnerFound((winner, index) => {
        UI.DOM.winnerName.textContent = winner.name;
        UI.DOM.verifyBtn.href = winner.platform === 'tiktok' ? `https://www.tiktok.com/@${winner.name}` : `https://www.instagram.com/${winner.name}`;
        UI.DOM.verifyBtn.style.borderColor = winner.platform === 'tiktok' ? "var(--tiktok-cyan)" : "#f09433";
        UI.DOM.winnerOverlay.classList.add('show');
        UI.triggerConfetti();

        UI.DOM.continueBtn.onclick = () => {
            UI.DOM.winnerOverlay.classList.remove('show');

            // Eliminar ganador actual
            state.participants.splice(index, 1);
            state.addedUsers.delete(winner.name);
            if (winner.platform === 'tiktok') state.countTk--;
            if (winner.platform === 'instagram') state.countIg--;

            // --- PROCESAR COLA DE ESPERA (NUEVO) ---
            if (state.waitingQueue.length > 0) {
                console.log(`📥 Moviendo ${state.waitingQueue.length} usuarios de la cola a la lista.`);
                state.waitingQueue.forEach(user => {
                    state.participants.push(user);
                    // Ajustar contadores
                    if (user.platform === 'instagram') state.countIg++; else state.countTk++;
                });
                UI.showToast(`👥 ${state.waitingQueue.length} usuarios nuevos añadidos`, 'success');
                state.waitingQueue = []; // Vaciar cola
            }
            // ---------------------------------------

            UI.updateCounters();
            UI.updateButtonsState();
            Roulette.renderFrame();
            UI.renderParticipantsList();
            syncObsButtons();
        };
    });

    // 10. Funciones Extras (Weekly / MVP)
    UI.DOM.btnLoadWeekly?.addEventListener('click', () => {
        if (state.isSpinning) return;
        UI.confirmAction("¿Cargar finalistas semanales?", () => {
            if (state.isReadingComments) { // Pausar lectura automáticamente
                state.isReadingComments = false;
                Network.toggleLectura(false);
                UI.updateButtonsState();
            }
            Network.cargarSemanal();
            UI.showToast("Consultando...", "info");
            // Nota: La sincronización ocurrirá cuando lleguen los datos o por el Interval
        });
    });

    UI.DOM.btnResetWeek?.addEventListener('click', () => {
        UI.confirmAction("⚠️ ¿Nueva semana? Se borra DB.", () => {
            Network.resetSemana();
            UI.showToast("DB Reiniciada", "success");
        });
    });

    UI.DOM.btnResetYear?.addEventListener('click', () => {
        UI.confirmAction("💀 ¿INICIAR AÑO NUEVO? Se borrará TODO el historial MVP.", () => {
            Network.resetAnual();
            UI.showToast("Historial Anual Borrado", "success");
        });
    });

    UI.DOM.btnTopFan?.addEventListener('click', () => {
        Network.calcularMVP();
        UI.showToast("Calculando...", "info");
    });

    UI.DOM.closeFidelityBtn?.addEventListener('click', () => UI.DOM.fidelityOverlay.classList.remove('show'));

    // 11. MODO OBS - LÓGICA E INTERACCIÓN
    function toggleObsMode(active) {
        if (active) {
            document.body.classList.add('obs-mode');

            // Sincronizar valores al abrir la barra OBS
            if (obsKeyword && UI.DOM.globalKeyword) obsKeyword.value = UI.DOM.globalKeyword.value;
            if (obsDuration && UI.DOM.spinDuration) obsDuration.value = UI.DOM.spinDuration.value;

            syncObsButtons(); // Asegurar estado visual correcto
            Roulette.initCanvas();
        } else {
            document.body.classList.remove('obs-mode');
            Roulette.initCanvas();
        }
    }

    if (btnObsMode) btnObsMode.addEventListener('click', () => toggleObsMode(true));
    if (btnObsExit) btnObsExit.addEventListener('click', () => toggleObsMode(false));

    // Botón GIRAR (OBS) - Simula click en el original
    if (btnObsSpin) btnObsSpin.addEventListener('click', () => UI.DOM.spinButton.click());

    // Botón PAUSA (OBS) - Simula click en el original
    if (btnObsPause) {
        btnObsPause.addEventListener('click', () => {
            UI.DOM.btnToggle.click();
        });
    }

    // Input Palabra Clave (OBS)
    if (obsKeyword) {
        obsKeyword.addEventListener('input', (e) => {
            if (UI.DOM.globalKeyword) UI.DOM.globalKeyword.value = e.target.value;
            Network.emitGlobalUpdates('keyword', e.target.value.trim());
        });
    }

    // Input Duración (OBS)
    if (obsDuration) {
        obsDuration.addEventListener('input', (e) => {
            if (UI.DOM.spinDuration) UI.DOM.spinDuration.value = e.target.value;
            localStorage.setItem('spinDuration', e.target.value);
        });
    }

    // 1. Botón MVP (Top Fan)
    const btnObsMvp = document.getElementById('btnObsMvp');
    if (btnObsMvp) {
        btnObsMvp.addEventListener('click', () => {
            // Reutilizamos la función del botón del panel lateral
            UI.DOM.btnTopFan.click();
        });
    }

    // 2. Botón LIMPIAR LISTA
    const btnObsClear = document.getElementById('btnObsClear');
    if (btnObsClear) {
        btnObsClear.addEventListener('click', () => {
            // Seguridad: Solo funciona si no está girando
            if (state.isSpinning) return;

            // Usamos tu confirmación personalizada
            UI.confirmAction("¿Borrar lista y empezar ronda nueva?", () => {
                resetParticipants();
                Roulette.renderFrame();
                UI.renderParticipantsList();
                UI.updateCounters();
                UI.updateButtonsState();

                // Actualizamos visualmente el contador OBS a 0
                const obsCounter = document.getElementById('obsTotalCount');
                if (obsCounter) obsCounter.textContent = "0";

                UI.showToast("Lista borrada (Modo OBS)", "success");
            });
        });
    }

    const btnObsMute = document.getElementById('btnObsMute');
    if (btnObsMute) {
        btnObsMute.addEventListener('click', () => {
            // 1. Cambiar estado interno
            const isMuted = AudioSystem.toggleMute();

            // 2. Actualizar visualmente este botón (OBS)
            // (syncObsButtons lo haría, pero esto da feedback instantáneo)
            btnObsMute.textContent = isMuted ? "🔇" : "🔊";

            // 3. ACTUALIZAR EL INTERRUPTOR DEL PANEL (La sincronización inversa)
            if (muteToggle) {
                muteToggle.checked = !isMuted; // Si está muteado, el check está apagado
            }

            // 4. Sincronizar estilos
            syncObsButtons();

            UI.showToast(isMuted ? "Silencio Activado" : "Sonido Activado", "info");
        });
    }

    // Ejecutar sync al cargar
    syncObsButtons();

    // MONITOR DE ESTADO: Revisar cada 500ms si entró gente nueva para habilitar el botón OBS
    setInterval(syncObsButtons, 500);

    const muteToggle = document.getElementById('muteToggle');

    if (muteToggle) {
        // 1. Estado inicial correcto
        muteToggle.checked = !AudioSystem.muted;

        muteToggle.addEventListener('change', (e) => {
            // El usuario movió el interruptor
            const soundOn = e.target.checked;

            // Actualizamos el sistema (Nota: muted es lo opuesto a soundOn)
            if (AudioSystem.muted === soundOn) {
                AudioSystem.toggleMute();
            }

            // ¡IMPORTANTE! Forzamos la actualización visual del OBS
            syncObsButtons();

            UI.showToast(soundOn ? "🔊 Sonido Activado" : "🔇 Sonido Desactivado", "info");
        });
    }

    document.querySelectorAll('.stepper-control button').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const container = e.target.closest('.stepper-control');
            const input = container.querySelector('input');

            // Detectar acción por el texto del botón
            const isPlus = e.target.textContent.trim() === '+';

            // Regla especial para monedas (saltos de 10)
            const step = input.id === 'tiktokMinCoins' ? 10 : 1;

            let current = parseInt(input.value) || 0;
            let min = parseInt(input.min) || 0;
            let max = parseInt(input.max) || 9999;

            let newVal = isPlus ? (current + step) : (current - step);

            if (newVal >= min && newVal <= max) {
                input.value = newVal;
                // Disparar evento para guardar en localStorage y enviar por socket
                input.dispatchEvent(new Event('input'));
            }
        });
    });
});