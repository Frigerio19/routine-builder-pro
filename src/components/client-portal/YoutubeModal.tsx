import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

function getYoutubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
    if (u.searchParams.get("v")) return u.searchParams.get("v");
    const m = u.pathname.match(/\/embed\/([^/?]+)/);
    if (m) return m[1];
    const s = u.pathname.match(/\/shorts\/([^/?]+)/);
    if (s) return s[1];
  } catch {}
  return null;
}

interface Props {
  url: string | null;
  title?: string;
  onClose: () => void;
}

export default function YoutubeModal({ url, title, onClose }: Props) {
  const open = !!url;
  const id = url ? getYoutubeId(url) : null;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden bg-black border-0">
        <DialogTitle className="sr-only">{title || "Video"}</DialogTitle>
        {id ? (
          <div className="aspect-video w-full">
            <iframe
              src={`https://www.youtube.com/embed/${id}?autoplay=1&rel=0`}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              title={title || "Video"}
            />
          </div>
        ) : url ? (
          <div className="p-6 text-white">
            <p className="mb-4">No se pudo embeber el video.</p>
            <a href={url} target="_blank" rel="noreferrer" className="underline">Abrir en YouTube</a>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
