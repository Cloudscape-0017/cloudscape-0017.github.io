(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const home = document.querySelector(".home-atmosphere");
  const stage = document.createElement("div");
  stage.className = home ? "ambient-stage" : "ambient-stage ambient-stage--page";
  stage.setAttribute("aria-hidden", "true");
  stage.inert = true;

  const auroraCanvas = document.createElement("canvas");
  auroraCanvas.className = "ambient-aurora";
  stage.append(auroraCanvas);

  for (const kind of ["warm", "cool"]) {
    const light = document.createElement("span");
    light.className = `ambient-light ambient-light--${kind}`;
    stage.append(light);
  }
  const motes = document.createElement("div");
  motes.className = "ambient-motes";
  // A fixed, sparse distribution avoids a random burst when navigating back.
  for (let i = 0; i < 24; i++) {
    const mote = document.createElement("span");
    mote.className = "ambient-mote";
    const values = {
      x: `${((i * 61.8034 + 9) % 100).toFixed(2)}%`,
      y: `${((i * 38.1966 + 12) % 100).toFixed(2)}%`,
      size: `${i % 4 === 0 ? 2 : 1}px`,
      duration: `${24 + (i % 7) * 3}s`,
      delay: `${-i * 2.7}s`,
      opacity: (0.2 + (i % 5) * 0.065).toFixed(3),
      drift: `${(i % 2 ? -1 : 1) * (18 + (i % 6) * 7)}px`,
      color: i % 4 === 0 ? "#9be6fb" : i % 4 === 1 ? "#d1b8ff" : "#f0dbab",
      glow: i % 4 === 0 ? "rgba(124, 216, 246, 0.45)" : i % 4 === 1 ? "rgba(186, 148, 250, 0.42)" : "rgba(228, 206, 157, 0.38)",
    };
    for (const [key, value] of Object.entries(values)) mote.style.setProperty(`--mote-${key}`, value);
    motes.append(mote);
  }
  stage.append(motes);
  if (home) home.append(stage);
  else document.body.prepend(stage);

  // ---------- Native WebGL optical dispersion & aurora shader ----------
  function initAurora(canvas) {
    const opts = { alpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: "low-power" };
    const gl = canvas.getContext("webgl2", opts) || canvas.getContext("webgl", opts);
    if (!gl) return null;

    const vertSrc = `
      attribute vec2 a_pos;
      void main() {
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;
    const fragSrc = `
      precision mediump float;
      uniform vec2 u_res;
      uniform float u_time;
      uniform vec2 u_pointer;
      uniform float u_scroll;

      float ribbonField(vec2 q, float t) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          q = rot * q * 1.38 + vec2(sin(q.y * 1.65 + t * 0.26), cos(q.x * 1.45 - t * 0.21)) * 0.29;
          v += amp * sin(q.x * 2.05 + q.y * 1.25 - t * 0.32);
          amp *= 0.54;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
        p += (u_pointer - 0.5) * vec2(0.16, 0.10);
        p.y += u_scroll * 0.18;

        float t = u_time;
        vec2 disp = vec2(0.038, -0.026) * (0.75 + 0.25 * sin(t * 0.19));

        float fR = ribbonField(p + disp, t);
        float fG = ribbonField(p, t * 1.01);
        float fB = ribbonField(p - disp, t * 1.02);

        float r = pow(clamp(0.53 + 0.47 * fR, 0.0, 1.0), 3.1);
        float g = pow(clamp(0.53 + 0.47 * fG, 0.0, 1.0), 3.1);
        float b = pow(clamp(0.53 + 0.47 * fB, 0.0, 1.0), 3.1);

        vec3 warmGold = vec3(0.95, 0.80, 0.52);
        vec3 cyanMist = vec3(0.26, 0.79, 0.94);
        vec3 irisViolet = vec3(0.68, 0.45, 0.95);

        float waveMix = smoothstep(-0.45, 0.65, sin(p.x * 1.3 - p.y * 0.9 + t * 0.14));
        vec3 prism = r * mix(warmGold, irisViolet, 0.42)
                   + g * mix(cyanMist, warmGold, waveMix * 0.55)
                   + b * mix(irisViolet, cyanMist, 0.58);
        prism *= 0.42;

        // Keep bottom-left copy crisp while illuminating the upper sky and cloud sea.
        float skyMask = smoothstep(0.02, 0.68, uv.x * 0.50 + uv.y * 0.72);
        float edgeVignette = smoothstep(0.0, 0.16, uv.y) * (1.0 - 0.18 * smoothstep(0.88, 1.0, uv.y));
        vec3 col = prism * skyMask * edgeVignette * 0.44;

        float dither = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        col = max(col + dither, 0.0);
        float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.35, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const locPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "u_res");
    const uTime = gl.getUniformLocation(prog, "u_time");
    const uPointer = gl.getUniformLocation(prog, "u_pointer");
    const uScroll = gl.getUniformLocation(prog, "u_scroll");

    let width = 0, height = 0;
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.5;
      const w = Math.max(240, Math.round(window.innerWidth * scale));
      const h = Math.max(160, Math.round(window.innerHeight * scale));
      if (w === width && h === height) return;
      width = canvas.width = w;
      height = canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    let rafId = 0;
    let running = false;
    let clock = 4.2;
    let lastNow = 0;
    let curX = 0.58, curY = 0.46;
    let targetX = 0.58, targetY = 0.46;

    const renderFrame = () => {
      const scrollRatio = window.innerHeight > 0 ? window.scrollY / window.innerHeight : 0;
      gl.uniform1f(uTime, clock);
      gl.uniform2f(uPointer, curX, curY);
      gl.uniform1f(uScroll, scrollRatio);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    // Paint an initial optical dispersion frame so reduced-motion viewers still see the sky tint.
    renderFrame();
    window.addEventListener("resize", () => {
      resize();
      if (!running) renderFrame();
    }, { passive: true });

    const draw = (now) => {
      if (!running) return;
      const dt = lastNow ? Math.min(0.05, (now - lastNow) * 0.001) : 0.016;
      lastNow = now;
      clock += dt;
      curX += (targetX - curX) * 0.05;
      curY += (targetY - curY) * 0.05;
      renderFrame();
      rafId = window.requestAnimationFrame(draw);
    };

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      running = false;
      window.cancelAnimationFrame(rafId);
    });

    return {
      setActive(active) {
        if (active === running) return;
        running = active;
        if (running) {
          resize();
          lastNow = 0;
          rafId = window.requestAnimationFrame(draw);
        } else {
          window.cancelAnimationFrame(rafId);
        }
      },
      setPointer(nx, ny) {
        targetX = nx;
        targetY = 1 - ny;
      },
    };
  }

  const aurora = home ? initAurora(auroraCanvas) : null;
  if (aurora) stage.dataset.aurora = "ready";

  // Decoration rests while the tab is hidden or an actual work is playing.
  const videos = Array.from(document.querySelectorAll(".motion-frame video"));
  const syncActivity = () => {
    const resting = document.hidden || reducedMotion.matches || videos.some((video) => !video.paused && !video.ended);
    document.documentElement.toggleAttribute("data-ambient-paused", resting);
    aurora?.setActive(!resting);
  };
  document.addEventListener("visibilitychange", syncActivity);
  window.addEventListener("pageshow", syncActivity);
  reducedMotion.addEventListener("change", syncActivity);
  videos.forEach((video) => ["play", "pause", "ended", "emptied"].forEach((event) => video.addEventListener(event, syncActivity)));
  syncActivity();

  // ---------- Pointer parallax & thin-film spotlight coordinates ----------
  let pending = false;
  let pointerX = 0;
  let pointerY = 0;
  let lastPointerEvent = null;
  const SPOT_SELECTOR = ".project-locator-link, .primary-link, .work-image, .reel-frame-image, .contact-trigger, .nav-links";

  const commitPointer = () => {
    stage.style.setProperty("--light-x", `${pointerX.toFixed(1)}px`);
    stage.style.setProperty("--light-y", `${pointerY.toFixed(1)}px`);
    const ev = lastPointerEvent;
    if (ev && ev.target instanceof Element) {
      const targets = [];
      const entry = ev.target.closest(".project-entry");
      if (entry) {
        const cover = entry.querySelector(".project-entry-cover");
        if (cover) targets.push(cover);
      }
      const direct = ev.target.closest(SPOT_SELECTOR);
      if (direct) targets.push(direct);
      for (const el of targets) {
        const rect = el.getBoundingClientRect();
        el.style.setProperty("--spot-x", `${(ev.clientX - rect.left).toFixed(1)}px`);
        el.style.setProperty("--spot-y", `${(ev.clientY - rect.top).toFixed(1)}px`);
      }
    }
    pending = false;
  };

  window.addEventListener("pointermove", (event) => {
    if (!finePointer.matches || event.pointerType === "touch") return;
    if (!reducedMotion.matches) {
      const nx = event.clientX / Math.max(1, window.innerWidth);
      const ny = event.clientY / Math.max(1, window.innerHeight);
      pointerX = (nx - 0.5) * 20;
      pointerY = (ny - 0.5) * 10;
      aurora?.setPointer(nx, ny);
    }
    lastPointerEvent = event;
    if (!pending) {
      pending = true;
      window.requestAnimationFrame(commitPointer);
    }
  }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => {
    pointerX = pointerY = 0;
    lastPointerEvent = null;
    aurora?.setPointer(0.55, 0.45);
    if (!pending) {
      pending = true;
      window.requestAnimationFrame(commitPointer);
    }
  });
})();
