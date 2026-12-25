/* The living shrine: a nīrāḻi maṇḍapam, the stone pavilion in the middle of a temple tank, at night. One clay lamp
   floats on the water for every name or mantra, and together they draw a lotus around Her. Names 528 (sahasradalapadmasthā, "Residing in the thousand-petalled lotus") and 61 (sudhāsāgaramadhyasthā,
   "Residing in the centre of the ocean of nectar") give the setting. Each hundred is one ring and one clockwise round.
   Built into ../shrine.js by scripts/build_shrine.mjs. */
import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LatheGeometry,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Points, Quaternion,
  Scene, RepeatWrapping, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TextureLoader, TubeGeometry, Vector2, Vector3, CatmullRomCurve3, WebGLRenderer, HemisphereLight,
} from 'three';

const TAU = Math.PI * 2;
const WORKS = {
  lalita: { rings: 10, per: 100, inner: 5.3, step: 1.105, art: 'shrine/lalita.webp' },
  durga: { rings: 7, per: 100, inner: 5.4, step: 1.15, art: 'shrine/durga.webp' },
  sapta: { rings: 1, per: 7, inner: 5.6, step: 1.3, art: 'shrine/durga.webp' },
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const chance = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const lerp = (a, b, t) => a + (b - a) * t;

/** A lotus petal lying along +z from the origin, one unit long and one wide, its tip turned up. */
function petalGeometry(nu, nv, lift, cup) {
  const place = [], uv = [], index = [];
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, half = .5 * Math.pow(Math.sin(Math.PI * Math.pow(t * .985 + .015, .8)), .72);
    for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1;
      place.push(u * half, lift * t * t + cup * u * u * Math.sin(Math.PI * t), t);
      uv.push(u, t);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(place, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Where each lamp floats. Ten lamps draw one petal, ten petals one ring. The first lamp is before the devotee at the
    outer edge and the last is nearest to Her. Rings lie half a petal apart, as in a drawn lotus. */
function layout({ rings, per, inner, step }) {
  const lamps = [], radii = [], points = per === 7 ? 7 : 10;
  for (let k = 0; k < rings; k++) {
    const r = inner * step ** (rings - 1 - k);
    radii.push(r * 1.02);
    for (let j = 0; j < per; j++) {
      const turn = j / per, along = (turn * points + (k % 2 ? .5 : 0)) % 1, bow = 1 - Math.abs(2 * along - 1) ** 1.3;
      const reach = per === 7 ? r : r * (.93 + (step - 1) * 1.6 * bow);
      lamps.push({ r: reach, angle: -turn * TAU, size: clamp(.10 + r * .0145, .17, .30) * (per === 7 ? 1.7 : 1) });
    }
  }
  return { lamps, radii, edge: inner * step ** rings };
}

const NOISE = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}`;

export function create(host, { work = 'lalita', tv = false, calm = false, read, lost }) {
  const plan = WORKS[work], { lamps: floats, radii, edge } = layout(plan), total = floats.length;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.className = 'shrine-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const scene = new Scene(), camera = new PerspectiveCamera(34, 1, .1, 400);
  scene.background = new Color('#070b17');
  const shared = {
    uTime: { value: 0 }, uFront: { value: 0 }, uVoice: { value: 0 }, uAlight: { value: 0 }, uWave: { value: -9 }, uScale: { value: 1 },
  };
  const trash = [];
  const keep = thing => { trash.push(thing); return thing; };

  /* ---------- night, moon and far shore ---------- */
  const sky = new Mesh(keep(new SphereGeometry(300, 24, 16)), keep(new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: shared,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vP;uniform float uAlight;uniform float uFront;void main(){float h=normalize(vP).y;
      vec3 c=mix(vec3(.118,.150,.265),vec3(.024,.036,.082),smoothstep(-.02,.42,h));
      c+=vec3(.26,.12,.045)*uAlight*(.35+.65*uFront/${total.toFixed(1)})*exp(-max(h,0.)*11.);
      gl_FragColor=vec4(c,1.);}`,
  })));
  scene.add(sky);
  {
    const at = [], size = [];
    for (let i = 0; i < (tv ? 380 : 700); i++) {
      const h = Math.pow(chance(i), 1.25) * .96 + .03, a = chance(i + 900) * TAU, flat = Math.sqrt(1 - h * h);
      at.push(Math.sin(a) * flat * 280, h * 280, Math.cos(a) * flat * 280);
      size.push(i % 19 === 0 ? 3.1 : i % 5 === 0 ? 2.1 : 1.3);
    }
    const g = keep(new BufferGeometry());
    g.setAttribute('position', new Float32BufferAttribute(at, 3));
    g.setAttribute('aSize', new Float32BufferAttribute(size, 1));
    scene.add(new Points(g, keep(new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: shared,
      vertexShader: `attribute float aSize;varying float vA;uniform float uTime;uniform float uScale;void main(){float p=position.x*7.+position.z;
        vA=.5+.3*sin(uTime*${calm ? '0.' : '.9'}+p);gl_PointSize=aSize*uScale;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: 'varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.93,.80)*vA*smoothstep(.5,.1,d),1.);}',
    }))));
  }
  const paint = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = keep(new CanvasTexture(c));
    t.colorSpace = SRGBColorSpace;
    return t;
  };
  {
    // Tonight's phase from the mean month, as on the other screens. Scenery, not a pañcāṅga.
    const month = 29.530588853, age = (((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % month + month) % month / month;
    const t = paint(256, 256, (g, w) => {
      const halo = g.createRadialGradient(128, 128, 30, 128, 128, 128);
      halo.addColorStop(0, 'rgba(244,233,208,.34)'); halo.addColorStop(.4, 'rgba(244,233,208,.08)'); halo.addColorStop(1, 'rgba(244,233,208,0)');
      g.fillStyle = halo; g.fillRect(0, 0, w, w);
      g.translate(128, 128);
      g.fillStyle = 'rgba(70,78,108,.55)'; g.beginPath(); g.arc(0, 0, 44, 0, TAU); g.fill();
      const bulge = Math.cos(age * TAU) * 44, waxing = age < .5;
      if (!waxing) g.scale(-1, 1);
      g.fillStyle = '#f6ecd4'; g.beginPath(); g.arc(0, 0, 44, -Math.PI / 2, Math.PI / 2);
      g.ellipse(0, 0, Math.abs(bulge), 44, 0, Math.PI / 2, -Math.PI / 2, bulge > 0); g.fill();
    });
    const moon = new Mesh(keep(new PlaneGeometry(62, 62)), keep(new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })));
    moon.position.set(-86, 82, -205);
    moon.lookAt(0, 0, 0);
    scene.add(moon);
  }
  /* The tank's stone steps, the temple wall in its red and white stripes, palms, and a gopuram on each side. */
  const shore = new Group();
  {
    const wide = tv ? 2048 : 4096, k = wide / 4096;
    const t = paint(wide, 512 * k, (g, w, h) => {
      g.scale(k, k); w = 4096; h = 512;
      const ground = 452;
      const palm = (x, tall, lean) => {
        g.strokeStyle = g.fillStyle = '#0b1122'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, ground - 40); g.quadraticCurveTo(x + lean * .3, ground - tall * .6, x + lean, ground - tall); g.stroke();
        for (let i = 0; i < 11; i++) {
          const a = -Math.PI * (.02 + i / 10 * .96) + (chance(x + i) - .5) * .2, l = 34 + chance(x * 3 + i) * 16, X = x + lean, Y = ground - tall;
          g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * .7, Y + Math.sin(a) * l * .8, X + Math.cos(a) * l, Y + Math.sin(a) * l * .35 + 16);
          g.quadraticCurveTo(X + Math.cos(a) * l * .6, Y + Math.sin(a) * l * .45 + 4, X, Y + 3); g.fill();
        }
      };
      for (let i = 0; i < 46; i++) palm(chance(i + 400) * w, 96 + chance(i + 7) * 74, (chance(i + 60) - .5) * 40);
      const gopuram = (x, tall, half) => {
        const tiers = 7, y0 = ground - 34, warm = g.createLinearGradient(0, y0, 0, y0 - tall);
        warm.addColorStop(0, '#5a3b27'); warm.addColorStop(.25, '#3a2b2c'); warm.addColorStop(1, '#1f2540');
        g.fillStyle = warm; g.fillRect(x - half, y0 - tall * .2, half * 2, tall * .2 + 6);
        g.fillStyle = '#120c0c'; g.fillRect(x - half * .2, y0 - tall * .16, half * .4, tall * .16 + 6);
        g.fillStyle = 'rgba(255,176,84,.75)'; g.fillRect(x - half * .08, y0 - tall * .10, half * .16, tall * .10 + 6);
        let y = y0 - tall * .2;
        for (let q = 0; q < tiers; q++) {
          const th = tall * .098 * (1 - q * .035), a = half * (.92 - q * .078), b = half * (.92 - (q + 1) * .078);
          g.fillStyle = warm; g.beginPath(); g.moveTo(x - a, y); g.lineTo(x + a, y); g.lineTo(x + b, y - th); g.lineTo(x - b, y - th); g.fill();
          g.fillStyle = 'rgba(10,8,16,.55)'; g.fillRect(x - a - 2, y - 3, a * 2 + 4, 3);
          const n = 13 - q;
          for (let i = 0; i < n; i++) {
            const X = x + ((i + .5) / n * 2 - 1) * b * .97, W = b * 1.15 / n;
            g.fillStyle = 'rgba(12,9,18,.62)'; g.fillRect(X - W / 2, y - th * .78, W, th * .6);
            g.fillStyle = 'rgba(196,150,110,' + (.34 - q * .03) + ')'; g.beginPath(); g.arc(X, y - th * .42, W * .27, 0, TAU); g.fill(); g.fillRect(X - W * .2, y - th * .4, W * .4, th * .24);
          }
          g.fillStyle = 'rgba(255,186,96,.9)'; g.fillRect(x - 1.6, y - th * .5, 3.2, th * .34);
          y -= th;
        }
        const top = half * .40; g.fillStyle = '#3a3340'; g.beginPath(); g.moveTo(x - top, y); g.bezierCurveTo(x - top * 1.18, y - tall * .13, x + top * 1.18, y - tall * .13, x + top, y); g.fill();
        g.fillStyle = '#d2a05a'; for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(x + i * top * .23, y - tall * .10, 1.8, 5.4, 0, 0, TAU); g.fill(); }
      };
      gopuram(w * .085, 300, 92); gopuram(w * .335, 215, 66); gopuram(w * .585, 240, 74); gopuram(w * .835, 205, 62);
      const wall = g.createLinearGradient(0, ground - 46, 0, ground);
      wall.addColorStop(0, '#2b2634'); wall.addColorStop(1, '#4e3730');
      g.fillStyle = wall; g.fillRect(0, ground - 44, w, 44);
      for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(112,28,22,.62)'; g.fillRect(x, ground - 38, 8, 38); }
      g.fillStyle = '#221d2a'; g.fillRect(0, ground - 47, w, 5);
      for (let i = 0; i < 7; i++) { // steps down to the water, with rows of lamps
        g.fillStyle = 'rgb(' + (58 - i * 5) + ',' + (46 - i * 4) + ',' + (48 - i * 3) + ')'; g.fillRect(0, ground + i * 8.6, w, 6); g.fillStyle = '#0d0b13'; g.fillRect(0, ground + i * 8.6 + 6, w, 2.8);
      }
      for (let i = 0; i < 620; i++) {
        const row = [0, 3, 6][i % 3], x = (i + chance(i) * .5) / 620 * w, y = ground + row * 8.6 - 1.5;
        if (chance(i + 1200) < .16) continue;
        const l = g.createRadialGradient(x, y, 0, x, y, 7); l.addColorStop(0, 'rgba(255,178,82,.55)'); l.addColorStop(1, 'rgba(255,140,50,0)');
        g.fillStyle = l; g.fillRect(x - 7, y - 7, 14, 14); g.fillStyle = '#ffdf9e'; g.fillRect(x - .9, y - 2.6, 1.8, 3.2);
      }
    });
        const g = keep(new CylinderGeometry(74, 74, 58.1, 72, 1, true)), m = keep(new MeshBasicMaterial({ map: t, transparent: true, side: BackSide, depthWrite: false, toneMapped: false }));
    for (const way of [1, -1]) {
      const ring = new Mesh(g, m);
      ring.position.y = way * 29; ring.scale.y = way; ring.renderOrder = 1;
      shore.add(ring);
    }
    shore.scale.setScalar(tv ? 1 : 1);
    scene.add(shore);
  }

  /* ---------- the water ---------- */
  const water = new Mesh(keep(new CircleGeometry(75, 72)), keep(new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uEye: { value: new Vector3() } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vW;uniform vec3 uEye;uniform float uTime,uFront,uVoice,uAlight,uWave;${NOISE}
      void main(){float r=length(vW.xz),t=uTime*.35;float far=distance(uEye,vW);
        float ease=1./(1.+far*.035);
        vec2 q=vW.xz*1.5;float a=noise(q+vec2(t,t*.6)),b=noise(q*2.3-vec2(t*.8,-t));
        vec3 n=normalize(vec3((a-.5)*.34*ease,1.,(b-.5)*.34*ease));
        vec3 v=normalize(uEye-vW),l=reflect(-v,n);
        float fres=.10+.90*pow(1.-max(dot(v,n),0.),4.);
        vec3 skyc=mix(vec3(.125,.158,.275),vec3(.026,.040,.088),smoothstep(0.,.45,l.y));
        vec3 c=mix(vec3(.010,.022,.050),skyc,fres);
        c+=vec3(.85,.80,.68)*pow(max(dot(l,normalize(vec3(-.363,.346,-.865))),0.),190.)*.8;
        float turn=fract(-atan(vW.x,vW.z)/${TAU.toFixed(5)}),glow=0.;
        float rip=.55+.9*a*b;
        ${radii.map((radius, k) => `{float d=(r-${radius.toFixed(3)})/${(radius * (plan.step - 1) * .95).toFixed(3)};float on=clamp((uFront-${(k * plan.per).toFixed(1)}-turn*${plan.per.toFixed(1)})/${Math.min(3, plan.per / 4).toFixed(1)},0.,1.);glow+=on*exp(-d*d);}`).join('\n        ')}
        c+=vec3(1.,.44,.13)*glow*rip*(.20+.10*uVoice)*mix(1.,.42,v.y)*smoothstep(40.,8.,r);
        c+=vec3(1.,.50,.17)*uAlight*rip*(.30+.12*uVoice)*exp(-max(r-3.4,0.)*.62);
        float w=(r-uWave)/1.1;c+=vec3(1.,.62,.26)*exp(-w*w)*.30*rip*smoothstep(26.,10.,uWave);
        gl_FragColor=vec4(c,mix(.76,.70,smoothstep(12.,60.,r)));}`,
  })));
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = 2;
  scene.add(water);

  /* ---------- the lamps, one for each name: baked clay on a floating leaf ---------- */
  const lit = `float on=clamp((uFront-aIndex)*1.1,0.,1.);float fresh=on*exp(-max(uFront-aIndex-.9,0.)*.55);`;
  const dummy = new Object3D(), order = new Float32Array(floats.map((_, i) => i));
  {
    const n = tv ? 9 : 14, clay = [[.05, .06], [.42, .06], [.62, .20], [.74, .42], [.68, .44], [.54, .30], [0, .24]], at = [], kind = [], index = [];
    for (const [q, [r, y]] of clay.entries()) for (let i = 0; i < n; i++) {
      const a = i / n * TAU, spout = q > 2 && q < 5 ? Math.pow(Math.max(0, Math.cos(a)), 7) * .26 : 0;
      at.push(Math.sin(a) * r, y + spout * .1, Math.cos(a) * (r + spout)); kind.push(q > 4 ? 1 : 0);
    }
    for (let q = 0; q < clay.length - 1; q++) for (let i = 0; i < n; i++) { const a = q * n + i, b = q * n + (i + 1) % n; index.push(a, b, a + n, b, b + n, a + n); }
    const mid = at.length / 3; at.push(0, .03, 0); kind.push(2);
    for (let i = 0; i <= n; i++) { const a = .16 + i / n * (TAU - .32); at.push(Math.sin(a) * 1.1, .02 + .06 * (i % 2), Math.cos(a) * 1.1); kind.push(2); if (i) index.push(mid, mid + i, mid + i + 1); }
    const g = keep(new BufferGeometry());
    g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('aKind', new Float32BufferAttribute(kind, 1));
    g.setIndex(index); g.computeVertexNormals();
    g.setAttribute('aIndex', new InstancedBufferAttribute(order, 1));
    const mesh = new InstancedMesh(g, keep(new ShaderMaterial({
      side: DoubleSide, uniforms: shared,
      vertexShader: `attribute float aIndex,aKind;varying float vOn,vFresh,vR,vKind,vRim,vY;varying vec3 vN;uniform float uFront,uTime,uWave;
        void main(){${lit}vOn=on;vFresh=fresh;vKind=aKind;vRim=length(position.xz);vY=position.y;
          vec4 w=instanceMatrix*vec4(position,1.);vR=length(w.xz);${calm ? '' : 'w.y+=sin(uTime*.9+w.x*.7+w.z*.5)*.012;'}
          vN=normalize(mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying float vOn,vFresh,vR,vKind,vRim,vY;varying vec3 vN;uniform float uVoice,uWave,uAlight;
        void main(){float oil=smoothstep(.4,.9,vKind)*step(vKind,1.4),leaf=step(1.5,vKind);
          vec3 base=mix(vec3(.46,.20,.105),vec3(.36,.15,.05),oil);base=mix(base,mix(vec3(.05,.115,.055),vec3(.09,.19,.08),fract(vRim*1.9)),leaf);
          float moon=.17+.16*max(vN.y,0.);vec3 night=base*vec3(.62,.72,1.05)*moon*1.6;
          float near=mix(.55+.9*smoothstep(.1,.45,vY),2.3-vRim*1.4,oil);near=mix(near,.30+.55*smoothstep(1.2,.5,vRim),leaf);
          float w=vR-uWave;vec3 day=base*vec3(1.,.66,.36)*near*(1.15+.35*uVoice+.8*vFresh+.6*exp(-w*w));
          vec3 c=night+day*vOn+base*vec3(1.,.55,.25)*uAlight*.55*exp(-max(vR-4.4,0.)*.6);gl_FragColor=vec4(c,1.);}`,
    })), total);
    floats.forEach(({ r, angle, size }, i) => {
      dummy.position.set(Math.sin(angle) * r, .01, Math.cos(angle) * r);
      dummy.rotation.set(0, angle + (chance(i) - .5) * .7, 0); dummy.scale.setScalar(size); dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.frustumCulled = false; mesh.renderOrder = 3;
    scene.add(mesh);
  }

  /* ---------- flames: a sprite that always stands upright, and the same light drawn down into the water ---------- */
  function flames(points, below, parent = scene, fixed = false) {
    const g = keep(new InstancedBufferGeometry());
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = points.length;
    g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(points.flatMap(p => [p.x, p.y, p.z, p.size])), 4));
    g.setAttribute('aIndex', new InstancedBufferAttribute(new Float32Array(points.map((p, i) => p.index ?? i)), 1));
    const mesh = new Mesh(g, keep(new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: shared,
      vertexShader: `attribute vec4 aAt;attribute float aIndex;varying vec2 vUv;varying float vOn,vSeed,vFar;uniform float uTime,uFront,uVoice,uAlight,uWave;
        void main(){vSeed=fract(aIndex*.6180339);
          ${fixed ? 'float on=clamp(uAlight*2.4-aIndex*.12,0.,1.),fresh=0.;' : lit}
          float breath=${calm ? '1.' : `1.+.07*sin(uTime*(2.6+vSeed*2.)+vSeed*40.)+.05*sin(uTime*7.3+vSeed*90.)`};
          float w=(length(aAt.xz)-uWave)/1.;float swell=1.+.16*uVoice+.9*fresh+.5*exp(-w*w);
          vOn=on;vec4 m=modelViewMatrix*vec4(aAt.xyz,1.);vFar=-m.z;float s=aAt.w*on*swell;
          float least=vFar*.0052;s=max(s,least*on);
          vec2 k=position.xy;vUv=k;
          ${below ? 'm.xy+=vec2(k.x*s*1.05,-s*1.2+k.y*s*2.0);' : 'm.xy+=vec2(k.x*s*1.5,k.y*s*1.5*breath+s*.42);'}
          gl_Position=projectionMatrix*m;}`,
      fragmentShader: below
        ? `varying vec2 vUv;varying float vOn,vSeed,vFar;uniform float uTime;void main(){float wob=sin(vUv.y*9.+uTime*2.2+vSeed*30.)*.16*(1.-vUv.y);
            float x=(vUv.x+wob)/.30,a=exp(-x*x)*smoothstep(-1.,.7,vUv.y)*smoothstep(1.,.75,vUv.y);
            float cut=.72+.28*sin(vUv.y*22.+uTime*3.+vSeed*12.);gl_FragColor=vec4(vec3(1.,.50,.16)*a*cut*vOn*.34,1.);}`
        : `varying vec2 vUv;varying float vOn,vSeed,vFar;uniform float uTime,uVoice;void main(){vec2 p=vUv;p.y+=.28;
            float lean=${calm ? '0.' : 'sin(uTime*1.7+vSeed*50.)*.07*max(p.y,0.)'};p.x+=lean;
            float y=(p.y+.16)/.74;float wide=.155*pow(max(y,0.),.45)*pow(max(1.-y,0.),.72)*2.05;
            float body=smoothstep(wide,wide*.42,abs(p.x))*step(0.,y)*step(y,1.);
            float core=smoothstep(wide*.62,0.,abs(p.x))*smoothstep(1.,.25,y)*step(0.,y);
            vec3 c=mix(vec3(1.,.46,.08),vec3(1.,.80,.36),smoothstep(0.,.7,y))*body+vec3(1.,.95,.78)*core*.9;
            float d=length(vUv*vec2(1.,.92));float halo=exp(-d*d*7.5)*.42+exp(-d*d*2.6)*.10;halo*=smoothstep(1.,.62,d);
            c+=vec3(1.,.50,.15)*halo*(.85+.4*uVoice);gl_FragColor=vec4(c*vOn,1.);}`,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = below ? 4 : 6;
    parent.add(mesh);
    return mesh;
  }
  const spots = floats.map(({ r, angle, size }, index) => ({ x: Math.sin(angle) * (r + size * .5), y: size * .5, z: Math.cos(angle) * (r + size * .5), size: size * 1.12, index }));
  flames(spots, true);
  flames(spots, false);

  /* ---------- Her seat ---------- */
  const hemi = new HemisphereLight('#90a6e0', '#a8683a', .35);
  scene.add(hemi);
  {
    const room = new Scene(), box = new SphereGeometry(10, 16, 12);
    const wall = new Mesh(box, new MeshBasicMaterial({ color: '#11131f', side: BackSide }));
    room.add(wall);
    const card = new PlaneGeometry(5, 5);
    for (const [x, y, z, colour, power] of [[-6, 3, 5, '#ffb765', 7], [6, 3, 5, '#ffb765', 7], [0, 8, 1, '#7f93cf', 1.6], [0, -5, 6, '#ff7a2e', 2.2]]) {
      const m = new Mesh(card, new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(power), side: DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    }
    const pmrem = new PMREMGenerator(renderer);
    scene.environment = keep(pmrem.fromScene(room, .04)).texture;
    pmrem.dispose();
  }
  const brass = keep(new MeshStandardMaterial({ color: '#d99a3c', metalness: 1, roughness: .27 }));
  const granite = paint(512, 512, (g, w) => {
    g.fillStyle = '#8b8783'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 90; i++) { const r = 30 + chance(i + 31) * 90, dark = chance(i + 77) > .45; for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) { const x = chance(i) * w + dx, y = chance(i + 200) * w + dy; if (x < -r || y < -r || x > w + r || y > w + r) continue; const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, dark ? 'rgba(38,30,28,.17)' : 'rgba(190,176,156,.15)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); } }
    for (let i = 0; i < 9000; i++) { g.fillStyle = chance(i + .3) > .5 ? 'rgba(30,24,24,.34)' : 'rgba(226,212,192,.26)'; const z = .8 + chance(i + .7) * 1.6; g.fillRect(chance(i + .1) * w, chance(i + .2) * w, z, z); }
  });
  granite.wrapS = granite.wrapT = RepeatWrapping; granite.anisotropy = 4;
  const stone = keep(new MeshStandardMaterial({ map: granite, bumpMap: granite, bumpScale: 1.6, vertexColors: true, metalness: 0, roughness: .72, envMapIntensity: .22 }));
  const seat = new Group(), facing = new Group(); // the whole maṇḍapam turns to the devotee, wherever they stand
  const lathe = (points, m, n = 48) => new Mesh(keep(new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), n)), m);

  /* Stone is gathered into one mesh. Every face is flat, takes the grain at one scale, and is darker where little light reaches. */
  const blocks = { at: [], normal: [], uv: [], colour: [] };
  function carve(geometry, x, y, z, { shade = 1, turn = 0, sx = 1, sy = 1, sz = 1, under = .42, round = 0 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    dummy.position.set(x, y, z); dummy.rotation.set(0, turn, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    g.applyMatrix4(dummy.matrix); g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i));
      blocks.at.push(X, Y, Z); blocks.normal.push(n.getX(i), n.getY(i), n.getZ(i));
      if (round && b < .8) blocks.uv.push(Math.atan2(X, Z) * round * .37, Y * .37);
      else if (b > a && b > c) blocks.uv.push(X * .37, Z * .37); else if (a > c) blocks.uv.push(Z * .37, Y * .37); else blocks.uv.push(X * .37, Y * .37);
      const v = shade * (n.getY(i) < -.4 ? under : 1); blocks.colour.push(v, v * .95, v * .89);
    }
    g.dispose(); geometry.dispose();
  }
  const cube = (w, h, d, x, y, z, how) => carve(new BoxGeometry(w, h, d), x, y + h / 2, z, how);
  /** A moulding that runs round a square (4), an octagon (8) or a circle. Points are [half width, height]. */
  const mould = (points, sides, x, y, z, how = {}) => {
    const k = sides === 4 ? Math.SQRT2 : sides === 8 ? 1.082 : 1;
    carve(new LatheGeometry(points.map(([r, h]) => new Vector2(Math.max(.001, r * k), h)), sides), x, y, z, { ...how, turn: sides === 4 ? Math.PI / 4 : sides === 8 ? Math.PI / 8 : 0 });
  };
  const FLOOR = 1.02, PILLAR = 4.72, EAVE = FLOOR + PILLAR;
  // The base: plinth, a lotus moulding, the round kumuda, a recess with its small pilasters, and the floor slab.
  mould([[3.72, -.3], [3.72, .14], [3.6, .14], [3.6, .2], [3.42, .34], [3.36, .34], [3.36, .38], [3.46, .46], [3.36, .56], [3.24, .56], [3.24, .82], [3.44, .82], [3.52, .9], [3.44, FLOOR], [0, FLOOR]], 4, 0, 0, 0);
  for (let i = 0; i < 11; i++) for (const [x, z] of [[-3 + i * .6, 3.25], [3.25, -3 + i * .6], [-3.25, -3 + i * .6]]) if (!(z > 3 && Math.abs(x) < 1.3)) cube(.14, .27, .14, x, .56, z, { shade: .9 });
  for (let i = 0; i < 5; i++) cube(2.0, FLOOR - i * .2, .34, 0, 0, 3.52 + i * .34, { shade: .96 }); // steps up from the water
  for (const x of [-1.16, 1.16]) { cube(.3, .62, 1.55, x, 0, 4.24); mould([[.19, 0], [.21, .1], [.17, .2], [0, .24]], 12, x, .62, 4.86); }
  // Four pillars, square at the foot, waist and head, eight-sided between, with a corbelled capital.
  for (const x of [-2.72, 2.72]) for (const z of [-2.5, 2.5]) {
    const how = { shade: z < 0 ? .5 : 1 };
    cube(.70, .78, .70, x, FLOOR, z, how);
    mould([[.35, 0], [.26, .1], [.26, .98], [.33, 1.06]], 8, x, FLOOR + .78, z, how);
    cube(.60, .52, .60, x, FLOOR + 1.84, z, how);
    mould([[.32, 0], [.25, .08], [.25, .92], [.29, .98], [.29, 1.06], [.22, 1.1], [.36, 1.24], [.42, 1.38], [.30, 1.63]], 8, x, FLOOR + 2.36, z, how);
    cube(.92, .14, .92, x, FLOOR + 3.99, z, how);
    cube(1.7, .24, .5, x, FLOOR + 4.25, z, how); cube(1.15, .16, .46, x, FLOOR + 4.12, z, how);
    if (z > 0) for (const y of [.12, 1.92]) cube(.44, y < 1 ? .5 : .34, .05, x, FLOOR + y, z + (y < 1 ? .35 : .30), { shade: 1.12 });
  }
  cube(6.3, .3, .56, 0, EAVE - .26, 2.5); cube(6.3, .3, .56, 0, EAVE - .26, -2.5, { shade: .5 });
  for (const x of [-2.72, 2.72]) cube(.56, .3, 5, x, EAVE - .26, 0, { shade: .6 });
  cube(6, .1, 5.6, 0, EAVE, 0, { shade: .5, under: .5 });
  // The curved kapota eave, then two tiers with their little shrines, the neck, the dome and the kalaśam.
  mould([[2.9, -.02], [3.98, -.16], [4.02, -.06], [3.86, .16], [3.5, .34], [3.02, .42], [3.02, .52], [3.12, .58], [3.02, .64], [0, .64]], 4, 0, EAVE, 0);
  for (const side of [0, 1, 3]) for (let i = 0; i < 5; i++) { // horseshoe arches on the eave
    const a = side * Math.PI / 2, u = -2.6 + i * 1.3, d = 3.72;
    carve(new CylinderGeometry(.21, .21, .16, 10, 1), Math.sin(a) * d + Math.cos(a) * u, EAVE + .2, Math.cos(a) * d - Math.sin(a) * u, { shade: 1.05 });
  }
  let roof = EAVE + .64;
  for (const [half, tall, small] of [[2.34, .74, .40], [1.62, .62, .32]]) {
    mould([[half, 0], [half, tall], [half + .42, tall - .04], [half + .44, tall + .03], [half + .26, tall + .2], [half - .1, tall + .27], [half - .1, tall + .34], [0, tall + .34]], 4, 0, roof, 0, { shade: .95 });
    for (const [x, z] of [[-1, 1], [0, 1], [1, 1], [-1, 0], [1, 0]]) {
      const X = x * (half + .26), Z = z * (half + .26), long = x === 0 || z === 0;
      const w = small * (long ? 1.9 : 1.1);
      cube(z === 0 && x ? small : w, tall * .62, z === 0 && x ? w : small, X, roof, Z);
      mould([[.62, 0], [.66, .06], [.60, .30], [.34, .52], [.08, .60], [.10, .68], [0, .80]], 8, X, roof + tall * .62, Z, { sx: small * (long && x === 0 ? 1.5 : .95), sy: small * 1.15, sz: small * (z === 0 && x ? 1.5 : .95) });
    }
    for (let i = 0; i < 6; i++) { const u = (i - 2.5) * half * .33; if (Math.abs(u) > small) cube(.09, tall * .8, .09, u, roof, half + .03, { shade: 1.05 }); }
    roof += tall + .34;
  }
  mould([[.86, 0], [.86, .40], [1.24, .40], [1.36, .50], [1.30, .82], [1.06, 1.18], [.66, 1.44], [.30, 1.56], [.36, 1.64], [.2, 1.72], [0, 1.72]], 8, 0, roof, 0);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; carve(new CylinderGeometry(.34, .34, .2, 12, 1).rotateX(Math.PI / 2), Math.sin(a) * 1.16, roof + .84, Math.cos(a) * 1.16, { turn: a, shade: 1.08 }); }
  const kalasham = lathe([[0, 0], [.2, 0], [.1, .08], [.12, .14], [.26, .24], [.30, .36], [.22, .48], [.09, .54], [.13, .6], [.08, .66], [.06, .8], [0, 1.02]], brass, 24);
  kalasham.position.y = roof + 1.7; facing.add(kalasham);
  // The dark of the inner room behind Her.
  cube(4.9, PILLAR, .2, 0, FLOOR, -2.3, { shade: .20 });
  for (const x of [-2.6, 2.6]) cube(.12, PILLAR, 3.4, x, FLOOR, -.8, { shade: .16 });
  // Her seat: a padma pīṭham, one lotus opening down and one opening up.
  mould([[1.98, 0], [1.98, .08], [1.86, .11], [1.7, .28], [1.62, .32], [1.62, .36], [1.7, .40], [1.86, .54], [1.92, .57], [1.92, .64], [0, .64]], 40, 0, FLOOR, .1, { round: 1.7 });
  {
    const g = keep(new BufferGeometry());
    for (const [name, list, size] of [['position', blocks.at, 3], ['normal', blocks.normal, 3], ['uv', blocks.uv, 2], ['color', blocks.colour, 3]]) g.setAttribute(name, new Float32BufferAttribute(list, size));
    facing.add(new Mesh(g, stone));
    const leaf = keep(petalGeometry(4, 5, -.55, -.12)), row = new InstancedMesh(leaf, keep(new MeshStandardMaterial({ map: granite, color: '#d8c0a4', roughness: .6, side: DoubleSide, envMapIntensity: .6 })), 48);
    for (let i = 0; i < 48; i++) {
      const top = i >= 24, a = (i % 24 + (top ? .5 : 0)) / 24 * TAU, r = 1.60;
      dummy.position.set(Math.sin(a) * r, FLOOR + (top ? .40 : .30), .1 + Math.cos(a) * r); dummy.rotation.set(top ? -.95 : .55, a, 0, 'YXZ'); dummy.scale.set(.42, top ? -.3 : .3, .36); dummy.updateMatrix(); row.setMatrixAt(i, dummy.matrix);
    }
    facing.add(row);
  }
  /* A string of mango leaves and marigolds under the beam, flower strings on the pillars, and hanging lamps. */
  {
    const leaves = new InstancedMesh(keep(petalGeometry(2, 5, .12, .1)), keep(new MeshStandardMaterial({ color: '#3f6f2c', roughness: .55, side: DoubleSide })), 40);
    const ball = keep(new IcosahedronGeometry(.085, 1)), gold = keep(new MeshStandardMaterial({ color: '#f08a12', roughness: .8, emissive: '#5a2400', emissiveIntensity: .35 }));
    const white = keep(new MeshStandardMaterial({ color: '#efe4c8', roughness: .8 }));
    const string = [];
    for (let i = 0; i < 40; i++) {
      const u = i / 39 * 2 - 1, sag = Math.abs(((u + 1) * 2.5) % 1 - .5) * .44;
      dummy.position.set(u * 2.36, EAVE - .24 - .22 + sag, 2.82); dummy.rotation.set(Math.PI / 2 + .12, 0, (chance(i) - .5) * .35); dummy.scale.set(.13, .36, .36 + chance(i + 3) * .08); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix);
      string.push([u * 2.36, EAVE - .24 - .2 + sag, 2.86, 1, 0]);
    }
    for (const x of [-2.72, 2.72]) for (let q = 0; q < 3; q++) for (let i = 0; i < 40; i++) string.push([x + (q - 1) * .2, FLOOR + 3.86 - i * .078 * (q === 1 ? 1.1 : .8), 2.98, .8, i % 8 > 5 ? 0 : 1]);
    for (const kind of [0, 1]) {
      const own = string.filter(b => b[4] === kind), mesh = new InstancedMesh(ball, kind ? white : gold, own.length);
      own.forEach(([x, y, z, k], i) => { dummy.position.set(x, y, z); dummy.rotation.set(i, i * 2, 0); dummy.scale.setScalar(k * (kind ? .66 : 1)); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      facing.add(mesh);
    }
    facing.add(leaves);
  }

  /* The picture in its arch of brass, with a ring of small flames in the metal as on a temple tiruvāci. */
  const W = 1.66, SPRING = 1.72, TOP = 1.62, BASE = FLOOR + .64;
  const arch = (grow, steps = 40) => {
    const at = [new Vector3(-W - grow, -grow * .4, 0), new Vector3(-W - grow, SPRING * .5, 0)];
    for (let i = 0; i <= steps; i++) { const a = Math.PI - i / steps * Math.PI; at.push(new Vector3(Math.cos(a) * (W + grow), SPRING + Math.sin(a) * (TOP + grow), 0)); }
    at.push(new Vector3(W + grow, SPRING * .5, 0), new Vector3(W + grow, -grow * .4, 0));
    return at;
  };
  const icon = new Group();
  icon.position.set(0, BASE, .1); icon.scale.setScalar(.91);
  const picture = keep(new MeshBasicMaterial({ color: '#000', toneMapped: false }));
  {
    const shape = new Shape(arch(0).map(p => new Vector2(p.x, p.y)));
    const g = keep(new ShapeGeometry(shape)), at = g.attributes.position, uv = g.attributes.uv;
    const high = SPRING + TOP;
    for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + W) / (2 * W), at.getY(i) / high);
    const panel = new Mesh(g, picture);
    panel.position.z = .06;
    icon.add(panel);
    const back = new Mesh(keep(new ShapeGeometry(new Shape(arch(.3).map(p => new Vector2(p.x, p.y))))), keep(new MeshStandardMaterial({ color: '#5a1712', roughness: .6, metalness: .2, side: DoubleSide })));
    icon.add(back);
    const hoop = (grow, thick, z) => { const m = new Mesh(keep(new TubeGeometry(new CatmullRomCurve3(arch(grow)), 96, thick, 8)), brass); m.position.z = z; return m; };
    icon.add(hoop(.02, .055, .08), hoop(.3, .075, .04));
    const tongues = new InstancedMesh(keep(new SphereGeometry(.12, 8, 6)), brass, 41), curve = new CatmullRomCurve3(arch(.42));
    const beads = new InstancedMesh(keep(new IcosahedronGeometry(.05, 1)), brass, 46), band = new CatmullRomCurve3(arch(.16));
    const up = new Vector3(0, 1, 0), turn = new Quaternion(), out = new Vector3();
    for (let i = 0; i < 41; i++) {
      const p = curve.getPointAt((i + .5) / 41);
      out.set(p.x, Math.max(0, p.y - SPRING) + (p.y > SPRING ? 0 : .22), 0).normalize();
      dummy.position.copy(p); dummy.quaternion.copy(turn.setFromUnitVectors(up, out)); dummy.scale.set(.72, i % 2 ? 1.05 : 1.5, .45); dummy.updateMatrix();
      tongues.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < 46; i++) { dummy.position.copy(band.getPointAt((i + .5) / 46)); dummy.position.z = .05; dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); beads.setMatrixAt(i, dummy.matrix); }
    const crown = lathe([[0, .62], [.03, .5], [.09, .42], [.05, .34], [.16, .24], [.2, .14], [.12, .04], [.2, 0], [0, 0]], brass, 24);
    crown.position.set(0, SPRING + TOP + .30, .02); crown.scale.setScalar(.7);
    icon.add(tongues, beads, crown);

    /* The garland: red japā (name 766, japāpuṣpanibhākṛtiḥ) and jasmine. */
    const count = tv ? 52 : 74, path = new CatmullRomCurve3([
      new Vector3(-W * .99, .35, .2), new Vector3(-W * 1.05, SPRING * .75, .2), ...arch(.13).slice(2, -2).filter((_, i) => i % 4 === 0).map(p => p.setZ(.17)),
      new Vector3(W * 1.05, SPRING * .75, .2), new Vector3(W * .99, .35, .2),
    ]);
    const red = keep(new MeshStandardMaterial({ color: '#c3121f', roughness: .55, side: DoubleSide, emissive: '#3a0308', emissiveIntensity: .7 }));
    const white = keep(new MeshStandardMaterial({ color: '#f3ead2', roughness: .7 }));
    const bloom = bloomGeometry();
    const blooms = new InstancedMesh(bloom, red, count), buds = new InstancedMesh(keep(new IcosahedronGeometry(.058, 0)), white, count * 4);
    let b = 0;
    for (let i = 0; i < count; i++) {
      const p = path.getPointAt(i / (count - 1)), big = i % 3 !== 2;
      dummy.position.copy(p); dummy.rotation.set(chance(i) * .7 - .35, chance(i + 5) * .7 - .35, chance(i + 9) * TAU); dummy.scale.setScalar(big ? 0.17 + chance(i + 2) * .03 : .001); dummy.updateMatrix();
      blooms.setMatrixAt(i, dummy.matrix);
      for (let q = 0; q < 4; q++) {
        dummy.position.set(p.x + (chance(i * 4 + q) - .5) * .2, p.y + (chance(i * 4 + q + 70) - .5) * .13, p.z + (big ? -.03 : .03) + chance(q + i) * .05); dummy.scale.setScalar(big ? .7 : 1.05); dummy.updateMatrix();
        buds.setMatrixAt(b++, dummy.matrix);
      }
    }
    icon.add(blooms, buds);
  }
  function bloomGeometry() {
    const one = petalGeometry(3, 5, .34, .1), at = [], normal = [], index = [];
    const p = one.attributes.position, nrm = one.attributes.normal;
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU, c = Math.cos(a), s = Math.sin(a), off = at.length / 3;
      const put = (list, x, y, z) => list.push(x * c + z * s, z * c - x * s, y); // laid flat, then turned to face +z
      for (let i = 0; i < p.count; i++) { put(at, p.getX(i) * 1.05, p.getY(i), p.getZ(i)); put(normal, nrm.getX(i), nrm.getY(i), nrm.getZ(i)); }
      for (const i of one.index.array) index.push(i + off);
    }
    const g = keep(new BufferGeometry());
    g.setAttribute('position', new Float32BufferAttribute(at, 3));
    g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    g.setIndex(index);
    one.dispose();
    return g;
  }
  facing.add(icon);

  /* Two kuttuviḷakku with five wicks each. */
  const wicks = [], lamps = [];
  {
    const S = .58, profile = [[0, 0], [.80, 0], [.82, .05], [.78, .12], [.66, .16], [.64, .24], [.5, .3], [.34, .4], [.2, .52], [.13, .62], [.2, .68], [.24, .75], [.17, .82], [.1, .9], [.09, 1.05], [.13, 1.12], [.22, 1.2], [.24, 1.28],
      [.16, 1.38], [.09, 1.48], [.085, 1.7], [.12, 1.78], [.2, 1.84], [.2, 1.92], [.12, 1.99], [.09, 2.08], [.1, 2.25], [.16, 2.36], [.25, 2.44], [.25, 2.52], [.15, 2.6], [.1, 2.68], [.13, 2.76], [.24, 2.84], [.42, 2.93], [.62, 3.02], [.7, 3.12], [.6, 3.1], [.2, 3.05],
      [.16, 3.2], [.22, 3.34], [.2, 3.5], [.1, 3.66], [.13, 3.74], [.05, 3.9], [0, 4.06]].map(([x, y]) => [x * S, y * S]);
    const g = lathe(profile, brass, tv ? 24 : 36).geometry;
    for (const side of [-1, 1]) {
      const x = side * 2.02, z = 2.35, y = FLOOR, m = new Mesh(g, brass);
      m.position.set(x, y, z);
      facing.add(m);
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * TAU;
        wicks.push({ x: x + Math.sin(a) * .40, y: y + 3.16 * S, z: z + Math.cos(a) * .40, size: .30, index: (side > 0 ? 6 : 0) + k * .35 });
      }
      const light = new PointLight('#ffb067', 0, 14, 1.5);
      light.position.set(x * .8, y + 3.6 * S, z + .7);
      facing.add(light);
      lamps.push(light);
    }
    for (const x of [-1.95, 1.95]) { // hanging lamps on chains
      const y = EAVE - 1.5, lampOn = lathe([[0, -.16], [.05, -.1], [.03, -.04], [.14, 0], [.23, .08], [.25, .13], [.2, .12], [0, .08]], brass, 20), chain = lathe([[.014, .1], [.014, 1.25]], brass, 5);
      lampOn.position.set(x, y, 2.62); chain.position.set(x, y, 2.62); facing.add(lampOn, chain);
      wicks.push({ x, y: y + .13, z: 2.80, size: .24, index: 4 + x });
    }
    for (let i = 0; i < 10; i++) { const side = i % 2 ? 1 : -1, q = i >> 1; wicks.push({ x: side * .84, y: FLOOR - q * .2 + .06, z: 3.56 + q * .34, size: .15, index: 5 + q * .5 }); } // on the steps
    flames(wicks, false, facing, true);
  }
  /* The hand bell, at the worshipper's left. */
  const bell = new Group();
  {
    const m = lathe([[.30, 0], [.34, 0], [.345, .03], [.29, .1], [.235, .22], [.215, .36], [.15, .46], [.05, .5], [.05, .55], [.075, .6], [.05, .66], [.045, .8], [.07, .88], [.045, .95], [.05, 1.05], [.1, 1.12], [.11, 1.2], [.06, 1.28], [0, 1.34]].map(([x, y]) => [x * .36, y * .36]), brass, 24);
    bell.add(m);
    bell.position.set(-1.18, FLOOR, 2.86);
    facing.add(bell);
  }
  /* Flowers offered at Her feet. The oldest make way. */
  const OFFERED = 60, bloomRed = keep(new MeshStandardMaterial({ color: '#cf1626', roughness: .5, side: DoubleSide, emissive: '#48040c', emissiveIntensity: .8 }));
  const offered = new InstancedMesh(bloomGeometry(), bloomRed, OFFERED), flying = [];
  offered.instanceMatrix.setUsage(DynamicDrawUsage);
  offered.frustumCulled = false;
  offered.count = 0;
  let gifts = 0;
  facing.add(offered);
  seat.add(facing);
  scene.add(seat);

  /* What stands above the water is seen again, dimly, in it. */
  const mirror = seat.clone();
  mirror.scale.y = -1;
  const mirrorFacing = mirror.children.at(-1);
  mirror.traverse(o => { if (o.isLight) o.intensity = 0; });
  for (const o of [...mirrorFacing.children]) if (o.isLight || (o.isInstancedMesh && o.geometry === offered.geometry)) mirrorFacing.remove(o);
  scene.add(mirror);

  /* Flower petals that fall when a hundred is complete. */
  const SHOWER = tv ? 90 : 170;
  const showerStart = { value: -99 };
  {
    const g = keep(new InstancedBufferGeometry()), one = petalGeometry(2, 3, .3, .2);
    g.setAttribute('position', one.attributes.position); g.setIndex(one.index);
    g.instanceCount = SHOWER;
    g.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(Array.from({ length: SHOWER * 4 }, (_, i) => chance(i + 33))), 4));
    const mesh = new Mesh(g, keep(new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false, uniforms: { ...shared, uStart: showerStart },
      vertexShader: `attribute vec4 aSeed;varying float vA,vS;uniform float uTime,uStart;
        void main(){float t=(uTime-uStart-aSeed.x*3.2)/(5.2+aSeed.y*2.4);vA=step(0.,t)*smoothstep(1.,.86,t)*smoothstep(0.,.06,t);vS=aSeed.z;
          float a=uTime*(1.1+aSeed.w)+aSeed.x*30.,b=uTime*(.7+aSeed.y)+aSeed.z*20.;vec3 p=position*vec3(.12,.12,.17);
          p.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.yz;p.xz=mat2(cos(b),-sin(b),sin(b),cos(b))*p.xz;
          float ang=aSeed.y*6.2832,r=4.2+aSeed.w*5.;vec3 at=vec3(sin(ang)*r+sin(uTime*.9+aSeed.z*9.)*.35,mix(9.5,.1,t),cos(ang)*r);
          gl_Position=projectionMatrix*viewMatrix*vec4(at+p,1.);}`,
      fragmentShader: 'varying float vA,vS;void main(){if(vA<.01)discard;gl_FragColor=vec4(mix(vec3(.86,.12,.18),vec3(1.,.62,.60),vS),vA);}',
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    mesh.visible = !calm;
    scene.add(mesh);
  }

  new TextureLoader().load('./' + plan.art, t => {
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    picture.map = keep(t);
    picture.needsUpdate = true;
    draw();
  });

  /* ---------- the devotee's place ---------- */
  let front = 0, alight = 0, kindled = false, voice = 0, azimuth = 0, near = 0, raised = 0, wantRaised = false, wide = true, first = true;
  let look = 0, lookSpeed = 0, held = null, wave = null, hundred = -1, swing = -9, running = false, frame = 0, last = 0, slow = 0, seen = 0, before = 0, settled = false, full = 1, ratio = 1, gone = false;
  const angleAt = n => -((n / plan.per) % 1) * TAU;

  function size() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    wide = w / h > 1.05;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    shared.uScale.value = ratio * (tv ? 1.3 : 1);
    camera.aspect = w / h;
    draw();
  }

  function step(dt, t) {
    const want = read();
    const goal = kindled ? clamp(want.front, 0, total) : 0, gap = goal - front;
    // Near: petal by petal. Far, as when a place is taken up again: a wave of light.
    if (Math.abs(gap) > 14) front += gap * (1 - Math.exp(-dt * 1.5));
    else front += clamp(gap, -40 * dt, 3.4 * dt);
    if (calm) front = goal;
    alight += ((kindled ? 1 : 0) - alight) * (1 - Math.exp(-dt * (calm ? 60 : .95)));
    const loud = want.voice ?? 0;
    voice += (loud - voice) * (1 - Math.exp(-dt / (loud > voice ? .12 : .6)));

    const now = Math.floor((front + .001) / plan.per);
    if (hundred >= 0 && now === hundred + 1 && Math.abs(gap) < 14) { wave = t; showerStart.value = t; }
    hundred = now;
    if (wave !== null) { shared.uWave.value = 1.5 + (t - wave) * 4.2; if (shared.uWave.value > 27) { wave = null; shared.uWave.value = -9; } }

    if (!held) { look += lookSpeed * dt; lookSpeed *= Math.exp(-dt * 2.6); if (Math.abs(lookSpeed) < .02) look *= Math.exp(-dt * .35); }
    const target = calm ? 0 : angleAt(Math.max(0, front - .5));
    const turn = Math.atan2(Math.sin(target - azimuth), Math.cos(target - azimuth));
    azimuth = first ? target : azimuth + turn * (1 - Math.exp(-dt * .55));
    const along = clamp(front / total), pace = first || calm ? 1 : 1 - Math.exp(-dt * .5);
    near += (along - near) * pace;
    raised += ((wantRaised ? 1 : 0) - raised) * (calm ? 1 : 1 - Math.exp(-dt * .85));
    first = false;

    const up = smooth(raised), drift = calm ? 0 : Math.sin(t * .11) * .035;
    const about = azimuth + look + drift;
    const outer = radii[0] + 7.6, inner = wide ? 12.6 : 14.2;
    const arriving = 1 - smooth(alight);
    const away = lerp(lerp(outer, inner, near), wide ? edge * 3.2 : edge * 3.9, up) + (calm ? 0 : arriving * 4);
    const lift = lerp((wide ? lerp(.20, .22, near) : lerp(.29, .27, near)) + arriving * -.05, 1.06, up);
    const flat = Math.cos(lift) * away;
    camera.fov = wide ? 36 : 50;
    camera.position.set(Math.sin(about) * flat, 1.7 + Math.sin(lift) * away, Math.cos(about) * flat);
    camera.lookAt(0, lerp(wide ? lerp(4.1, 3.4, near) : lerp(3.5, 3.1, near), .2, up), 0);
    const w = host.clientWidth, h = host.clientHeight;
    // Text takes the left of a wide screen and the foot of a tall one.
    camera.setViewOffset(w, h, wide ? -w * lerp(.20, .16, up) : 0, wide ? 0 : h * lerp(.215, .20, up), w, h);
    camera.updateProjectionMatrix();

    facing.rotation.y = mirrorFacing.rotation.y = about;
        const glow = smooth(alight * 1.15), breath = glow * (.84 + .16 * voice + .06 * along);
    picture.color.setRGB(breath, breath * .955, breath * .87);
    for (const light of lamps) light.intensity = glow * (24 + 5 * voice + (calm ? 0 : Math.sin(t * 9 + light.position.x) * .6));
    hemi.intensity = .55 + glow * .25 + along * .75;
    scene.environmentIntensity = .10 + glow * .62;
    shared.uTime.value = t;
    shared.uFront.value = front;
    shared.uVoice.value = calm ? .4 * glow : voice;
    shared.uAlight.value = alight;
    water.material.uniforms.uEye.value.copy(camera.position);

    const rung = t - swing;
    bell.rotation.z = rung < 1.9 && !calm ? Math.sin(rung * 13) * .34 * smooth(rung * 5) * (1 - smooth(rung / 1.9)) : 0;
    bell.position.y = FLOOR + (rung < 1.9 && !calm ? smooth(rung * 4) * (1 - smooth((rung - 1.3) / .6)) * .42 : 0);
    fly(t);
  }

  function fly(t) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], k = calm ? 1 : clamp((t - f.from) / 1.5);
      if (t < f.from && !calm) continue;
      const e = smooth(k);
      dummy.position.set(lerp(f.x0, f.x, e), lerp(1.6, f.y, e) + Math.sin(k * Math.PI) * 1.3, lerp(9, f.z, e));
      dummy.rotation.set(-1.1 + (1 - e) * 5, (1 - e) * 3, f.turn);
      dummy.scale.setScalar(.19 * smooth(k * 6));
      dummy.updateMatrix();
      offered.setMatrixAt(f.slot, dummy.matrix);
      if (k >= 1) flying.splice(i, 1);
    }
    offered.instanceMatrix.needsUpdate = true;
  }

  function draw() { if (!gone) renderer.render(scene, camera); }

  const clock0 = performance.now();
  function loop(stamp) {
    if (!running) return;
    frame = requestAnimationFrame(loop);
    const dt = Math.min(.1, (stamp - last) / 1000 || .016);
    if (calm && stamp - last < 90) return;
    last = stamp;
    step(dt, (stamp - clock0) / 1000);
    draw();
    // A screen that cannot keep up is given fewer pixels, never fewer lamps.
    if (calm || document.hidden) return;
    seen++; slow += dt;
    if (seen < 45) return;
    const pace = slow / seen;
    seen = slow = 0;
    if (settled) return;
    if (before && pace > before * .92) { ratio = Math.min(full, ratio / .8); settled = true; size(); } // fewer pixels did not help
    else if (pace > .026 && ratio > full * .5) { before = pace; ratio *= .8; size(); }
    else before = 0;
  }
  const start = () => { if (!running && !gone) { running = true; last = performance.now(); frame = requestAnimationFrame(loop); } };
  const stop = () => { running = false; cancelAnimationFrame(frame); };

  /* Drag to look around Her. The view comes back by itself. */
  const down = e => { if (e.target.closest('button, a, select, input')) return; held = { x: e.clientX, look, t: e.timeStamp }; lookSpeed = 0; };
  const move = e => {
    if (!held) return;
    const next = held.look - (e.clientX - held.x) / host.clientWidth * 2.6;
    lookSpeed = (next - look) / Math.max(.008, (e.timeStamp - held.t) / 1000);
    held.t = e.timeStamp; look = next;
  };
  const up = () => { held = null; lookSpeed = clamp(lookSpeed, -2.4, 2.4); };
  host.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  const watch = new ResizeObserver(size);
  const failed = e => { e.preventDefault(); stop(); gone = true; lost?.(); };
  canvas.addEventListener('webglcontextlost', failed);
  ratio = full = Math.min(tv ? 1.5 : 2, window.devicePixelRatio || 1);
  watch.observe(host);
  size();

  return {
    total, start, stop,
    kindle(instant) { kindled = true; if (instant) alight = 1; },
    get kindled() { return kindled; },
    raise(on) { wantRaised = on; },
    ring() { swing = (performance.now() - clock0) / 1000; },
    offer(count = 5) {
      const t = (performance.now() - clock0) / 1000;
      for (let i = 0; i < count; i++) {
        const slot = gifts++ % OFFERED, a = (chance(gifts * 3) - .5) * 1.15, low = false, r = 2.12 + chance(gifts * 7) * .62;
        offered.count = Math.min(OFFERED, Math.max(offered.count, slot + 1));
        for (let f = flying.length - 1; f >= 0; f--) if (flying[f].slot === slot) flying.splice(f, 1);
        dummy.position.set(0, -9, 0); dummy.scale.setScalar(.0001); dummy.updateMatrix(); offered.setMatrixAt(slot, dummy.matrix);
        flying.push({ slot, from: t + i * .11, x0: (chance(gifts * 5) - .5) * 2.2, x: Math.sin(a) * r, z: Math.cos(a) * r, y: FLOOR + .06, turn: chance(gifts * 11) * TAU });
      }
    },
    praise() { const t = (performance.now() - clock0) / 1000; wave = t; showerStart.value = t; },
    /** The middle of Her picture on the screen, in CSS pixels, and a radius that goes round it. */
    where() {
      const mid = icon.localToWorld(new Vector3(0, (SPRING + TOP) * .5, 0)).project(camera), top = icon.localToWorld(new Vector3(0, SPRING + TOP, 0)).project(camera);
      const w = host.clientWidth, h = host.clientHeight, x = (mid.x + 1) / 2 * w, y = (1 - mid.y) / 2 * h;
      return { x, y, r: Math.min(Math.abs(mid.y - top.y) / 2 * h * 1.12, w - x - 34) };
    },
    state: () => ({ front, alight, azimuth, raised, near, ratio, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      stop(); gone = true; watch.disconnect();
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      canvas.removeEventListener('webglcontextlost', failed);
      for (const thing of trash) thing.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
