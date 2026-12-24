// Sky, sun, moons, clouds, and the light they throw on everything.
import * as THREE from 'three';
import { U, AIR, NOISE, V, C, clamp, lerp } from './gl.js';
const K = [ // linear light: afternoon, golden hour, sunset, dusk, night
  { at: 0, top: [.075, .17, .36], low: [.74, .6, .44], sun: [1, .83, .6], power: 9.5, ex: 0.95 },
  { at: 0.45, top: [.075, .13, .28], low: [.82, .53, .3], sun: [1, .66, .36], power: 9, ex: 1 },
  { at: 0.8, top: [.06, .075, .19], low: [.8, .32, .15], sun: [1, .4, .15], power: 6.5, ex: 1.35 },
  { at: 1, top: [.02, .028, .085], low: [.26, .1, .1], sun: [.55, .42, .55], power: 1.1, ex: 1.6 },
  { at: 1.25, top: [.006, .011, .032], low: [.032, .04, .075], sun: [.42, .55, .9], power: 1.25, ex: 2.1 },
];
export class Sky {
  constructor(scene, renderer, low) {
    const frag = env => `varying vec3 d; ${AIR}${NOISE}
      float disc(vec3 v,vec3 c,float r){ return smoothstep(r,r*.965,acos(clamp(dot(v,c),-1.,1.))); }
      vec3 moon(vec3 c,vec3 v,vec3 m,float r,vec3 tint){ float k=disc(v,m,r); if(k<=0.) return c; vec3 x=normalize(cross(m,vec3(0.,1.,0.))),y=cross(x,m); vec2 p=vec2(dot(v,x),dot(v,y))/sin(r); float z=sqrt(max(0.,1.-dot(p,p))); vec3 n=normalize(p.x*x+p.y*y-z*m);
        float maria=fbm(p*2.6+r*90.),pit=fbm(p*9.+3.),l=smoothstep(-.05,.9,dot(n,normalize(vec3(.75,.25,-.62)))); return mix(c,c*.55+tint*(.35+.75*maria)*(.75+.5*pit)*l*(.22+.5*uNight),k); }
      void main(){ vec3 v=normalize(d); float y=v.y; vec3 c=air(v);
        ${env ? 'c=mix(c,uGround,smoothstep(.0,-.12,y));' : `
        vec3 g=floor(v*230.),q=fract(v*230.)-.5; float st=fract(sin(dot(g,vec3(17.1,71.7,43.3)))*43758.5); c+=smoothstep(.45,.05,length(q))*step(.9966,st)*fract(st*7919.)*uNight*smoothstep(.02,.35,y)*.5;
        float mw=fbm(vec2(atan(v.x,v.z)*3.,y*5.)+4.); c+=vec3(.05,.055,.085)*uNight*pow(max(0.,1.-abs(dot(v,normalize(vec3(.6,.25,.5))))*2.2),2.)*mw*mw*1.4;
        c=moon(c,v,normalize(vec3(-.55,.42,.7)),.07,vec3(1.,.83,.66)); c=moon(c,v,normalize(vec3(-.3,.58,.75)),.021,vec3(.75,.9,1.));
        if(y>.015){ vec2 p=v.xz/(y+.14); float wisps=fbm(vec2(p.x*.55+p.y*.3,p.y*2.1-p.x*.9)+vec2(uTime*.004,0.)+2.4*fbm(p*.45)); float a=smoothstep(.5,.86,wisps)*smoothstep(.015,.2,y)*.6; float s=max(dot(v,uSunDir),0.); vec3 lit=mix(uLow*1.05+uTop*.6,uSun,.1+.5*pow(s,5.)); c=mix(c,lit*(1.-uNight*.5),a*(1.-uNight*.65)); }
        c+=uSun*46.*disc(v,uSunDir,.0165)*(1.-uNight)*smoothstep(-.03,.0,y);`}
        gl_FragColor=vec4(c,1.); }`;
    const mat = env => new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: frag(env) });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 48, 32), mat(false)); this.dome.frustumCulled = false; this.dome.renderOrder = -1; scene.add(this.dome);
    this.scene = scene; this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), mat(true))); this.pm = new THREE.PMREMGenerator(renderer); this.envDay = -9;
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 8), s = sun.shadow, b = 58; sun.castShadow = true; s.mapSize.setScalar(low ? 1024 : 2048); Object.assign(s.camera, { left: -b, right: b, top: b, bottom: -b, near: 10, far: 320 }); s.bias = -0.0004; s.normalBias = 0.12; s.radius = 2.5; scene.add(sun, sun.target);
  }
  set(day, focus) {
    let i = 0; while (i < K.length - 2 && day > K[i + 1].at) i++; const a = K[i], b = K[i + 1], t = clamp((day - a.at) / (b.at - a.at)), mixc = (o, k) => o.setRGB(...a[k].map((x, n) => lerp(x, b[k][n], t)));
    const night = clamp((day - 0.84) / 0.24), power = lerp(a.power, b.power, t); U.uNight.value = night; mixc(U.uTop.value, 'top'); mixc(U.uLow.value, 'low'); mixc(this.sun.color, 'sun'); this.sun.intensity = power; U.uSun.value.copy(this.sun.color).multiplyScalar(power / 3.2); this.exposure = lerp(a.ex, b.ex, t);
    const el = lerp(0.36, -0.07, Math.min(1, day / 1.02)), dir = U.uSunDir.value.set(0.97, 0, 0.24).normalize().multiplyScalar(Math.cos(el)); dir.y = Math.sin(el);
    const L = U.uLightDir.value; if (day < 0.97) { L.copy(dir); L.y = Math.max(L.y, 0.075); } else L.set(-0.55, 0.6, 0.6); L.normalize();
    U.uAmb.value.copy(U.uTop.value).lerp(U.uLow.value, 0.45); U.uGround.value.setRGB(.5, .32, .185).multiply(U.uAmb.value.clone().multiplyScalar(1).add(this.sun.color.clone().multiplyScalar(power * Math.max(0.05, L.y) / 3.14)));
    const q = 2 * 58 / this.sun.shadow.mapSize.x * 8, fx = Math.round(focus.x / q) * q, fz = Math.round(focus.z / q) * q; this.sun.target.position.set(fx, focus.y, fz); this.sun.position.copy(this.sun.target.position).addScaledVector(L, 160);
    if (Math.abs(day - this.envDay) > 0.035) { this.envDay = day; const old = this.env; this.env = this.pm.fromScene(this.envScene, 0, 1, 100); this.scene.environment = this.env.texture; old?.dispose(); }
  }
}
