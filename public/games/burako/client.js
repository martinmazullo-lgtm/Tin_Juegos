const socket = io('/burako');

let gameState = null;
let selectedTileIds = new Set();
let sortMode = 'num';

let highlightedTileId = null;
let highlightTimeout = null;
let lastSeenDrawnAt = 0;

let localStream = null;
let micEnabled = false;
const peerConnections = {};
const rtcConfig = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

const lobbyModal = document.getElementById('lobbyModal');
const matchEndModal = document.getElementById('matchEndModal');
const btnBajarJuego = document.getElementById('btnBajarJuego');
const btnDescartar = document.getElementById('btnDescartar');
const topTargetScore = document.getElementById('topTargetScore');

document.getElementById('btnPlayFriends').onclick = () => joinTable(false);
document.getElementById('btnPlayBots').onclick = () => joinTable(true);
document.getElementById('btnAddBot').onclick = () => {
    const diff = document.getElementById('topBotDifficulty').value;
    socket.emit('addBotToRoom', { difficulty: diff });
};
document.getElementById('btnLeaveRoom').onclick = () => location.reload();
document.getElementById('btnRestartMatch').onclick = () => {
    matchEndModal.classList.add('hidden');
    socket.emit('restartMatch');
};

topTargetScore.onchange = () => {
    socket.emit('updateTargetScore', { targetScore: Number(topTargetScore.value) });
};

function joinTable(withBots) {
    const name = document.getElementById('playerNameInput').value.trim() || 'Martita';
    const roomId = document.getElementById('roomIdInput').value.trim() || 'MESA5700';
    const botCount = Number(document.getElementById('botCountSelect').value) || 1;
    const botDifficulty = document.getElementById('botDifficultySelect').value;
    const targetScore = Number(document.getElementById('targetScoreSelect').value);

    document.getElementById('myDisplayName').textContent = name;
    document.getElementById('displayRoomId').textContent = roomId;
    topTargetScore.value = String(targetScore);
    lobbyModal.classList.add('hidden');
    socket.emit('joinRoom', {
        roomId,
        playerName: name,
        addBots: withBots,
        botCount,
        botDifficulty,
        targetScore
    });
}

document.getElementById('deckArea').onclick = () => {
    if (!isMyTurn() || gameState.phase !== 'draw') return;
    socket.emit('drawTile', { source: 'deck' });
};

document.getElementById('discardArea').onclick = () => {
    if (!isMyTurn() || gameState.phase !== 'draw') return;
    socket.emit('drawTile', { source: 'discard' });
};

btnBajarJuego.onclick = () => {
    if (selectedTileIds.size < 3) return;
    socket.emit('playMeld', { tileIds: Array.from(selectedTileIds) });
    selectedTileIds.clear();
};

btnDescartar.onclick = () => {
    if (selectedTileIds.size !== 1) return;
    const [tileId] = Array.from(selectedTileIds);
    socket.emit('discardTile', { tileId });
    selectedTileIds.clear();
};

document.getElementById('btnOrdenar').onclick = () => {
    sortMode = sortMode === 'num' ? 'color' : 'num';
    renderGame();
};

function isMyTurn() {
    return gameState && gameState.turnPlayerId === gameState.myId;
}

socket.on('gameState', (state) => {
    gameState = state;

    if (state.lastDrawnTileId && state.lastDrawnAt && state.lastDrawnAt !== lastSeenDrawnAt) {
        lastSeenDrawnAt = state.lastDrawnAt;
        highlightedTileId = state.lastDrawnTileId;
        if (highlightTimeout) clearTimeout(highlightTimeout);
        highlightTimeout = setTimeout(() => {
            highlightedTileId = null;
            renderGame();
        }, 3000);
    }

    renderGame();
});

socket.on('errorMsg', (msg) => {
    const toast = document.getElementById('toastAlert');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
});

