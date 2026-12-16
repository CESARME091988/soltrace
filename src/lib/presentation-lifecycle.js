// The presentation lifecycle of the cinematic.
//
// This is deliberately independent of retrieval: it reads no page count, no busy
// flag, no pricing state and no checkpoint. Retrieval finishing in one second does
// not shorten the sequence and does not end it; the sequence ends on its own clock
// or when the reader skips it. Nothing here can claim progress that retrieval did
// not make, because it never speaks about retrieval at all.
//
// Six stages, in the order the investigation experience needs them:
//   1 CONNECTION        the entity answers and gathers itself
//   2 ENTERING THE GRID the environment opens and the camera moves forward
//   3 SUBJECT           the investigated wallet becomes the anchor
//   4 DISCOVERY         retrieved counterparties appear where they will stay
//   5 RECONSTRUCTION    the observed relationships draw themselves in
//   6 INTERACTIVE       the composition settles and the reader takes control
//
// The identifier names are kept from the first version, because the visual states
// they describe are the same states; only their meaning on screen changed.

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
  { id: PRESENTATION.CONNECTING, at: 0, until: 1500, caption: 'Connecting to the investigation.' },
  { id: PRESENTATION.CONTRACTING, at: 1500, until: 3400, caption: 'Entering the grid.' },
  { id: PRESENTATION.ENTERING_GRID, at: 3400, until: 5000, caption: 'Establishing the subject wallet.' },
  { id: PRESENTATION.DISCOVERING, at: 5000, until: 7300, caption: 'Revealing the retrieved counterparties.' },
  { id: PRESENTATION.RECONSTRUCTING, at: 7300, until: 9000, caption: 'Reconstructing the observed relationships.' },
  { id: PRESENTATION.REVEALING, at: 9000, until: 10400, caption: 'Evidence ready. You have control.' },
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