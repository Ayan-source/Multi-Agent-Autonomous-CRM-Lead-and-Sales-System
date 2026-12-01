import { useEffect } from "react";
import Lenis from "lenis";

export function usePageMotion(smooth = false) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dispose = () => {};
    const setup = () => {
      dispose();
      if (media.matches) { dispose = () => {}; return; }
      const animations: Animation[] = [];
      const observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        animations.push(entry.target.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 900, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }));
        observer.unobserve(entry.target);
      }), { threshold: .12 });
      document.querySelectorAll("[data-reveal]").forEach(element => observer.observe(element));
      const lenis = smooth ? new Lenis({ smoothWheel: true, anchors: true }) : null;
      let frame = 0;
      const tick = (time: number) => { lenis?.raf(time); frame = requestAnimationFrame(tick); };
      if (lenis) frame = requestAnimationFrame(tick);
      dispose = () => { observer.disconnect(); animations.forEach(animation => animation.cancel()); cancelAnimationFrame(frame); lenis?.destroy(); };
    };
    setup(); media.addEventListener("change", setup);
    return () => { dispose(); media.removeEventListener("change", setup); };
  }, [smooth]);
}
