import './style.css';
import { Game } from './engine/Game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

const game = new Game(canvas, ui);
game.start();

// Acesso para depuração no console do navegador (somente em desenvolvimento)
if (import.meta.env.DEV) (window as unknown as { sherex: Game }).sherex = game;
