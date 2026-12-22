import { SHOWCASE_PROJECTS } from "@/lib/rhozeland-projects";

const stills = SHOWCASE_PROJECTS.flatMap((project) =>
  project.gallery.map((still) => ({ ...still, project: project.name })),
);

/** Existing public project photography, repeated for a seamless slow drift. */
export function AuthProjectBackdrop({ paused }: { paused: boolean }) {
  return (
    <div className="rz-auth-backdrop" data-paused={paused} aria-hidden="true">
      <div className="rz-auth-collage">
        {Array.from({ length: 5 }, (_, column) => {
          const images = Array.from({ length: 6 }, (_, row) => stills[(row * 3 + column * 2) % stills.length]);
          return (
            <div className="rz-auth-track" key={column}>
              {[0, 1].map((copy) => (
                <div className="rz-auth-track-group" key={copy}>
                  {images.map((still, row) => (
                    <figure className="rz-auth-poster" key={`${still.src}-${row}`}>
                      <img src={still.src} alt="" decoding="async" />
                      <figcaption><span>{still.project}</span><span>{still.caption}</span></figcaption>
                    </figure>
                  ))}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="rz-auth-backdrop-wash" />
    </div>
  );
}