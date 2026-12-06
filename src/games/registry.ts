import { GameModule } from '../types';
import { StopInTime } from './StopInTime';
import { ReactionDuel } from './ReactionDuel';

export const GAME_CATALOG: GameModule[] = [
  {
    id: 'stop-in-time',
    title: 'Pare no Tempo',
    tagline: 'Sinta os segundos, pare no alvo e duvide dos rivais!',
    description:
      'Inicie e pare o cronômetro oculto tentando acertar o tempo alvo exato. Duvide da jogada anterior para eliminar quem errou a margem!',
    category: 'reflex',
    icon: '⏱️',
    minPlayers: 2,
    maxPlayers: 5,
    roundDurationSeconds: 30,
    difficulty: 'Médio',
    available: true,
    rules: [
      'Cada rodada define um tempo alvo (ex.: 2,00s) visível para todos.',
      'Na sua vez, toque em Iniciar e depois em Parar tentando acertar dentro da margem (padrão ±0,05s).',
      'Dependendo do modo da sala, o cronômetro fica oculto ("...") durante a contagem.',
      'Antes de jogar, você pode DUVIDAR do jogador anterior: se ele errou, ele sai; se acertou, você sai!',
      'Quem sobreviver por último vence a partida e ganha pontos no perfil.',
    ],
    component: StopInTime,
  },
  {
    id: 'reaction-duel',
    title: 'Reflexo Cronometrado',
    tagline: 'Quem tem o gatilho neural mais rápido?',
    description:
      'Espere o portal mudar para o sinal verde e dispare em milissegundos. Antecipar queima a largada e custa caro!',
    category: 'reflex',
    icon: '⚡',
    minPlayers: 1,
    maxPlayers: 5,
    roundDurationSeconds: 15,
    difficulty: 'Fácil',
    available: true,
    rules: [
      'Aguarde o portal carregar (tensão aleatória de 2 a 5 segundos).',
      'Assim que o sinal verde aparecer, clique ou pressione a tecla ESPAÇO.',
      'Cuidado: se clicar antes do sinal verde, queima a largada e perde a rodada.',
      'Quem tiver o menor tempo de reação acumula mais pontos em 3 rodadas.',
    ],
    component: ReactionDuel,
  },
  {
    id: 'tic-tac-toe',
    title: 'Jogo da Velha Relâmpago',
    tagline: 'O clássico atemporal com cronômetro de 5s por jogada.',
    description:
      'Partidas 1v1 ultrarrápidas onde vacilar no tempo entrega a vitória para o adversário.',
    category: 'strategy',
    icon: '❌',
    minPlayers: 2,
    maxPlayers: 2,
    roundDurationSeconds: 60,
    difficulty: 'Médio',
    available: false,
    rules: [
      'Tabuleiro clássico 3x3 com turnos alternados.',
      'Apenas 5 segundos por movimento: se o tempo esgotar, uma posição aleatória é escolhida.',
      'Alinhe 3 símbolos na horizontal, vertical ou diagonal para vencer.',
    ],
  },
  {
    id: 'speed-chess',
    title: 'Xadrez Blitz Cronos',
    tagline: 'Duelo tático de 3 minutos para mestres da estratégia.',
    description:
      'Xadrez rápido em tempo real sincronizado pelo Firestore com relógio regressivo e captura de peças.',
    category: 'strategy',
    icon: '♟️',
    minPlayers: 2,
    maxPlayers: 2,
    roundDurationSeconds: 180,
    difficulty: 'Difícil',
    available: false,
    rules: [
      'Cada jogador inicia com 3 minutos no relógio.',
      'Regras oficiais simplificadas com detecção de xeque-mate.',
      'Vence quem der xeque-mate ou quem fizer o tempo do rival expirar.',
    ],
  },
  {
    id: 'speed-math',
    title: 'Cálculo do Caos',
    tagline: 'Equações rápidas para testar sua agilidade mental.',
    description:
      'Resolva contas matemáticas cada vez mais complexas antes dos seus oponentes.',
    category: 'puzzle',
    icon: '🔢',
    minPlayers: 2,
    maxPlayers: 5,
    roundDurationSeconds: 45,
    difficulty: 'Médio',
    available: false,
    rules: [
      'Equações geradas simultaneamente para todos os competidores.',
      'O primeiro a acertar o resultado ganha bônus de velocidade.',
      'Erros deduzem tempo precioso.',
    ],
  },
  {
    id: 'memory-blitz',
    title: 'Memória Quântica',
    tagline: 'Memorize a sequência luminosa em constante aceleração.',
    description:
      'Padrões de blocos luminosos que exigem foco absoluto e memória fotográfica.',
    category: 'puzzle',
    icon: '🔮',
    minPlayers: 1,
    maxPlayers: 5,
    roundDurationSeconds: 60,
    difficulty: 'Intenso',
    available: false,
    rules: [
      'Observe os blocos iluminados por alguns segundos.',
      'Reproduza a ordem exata das luzes.',
      'A cada rodada a grade se expande e a velocidade aumenta.',
    ],
  },
];

export function getGameModule(id: string): GameModule | undefined {
  return GAME_CATALOG.find((g) => g.id === id);
}
