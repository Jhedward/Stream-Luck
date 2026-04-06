// state.js
export const state = {
    participants: [],
    waitingQueue: [],
    addedUsers: new Set(), // Para evitar duplicados rápidos
    renderQueue: [],
    countTk: 0,
    countIg: 0,
    isSpinning: false,
    isReadingComments: true,
    historyData: [],
    weeklyData: [],
    currentTab: 'players',
    // Configuración
    startAngle: 0,
    spinTimeTotal: 0,
    spinStartTime: 0,
    spinAngleStart: 0,
    animationId: null
};

export function resetParticipants() {
    state.participants = [];
    state.addedUsers.clear();
    state.countTk = 0;
    state.countIg = 0;
}