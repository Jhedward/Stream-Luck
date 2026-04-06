export const AudioSystem = {
    muted: false,
    sounds: {},

    // Configuración de archivos (Necesitas conseguir estos .mp3)
    sources: {
        tick: 'sounds/tick.mp3',       // Sonido corto y seco (golpe de ruleta)
        win: 'sounds/win.mp3',         // Fanfarria de victoria
        pop: 'sounds/pop.mp3',         // Al entrar usuario nuevo
        ui: 'sounds/ui_click.mp3',     // Click en botones
        alert: 'sounds/alert.mp3',      // Error o conexión
        connection: 'sounds/connection.mp3'
    },

    init() {
        // Precarga de sonidos para evitar lag en el primer uso
        for (const [key, src] of Object.entries(this.sources)) {
            const audio = new Audio(src);
            audio.volume = 0.5; // Volumen base
            this.sounds[key] = audio;
        }

        // Recuperar estado de silencio guardado
        const savedMute = localStorage.getItem('isMuted');
        this.muted = savedMute === 'true';
    },

    toggleMute() {
        this.muted = !this.muted;
        localStorage.setItem('isMuted', this.muted);
        return this.muted;
    },

    play(name, volume = 0.5) {
        if (this.muted || !this.sounds[name]) return;

        // TRUCO PRO: Clonar el nodo para permitir sonidos simultáneos (superpuestos)
        // Esto es vital para el "tick" rápido de la ruleta.
        const soundClone = this.sounds[name].cloneNode();
        soundClone.volume = volume;

        // El "tick" debe ser más bajo para no aturdir
        if (name === 'tick') soundClone.volume = 0.2;

        soundClone.play().catch(e => {
            // Los navegadores bloquean audio si el usuario no ha interactuado primero
            // Ignoramos el error silenciosamente
        });
    }
};