// Runs story levels 4 and up on the game's own canvas: loading, title card, pause, captions, checkpoints, end card, next level.
//
// A level is a class, default export of js/<folder>/index.js:
//   constructor(ctx)      keep ctx, build nothing heavy
//   async load()          optional: build the scene, fetch models. The screen is dark until it resolves
//   start()               the player can see and play from here
//   tick(dt)              advance and draw one frame. Not called while paused
//   resize(w, h)          optional: called after load and on every resize
//   pause(on)             optional
//   stop()                dispose your own geometry, materials, textures and targets. Never the renderer
//   keys, touchKeys       optional HTML strings for the pause screen
//   card = false          optional: no title card, when the level opens with its own
//
// ctx gives you:
//   view        the game's View: view.r (the ONE WebGLRenderer, do not make another), view.post, view.scene, view.cam ...
//               Make your own THREE.Scene and camera and draw them with view.post.render(), or reuse view's.
//   root        an empty full-screen div for your HTML. It ignores the pointer except on buttons, links and inputs.
//               Prefix every id and CSS rule with your level (#lv5 ...). It is removed for you.
//   canvas, touch, calm, story, audio, checkpoint (what you last saved with check(), or null)
//   listen(target, type, fn, opts)    addEventListener that is removed for you
//   toast(text, kind, secs)           kind: '' | 'good' | 'bad'
//   say(who, text, secs)              one caption line at the bottom. say() clears it
//   fade(to, secs)                    0 clear, 1 dark. Returns a promise
//   check(data)                       save a checkpoint
//   done(result)  see saga.js complete(), plus { title, text, stats: [[value, label], ...] } for the end card
//   fail({ title, text })             card with Try again, which makes a new instance with your checkpoint
//
// play(id, solo) with solo = { id, name, line } plays a level by itself, outside the campaign: nothing is written to the story,
// checkpoints last only until the player leaves, and the end card offers the same level again.
import * as S from './saga.js';
import * as audio from './audio.js';
import { store } from './save.js';
import { U } from './gl.js';

const LOAD = {
  4: () => import('./duel/index.js'),
  5: () => import('./trust/index.js'),
  6: () => import('./ride/six.js'),
  7: () => import('./ride/seven.js'),
  8: () => import('./clans/index.js'),
  9: () => import('./war/index.js'),
};
export const built = id => id <= 3 || !!LOAD[id];

const HTML = `<div id="lvroot"></div><div id="lvui"><div id="lvcard"><b></b><h1></h1><p></p></div><p id="lvtoast" role="status"></p><p id="lvsay"></p><div id="lvcorner"><button id="lvmute" type="button">Sound</button><button id="lvpauseBtn" type="button">Pause</button></div></div>
<div id="lvfade"></div><div id="lvpause" class="lvbox" hidden><div><h2>Paused</h2><p id="lvkeys"></p><button class="hot" id="lvresume" type="button">Keep going</button><button id="lvagain" type="button">Start the level again</button><button id="lvquit" type="button">Leave to the home screen</button></div></div>
<div id="lvend" class="lvbox" hidden><div><h2></h2><p class="t"></p><div class="n"></div><p class="l"></p><button class="hot" type="button"></button><button id="lvredo" type="button">Play it again</button><button id="lvcamp" type="button">Home screen</button></div></div>`;
const $ = id => document.getElementById(id), body = document.body, clone = v => v?.clone && !v.isTexture ? v.clone() : v;

