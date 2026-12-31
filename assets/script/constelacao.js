const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const misturar = (a, b, t) => a + (b - a) * t;
const suave = (t) => t * t * (3 - 2 * t);

// a rolagem escreve aqui; a cena 3D só lê
const rolagem = { etapa: 0, trajetoria: { hiper: 0, experiencia: 0 } };

if (window.gsap && window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  animarPagina();
}

iniciarConstelacao().catch((erro) => {
  // sem WebGL ou sem CDN a página continua completa, apenas sem a cena
  console.warn("Constelação 3D indisponível:", erro);
  document.getElementById("constelacao").remove();
});

function animarPagina() {
  // cada seção que entra avança a constelação em uma etapa
  const progressos = [];
  const somar = () => (rolagem.etapa = progressos.reduce((n, p) => n + p.progress, 0));
  gsap.utils.toArray("[data-etapa]").slice(1).forEach((secao, i, lista) => {
    const ultima = i === lista.length - 1;
    progressos.push(ScrollTrigger.create({
      trigger: secao,
      start: "top 90%",
      end: ultima ? "top 5%" : "top 20%",
      onUpdate: somar,
      onRefresh: somar
    }));
  });

  // em cada experiência, a rolagem percorre as etapas da lista
  gsap.utils.toArray(".trajetoria").forEach((secao) => {
    const lista = secao.querySelector(".etapas");
    const itens = [...lista.children];
    const atualizar = ({ progress }) => {
      rolagem.trajetoria[secao.dataset.etapa] = semMovimento ? 1 : progress;
      if (semMovimento) return;
      const ativa = Math.min(itens.length - 1, Math.floor(progress * itens.length));
      lista.style.setProperty("--avanco", progress.toFixed(3));
      itens.forEach((item, i) => item.classList.toggle("ativa", i === ativa));
    };
    ScrollTrigger.create({ trigger: secao, start: "top top", end: "bottom bottom", onUpdate: atualizar, onRefresh: atualizar });
  });

  if (semMovimento) return;

  gsap.to("[data-page-header]", {
    backgroundColor: "rgba(9, 12, 16, 0.72)",
    backdropFilter: "blur(16px)",
    paddingTop: "1rem",
    paddingBottom: "1rem",
    duration: 0.3,
    ease: "power2.out",
    scrollTrigger: { trigger: document.body, start: "top -24", toggleActions: "play none none reverse" }
  });

  gsap.from("[data-hero-item]", { autoAlpha: 0, y: 28, duration: 0.9, ease: "power3.out", stagger: 0.12 });

  gsap.utils.toArray(".painel").forEach((painel) => {
    gsap.from(painel.children, {
      autoAlpha: 0,
      y: 32,
      duration: 0.7,
      ease: "power3.out",
      stagger: 0.08,
      scrollTrigger: { trigger: painel.parentElement, start: "top 45%", toggleActions: "play none none reverse" }
    });
  });
}

