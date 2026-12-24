// Shared light, air and texture code. Every surface is a PBR material passed through wire().
import * as THREE from 'three';
export const V = (x, y, z) => new THREE.Vector3(x, y, z), C = (...h) => new THREE.Color(...h);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const val = v => ({ value: v });
export const U = { uTime: val(0), uTop: val(C()), uLow: val(C()), uSun: val(C()), uAmb: val(C()), uGround: val(C()), uSunDir: val(V(0, 1, 0)), uLightDir: val(V(0, 1, 0)), uNight: val(0), uMist: val(0.0037), uWind: val(new THREE.Vector2(1, 0)),
  uShade: val(null), uHalf: val(350), tRipple: val(null), tGrain: val(null), tRock: val(null), tHide: val(null), tPuff: val(null) };

export function loadTextures(aniso) {
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 150, 255]), 1, 1); flat.needsUpdate = true;
  for (const [k, f] of [['tRipple', 'ripple'], ['tGrain', 'grain'], ['tRock', 'rock'], ['tHide', 'hide'], ['tPuff', 'puff']]) {
    U[k].value = flat;
    new THREE.TextureLoader().load(new URL(`../tex/${f}.jpg`, import.meta.url).href, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; U[k].value = t; }, undefined, () => {}); // without it the surface is just plainer
  }
}
export const AIR = `
  uniform vec3 uTop,uLow,uSun,uSunDir,uLightDir,uAmb,uGround; uniform float uNight,uTime,uMist;
  vec3 haze(vec3 v){ float s=max(dot(normalize(v.xz+1e-5),normalize(uSunDir.xz)),0.); return mix(uLow*(.72+.28*s),uSun,pow(s,5.)*.16*(1.-uNight)); }
  vec3 air(vec3 v){ float y=max(v.y,0.),s=max(dot(v,uSunDir),0.); vec3 c=mix(haze(v),uTop,1.-exp(-y*4.2)); return c+uSun*(pow(s,9.)*.035+pow(s,70.)*.1+pow(s,700.)*.5)*(1.-uNight); }
  vec3 fogged(vec3 c,vec3 p,vec3 eye){ vec3 r=p-eye; float d=length(r),low=exp(-max(min(p.y,eye.y)-8.,0.)*.02); return mix(c,haze(r/d),1.-exp(-pow(d*uMist*low,1.35))); }`;
export const NOISE = `
  float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+17.; a*=.5; } return s; }`;
const TRI = `
  uniform sampler2D tRipple,tGrain,tRock,tHide; uniform vec2 uWind; uniform sampler2D uShade; uniform float uHalf;
  vec4 tri(sampler2D t,vec3 p,vec3 n,float k){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; vec3 a=texture2D(t,p.zy*k).xyz,b=texture2D(t,p.xz*k+.37).xyz,c=texture2D(t,p.xy*k+.71).xyz; a.xy=a.xy*2.-1.; b.xy=b.xy*2.-1.; c.xy=c.xy*2.-1.;
    return vec4(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z,a.z*w.x+b.z*w.y+c.z*w.z); }`;

