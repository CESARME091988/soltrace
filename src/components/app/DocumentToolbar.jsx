import { useEffect, useState } from 'react';
import { Box, Download, GitFork, Maximize2, PanelRight, Scan, Share2 } from 'lucide-react';

const commands = [
  ['3D', Box, 'orbit'],
  ['Flow', GitFork, 'flow'],
  ['Fit', Scan, 'fit'],
  ['Evidence', PanelRight, 'evidence'],
  ['Share', Share2, 'share'],
  ['Export', Download, 'export'],
];

function click(name) {
  const target = document.querySelector(`[data-command="${name}"]:not(:disabled)`);
  if (target) target.click();
}

function toggleFullscreen() {
  const frame = document.querySelector('.doc-graph, .solana-network-frame, .neuron-view');
  const button = frame?.querySelector('[data-command="graph-fullscreen"]:not(:disabled)');
  if (button) { button.click(); return; }
  if (document.fullscreenElement) document.exitFullscreen();
  else frame?.requestFullscreen?.();
}

/**
 * Contextual toolbar for document views. It keeps the existing data-command
 * hooks usable now that the global ribbon is gone.
 */
export default function DocumentToolbar() {
  const [available, setAvailable] = useState({});

  useEffect(() => {
    let frame;
    function sync() {
      setAvailable(Object.fromEntries(commands.map(([, , name]) => [name, !!document.querySelector(`[data-command="${name}"]`)])));
    }
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    sync();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  return <div className="st-doc-tools" role="toolbar" aria-label="Document tools">
    {commands.map(([label, Icon, name]) => <button
      key={name}
      type="button"
      onClick={() => click(name)}
      disabled={!available[name]}
      title={available[name] ? label : `${label} is unavailable in this view`}
      aria-label={label}
    >
      <Icon size={15} aria-hidden="true" />
      <span>{label}</span>
    </button>)}
    <button type="button" onClick={toggleFullscreen} title="Expand the active graphic" aria-label="Expand the active graphic">
      <Maximize2 size={15} aria-hidden="true" />
      <span>Expand</span>
    </button>
  </div>;
}