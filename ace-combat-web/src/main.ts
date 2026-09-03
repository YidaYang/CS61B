import { Game, type GameEvent } from './Game';
import { formatTime } from './utils/math';

const screenStart = document.getElementById('screen-start') as HTMLElement;
const screenPause = document.getElementById('screen-pause') as HTMLElement;
const screenEnd = document.getElementById('screen-end') as HTMLElement;

const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnRestartPause = document.getElementById('btn-restart-pause') as HTMLButtonElement;
const btnExitPause = document.getElementById('btn-exit-pause') as HTMLButtonElement;
const btnRestartEnd = document.getElementById('btn-restart-end') as HTMLButtonElement;
const btnExitEnd = document.getElementById('btn-exit-end') as HTMLButtonElement;

const endTitle = document.getElementById('end-title') as HTMLElement;
const statAir = document.getElementById('stat-air') as HTMLElement;
const statGround = document.getElementById('stat-ground') as HTMLElement;
const statTime = document.getElementById('stat-time') as HTMLElement;

const sceneCanvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
const hudCanvas = document.getElementById('hud-canvas') as HTMLCanvasElement;

function showOnly(screen: HTMLElement | null): void {
  for (const el of [screenStart, screenPause, screenEnd]) {
    el.classList.toggle('hidden', el !== screen);
  }
}

let game: Game | null = null;

function createGame(): Game {
  const instance = new Game(sceneCanvas, hudCanvas);
  instance.on(handleGameEvent);
  return instance;
}

function handleGameEvent(event: GameEvent): void {
  if (event.type === 'pause') {
    showOnly(screenPause);
  } else if (event.type === 'win' || event.type === 'lose') {
    endTitle.textContent = event.type === 'win' ? '任务完成 MISSION COMPLETE' : '战机损毁 AIRCRAFT LOST';
    endTitle.className = event.type === 'win' ? 'win' : 'lose';
    statAir.textContent = event.airKills.toString();
    statGround.textContent = event.groundKills.toString();
    statTime.textContent = formatTime(event.time);
    showOnly(screenEnd);
  }
}

function startMission(): void {
  game?.dispose();
  game = createGame();
  showOnly(null);
  game.start();
}

btnStart.addEventListener('click', startMission);

btnResume.addEventListener('click', () => {
  showOnly(null);
  game?.resume();
});

btnRestartPause.addEventListener('click', startMission);
btnRestartEnd.addEventListener('click', startMission);

btnExitPause.addEventListener('click', () => {
  game?.dispose();
  game = null;
  showOnly(screenStart);
});

btnExitEnd.addEventListener('click', () => {
  game?.dispose();
  game = null;
  showOnly(screenStart);
});

showOnly(screenStart);
