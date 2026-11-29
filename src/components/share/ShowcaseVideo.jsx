import { useEffect, useState } from 'react';

export default function ShowcaseVideo() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectVideo(event) {
    const next = event.target.files?.[0];
    if (!next) return;
    setFile(next);
    setError('');
  }

  return <div className="space-y-3 rounded-lg border bg-card p-5 sm:p-6">
    <div>
      <h2 className="text-lg font-semibold">Showcase video</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Record a route in the real transfer map, then add a short 3D title in <a href="https://studio.base44.com/" target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">Base44 Studio</a>. Export an MP4 and preview it here before attaching it in X.</p>
    </div>
    <label className="block space-y-2 text-sm font-medium">
      <span>Choose an MP4 recording</span>
      <input type="file" accept="video/mp4,.mp4" onChange={selectVideo} className="block w-full rounded-md border bg-background p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-secondary-foreground" />
    </label>
    {preview && <video key={preview} controls playsInline preload="metadata" src={preview} aria-label="Showcase video preview" onError={() => setError('This video could not be previewed. Try exporting it as an H.264 MP4.')} className="max-h-80 w-full rounded-md bg-background" />}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <p className="text-xs text-muted-foreground">The preview stays on this device. To include the video, attach the same file in X before posting.</p>
  </div>;
}