// surf runs once per pixel with: wn (world normal), cav (ambient occlusion), diffuseColor, roughnessFactor, metalnessFactor, glow.
export function wire(mat, o = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms);
    s.vertexShader = `varying vec3 vWp;\n${o.vpars || ''}\n` + s.vertexShader.replace('#include <beginnormal_vertex>', o.normal || '#include <beginnormal_vertex>').replace('#include <begin_vertex>', o.vertex || '#include <begin_vertex>')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          q=instanceMatrix*q;
        #endif
        vWp=(modelMatrix*q).xyz; }`);
    let lights = THREE.ShaderChunk.lights_fragment_begin;
    if (o.sun) lights = lights.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=${o.sun};`);
  else if (o.land) lights = lights.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=texture2D(uShade,(vWp.xz+uHalf)/(2.*uHalf)).r;');
    s.fragmentShader = `varying vec3 vWp;\n${AIR}${NOISE}${TRI}\n${o.fpars || ''}\n` + s.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 wn=inverseTransformDirection(normal,viewMatrix), glow=vec3(0.); float cav=1.;
        { ${o.surf || ''} } normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=glow;')
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=cav; reflectedLight.indirectSpecular*=cav;')
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=fogged(gl_FragColor.rgb,vWp,cameraPosition);');
  };
  mat.customProgramCacheKey = () => JSON.stringify([o.vpars, o.normal, o.vertex, o.fpars, o.surf, !!o.land, o.sun]);
  return mat;
}
export const std = (color, rough = 0.85, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
// Everyday materials. Object-space triplanar would swim on moving things, so these use world space only when still.
export const cloth = (color, extra) => wire(std(color, 0.95, 0, { side: THREE.DoubleSide, ...extra }), { vpars: 'varying vec3 vO;', vertex: '#include <begin_vertex>\n vO=position;', fpars: 'varying vec3 vO;', surf: `vec4 g=tri(tGrain,vO,normalize(cross(dFdx(vO),dFdy(vO))+1e-6),1.4); wn=normalize(wn+g.xyz*.22); diffuseColor.rgb*=.72+.5*g.w; float d=tri(tRock,vO,vec3(.577),.35).w; diffuseColor.rgb*=.7+.5*d;`, land: true });
export const metal = (color, rough = 0.42, m = 0.75) => wire(std(color, rough, m), { vpars: 'varying vec3 vO,vOn;', vertex: '#include <begin_vertex>\n vO=position; vOn=normal;', fpars: 'varying vec3 vO,vOn;', surf: `vec4 r=tri(tRock,vO,normalize(vOn),.13),g=tri(tGrain,vO,normalize(vOn),.9); float worn=smoothstep(.95,1.15,r.w+(g.w-.5)*.6),dust=smoothstep(.35,1.,wn.y)*.5; wn=normalize(wn+r.xyz*.03+g.xyz*.03); diffuseColor.rgb=mix(diffuseColor.rgb*(.7+.3*g.w+.25*smoothstep(.1,.7,r.w)),vec3(.36,.31,.26),worn*.22); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.29,.165),dust); roughnessFactor=mix(roughnessFactor+(g.w-.5)*.3,.95,dust); metalnessFactor*=1.-dust;`, land: true });
export function noise3(x, y, z) { // value noise for sculpting geometry
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, s = t => t * t * (3 - 2 * t), H = (a, b, c) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2147483647 - 1640531535) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }, u = s(f), v = s(g), w = s(h);
  return lerp(lerp(lerp(H(i, j, k), H(i + 1, j, k), u), lerp(H(i, j + 1, k), H(i + 1, j + 1, k), u), v), lerp(lerp(H(i, j, k + 1), H(i + 1, j, k + 1), u), lerp(H(i, j + 1, k + 1), H(i + 1, j + 1, k + 1), u), v), w);
}
// A smooth surface from a function of (u, v), both 0..1.
export function surface(nu, nv, f, attrs) {
  const g = new THREE.BufferGeometry(), p = [], uv = [], ix = [], ex = {}; for (const k in attrs) ex[k] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; p.push(...f(u, v)); uv.push(u, v); for (const k in attrs) ex[k].push(attrs[k](u, v)); if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); for (const k in ex) g.setAttribute(k, new THREE.Float32BufferAttribute(ex[k], 1)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// Averages normals across the joining edge of a closed surface.
export function weld(g, nu, nv) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } return g; }
export function join(list) { // same attributes, all indexed
  const g = new THREE.BufferGeometry(), ix = []; let base = 0; const names = Object.keys(list[0].attributes), out = Object.fromEntries(names.map(n => [n, []]));
  for (const q of list) { for (const n of names) { const a = q.attributes[n].array; for (let i = 0; i < a.length; i++) out[n].push(a[i]); } for (const i of q.index.array) ix.push(i + base); base += q.attributes.position.count; }
  for (const n of names) g.setAttribute(n, new THREE.Float32BufferAttribute(out[n], list[0].attributes[n].itemSize)); g.setIndex(ix); return g;
}
