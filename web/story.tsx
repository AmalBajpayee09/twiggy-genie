import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Sparkles, CookingPot, Bike, MapPin } from "lucide-react";

export function Overture() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [visible, setVisible] = useState(
    () =>
      !location.hash.startsWith("#join=") &&
      !sessionStorage.getItem("twiggy-intro") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (!visible) return;
    const el = dialog.current;
    sessionStorage.setItem("twiggy-intro", "1");
    el?.showModal();
    const timer = setTimeout(() => setVisible(false), 3500);
    return () => {
      clearTimeout(timer);
      el?.close();
    };
  }, [visible]);
  if (!visible) return null;
  return (
    <dialog
      ref={dialog}
      className="overture"
      aria-label="Welcome to Twiggy Genie"
      onCancel={() => setVisible(false)}
    >
      <div className="opening">
        <div className="service" aria-hidden="true">
          <div className="halo" />
          <div className="wish">
            <Sparkles size={72} />
          </div>
          <div className="lid">
            <i />
          </div>
          <div className="salver" />
        </div>
        <div className="titlecard">
          Twiggy <em>Genie</em>
        </div>
        <div className="openingline">From craving to doorstep</div>
        <div className="meter" />
      </div>
      <button type="button" className="skip" onClick={() => setVisible(false)}>
        Skip intro <ArrowUpRight size={16} />
      </button>
    </dialog>
  );
}

const chapters = [
  [
    Sparkles,
    "Find your flavour",
    "Tell Genie what you’d like and how much to spend.",
  ],
  [
    CookingPot,
    "Make it yours",
    "Pick a kitchen, edit your cart and check the total.",
  ],
  [
    MapPin,
    "Follow the ride",
    "Track your simulated delivery from kitchen to door.",
  ],
] as const;
export function Journey({ act }: { act: (i: number) => void }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, show] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          show(true);
          watcher.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  return (
    <section
      ref={ref}
      className={"journey" + (shown ? " onscreen" : "")}
      aria-label="Your order journey"
    >
      <div className="eyebrow">
        <span className="streak" />
        Your order journey
      </div>
      <h2>
        From craving <em>to doorstep.</em>
      </h2>
      <div className="itinerary">
        <div className="road" aria-hidden="true">
          <Bike size={30} />
        </div>
        {chapters.map(([Icon, label, copy], i) => (
          <button type="button" key={label} onClick={() => act(i)}>
            <span className="medal">
              <Icon size={26} />
            </span>
            <strong>
              {label} <ArrowUpRight size={17} />
            </strong>
            <small>{copy}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