function renderGame() {
    if (!gameState) return;

    const goal = gameState.targetScore || 3000;
    topTargetScore.value = String(goal);

    if (gameState.teamCounts) {
        document.getElementById('teamCountA').textContent = gameState.teamCounts.A;
        document.getElementById('teamCountB').textContent = gameState.teamCounts.B;
    }

    document.getElementById('statusBanner').textContent = gameState.lastActionText;
    document.getElementById('deckCount').textContent = gameState.deckCount;
    document.getElementById('muertosCount').textContent = `Muertos: ${gameState.muertosCount.filter(c => c > 0).length}`;
    document.getElementById('discardCount').textContent = gameState.discardPile.length;

    document.getElementById('scoreTotalA').textContent = `${gameState.scores.A} / ${goal}`;
    document.getElementById('scoreTotalB').textContent = `${gameState.scores.B} / ${goal}`;
    document.getElementById('tablePointsA').textContent = gameState.tablePoints.A;
    document.getElementById('tablePointsB').textContent = gameState.tablePoints.B;

    if (gameState.phase === 'match_ended') {
        document.getElementById('matchWinnerText').textContent = gameState.lastActionText;
        matchEndModal.classList.remove('hidden');
    } else {
        matchEndModal.classList.add('hidden');
    }

    const opponent = gameState.players.find(p => p.id !== gameState.myId);
    const oppTop = document.getElementById('oppRackTop');
    const oppBottom = document.getElementById('oppRackBottom');
    oppTop.innerHTML = '';
    oppBottom.innerHTML = '';

    if (opponent) {
        document.getElementById('opponentName').textContent = `${opponent.name} (${opponent.team})`;
        document.getElementById('opponentTileCount').textContent = `${opponent.tileCount} fichas`;

        const halfOpp = Math.ceil(opponent.tileCount / 2);
        for (let i = 0; i < opponent.tileCount; i++) {
            const mini = document.createElement('div');
            mini.className = 'mini-back-tile';
            if (i < halfOpp) oppTop.appendChild(mini);
            else oppBottom.appendChild(mini);
        }
    }

    const discardSlot = document.getElementById('discardTopSlot');
    discardSlot.innerHTML = '';
    if (gameState.discardPile.length > 0) {
        const topTile = gameState.discardPile[gameState.discardPile.length - 1];
        discardSlot.appendChild(createTileElement(topTile, false));
    } else {
        discardSlot.innerHTML = '<span class="empty-slot-text">Pozo</span>';
    }

    renderMelds('meldsContainerA', gameState.melds.A, true);
    renderMelds('meldsContainerB', gameState.melds.B, false);

    const me = gameState.players.find(p => p.id === gameState.myId);
    const rackTop = document.getElementById('playerRackTop');
    const rackBottom = document.getElementById('playerRackBottom');
    rackTop.innerHTML = '';
    rackBottom.innerHTML = '';

    if (me && me.hand) {
        let sortedHand = [...me.hand];
        if (sortMode === 'num') {
            sortedHand.sort((a, b) => a.num - b.num);
        } else {
            sortedHand.sort((a, b) => a.color.localeCompare(b.color) || a.num - b.num);
        }

        const splitIdx = Math.ceil(sortedHand.length / 2);
        sortedHand.forEach((tile, index) => {
            const tileEl = createTileElement(tile, true);
            if (selectedTileIds.has(tile.id)) tileEl.classList.add('selected');
            if (tile.id === highlightedTileId) tileEl.classList.add('newly-drawn');
            tileEl.onclick = () => toggleTileSelection(tile.id);

            if (index < splitIdx) rackTop.appendChild(tileEl);
            else rackBottom.appendChild(tileEl);
        });
    }

    updateActionButtons();
}

function createTileElement(tile, interactive) {
    const div = document.createElement('div');
    div.className = `tile color-${tile.color}`;
    if (tile.id === highlightedTileId) {
        div.classList.add('newly-drawn');
    }

    const numSpan = document.createElement('span');
    numSpan.className = 'tile-num';
    numSpan.textContent = tile.isJoker ? '★' : tile.num;

    const dotSpan = document.createElement('span');
    dotSpan.className = 'tile-dot';

    div.appendChild(numSpan);
    div.appendChild(dotSpan);
    return div;
}

function renderMelds(containerId, melds, isMyTeam) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    melds.forEach(meld => {
        const group = document.createElement('div');
        group.className = 'meld-group';
        if (meld.tiles.length >= 7) {
            const hasWild = meld.tiles.some(t => t.isWild);
            group.classList.add(hasWild ? 'canasta-impura' : 'canasta-pura');
        }

        meld.tiles.forEach(t => group.appendChild(createTileElement(t, false)));

        if (isMyTeam) {
            group.title = 'Clic para apoyar fichas seleccionadas aquí';
            group.onclick = () => {
                if (!isMyTurn() || gameState.phase !== 'play' || selectedTileIds.size === 0) return;
                socket.emit('addToMeld', { meldId: meld.id, tileIds: Array.from(selectedTileIds) });
                selectedTileIds.clear();
            };
        }
        container.appendChild(group);
    });
}