export class Levels {
  // hooks: { play(id) for levels 1 to 3, home() when a level is left, mute(), finished(mode, result) for a level played by itself }
  constructor(view, hooks) {
    this.view = view; this.hooks = hooks; this.on = false; this.live = false; this.paused = false; body.insertAdjacentHTML('beforeend', HTML); this.touch = matchMedia('(pointer:coarse)').matches;
    $('lvresume').onclick = () => this.pause(false); $('lvpauseBtn').onclick = () => { $('lvpauseBtn').blur(); this.pause(true); }; $('lvagain').onclick = () => { if (this.solo) this.mark = null; else delete S.story.check[this.id]; this.play(this.id, this.solo); }; $('lvquit').onclick = $('lvcamp').onclick = () => this.leave(); $('lvredo').onclick = () => this.play(this.id, this.solo); $('lvmute').onclick = () => { $('lvmute').blur(); hooks.mute?.(); };
    addEventListener('keydown', e => { if (this.live && !e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); this.pause(!this.paused); } });
    addEventListener('blur', () => this.pause(true)); document.addEventListener('visibilitychange', () => document.hidden && this.pause(true)); addEventListener('resize', () => this.size());
  }
  size() { if (this.on && this.lv) { this.view.resize(innerWidth, innerHeight); this.lv.resize?.(innerWidth, innerHeight); } }
  fade(to, secs = 0.5) { const f = $('lvfade'); f.style.transition = `opacity ${secs}s`; f.offsetWidth; f.style.opacity = to; return new Promise(r => setTimeout(r, secs * 1000)); }
  toast(text, kind = '', secs = 2.2) { const t = $('lvtoast'); t.textContent = text; t.className = 'on ' + kind; this.toastT = secs; }
  say(who, text, secs = 3.5) { const p = $('lvsay'); p.textContent = ''; if (who && text) { const b = document.createElement('b'); b.textContent = who; p.append(b, ' ' + text); } else if (text) p.textContent = text; p.className = text ? 'on' : ''; this.sayT = secs; }
  async play(id, solo = null) {
    if (id <= 3) { if (this.on) this.close(); return this.hooks.play(id); }
    if (this.busy) return; this.busy = true; audio.start(); const L = S.level(id); body.classList.add('level'); body.classList.toggle('touch', this.touch); $('lvpause').hidden = $('lvend').hidden = true; await this.fade(1, this.on ? 0.3 : 0.6); this.close(); this.on = true; this.id = id; if (this.solo !== solo) this.mark = null; this.solo = solo; body.classList.add('level'); body.classList.toggle('touch', this.touch);
    this.keep = Object.fromEntries(Object.entries(U).filter(([k]) => !/^t[A-Z]/.test(k)).map(([k, u]) => [k, clone(u.value)])); this.off = []; const say = this.say.bind(this), root = document.createElement('div'); root.id = 'lv' + id; root.className = 'lv'; $('lvroot').append(root);
    const c = $('lvcard'); c.children[0].textContent = solo ? '' : `Level ${id}`; c.children[1].textContent = (solo || L).name; c.children[2].textContent = (solo || L).line; c.className = '';
    try {
      const { default: Level } = await LOAD[id](); const lv = new Level({ view: this.view, root, canvas: this.view.r.domElement, touch: this.touch, calm: this.view.calm, story: S, audio, checkpoint: (solo ? this.mark : S.story.check[id]) || null,
        listen: (t, type, fn, o) => { t.addEventListener(type, fn, o); this.off.push(() => t.removeEventListener(type, fn, o)); }, toast: this.toast.bind(this), say, fade: this.fade.bind(this), check: d => { if (solo) this.mark = d; else { S.story.check[id] = d; store(); } }, done: r => this.done(r), fail: r => this.fail(r) });
      c.className = 'on'; await lv.load?.(); this.lv = lv; this.size(); lv.start(); this.live = true; if (lv.card === false) c.className = ''; this.fade(0, 0.9); setTimeout(() => c.className = '', 2600);
    } catch (e) { console.error(e); c.className = ''; this.end('This level did not load', 'Check your connection, then try again.', [], '', 'Try again', () => this.play(id, solo)); }
    this.busy = false;
  }
  pause(v) { if (!this.live || this.paused === v) return; this.paused = v; $('lvpause').hidden = !v; $('lvkeys').innerHTML = (this.touch ? this.lv.touchKeys : this.lv.keys) || ''; this.lv.pause?.(v); if (v) $('lvresume').focus(); }
  tick(dt) { if (!this.lv || this.paused) return; if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('lvtoast').className = ''; if (this.sayT > 0 && (this.sayT -= dt) <= 0) $('lvsay').className = ''; this.lv.tick(dt); }
  end(title, text, stats, legend, label, go, again) { this.live = false; $('lvtoast').className = $('lvsay').className = ''; const e = $('lvend'), d = e.firstElementChild.children; d[0].textContent = title; d[1].textContent = text || ''; d[2].replaceChildren(...stats.map(([v, l]) => { const x = document.createElement('div'), b = document.createElement('b'); b.textContent = v; x.append(b, l); return x; })); d[3].textContent = legend; d[4].textContent = label; d[4].onclick = go; $('lvredo').hidden = !again; e.hidden = false; $('lvfade').style.opacity = 0; d[4].focus({ preventScroll: true }); }
  done(r = {}) {
    if (!this.live) return; if (this.solo) { this.mark = null; this.hooks.finished?.(this.solo.id, r); this.end(r.title || this.solo.name, r.text, r.stats || [], '', 'Play again', () => this.play(this.id, this.solo)); $('lvcamp').hidden = false; return; }
    S.complete(this.id, r); this.card(this.id, r);
  }
  // Also used for level 3, which ends outside this file.
  card(id, r) { const n = S.level(id + 1), go = n && built(n.id); this.id = id; this.solo = null; body.classList.add('level'); this.on = true; const stats = [...(r.stats || [])]; if (r.trust) stats.push([(r.trust > 0 ? '+' : '') + r.trust, 'trust']); if (r.water) stats.push([(r.water > 0 ? '+' : '') + r.water, 'litres of water']); if (r.spice) stats.push(['+' + r.spice, 'spice']); this.end(r.title || S.level(id).name, r.text, stats, r.legend ? `They tell it like this: ${r.legend.told}` : '', go ? `Next: ${n.name}` : 'Home screen', go ? () => this.play(n.id) : () => this.leave(), true); $('lvcamp').hidden = !go; }
  fail({ title = 'The desert wins', text = '' } = {}) { if (!this.live) return; this.end(title, text, [], '', 'Try again', () => this.play(this.id, this.solo)); $('lvcamp').hidden = false; }
  close() { this.live = false; this.paused = false; this.off?.forEach(f => f()); this.off = []; try { this.lv?.stop(); } catch (e) { console.error(e); } this.lv = null; $('lvroot').replaceChildren(); if (this.keep) for (const k in this.keep) U[k].value = this.keep[k]; this.keep = null; $('lvpause').hidden = $('lvend').hidden = true; $('lvtoast').className = $('lvsay').className = ''; this.on = false; body.classList.remove('level', 'touch'); }
  async leave() { await this.fade(1, 0.35); this.close(); this.solo = this.mark = null; this.hooks.home(); this.fade(0, 0.6); }
}