async function iniciarConstelacao() {
  const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js");
  const canvas = document.getElementById("constelacao");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setClearColor(0x0b0f15); // mesmo tom de --fundo; opaco para o brilho aditivo somar certo
  const cena = new THREE.Scene();
  const DIST = 10;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.z = DIST;
  // todas as figuras existentes; a página usa só as das seções presentes no HTML
  const FIGURAS = ["abertura", "sobre", "experiencia", "bottles", "conta-use", "formacao", "contato", "hiper"];
  const ordem = [...document.querySelectorAll("[data-etapa]")].map((s) => FIGURAS.indexOf(s.dataset.etapa));
  const TAU = Math.PI * 2;

  // sorteio com semente: a mesma constelação em toda visita
  let semente = 7;
  const sorte = () => {
    semente = (semente * 16807) % 2147483647;
    return semente / 2147483647;
  };
  const tremer = (n = 0.012) => (sorte() - 0.5) * 2 * n;

  // ---------- figuras (altura de -1 a 1) ----------
  // cada figura devolve um ponto: [x, y, z, âmbar 0-1]
  function aoLongo(pontos) {
    const partes = [];
    let total = 0;
    for (let i = 1; i < pontos.length; i++) {
      const d = Math.hypot(...pontos[i].map((v, k) => v - pontos[i - 1][k]));
      partes.push([total, d, pontos[i - 1], pontos[i]]);
      total += d;
    }
    return (u) => {
      const alvo = u * total;
      const [ini, d, a, b] = partes.find((p) => alvo <= p[0] + p[1]) || partes.at(-1);
      return a.map((v, k) => misturar(v, b[k], (alvo - ini) / d));
    };
  }
  // superfície de revolução desenhada por anéis e meridianos
  function torno(perfil, aneis, meridianos) {
    const f = aoLongo(perfil);
    return () => {
      const anel = sorte() < 0.5;
      const u = anel ? Math.floor(sorte() * aneis + 0.5) / aneis : sorte();
      const a = anel ? sorte() * TAU : (Math.floor(sorte() * meridianos) / meridianos) * TAU;
      const [r, y] = f(u);
      return [Math.cos(a) * r + tremer(), y + tremer(), Math.sin(a) * r + tremer(), 0];
    };
  }
  function retangulo(x, y, w, h, z = 0) {
    return aoLongo([[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], [x, y, z]]);
  }
  const sortear = (opcoes) => {
    const soma = opcoes.reduce((n, o) => n + o[0], 0);
    return () => {
      let s = sorte() * soma;
      for (const [peso, f] of opcoes) if ((s -= peso) <= 0) return f();
      return opcoes[0][1]();
    };
  };
  const traco = (f, ambar = 0) => () => {
    const [x, y, z = 0] = f(sorte());
    return [x + tremer(), y + tremer(), z + tremer(), ambar];
  };

  // lâmpada da Duka Digital, com o filamento em espiral do logo
  const espiral = aoLongo(Array.from({ length: 60 }, (_, i) => {
    const t = i / 59, a = t * TAU * 1.75 + 0.4, r = 0.05 + t * 0.3;
    return [Math.cos(a) * r, 0.36 + Math.sin(a) * r, 0];
  }));
  const raios = [-0.35, 0.12, 0.6, 1.57, 2.54, 3.02, 3.49].map((a) =>
    aoLongo([[Math.cos(a) * 0.86, 0.36 + Math.sin(a) * 0.86, 0], [Math.cos(a) * 1.04, 0.36 + Math.sin(a) * 1.04, 0]]));
  const lampada = sortear([
    [52, torno([[0, 1], [0.3, 0.95], [0.53, 0.79], [0.65, 0.55], [0.66, 0.3], [0.57, 0.05], [0.42, -0.2], [0.31, -0.42], [0.29, -0.52]], 9, 12)],
    [18, torno([[0.29, -0.56], [0.29, -0.86], [0.13, -1]], 5, 8)],
    [16, traco(espiral, 1)],
    [5, traco(aoLongo([[0.1, -0.5, 0], [0.12, -0.2, 0], [0.35, 0.36, 0]]), 1)],
    [11, () => traco(raios[Math.floor(sorte() * raios.length)], 1)()]
  ]);

  const garrafa = sortear([
    [66, torno([[0, -1], [0.34, -1], [0.38, -0.95], [0.38, 0], [0.33, 0.17], [0.17, 0.38], [0.13, 0.5], [0.12, 0.84]], 12, 12)],
    [10, torno([[0.155, 0.84], [0.155, 0.98], [0, 1]], 3, 10)],
    [26, () => {
      // rótulo
      const a = sorte() * TAU, borda = sorte() < 0.55;
      const y = borda ? (sorte() < 0.5 ? -0.68 : -0.18) : misturar(-0.68, -0.18, sorte());
      return [Math.cos(a) * 0.395 + tremer(), y + tremer(), Math.sin(a) * 0.395 + tremer(), 1];
    }]
  ]);

  const cantos = (z) => {
    const pts = [], w = 0.98, h = 0.6, r = 0.12;
    [[w - r, h - r, 0], [r - w, h - r, 1], [r - w, r - h, 2], [w - r, r - h, 3]].forEach(([x, y, q]) => {
      for (let i = 0; i <= 6; i++) {
        const a = ((q + i / 6) * Math.PI) / 2;
        pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
      }
    });
    return aoLongo([...pts, pts[0]]);
  };
  const cartao = sortear([
    [36, traco(cantos(0.05))],
    [18, traco(cantos(-0.05))],
    [12, traco(retangulo(-0.74, 0.04, 0.3, 0.24, 0.05), 1)],
    [5, traco(aoLongo([[-0.74, 0.16, 0.05], [-0.44, 0.16, 0.05]]), 1)],
    [20, () => {
      const g = Math.floor(sorte() * 4), d = Math.floor(sorte() * 4);
      return [-0.72 + g * 0.38 + d * 0.075 + tremer(0.018), -0.16 + tremer(0.03), 0.05, 0];
    }],
    [7, traco(aoLongo([[-0.74, -0.4, 0.05], [-0.15, -0.4, 0.05]]))],
    [16, () => {
      const a = sorte() * TAU, lado = sorte() < 0.5 ? 0.5 : 0.68;
      return [lado + Math.cos(a) * 0.14 + tremer(0.008), -0.36 + Math.sin(a) * 0.14 + tremer(0.008), 0.05, 1];
    }],
    [12, () => [misturar(-0.95, 0.95, sorte()), misturar(-0.57, 0.57, sorte()), -0.05, 0]]
  ]);

  const tabua = (y) => aoLongo([[1, y, 0], [0, y, 1], [-1, y, 0], [0, y, -1], [1, y, 0]]);
  const capelo = sortear([
    [30, traco(tabua(0.3))],
    [16, traco(tabua(0.22))],
    [18, () => {
      // malha do topo
      const a = Math.floor(sorte() * 9) / 4 - 1, b = sorte() * 2 - 1;
      const [p, q] = sorte() < 0.5 ? [a, b] : [b, a];
      return [(p + q) / 2, 0.3 + tremer(), (p - q) / 2, 0];
    }],
    [34, torno([[0.52, 0.2], [0.52, -0.1], [0.5, -0.36]], 4, 18)],
    [9, traco(aoLongo([[0, 0.33, 0], [0.42, 0.33, 0.42], [0.5, 0.28, 0.5], [0.52, -0.2, 0.52]]), 1)],
    [9, () => {
      const t = sorte();
      return [0.52 + tremer(0.02 + t * 0.05), -0.2 - t * 0.24, 0.52 + tremer(0.02 + t * 0.05), 1];
    }]
  ]);

  // logo da Grupo Hiper Saúde: as estrelas são sorteadas sobre o desenho real
  // marca: -1 vermelho, 1 azul, 0 branco (o nome no centro)
  async function lerLogo() {
    const img = new Image();
    img.src = "./assets/images/grupo-hiper-saude.svg";
    await img.decode();
    const w = 960, h = 294, c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0, w, h);
    const px = x.getImageData(0, 0, w, h).data, moldura = [], nome = [];
    for (let i = 0; i < w * h; i++) {
      if (px[i * 4 + 3] < 128) continue;
      const [R, , B] = px.subarray(i * 4, i * 4 + 3);
      const marca = R > 200 && B < 60 ? -1 : B > 150 && R < 60 ? 1 : 0;
      (marca ? moldura : nome).push([((i % w) / w - 0.5) * 2.2, (0.5 - Math.floor(i / w) / h) * 2.2 * (h / w), marca]);
    }
    return { moldura, nome };
  }
  const logo = await lerLogo().catch(() => null);

  // ---------- estrelas ----------
  const GRUPOS = [[-0.52, 0.52], [0.52, 0.52], [-0.52, -0.42], [0.52, -0.42]];
  const N = window.innerWidth < 700 ? 2200 : 3400;
  const formas = Array.from({ length: FIGURAS.length }, () => new Float32Array(N * 4));
  const HIPER = FIGURAS.indexOf("hiper"), marcaHiper = new Float32Array(N);
  const geradores = [
    () => {
      const y = sorte() * 2 - 1, a = sorte() * TAU, c = Math.sqrt(1 - y * y), r = 0.85 + sorte() * 0.75;
      return [Math.cos(a) * c * r, y * r * 0.8, Math.sin(a) * c * r * 0.5, sorte() < 0.06 ? 1 : 0];
    },
    () => {
      const [cx, cy] = GRUPOS[Math.floor(sorte() * 4)];
      const a = sorte() * TAU, r = sorte() < 0.6 ? 0.4 + tremer(0.012) : 0.4 + sorte() * 0.14;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, tremer(0.12), sorte() < 0.1 ? 1 : 0];
    },
    lampada, garrafa, cartao, capelo,
    () => {
      // galáxia com o centro livre para o texto
      const r = 0.62 + Math.pow(sorte(), 1.6) * 0.9, braco = Math.floor(sorte() * 3);
      const a = (braco / 3) * TAU + r * 3.4 + tremer(0.45);
      return [Math.cos(a) * r, tremer(0.05), Math.sin(a) * r, sorte() < 0.16 ? 1 : 0];
    },
    () => {
      if (!logo) return geradores[0]();
      const daMoldura = sorte() < 0.52, lista = daMoldura ? logo.moldura : logo.nome;
      const [x, y, marca] = lista[Math.floor(sorte() * lista.length)];
      // a moldura tem espessura; o nome fica na face da frente
      return [x, y, daMoldura ? (Math.floor(sorte() * 3) - 1) * 0.07 : 0.07, 0, marca];
    }
  ];
  geradores.forEach((gerar, e) => {
    for (let i = 0; i < N; i++) {
      const [x, y, z, ambar, marca = 0] = gerar();
      formas[e].set([x, y, z, ambar], i * 4);
      if (e === HIPER) marcaHiper[i] = marca;
    }
  });

  const posicoes = new Float32Array(N * 3), ambares = new Float32Array(N), marcas = new Float32Array(N), tamanhos = new Float32Array(N);
  const atraso = new Float32Array(N), desvio = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    tamanhos[i] = 1.5 + Math.pow(sorte(), 5) * 5;
    atraso[i] = sorte();
    desvio.set([tremer(1), tremer(1), tremer(1.4)], i * 3);
  }

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { escala: { value: 1 }, tempo: { value: 0 }, brilho: { value: 1 }, acende: { value: 1 } },
    vertexShader: `
      attribute float tamanho; attribute float ambar; attribute float marca; attribute float fase;
      uniform float escala, tempo, brilho, acende;
      varying vec4 cor;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        float prof = ${DIST.toFixed(1)} / -p.z;
        float cintila = 0.8 + 0.2 * sin(tempo * (0.8 + fase * 1.6) + fase * 40.0);
        float luz = brilho * mix(1.0, acende, ambar) * cintila * clamp(prof * prof, 0.25, 1.5);
        vec3 tom = mix(vec3(0.80, 0.88, 1.0), vec3(1.0, 0.64, 0.08), ambar);
        tom = mix(tom, vec3(0.957, 0.0, 0.0), max(-marca, 0.0)); // #F40000
        tom = mix(tom, vec3(0.0, 0.439, 0.824), max(marca, 0.0)); // #0070D2
        cor = vec4(tom, min(luz, 1.0));
        gl_PointSize = tamanho * escala * prof * mix(1.0, 0.85 + acende * 0.35, ambar);
      }`,
    fragmentShader: `
      varying vec4 cor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.25, d);
        gl_FragColor = vec4(cor.rgb, a * cor.a);
      }`
  });
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute("position", new THREE.BufferAttribute(posicoes, 3).setUsage(THREE.DynamicDrawUsage));
  geometria.setAttribute("ambar", new THREE.BufferAttribute(ambares, 1).setUsage(THREE.DynamicDrawUsage));
  geometria.setAttribute("marca", new THREE.BufferAttribute(marcas, 1).setUsage(THREE.DynamicDrawUsage));
  geometria.setAttribute("tamanho", new THREE.BufferAttribute(tamanhos, 1));
  geometria.setAttribute("fase", new THREE.BufferAttribute(atraso, 1));
  const estrelas = new THREE.Points(geometria, material);
  estrelas.frustumCulled = false;
  cena.add(estrelas);

  // céu distante, sempre presente
  const ceuPos = new Float32Array(700 * 3).map((_, i) => (sorte() - 0.5) * [50, 34, 8][i % 3]);
  const ceuGeo = new THREE.BufferGeometry();
  ceuGeo.setAttribute("position", new THREE.BufferAttribute(ceuPos, 3));
  ceuGeo.setAttribute("ambar", new THREE.BufferAttribute(new Float32Array(700), 1));
  ceuGeo.setAttribute("marca", new THREE.BufferAttribute(new Float32Array(700), 1));
  ceuGeo.setAttribute("tamanho", new THREE.BufferAttribute(new Float32Array(700).map(() => 2 + sorte() * 3), 1));
  ceuGeo.setAttribute("fase", new THREE.BufferAttribute(new Float32Array(700).map(sorte), 1));
  const ceuMat = material.clone();
  ceuMat.uniforms.escala = material.uniforms.escala;
  ceuMat.uniforms.tempo = material.uniforms.tempo;
  ceuMat.uniforms.brilho.value = 1.6;
  const ceu = new THREE.Points(ceuGeo, ceuMat);
  ceu.position.z = -14;
  cena.add(ceu);

  // clarão da lâmpada
  const cGlow = document.createElement("canvas");
  cGlow.width = cGlow.height = 128;
  const g2 = cGlow.getContext("2d"), grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,180,0,.55)");
  grad.addColorStop(0.4, "rgba(255,160,0,.16)");
  grad.addColorStop(1, "rgba(255,150,0,0)");
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 128, 128);
  const mapaGlow = new THREE.CanvasTexture(cGlow);
  mapaGlow.colorSpace = THREE.SRGBColorSpace;
  const clarao = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapaGlow, blending: THREE.AdditiveBlending, depthTest: false, transparent: true }));
  cena.add(clarao);

  // ---------- ícones das tecnologias ----------
  const TECS = [
    ["angular", 0, "https://angular.dev/"],
    ["flutter", 1, "https://flutter.dev/"],
    ["generative-ai", 3, "https://openai.com/"],
    ["tailwind", 0, "https://tailwindcss.com/"],
    ["react", 0, "https://react.dev/"],
    ["graphql", 2, "https://graphql.org/"],
    ["nextjs", 0, "https://nextjs.org/"],
    ["cloudflare", 3, "https://www.cloudflare.com/"],
    ["linux", 3, "https://www.linux.org/"],
    ["docker", 3, "https://www.docker.com/"],
    ["aspnet", 2, "https://dotnet.microsoft.com/apps/aspnet"],
    ["claude-code", 3, "https://claude.com/claude-code"]
  ];
  const porGrupo = [0, 1, 2, 3].map((g) => TECS.map((t, i) => (t[1] === g ? i : -1)).filter((i) => i >= 0));
  const icones = TECS.map(([nome, grupo, url], i) => {
    const c = document.createElement("canvas");
    c.width = c.height = 192;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.arc(96, 96, 94, 0, TAU);
    x.fill();
    const mapa = new THREE.CanvasTexture(c);
    mapa.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => {
      x.drawImage(img, 43, 43, 106, 106);
      mapa.needsUpdate = true;
    };
    img.src = `./assets/images/skill/${nome}.svg`;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapa, transparent: true, depthTest: false }));
    sprite.renderOrder = 3;
    cena.add(sprite);
    return { nome, grupo, url, i, sprite, vaga: porGrupo[grupo].indexOf(i), total: porGrupo[grupo].length, escala: 1 };
  });

  // ---------- enquadramento ----------
  let W, H, retrato, fig, larguraPx, alturaPx;
  function redimensionar() {
    larguraPx = canvas.clientWidth;
    alturaPx = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(larguraPx, alturaPx, false);
    camera.aspect = larguraPx / alturaPx;
    camera.updateProjectionMatrix();
    H = Math.tan((20 * Math.PI) / 180) * DIST;
    W = H * camera.aspect;
    retrato = camera.aspect <= 1;
    // o texto ocupa a esquerda (ou a metade de baixo) e a figura fica no espaço livre
    fig = retrato
      ? { x: 0, y: H * 0.39, s: Math.min(W * 0.86, H * 0.36) }
      : { x: Math.min(W * 0.48, H * 0.95), y: -H * 0.02, s: Math.min(H * 0.7, W * 0.42) };
    material.uniforms.escala.value = renderer.getPixelRatio() * limitar(alturaPx / 800, 0.8, 1.5);
  }
  window.addEventListener("resize", redimensionar);
  redimensionar();

  const mouse = { x: 0, y: 0, sx: 0, sy: 0, px: -1, py: -1 };
  window.addEventListener("pointermove", (e) => {
    mouse.px = e.clientX;
    mouse.py = e.clientY;
    if (e.pointerType !== "mouse" || semMovimento) return;
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
  });

  // posição, escala e giro de cada figura no instante t
  function pose(e, t) {
    const vai = Math.sin(t * 0.45), mx = mouse.sx * 0.3;
    const [x, y, s] = [fig.x, fig.y, fig.s], dy = retrato ? H * 0.08 : 0, enc = retrato ? 0.9 : 1;
    switch (e) {
      case 0: return { x: 0, y: 0, s: Math.max(W, H) * 0.85, ry: t * 0.03 + mx * 0.3, rx: 0, b: 0.6 };
      case 1: return { x, y: y + dy, s: s * enc, ry: 0, rx: 0, b: 0.6 };
      case 2: return { x, y, s, ry: vai * 0.45 + mx, rx: 0.06, b: 0.75 };
      case 3: return { x, y, s: s * 1.05, ry: t * 0.3 + mx, rx: 0.18, b: 0.75 };
      case 4: return { x, y, s, ry: vai * 0.5 - 0.35 + mx, rx: 0.16, b: 0.95 };
      case 5: return { x, y, s: s * 0.95, ry: vai * 0.4 - 0.3 + mx, rx: 0.42, b: 0.85 };
      case HIPER: return { x, y, s: retrato ? W * 0.8 : s, ry: vai * 0.32 + mx * 0.7, rx: 0.08, b: 1.1 };
      default: return { x: 0, y: 0, s: Math.max(W * 0.95, H * 1.1), ry: -t * 0.04, rx: 1.0, b: 0.8 };
    }
  }
  // em telas verticais os grupos de "Sobre" sobem e encolhem para dar lugar ao texto
  const grupoEm = (i) => {
    const s = fig.s * (retrato ? 0.9 : 1), y = fig.y + (retrato ? H * 0.08 : 0);
    return { x: fig.x + GRUPOS[i][0] * s, y: y + GRUPOS[i][1] * s, s };
  };
  const trig = (p) => Object.assign(p, { cy: Math.cos(p.ry), sy: Math.sin(p.ry), cx: Math.cos(p.rx), sx: Math.sin(p.rx) });

  // posições soltas dos ícones em volta do texto, na ordem de TECS (-1 a 1 da tela)
  const SOLTOS = [[-0.8, 0.64], [-0.4, 0.46], [0.05, 0.7], [0.5, 0.66], [0.85, 0.3], [0.58, -0.05], [0.79, -0.52], [0.27, -0.7], [-0.3, -0.76], [-0.85, -0.44], [-0.62, 0.04], [0.46, -0.4]];
  const SOLTOS_ESTREITO = [[-0.6, 0.68], [-0.8, 0.3], [0.1, 0.65], [0.74, 0.6], [0.82, 0.25], [0.84, -0.64], [-0.42, -0.77], [0, -0.62], [-0.98, -0.12], [-0.84, -0.59], [0.98, -0.2], [0.42, -0.79]];

  // onde cada ícone fica em cada etapa: [x, y, z, tamanho, opacidade]
  function lugar(ic, e, t) {
    const base = retrato ? 0.46 : 0.66;
    if (e === 0 || e === 6) {
      const estreito = camera.aspect < 1.15, onda = Math.sin(ic.i * 2.3 + 1);
      let [u, v] = (estreito ? SOLTOS_ESTREITO : SOLTOS)[ic.i];
      if (e === 6) {
        // no contato: posições espelhadas e, em tela estreita, longe da linha do título
        u = -u;
        if (estreito && Math.abs(v) < 0.5) v += Math.sign(v) * 0.18;
        v *= 0.9; // folga para o cabeçalho e o rodapé
      }
      return [
        u * W + Math.sin(t * (0.45 + (ic.i % 4) * 0.09) + ic.i * 1.7) * 0.13,
        v * H + Math.sin(t * (0.6 + (ic.i % 3) * 0.12) + ic.i * 2.9) * 0.16,
        onda * 0.4,
        base * (1 + onda * 0.14),
        1
      ];
    }
    if (e === 1) {
      const g = grupoEm(ic.grupo), tam = Math.min(0.6, g.s * 0.2);
      const r = ic.total === 1 ? 0 : tam * (ic.total === 5 ? 0.98 : ic.total === 4 ? 0.8 : ic.total === 3 ? 0.68 : 0.62);
      const a = (ic.vaga / ic.total) * TAU + (ic.total === 2 ? 0 : ic.total === 4 ? Math.PI / 4 : Math.PI / 2) + Math.sin(t * 0.4) * 0.1;
      return [g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, 0, ic.total === 1 ? tam * 1.25 : tam, 1];
    }
    const ladoTam = Math.max(0.42, fig.s * 0.24), flutua = Math.sin(t * 0.9 + ic.i) * 0.06;
    if (e === 3 && ic.nome === "flutter") return [fig.x - fig.s * 0.8, fig.y + fig.s * 0.42 + flutua, 0.4, ladoTam, 1];
    if (e === 3 && ic.nome === "graphql") return [fig.x + fig.s * 0.8, fig.y - fig.s * 0.3 - flutua, 0.4, ladoTam, 1];
    if (e === 4 && ic.nome === "flutter") return [fig.x + fig.s * 0.72, fig.y + fig.s * (retrato ? -0.95 : 0.8) + flutua, 0.4, ladoTam, 1];
    // fora de cena
    const a = (ic.i / icones.length) * TAU;
    return [fig.x + Math.cos(a) * fig.s * 1.9, fig.y + Math.sin(a) * fig.s * 1.9, -2, base * 0.4, 0];
  }

  const rotulos = [...document.querySelectorAll(".rotulo")];
  let etapa = rolagem.etapa, sobre = null, acende = 0;
  const relogio = new THREE.Clock();
  let t = 0;

  function quadro() {
    const dt = Math.min(relogio.getDelta(), 0.05);
    if (!semMovimento) t += dt;
    // sem movimento: troca de figura direto, sem voo de partículas
    etapa = semMovimento ? Math.round(rolagem.etapa) : misturar(etapa, rolagem.etapa, 1 - Math.exp(-dt * 7));
    mouse.sx = misturar(mouse.sx, mouse.x, 1 - Math.exp(-dt * 3));
    mouse.sy = misturar(mouse.sy, mouse.y, 1 - Math.exp(-dt * 3));

    const passo = Math.min(ordem.length - 2, Math.floor(etapa)), f = limitar(etapa - passo);
    const e0 = ordem[passo], e1 = ordem[passo + 1];
    const peso = (e) => limitar(1 - Math.abs(etapa - ordem.indexOf(e)));
    const A = trig(pose(e0, t)), B = trig(pose(e1, t)), fa = formas[e0], fb = formas[e1];

    for (let i = 0; i < N; i++) {
      const k = suave(limitar(f * 1.5 - atraso[i] * 0.5)), q = i * 4, j = i * 3;
      let ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0;
      if (k < 1) {
        const x = fa[q] * A.cy + fa[q + 2] * A.sy, z = fa[q + 2] * A.cy - fa[q] * A.sy, y = fa[q + 1];
        ax = A.x + x * A.s; ay = A.y + (y * A.cx - z * A.sx) * A.s; az = (y * A.sx + z * A.cx) * A.s;
      }
      if (k > 0) {
        const x = fb[q] * B.cy + fb[q + 2] * B.sy, z = fb[q + 2] * B.cy - fb[q] * B.sy, y = fb[q + 1];
        bx = B.x + x * B.s; by = B.y + (y * B.cx - z * B.sx) * B.s; bz = (y * B.sx + z * B.cx) * B.s;
      }
      const solto = Math.sin(k * Math.PI) * 1.1;
      posicoes[j] = misturar(ax, bx, k) + desvio[j] * solto;
      posicoes[j + 1] = misturar(ay, by, k) + desvio[j + 1] * solto;
      posicoes[j + 2] = misturar(az, bz, k) + desvio[j + 2] * solto;
      ambares[i] = misturar(fa[q + 3], fb[q + 3], k);
      marcas[i] = e0 === HIPER ? marcaHiper[i] * (1 - k) : e1 === HIPER ? marcaHiper[i] * k : 0;
    }
    geometria.attributes.marca.needsUpdate = geometria.attributes.position.needsUpdate = geometria.attributes.ambar.needsUpdate = true;

    // a lâmpada acende conforme a trajetória avança
    const segue = semMovimento ? 1 : 1 - Math.exp(-dt * 6);
    acende = misturar(acende, rolagem.trajetoria.experiencia, segue);
    const naLampada = suave(peso(2));
    material.uniforms.brilho.value = misturar(A.b, B.b, f);
    material.uniforms.acende.value = misturar(1, 0.3 + acende * 1.5, naLampada);
    material.uniforms.tempo.value = t;
    clarao.position.set(fig.x, fig.y + fig.s * 0.36, -0.5);
    clarao.scale.setScalar(fig.s * 3.4);
    clarao.material.opacity = naLampada * acende;

    // ícones
    const mundoX = (mouse.px / larguraPx) * 2 * W - W, mundoY = H - (mouse.py / alturaPx) * 2 * H;
    sobre = null;
    for (const ic of icones) {
      const a = lugar(ic, e0, t), b = lugar(ic, e1, t), k = suave(limitar(f * 1.25 - (ic.i / icones.length) * 0.25));
      const v = a.map((n, c) => misturar(n, b[c], k));
      const par = v[2] * 0.12;
      const x = v[0] - mouse.sx * (0.12 + par), y = v[1] + mouse.sy * (0.12 + par);
      const prof = DIST / (DIST - v[2]);
      const perto = v[4] > 0.7 && Math.hypot(x * prof - mundoX, y * prof - mundoY) < (v[3] * prof) / 2;
      if (perto) sobre = ic;
      ic.escala = misturar(ic.escala, perto ? 1.18 : 1, 1 - Math.exp(-dt * 12));
      ic.sprite.position.set(x, y, v[2]);
      ic.sprite.scale.setScalar(v[3] * ic.escala);
      ic.sprite.material.opacity = v[4];
      ic.sprite.visible = v[4] > 0.01;
    }

    const visivel = limitar(peso(1) * 4 - 3);
    rotulos.forEach((r, i) => {
      const g = grupoEm(i), x = g.x, y = g.y - 0.44 * g.s;
      r.style.transform = `translate(${((x / W + 1) / 2) * larguraPx}px, ${((1 - y / H) / 2) * alturaPx}px) translate(-50%, 0)`;
      r.style.opacity = visivel;
    });

    ceu.rotation.z = t * 0.004;
    ceu.position.y = etapa * 0.5;
    ceu.position.x = -mouse.sx * 0.3;
    renderer.render(cena, camera);
  }
  renderer.setAnimationLoop(quadro);
  canvas.classList.add("pronta");

  // ícones continuam sendo links, como na versão anterior
  const livre = (alvo) => !(alvo instanceof Element && alvo.closest("a, button, header"));
  window.addEventListener("pointermove", (e) => {
    document.body.style.cursor = sobre && livre(e.target) ? "pointer" : "";
  });
  window.addEventListener("click", (e) => {
    if (sobre && livre(e.target)) window.open(sobre.url, "_blank", "noopener");
  });
}
