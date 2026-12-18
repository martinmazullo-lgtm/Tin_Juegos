const GAMES = [
  {
    id: 'burako',
    title: 'Burako',
    tag: 'Fichas · Equipos & Voz',
    description: 'Burako multijugador por equipos, bots inteligentes y chat de voz.',
    entry: './games/burako/',
  },
  {
    id: 'batalla-naval',
    title: 'Batalla Naval',
    tag: 'Estrategia · Tablero',
    description: 'Batalla Naval con salas, bots inteligentes, animaciones y voz WebRTC.',
    entry: './games/batalla-naval/',
  },
  {
    id: 'truko',
    title: 'Truco Ultimate',
    tag: 'Cartas · Argentino',
    description: 'Truco argentino online para 2 y 4 jugadores con bots, envido y voz.',
    entry: './games/truko/',
  },
  {
    id: 'chinchon',
    title: 'Chinchón V2',
    tag: 'Cartas · Naipes SVG',
    description: 'Chinchón online 2 y 4 jugadores con bots configurables y cierre.',
    entry: './games/chinchon/',
  },
];

const catalogEl = document.getElementById('hub-catalog');
const stageEl = document.getElementById('hub-stage');
const frameHostEl = document.getElementById('hub-frame-host');
const backBtnEl = document.getElementById('hub-back-btn');

let activeFrame = null;
let activeGameId = null;

function renderCatalog() {
  catalogEl.innerHTML = '';
  for (const game of GAMES) {
    const card = document.createElement('article');
    card.className = 'hub-card';
    card.innerHTML = `
      <div>
        <span class="hub-card__tag">${game.tag}</span>
        <h2 class="hub-card__title">${game.title}</h2>
        <p class="hub-card__desc">${game.description}</p>
      </div>
      <button class="hub-btn" type="button" data-game-id="${game.id}">Jugar</button>
    `;
    card.querySelector('button').addEventListener('click', () => openGame(game.id));
    catalogEl.appendChild(card);
  }
}

function openGame(gameId) {
  const game = GAMES.find((item) => item.id === gameId);
  if (!game) return;

  destroyActiveGame();

  const iframe = document.createElement('iframe');
  iframe.className = 'hub-iframe';
  iframe.src = game.entry;
  iframe.title = game.title;
  iframe.setAttribute('allow', 'microphone; autoplay');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-modals');

  frameHostEl.appendChild(iframe);
  activeFrame = iframe;
  activeGameId = game.id;

  catalogEl.classList.add('hidden');
  stageEl.classList.remove('hidden');
  backBtnEl.classList.remove('hidden');
}

function destroyActiveGame() {
  if (!activeFrame) return;
  try {
    activeFrame.contentWindow?.postMessage({ type: 'HUB_CLEANUP', gameId: activeGameId }, '*');
  } catch (_) {}
  activeFrame.src = 'about:blank';
  activeFrame.remove();
  activeFrame = null;
  activeGameId = null;
}

function returnToMenu() {
  destroyActiveGame();
  stageEl.classList.add('hidden');
  backBtnEl.classList.add('hidden');
  catalogEl.classList.remove('hidden');
}

backBtnEl.addEventListener('click', returnToMenu);
window.addEventListener('message', (event) => {
  if (event.data?.type === 'HUB_RETURN_TO_MENU') {
    returnToMenu();
  }
});

renderCatalog();
