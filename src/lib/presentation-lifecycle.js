// The presentation lifecycle of the cinematic.
//
// This is deliberately independent of retrieval: it reads no page count, no busy
// flag, no pricing state and no checkpoint. Retrieval finishing in one second does
// not shorten the sequence and does not end it; the sequence ends on its own clock
// or when the reader skips it. Nothing here can claim progress that retrieval did
// not make, because it never speaks about retrieval at all.

export const PRESENTATION = {
  CONNECTING: 'CONNECTING',
  CONTRACTING: 'CONTRACTING',
  ENTERING_GRID: 'ENTERING_GRID',
  DISCOVERING: 'DISCOVERING',
  RECONSTRUCTING: 'RECONSTRUCTING',
  REVEALING: 'REVEALING',
  INTERACTIVE: 'INTERACTIVE',
};

export const SCENES = [
  { id: PRESENTATION.CONNECTING, at: 0, until: 1600, caption: 'I have the wallet. Let’s follow its activity.' },
  { id: PRESENTATION.CONTRACTING, at: 1600, until: 3200, caption: 'Compressing the trace into one luminous core.' },
  { id: PRESENTATION.ENTERING_GRID, at: 3200, until: 5000, caption: 'Entering the grid. The wallet becomes the centre of the evidence.' },
  { id: PRESENTATION.DISCOVERING, at: 5000, until: 7400, caption: 'Counterparties appear as the retrieved pages were read.' },
  { id: PRESENTATION.RECONSTRUCTING, at: 7400, until: 9200, caption: 'Reconstructing the observed relationships.' },
  { id: PRESENTATION.REVEALING, at: 9200, until: 10600, caption: 'Settling into the interactive network.' },
];

export const PRESENTATION_END = SCENES[SCENES.length - 1].until;
const INTERACTIVE = { id: PRESENTATION.INTERACTIVE, index: SCENES.length, caption: 'Evidence ready. You have control.', progress: 1, done: true };

export function sceneFor(elapsed, { reduced = false } = {}) {
  // With reduced motion the sequence is skipped entirely: the network is simply
  // there, complete and usable.
  if (reduced) return INTERACTIVE;
  const ms = Math.max(0, elapsed ?? 0);
  if (ms >= PRESENTATION_END) return INTERACTIVE;
  for (let i = SCENES.length - 1; i >= 0; i -= 1) {
    const scene = SCENES[i];
    if (ms >= scene.at) {
      return {
        id: scene.id,
        index: i,
        caption: scene.caption,
        progress: Math.min(1, (ms - scene.at) / (scene.until - scene.at)),
        done: false,
      };
    }
  }
  return { ...SCENES[0], id: SCENES[0].id, index: 0, progress: 0, done: false };
}

export const presentationDone = (elapsed, options) => sceneFor(elapsed, options).done;

// How far through the discovery scene one node is, from its position in the list.
// Nodes appear in the order the evidence was ranked, so the reveal is steady and
// each one is a real counterparty rather than a placeholder.
export function revealProgress(scene, index, total) {
  if (!total) return 0;
  const share = (index + 1) / total;
  if (scene.id === PRESENTATION.DISCOVERING) return Math.min(1, Math.max(0, scene.progress * 1.35 - share * 0.35));
  if (scene.index > SCENES.findIndex(item => item.id === PRESENTATION.DISCOVERING)) return 1;
  if (scene.id === PRESENTATION.ENTERING_GRID) return 0;
  return 0;
}