function toggleTileSelection(tileId) {
    if (selectedTileIds.has(tileId)) selectedTileIds.delete(tileId);
    else selectedTileIds.add(tileId);
    renderGame();
}

function updateActionButtons() {
    const myTurnPlay = isMyTurn() && gameState.phase === 'play';
    btnBajarJuego.disabled = !(myTurnPlay && selectedTileIds.size >= 3);
    btnDescartar.disabled = !(myTurnPlay && selectedTileIds.size === 1);
}

document.getElementById('chatForm').onsubmit = (e) => {
    e.preventDefault();
    const input = document.getElementById('chatInput');
    if (!input.value.trim()) return;
    socket.emit('chatMessage', input.value.trim());
    input.value = '';
};

socket.on('chatMessage', ({ sender, text }) => {
    const log = document.getElementById('chatLog');
    const line = document.createElement('div');
    line.innerHTML = `<strong>${sender}:</strong> ${text}`;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
});

const btnMic = document.getElementById('btnMicToggle');
btnMic.onclick = async () => {
    if (!localStream) {
        try {
            localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            micEnabled = true;
            updateMicUI();
            Object.keys(peerConnections).forEach(peerId => {
                localStream.getTracks().forEach(track => peerConnections[peerId].addTrack(track, localStream));
            });
        } catch (err) {
            alert('No se pudo acceder al micrófono. Verifica los permisos del navegador.');
        }
    } else {
        micEnabled = !micEnabled;
        localStream.getAudioTracks()[0].enabled = micEnabled;
        updateMicUI();
    }
};

function updateMicUI() {
    const text = document.getElementById('micStatusText');
    if (micEnabled) {
        btnMic.classList.remove('muted');
        btnMic.classList.add('active');
        text.textContent = 'Voz ON';
    } else {
        btnMic.classList.remove('active');
        btnMic.classList.add('muted');
        text.textContent = 'Voz OFF';
    }
}

function createPeerConnection(peerId) {
    const pc = new RTCPeerConnection(rtcConfig);
    peerConnections[peerId] = pc;

    if (localStream) {
        localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
    }

    pc.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('webrtc-ice-candidate', { to: peerId, candidate: event.candidate });
        }
    };

    pc.ontrack = (event) => {
        let audioEl = document.getElementById(`audio_${peerId}`);
        if (!audioEl) {
            audioEl = document.createElement('audio');
            audioEl.id = `audio_${peerId}`;
            audioEl.autoplay = true;
            document.getElementById('remoteAudios').appendChild(audioEl);
        }
        audioEl.srcObject = event.streams[0];
    };

    return pc;
}

socket.on('user-joined-voice', async (peerId) => {
    const pc = createPeerConnection(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('webrtc-offer', { to: peerId, offer });
});

socket.on('webrtc-offer', async ({ from, offer }) => {
    const pc = createPeerConnection(from);
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit('webrtc-answer', { to: from, answer });
});

socket.on('webrtc-answer', async ({ from, answer }) => {
    const pc = peerConnections[from];
    if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
});

socket.on('webrtc-ice-candidate', async ({ from, candidate }) => {
    const pc = peerConnections[from];
    if (pc) await pc.addIceCandidate(new RTCIceCandidate(candidate));
});

socket.on('user-left-voice', (peerId) => {
    if (peerConnections[peerId]) {
        peerConnections[peerId].close();
        delete peerConnections[peerId];
    }
    const audioEl = document.getElementById(`audio_${peerId}`);
    if (audioEl) audioEl.remove();
});


// --- Integración Hub: limpieza segura al volver al menú ---
(function attachHubLifecycle() {
  let __hubCleaned = false;
  function __hubCleanup() {
    if (__hubCleaned) return;
    __hubCleaned = true;
    try {
      if (typeof socket !== 'undefined' && socket) {
        if (typeof socket.disconnect === 'function') socket.disconnect();
        else if (typeof socket.close === 'function') socket.close();
      }
    } catch (_) {}
  }
  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'HUB_CLEANUP') __hubCleanup();
  });
  window.addEventListener('pagehide', __hubCleanup);
})();
