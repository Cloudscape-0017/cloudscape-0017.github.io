(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const collectionCount = document.querySelector(".collection-count");
  if (collectionCount) collectionCount.textContent = String(document.querySelectorAll(".project-entry").length).padStart(2, "0");
  const railLinks = Array.from(document.querySelectorAll("[data-rail-section]"));
  const railTop = document.querySelector(".rail-top");
  const siteFooter = document.querySelector("#site-footer");
  if (railTop && siteFooter && "IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      railTop.classList.toggle("is-hidden", entries.some((entry) => entry.isIntersecting));
    }, { threshold: 0.12 }).observe(siteFooter);
  }
  const readingRail = document.querySelector(".reading-rail");
  const readingValue = document.querySelector(".reading-value");
  const indexSection = document.querySelector("#project-index");
  const header = document.querySelector(".site-header");
  if (header) {
    const hero = document.querySelector(".home-page .hero-story");
    const heroImage = document.querySelector(".home-atmosphere .hero-image");
    const worksImage = document.querySelector(".works-atmosphere-image");
    const atmosphereDim = document.querySelector(".atmosphere-dim");
    const atmosphere = document.querySelector(".home-atmosphere");
    let framePending = false;
    const updateHeader = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 28);
      const distance = document.documentElement.scrollHeight - window.innerHeight;
      const pageProgress = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0;
      const sceneProgress = hero ? Math.min(1, Math.max(0, window.scrollY / (hero.offsetHeight * 0.94))) : 0;
      if (atmosphere) atmosphere.style.setProperty("--scene-progress", sceneProgress);
      if (hero) hero.style.setProperty("--hero-frame-exit", Math.min(1, sceneProgress * 1.4));
      header.style.setProperty("--reading-progress", pageProgress);
      if (readingRail) readingRail.style.setProperty("--page-progress", pageProgress);
      if (readingValue) readingValue.textContent = `${String(Math.round(pageProgress * 100)).padStart(2, "0")}%`;
      if (railLinks.length && indexSection) {
        const activeSection = indexSection.getBoundingClientRect().top <= window.innerHeight * 0.55 ? "works" : "cover";
        railLinks.forEach((link) => {
          const active = link.dataset.railSection === activeSection;
          link.classList.toggle("is-current", active);
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      }
      // Keep the artwork readable with reduced motion or unavailable animation libraries.
      if (hero && heroImage && worksImage && atmosphereDim && (reducedMotion.matches || !window.gsap || !window.ScrollTrigger)) {
        const progress = Math.min(1, Math.max(0, window.scrollY / (hero.offsetHeight * 0.94)));
        heroImage.style.opacity = 1 - progress;
        worksImage.style.opacity = Math.min(1, Math.max(0, (progress - 0.15) / 0.85));
        atmosphereDim.style.opacity = 0.06 + 0.10 * progress;
      }
      framePending = false;
    };
    const requestHeaderUpdate = () => {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(updateHeader);
    };
    updateHeader();
    window.addEventListener("scroll", requestHeaderUpdate, { passive: true });
    window.addEventListener("resize", requestHeaderUpdate, { passive: true });
    window.addEventListener("pageshow", requestHeaderUpdate);
    window.addEventListener("load", requestHeaderUpdate, { once: true });
    reducedMotion.addEventListener("change", requestHeaderUpdate);
  }

  const contactDialog = document.querySelector("#contact-dialog");
  const contactTriggers = Array.from(document.querySelectorAll("[data-contact-open]"));
  const contactClose = document.querySelector("[data-contact-close]");
  const contactCopies = Array.from(document.querySelectorAll("[data-contact-copy]"));

  if (contactDialog && contactTriggers.length && contactClose) {
    let contactReturnTarget = null;
    contactTriggers.forEach((trigger) => trigger.addEventListener("click", () => {
      contactReturnTarget = trigger;
      contactDialog.showModal();
      contactClose.focus({ preventScroll: true });
    }));

    const closeContact = () => {
      if (contactDialog.open) contactDialog.close();
    };

    contactClose.addEventListener("click", closeContact);
    contactDialog.addEventListener("click", (event) => {
      if (event.target === contactDialog) closeContact();
    });
    contactDialog.addEventListener("close", () => contactReturnTarget?.focus({ preventScroll: true }));
  }

  // Shared with portfolio.js for scene and timestamp links.
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {}
    }

    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.className = "clipboard-field";
    (document.querySelector("dialog[open]") || document.body).append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("Clipboard copy failed");
  }
  window.cloudscapeCopyText = copyText;

  // The address is assembled here so the page source holds no plain mailto link.
  document.querySelectorAll("[data-email-user]").forEach((link) => {
    link.href = `mailto:${link.dataset.emailUser}@${link.dataset.emailDomain}`;
  });

  if (contactCopies.length) {
    contactCopies.forEach((button) => {
      let feedbackTimer = 0;
      const label = button.dataset.copyLabel || "信息";
      const target = button.dataset.copyTarget;
      const copyStatus = button.closest(".contact-copy-wrap")?.querySelector("[data-contact-copy-status]");
      const defaultTooltip = button.dataset.tooltip;
      const defaultAriaLabel = button.getAttribute("aria-label");

      button.addEventListener("click", async () => {
        const text = target ? contactDialog?.querySelector(target)?.textContent.trim() : "";
        if (!text) return;

        window.clearTimeout(feedbackTimer);
        try {
          await copyText(text);
          button.dataset.copyState = "copied";
          button.dataset.tooltip = "已复制";
          button.setAttribute("aria-label", `已复制${label}`);
          if (copyStatus) copyStatus.textContent = `已复制${label}`;
        } catch {
          button.dataset.copyState = "error";
          button.dataset.tooltip = "复制失败";
          button.setAttribute("aria-label", `复制失败，请手动选择${label}`);
          if (copyStatus) copyStatus.textContent = `复制失败，请手动选择${label}`;
        }

        feedbackTimer = window.setTimeout(() => {
          button.dataset.copyState = "idle";
          button.dataset.tooltip = defaultTooltip;
          button.setAttribute("aria-label", defaultAriaLabel);
          if (copyStatus) copyStatus.textContent = "";
        }, 1800);
      });
    });
  }

  // Project viewer and navigation are initialized in portfolio.js.

  if (window.gsap && window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
    const motion = window.gsap.matchMedia();

    motion.add("(prefers-reduced-motion: no-preference)", () => {
      const hero = document.querySelector(".hero-story");
      const heroImage = document.querySelector(".hero-image");
      const heroCopy = document.querySelector(".hero-copy");

      if (hero && heroImage && heroCopy) {
        // The title opens first, then the copy and action settle into the shot.
        const entrance = window.gsap.timeline({defaults: {ease: "power3.out"}});
        const heroEyebrow = heroCopy.querySelector(".hero-eyebrow");
        if (heroEyebrow) {
          entrance.fromTo(heroEyebrow, {autoAlpha: 0, y: 10}, {autoAlpha: 1, y: 0, duration: .4}, 0);
        }
        entrance.fromTo(heroCopy.querySelector("h1"), {autoAlpha: 0, y: 22, clipPath: "inset(0 0 100% 0)"},
          {autoAlpha: 1, y: 0, clipPath: "inset(0 0 0% 0)", duration: .56, clearProps: "clipPath"}, .04);
        entrance.fromTo(heroCopy.querySelectorAll(".hero-intro, .primary-link"), {autoAlpha: 0, y: 12},
          {autoAlpha: 1, y: 0, duration: .36, stagger: .07}, .17);
        entrance.fromTo(".hero-viewfinder", {scale: 1.035}, {scale: 1, duration: .55}, 0);

        const atmosphere = document.querySelector(".home-atmosphere");
        if (atmosphere) {
          const scene = window.gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: hero,
              start: "top top",
              end: () => `+=${hero.offsetHeight * 0.94}`,
              scrub: 0.35,
              invalidateOnRefresh: true,
            },
          });
          scene.fromTo(heroImage, { scale: 1.035, autoAlpha: 1 }, { scale: 1.235, autoAlpha: 0, duration: 1 }, 0);
          scene.fromTo(".works-atmosphere-image", { scale: 1.09, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.85 }, 0.15);
          scene.fromTo(".atmosphere-dim", { opacity: 0.06 }, { opacity: 0.16, duration: 1 }, 0);
        }
      }

      let sameOriginArrival = false;
      try {
        sameOriginArrival = "ViewTransition" in window && Boolean(document.referrer && new URL(document.referrer).origin === window.location.origin);
      } catch {}
      const returnId = new URL(window.location.href).searchParams.get("return");

      document.querySelectorAll("[data-reveal]").forEach((element, index) => {
        if (sameOriginArrival && (element.matches(".motion-page-heading, .motion-feature") || (returnId && element.id === returnId))) {
          return;
        }
        if (element.matches(".project-entry")) {
          const reveal = window.gsap.timeline({
            scrollTrigger: { trigger: element, start: "top 90%", once: true },
          });
          reveal.fromTo(element.querySelector(".project-entry-cover"),
            { autoAlpha: 0, clipPath: "inset(0 20% 0 0)" },
            { autoAlpha: 1, clipPath: "inset(0 0% 0 0)", duration: .74, ease: "power3.out", clearProps: "clipPath" }, 0);
          reveal.fromTo(element.querySelector(".project-entry-copy"),
            { autoAlpha: 0, x: 14 },
            { autoAlpha: 1, x: 0, duration: .62, ease: "power3.out" }, .14);
          return;
        }
        window.gsap.fromTo(
          element,
          { autoAlpha: 0, y: 18 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.65,
            delay: (index % 2) * 0.05,
            ease: "power3.out",
            scrollTrigger: { trigger: element, start: "top 88%", once: true },
          }
        );
      });

      window.addEventListener("load", window.ScrollTrigger.refresh, { once: true });
    });
  }
})();
