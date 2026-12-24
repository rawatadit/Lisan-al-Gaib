// Film pipeline: HDR frame, bloom, sun shafts, tone curve, grain.
import * as THREE from 'three';
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(renderer, low) {
    this.r = renderer; this.samples = low ? 2 : 4; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    const M = (u, f, x) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: 'varying vec2 v; ' + f, depthTest: false, depthWrite: false, ...x });
    const V2 = () => new THREE.Vector2();
    this.down = M({ t: null, px: V2(), cut: 0 }, `uniform sampler2D t; uniform vec2 px; uniform float cut; void main(){ vec3 c=texture2D(t,v).rgb*4.; c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb; c/=8.; c=min(c,vec3(40.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*max(0.,l-cut)/max(l,1e-4),1.); }`);
    this.up = M({ t: null, px: V2() }, `uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.7854; c+=texture2D(t,v+px*vec2(cos(a),sin(a))*1.6).rgb; } gl_FragColor=vec4(c/8.*.72,1.); }`, { blending: THREE.AdditiveBlending, transparent: true });
    this.ray = M({ t: null, sun: V2(), k: 0 }, `uniform sampler2D t; uniform vec2 sun; uniform float k; void main(){ vec2 d=(sun-v)/26.; vec2 p=v+d*fract(sin(dot(v,vec2(12.99,78.23)))*43758.5); vec3 c=vec3(0.); float w=1.; for(int i=0;i<26;i++){ c+=min(texture2D(t,p).rgb,vec3(9.))*w; w*=.95; p+=d; } gl_FragColor=vec4(c/26.*k,1.); }`);
    this.out = M({ t: null, b: null, s: null, ex: 1, time: 0, hurt: 0 }, `uniform sampler2D t,b,s; uniform float ex,time,hurt;
      vec3 aces(vec3 x){ const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),c=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(c*x,0.,1.); }
      void main(){ vec2 q=v-.5; float e=dot(q,q); vec3 c=texture2D(t,v).rgb; c.r=mix(c.r,texture2D(t,v-q*.0016).r,.8); c.b=mix(c.b,texture2D(t,v+q*.0016).b,.8);
        c+=texture2D(b,v).rgb*.085+texture2D(s,v).rgb*.16; c*=ex*1.5*(1.-e*.62); c=aces(c); float l=dot(c,vec3(.21,.72,.07)); c=mix(vec3(l),c,1.08); c=mix(c,c*c*(3.-2.*c),.16);
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-4)),vec3(1./2.4))-.055,step(.0031308,c)); c+=(fract(sin(dot(v*917.+time,vec2(12.99,78.23)))*43758.5)-.5)*.022; gl_FragColor=vec4(c,1.); }`);
  }
  size(w, h) {
    this.main?.dispose(); this.mips?.forEach(m => m.dispose()); this.rays?.dispose(); w = Math.max(2, w | 0); h = Math.max(2, h | 0); const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples }); this.mips = []; for (let i = 1; i < 7; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), o)); this.rays = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), o);
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, cam, sunDir, exposure, night, time) {
    const r = this.r, auto = r.autoClear; r.setRenderTarget(this.main); r.autoClear = true; r.render(scene, cam); r.autoClear = false; r.shadowMap.autoUpdate = false;
    let src = this.main; this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.cut.value = i ? 0 : 0.95; this.pass(this.down, m); src = m; });
    const p = cam.position.clone().addScaledVector(sunDir, 500).project(cam), f = new THREE.Vector3(); cam.getWorldDirection(f); const face = Math.max(0, f.dot(sunDir)), u = this.ray.uniforms; u.t.value = this.mips[2].texture; u.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); u.k.value = face > 0.15 ? face * face * (1 - night) : 0; this.pass(this.ray, this.rays);
    for (let i = this.mips.length - 1; i > 0; i--) { const q = this.up.uniforms; q.t.value = this.mips[i].texture; q.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.up, this.mips[i - 1]); }
    const o = this.out.uniforms; o.t.value = this.main.texture; o.b.value = this.mips[0].texture; o.s.value = this.rays.texture; o.ex.value = exposure; o.time.value = time % 10; this.pass(this.out, null); r.autoClear = auto; r.shadowMap.autoUpdate = true;
  }
}
