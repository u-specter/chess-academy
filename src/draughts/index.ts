// Публичный вход ядра шашек (CONTRACT.md).
export * from './types';
export { legalMoves, legalSequences, moveKey } from './movegen';
export { applyMove, gameResult, startPosition } from './position';
export { algToSquare, moveToText, squareToAlg } from './notation';
export type { NotationStyle } from './notation';
export { parseFen, toFen } from './fen';
export { explainIllegal, inputComplete, inputGhosts, inputResolve, inputTargets } from './input';
