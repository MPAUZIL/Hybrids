/**
 * The beach of step B2: a looping film with four sentences written in the sand.
 * Three layers: a fixed video of one quiet wave (public/phase-b/beach.mp4, made once with Gemini Omni),
 * the sky, sun and light, and the writing. The last two are drawn here in real time, so the texts
 * and the light can change without a new video. A new beach, camera angle or wave needs
 * a new video and a new beach-front.bin (where the edge of the wave is at every moment).
 */
import { DEFAULT_SETTINGS, type Settings } from "../settings-defaults";

/** The film can write in these languages. The app uses English until it has one way to manage languages for all its texts. */
export type BeachLanguage = "en" | "he" | "ar";

/** The four sentences, one per line in the settings. A missing line keeps its default; extra lines join the last sentence. */
export function beachSentences(t: Settings["phaseB"]): string[] {
  const split = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
  const lines = split(t.b2Sentences);
  return split(DEFAULT_SETTINGS.phaseB.b2Sentences).map((d, i) => (i === 3 ? lines.slice(3).join(" ") : lines[i]) || d);
}

const VIDEO = "/phase-b/beach.mp4";
const FRONT = "/phase-b/beach-front.bin";
const FONTS = "https://fonts.googleapis.com/css2?family=Playpen+Sans:wght@300&family=Playpen+Sans+Hebrew:wght@300&family=Playpen+Sans+Arabic:wght@300&display=block";
const FONT: Record<BeachLanguage, [family: string, scale: number, sample: string]> = {
  en: ["'Playpen Sans'", 1, "a"],
  he: ["'Playpen Sans Hebrew'", 0.9, "א"],
  ar: ["'Playpen Sans Arabic'", 0.86, "ع"],
};
const W = 1920;
const H = 1080;

/** When each wave starts (one per sentence), the length of the loop, how long two waves blend, the speed of the clip. */
const FILM = { waves: [0, 9.5, 19, 28.5], loop: 42, blend: 1.1, rate: 0.96, clipEnd: 9.95 };
/** The film opens as wave 1 uncovers sentence 1. */
const OPENING = 5;
/** The question can be read from here on. */
export const QUESTION_AT = 35;
/** Sunsets: 7 s each at first, 3 s at the fastest (second 20), then slower until the sun stands still, half set. */
const SUN = { fastestAt: 20, stillAt: 36, slow: 1 / 7, fast: 1 / 3, path: 1.16, stop: 0.995 };
/** The writing on the ground: its area in the picture, the horizon, and at most how many lines each sentence takes. */
const WRITING = { area: [-0.03, 0.64, 1.03, 0.985], horizon: 0.285, width: 3000, maxSize: 240, lines: [3, 3, 3, 4], rows: 4, lineHeight: 1.24, wordGap: 1.22 };

// ---- shaders ----
const VERTEX = `#version 300 es
out vec2 q;uniform float flip;void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);q=vec2(v.x,flip>0.?v.y:1.-v.y);gl_Position=vec4(v*2.-1.,0,1);}`;
/** Presses one sentence into the sand: height and depth for every pixel of the picture. */
const CARVE = `#version 300 es
precision highp float;in vec2 q;out vec4 o;
uniform sampler2D txt;uniform vec4 A;uniform float VY;uniform vec2 TS;uniform float Z;
const float AS=16./9.;
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
// place on the sand -> place in the text picture
vec2 uvOf(vec2 s){float Y=s.y-VY,yt=A.y-VY,yb=A.w-VY;return vec2((s.x-.5)/Y*yb/(A.z-A.x)+.5,(1./yt-1./Y)/(1./yt-1./yb));}
float fb(vec2 p){return vn(p)*.55+vn(p*2.1+17.)*.3+vn(p*4.3+41.)*.15;}
// height of the sand. All noise lives on the ground (k = 1 is one letter height), so it gets smaller with distance like the sand itself
float height(vec2 s,out float d){vec2 u=uvOf(s);d=0.;if(u.y<0.||u.y>1.||u.x<0.||u.x>1.)return 0.;
 vec2 k=u*TS/Z;float cr=mix(.50,.92,smoothstep(.15,.65,u.y));   // far letters are small, so they crumble less
 vec2 w=(vec2(fb(k*5.),fb(k*5.+61.))-.5)*.078+(vec2(vn(k*22.),vn(k*22.+33.))-.5)*.038;
 w*=cr;vec4 c=texture(txt,u+w*Z/TS);float far=texture(txt,u+w*Z/TS+vec2(-.035,-.055)*Z/TS).g;
 float slump=smoothstep(.22,.62,fb(k*1.15+9.));            // here and there the groove has fallen in
 float thick=fb(k*2.6+27.),crumb=fb(k*15.+5.),grain=vn(k*38.);
 float edge=.05+cr*(.42*thick+.36*(crumb-.35))+.14*(grain-.5);
 d=smoothstep(edge,edge+.42,c.r)*mix(mix(.80,.52,cr),1.05,slump)*(.80+.4*(crumb-.5)*2.*.6);
 float bank=max(max(c.g,far)*1.35-c.r*1.15,0.);
 float lumps=smoothstep(.47,.70,fb(k*8.+70.))*.75+smoothstep(.62,.80,vn(k*19.+12.))*.55;
 float pits=smoothstep(.68,.85,vn(k*24.+90.))*smoothstep(.04,.35,c.g)*.22;
 return -d*.95+bank*lumps*mix(1.45,1.0,slump)+(crumb-.5)*.50*d+(grain-.5)*.16*smoothstep(.02,.4,c.g)-pits;}
void main(){float d;float h=height(q,d);o=vec4(h,d,0.,1.);}`;
/** The picture itself: video, sky, sun, light and the writing. */
const SCENE = `#version 300 es
precision highp float;in vec2 q;out vec4 o;
uniform sampler2D va,vb,front,oldS,newS;uniform float p,night,low,sunI,m,ta,tb,clock;
const float AS=16./9.;
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float shore(float x){float X[9]=float[](0.,.1,.2,.35,.5,.65,.8,.9,1.);float Y[9]=float[](.514,.515,.524,.537,.539,.532,.518,.510,.505);float y=Y[8];for(int i=0;i<8;i++)if(x>=X[i]&&x<=X[i+1])y=mix(Y[i],Y[i+1],(x-X[i])/(X[i+1]-X[i]));return y;}

vec3 pic(vec2 s,float l){return mix(textureLod(va,s,l).rgb,textureLod(vb,s,l).rgb,m);}
// how far down the wave has come, at this x and time of the clip
float frontAt(float x,float t){return t>5.2?1.2:texture(front,vec2(x,t/10.)).r;}
// x: covered by water, y: wet sand
vec2 sea(vec2 s,float t){float b=shore(s.x);float up=smoothstep(.006,-.006,s.y-max(frontAt(s.x,t),b));
 float line=mix(1.25,b,smoothstep(4.9,8.2,t)),down=smoothstep(.09,-.09,s.y-line+(vn(s*vec2(9.,22.))-.5)*.06*step(4.9,t));
 float w=t<4.9?up:max(down,smoothstep(.004,-.004,s.y-b));
 float wet=t<4.9?smoothstep(b+.055,b+.012,s.y):max(smoothstep(b+.055,b+.012,s.y),1.-smoothstep(7.,11.5,t)*.75);
 return vec2(w,wet);}
void main(){vec2 s=q;float H=.2850+.006*pow(s.x-.5,2.)*2.;
 vec2 sun=vec2(mix(.12,.80,p),mix(-.075,.2868,pow(p,.85)));
 float r=length((s-sun)*vec2(AS,1.));
 // everything is added up as light and exposed at the end, like in a camera
 float deep=smoothstep(.62,1.,p);vec3 sc=mix(vec3(1.,.95,.86),mix(vec3(1.,.35,.055),vec3(1.,.25,.030),deep),low);
 float up=clamp(1.-s.y/H,0.,1.);
 vec3 day=mix(vec3(.46,.58,.68),vec3(.12,.25,.47),pow(up,.6));
 vec3 eve=mix(vec3(.50,.185,.070),vec3(.27,.165,.145),smoothstep(0.,.32,up));eve=mix(eve,vec3(.13,.145,.21),smoothstep(.22,1.,up));
 float side=mix(.5,exp(-abs(s.x-sun.x)*1.5),sunI);eve=mix(eve*vec3(.62,.70,.88),eve*1.12,side);
 eve*=mix(vec3(1.),vec3(1.25,.80,.32),exp(-r*r*55.)*.9*sunI);vec3 sky=mix(day,eve,low);
 float glow=mix(.020,.0042,low)/(r*r+mix(.0065,.0028,low))+.11/(r*3.2+.35)*side;
 sky+=sc*glow*mix(.50,.62,low)*sunI;
 float R=mix(.017,.0215,low);vec2 e2=(s-sun)*vec2(AS,mix(1.,1.06,low));float rr=length(e2);
 float limb=sqrt(max(0.,1.-pow(min(rr/R,1.),2.)));
 float lo=smoothstep(.25,.72,p);vec3 disc=mix(vec3(9.),mix(vec3(8.,.95,.30),vec3(5.,.50,.05),deep)*mix(vec3(.6,.30,.15),vec3(1.),limb)*mix(1.,.8,smoothstep(-R,R,e2.y)),lo);
 sky=mix(sky,sky+disc,smoothstep(R*mix(1.5,1.22,low),R*mix(.6,.55,low),rr)*sunI);
 vec3 ph=pic(s,0.);float L=lum(ph),L3=lum(pic(s,2.4)),L5=lum(pic(s,4.4));
 vec3 alb=lin(ph);float below=clamp((s.y-H)/(1.-H),0.,1.);
 float az=mix(.5,exp(-abs(s.x-sun.x)*mix(.7,1.5,low)),sunI);
 // sand and sea get cool light from the sky and warm light from the sun
 vec3 light=mix(vec3(1.17,1.14,1.09),vec3(.60,.56,.60)+vec3(.95,.46,.20)*az*.85,low);
 vec3 g=alb*light;
 vec2 sw=mix(sea(s,ta),sea(s,tb),m);float water=sw.x,wet=sw.y;
 float fres=water*mix(.62,.22,smoothstep(0.,.45,below))+(1.-water)*wet*.22;
 vec3 refl=mix(mix(vec3(.50,.60,.68),vec3(.24,.38,.55),below*2.),mix(vec3(.62,.30,.15),vec3(.26,.20,.21),clamp(below*2.6,0.,1.))*mix(vec3(.62,.70,.88),vec3(1.12),side),low);
 g=mix(g,refl*mix(1.,.78,low)*(.62+.9*clamp(L/L5,.5,1.6)-.45),fres*mix(.45,.80,low));
 float dx=(s.x-sun.x),w=mix(.022,.085,sqrt(below*2.));
 float path=exp(-pow(abs(dx)/w,1.5));float n=L-L3;
 float spark=smoothstep(-.004,.035,n-.012+.02*path)+.28;
 g+=sc*mix(.80,1.45,low)*path*spark*sunI*(water*mix(.75,1.,smoothstep(.0,.1,below))+(1.-water)*wet*.30);
 g+=sc*exp(-pow(dx/.20,2.))*exp(-below*10.)*.10*sunI;
 // the writing: the old sentence stays until the wave has passed over it, the new one shows as the water clears
 float t=m>0.?tb:ta;float passed=t>4.9?1.:smoothstep(.004,-.010,s.y-frontAt(s.x,t));
 float clear=smoothstep(4.3,6.6,t+(vn(s*vec2(7.,16.))-.5)*1.1);
 float foam=smoothstep(.05,.14,L-L3)*(1.-smoothstep(7.5,9.,t))*step(.5,s.y);
 float film=passed*(1.-smoothstep(6.,8.5,t));vec2 wob=film*vec2(sin(s.y*160.+clock*2.1+vn(s*30.)*6.),cos(s.x*90.+clock*1.7))*vec2(.0011,.0009);
 float kO=(1.-passed),kN=passed*clear;vec2 k=vec2(kO,kN)*(1.-foam);vec2 e=vec2(1.,AS)/1920.;
 #define HD(z) (texture(oldS,z).rg*k.x+texture(newS,z).rg*k.y)
 vec2 z=s+wob,c0=HD(z);float hh=c0.x,d=c0.y;
 float hx=HD(z+vec2(e.x,0.)).x-HD(z-vec2(e.x,0.)).x,hy=HD(z+vec2(0.,e.y)).x-HD(z-vec2(0.,e.y)).x;
 vec2 ld=normalize((mix(vec2(.5,.05),sun,sunI)-s)*vec2(AS,1.6));
 float lit=dot(vec2(hx,hy),-ld),shade=clamp(HD(z+ld*e*2.6).x-hh-.10,0.,1.);
 g*=mix(vec3(1.),mix(vec3(.72,.71,.71),vec3(.68,.67,.71),low),clamp(d,0.,1.))*(1.-shade*mix(.34,.42,low))*(1.+clamp(lit*mix(.78,.80,low),-.42,.46));
 sky*=mix(vec3(1.),vec3(.80,.82,.92),night);g*=mix(vec3(1.),vec3(.82,.84,.92),night);
 vec3 col=mix(sky,g,smoothstep(H-.0007,H+.0007,s.y));
 col=1.-exp(-col*mix(1.30,1.42,low));
 col=pow(col,vec3(1./2.2));col=mix(col,col*col*(3.-2.*col),mix(.35,.62,low));
 col+=(h1(gl_FragCoord.xy)-.5)*.014;
 o=vec4(col,1.);}`;

// ---- time ----
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Time inside the wave clip, `age` seconds after a wave started. The last, longer pause plays its calm end more slowly. */
function clipTime(age: number, length: number) {
  const { blend, rate, clipEnd } = FILM;
  const end = (length + blend) * rate;
  const x = age * rate;
  if (end <= clipEnd) return Math.min(x, clipEnd);
  const calm = 7;
  return x < calm ? x : Math.min(clipEnd, calm + ((x - calm) * (clipEnd - calm)) / (end - calm));
}

/** The wave at time t: its number, and the clip times. While mix > 0 the end of the wave before it (a) turns into this one (b). */
function waveAt(t: number) {
  const { waves, loop, blend } = FILM;
  const lengthOf = (i: number) => (waves[i + 1] ?? loop) - waves[i];
  let i = waves.length - 1;
  while (t < waves[i]) i--;
  const age = t - waves[i];
  const before = lengthOf((i + waves.length - 1) % waves.length);
  return age < blend
    ? { i, mix: Math.max(0.0001, age / blend), a: clipTime(before + age, before), b: clipTime(age, lengthOf(i)) }
    : { i, mix: 0, a: clipTime(age, lengthOf(i)), b: 0 };
}

/** How many sunsets have passed at each hundredth of a second, until the fastest moment. */
const passed = [0];
for (let i = 1; i <= SUN.fastestAt * 100; i++) {
  const t = i * 0.01;
  passed.push(passed[i - 1] + smooth(0, 3.5, t) * SUN.slow * (SUN.fast / SUN.slow) ** smooth(0, SUN.fastestAt, t) * 0.01);
}
const slowing = SUN.stillAt - SUN.fastestAt;
const beforeSlowing = passed[SUN.fastestAt * 100];
/** A whole number of sunsets, so the loop ends where it begins. */
const sunsets = Math.round(beforeSlowing + (slowing * SUN.fast) / 2);
const ease = (slowing * SUN.fast) / (sunsets - beforeSlowing);

function sunAt(t: number) {
  const n =
    t < SUN.fastestAt
      ? passed[Math.round(t * 100)]
      : beforeSlowing + ((slowing * SUN.fast) / ease) * (1 - (1 - Math.min(1, (t - SUN.fastestAt) / slowing)) ** ease);
  const f = (n + SUN.stop / SUN.path) % 1;
  const place = f * SUN.path;
  const strength = smooth(0, 0.12, f) * (1 - smooth(0.89, 0.985, f));
  return { place, strength, evening: Math.max(smooth(0.12, 1, place), 1 - smooth(0, 0.15, f)) };
}

// ---- writing ----
type Ctx = CanvasRenderingContext2D;
const lineWidth = (x: Ctx, line: string) => x.measureText(line).width + (line.split(" ").length - 1) * x.measureText(" ").width * (WRITING.wordGap - 1);

/** Balanced lines: as few as possible, of about the same length. */
function wrap(x: Ctx, text: string, max: number) {
  const words = text.split(/\s+/);
  const greedy = (m: number) => {
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      const longer = line ? line + " " + w : w;
      if (line && lineWidth(x, longer) > m) {
        lines.push(line);
        line = w;
      } else line = longer;
    }
    lines.push(line);
    return lines;
  };
  let best = greedy(max);
  const fewest = best.length;
  for (let m = max; m > max * 0.3; m -= 20) {
    const lines = greedy(m);
    if (lines.length > fewest) break;
    best = lines;
  }
  return best;
}

/** One letter size for all four sentences: the largest at which each fits its lines. */
function letterSize(x: Ctx, lang: BeachLanguage, sentences: string[]) {
  const [family, scale] = FONT[lang];
  const max = WRITING.width - 110;
  let size = WRITING.maxSize;
  for (; size > 40; size -= 2) {
    x.font = `300 ${size * scale}px ${family}`;
    if (sentences.every((s, i) => { const l = wrap(x, s, max); return l.length <= WRITING.lines[i] && l.every((line) => lineWidth(x, line) <= max); })) break;
  }
  return size;
}

/** Draws one sentence letter by letter, slightly uneven: red = the groove, green = the sand pushed up around it. */
function writeSentence(lang: BeachLanguage, sentences: string[], index: number): [ImageData, number] {
  const width = WRITING.width;
  let height = 10;
  const sheet = () => {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c.getContext("2d")!;
  };
  const spacing = lang === "ar" ? "0px" : "5px";
  const rtl = lang !== "en";
  let x = sheet();
  x.letterSpacing = spacing;
  const size = letterSize(x, lang, sentences);
  const font = x.font;
  const lh = size * WRITING.lineHeight;
  height = Math.round(lh * WRITING.rows);
  x = sheet();
  x.font = font;
  x.letterSpacing = spacing;

  const bits: { ch: string; x: number; y: number; angle: number; scale: number }[] = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const space = x.measureText(" ").width;
  wrap(x, sentences[index], width - 110).forEach((line, i, all) => {
    const w0 = lineWidth(x, line);
    let at = width / 2 + (rtl ? w0 / 2 : -w0 / 2) + rnd() * size * 0.3;
    const base = ((WRITING.rows - all.length) * 0.55 + i + 0.6) * lh;
    const slope = rnd() * 0.014;
    for (const word of line.split(" ")) {
      const ww = x.measureText(word).width;
      const angle = rnd() * 0.05;
      const scale = 1 + rnd() * 0.1;
      const dy = rnd() * size * 0.12;
      const y = base + dy + (at - width / 2) * slope;
      if (lang === "ar") {
        // joined Arabic letters stay together; Latin and Hebrew letters are written one by one
        bits.push({ ch: word, x: at - ww / 2, y, angle, scale });
      } else {
        const letters = [...word];
        letters.forEach((ch, n) => {
          const from = x.measureText(letters.slice(0, n).join("")).width;
          const cw = x.measureText(letters.slice(0, n + 1).join("")).width - from;
          const mid = from + cw / 2 - ww / 2;
          bits.push({
            ch,
            x: at + (rtl ? -1 : 1) * (from + cw / 2) + rnd() * size * 0.03,
            y: y + mid * angle * (rtl ? -1 : 1) + rnd() * size * 0.055,
            angle: angle + rnd() * 0.11,
            scale: scale * (1 + rnd() * 0.1),
          });
        });
      }
      at += (rtl ? -1 : 1) * (ww + space * (WRITING.wordGap + rnd() * 0.3));
    }
  });

  const layer = (blur: number) => {
    const y = sheet();
    y.fillStyle = "#000";
    y.fillRect(0, 0, width, height);
    y.filter = `blur(${blur}px)`;
    y.fillStyle = y.strokeStyle = "#fff";
    y.lineWidth = size * 0.03;
    y.lineJoin = "round";
    y.font = font;
    y.direction = rtl ? "rtl" : "ltr";
    y.textAlign = "center";
    y.textBaseline = "alphabetic";
    for (const b of bits) {
      y.save();
      y.translate(b.x, b.y + size * 0.2);
      y.rotate(b.angle);
      y.scale(b.scale, b.scale);
      y.fillText(b.ch, 0, 0);
      y.strokeText(b.ch, 0, 0);
      y.restore();
    }
    return y.getImageData(0, 0, width, height);
  };
  const groove = layer(size * 0.024);
  const around = layer(size * 0.075);
  for (let i = 0; i < groove.data.length; i += 4) groove.data[i + 1] = around.data[i];
  return [groove, size];
}

// ---- drawing ----
/** The fonts of the writing. Without a connection the browser's own font is used. */
async function loadFonts(lang: BeachLanguage) {
  if (!document.querySelector("link[data-beach]")) {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: FONTS });
    link.dataset.beach = "";
    document.head.append(link);
    await new Promise<void>((done) => {
      link.onload = link.onerror = () => done();
      setTimeout(done, 6000);
    });
  }
  const [family, , sample] = FONT[lang];
  await Promise.race([document.fonts.load(`300 80px ${family}`, sample).catch(() => []), new Promise((done) => setTimeout(done, 6000))]);
}

function program(gl: WebGL2RenderingContext, fragment: string) {
  const p = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "program");
  const known: Record<string, WebGLUniformLocation | null> = {};
  return { p, u: (name: string) => (known[name] ??= gl.getUniformLocation(p, name)) };
}

export interface Beach {
  /** Writes other sentences, from the next frame on. */
  write(lang: BeachLanguage, sentences: string[]): Promise<void>;
  stop(): void;
}

/**
 * Plays the film inside `box`. `onQuestion` is called once, when the question can first be read;
 * `onFail` when the film can't go on (no WebGL 2, the video can't be loaded, the graphics card was lost).
 */
export function playBeach(box: HTMLElement, first: { lang: BeachLanguage; sentences: string[] }, on: { ready(): void; question(): void; fail(e: Error): void }): Beach {
  let stopped = false;
  let raf = 0;
  let url = "";
  let sentencesNow: WebGLTexture[] = [];
  let writing = 0;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const videos = [0, 1].map(() => Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto" }));

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    for (const v of videos) {
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
    if (url) URL.revokeObjectURL(url);
    canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  };
  const fail = (e: unknown) => {
    if (stopped) return;
    stop();
    on.fail(e as Error);
  };

  let carve: (lang: BeachLanguage, sentences: string[]) => WebGLTexture[] = () => [];
  let gl: WebGL2RenderingContext;

  const write = async (lang: BeachLanguage, sentences: string[]) => {
    const turn = ++writing;
    await loadFonts(lang);
    if (stopped || turn !== writing) return;
    const old = sentencesNow;
    sentencesNow = carve(lang, sentences);
    old.forEach((t) => gl.deleteTexture(t));
  };

  const start = async () => {
    const got = canvas.getContext("webgl2", { powerPreference: "high-performance" });
    if (!got) throw new Error("WebGL 2 is not available.");
    gl = got;
    canvas.addEventListener("webglcontextlost", () => fail(new Error("The graphics card was lost.")));
    const float = !!gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("OES_texture_float_linear");
    const press = program(gl, CARVE);
    const scene = program(gl, SCENE);
    gl.viewport(0, 0, W, H);

    const bind = (unit: number, t: WebGLTexture | null) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
    };
    const settings = (mipmap: boolean) => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    const picture = (unit: number, t: WebGLTexture, source: ImageData | HTMLVideoElement) => {
      bind(unit, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
      gl.generateMipmap(gl.TEXTURE_2D);
      settings(true);
    };

    carve = (lang, sentences) =>
      sentences.map((_, i) => {
        const [drawing, size] = writeSentence(lang, sentences, i);
        const text = gl.createTexture()!;
        picture(0, text, drawing);
        const out = gl.createTexture()!;
        bind(1, out);
        gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, W, H, 0, gl.RGBA, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
        settings(false);
        const frame = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.useProgram(press.p);
        gl.uniform1f(press.u("flip"), 1);
        gl.uniform1i(press.u("txt"), 0);
        gl.uniform2f(press.u("TS"), drawing.width, drawing.height);
        gl.uniform1f(press.u("Z"), size);
        gl.uniform4fv(press.u("A"), WRITING.area);
        gl.uniform1f(press.u("VY"), WRITING.horizon);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(frame);
        gl.deleteTexture(text);
        return out;
      });

    const get = async (path: string) => {
      const r = await fetch(path);
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r;
    };
    const [clip, edge] = await Promise.all([get(VIDEO).then((r) => r.blob()), get(FRONT).then((r) => r.arrayBuffer()), loadFonts(first.lang)]);
    if (stopped) return;
    url = URL.createObjectURL(clip);
    await Promise.all(
      videos.map(
        (v) =>
          new Promise<void>((done, no) => {
            v.onloadeddata = () => done();
            v.onerror = () => no(new Error("The video can't be played."));
            v.src = url;
          }),
      ),
    );
    if (stopped) return;

    // beach-front.bin: 100 moments (0.1 s apart) of 160 columns; how far down the picture the wave has come, × 50000
    const front = gl.createTexture()!;
    bind(2, front);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 160, 100, 0, gl.RED, gl.FLOAT, Float32Array.from(new Uint16Array(edge), (n) => n / 50000));
    settings(false);
    await write(first.lang, first.sentences);
    if (stopped) return;

    const wave = [gl.createTexture()!, gl.createTexture()!];
    const paint = (t: number, a: number, b: number, mix: number, i: number) => {
      const sun = sunAt(t);
      const u = scene.u;
      gl.useProgram(scene.p);
      [wave[0], wave[1], front, sentencesNow[(i + 3) % 4], sentencesNow[i]].forEach((tx, unit) => bind(unit, tx));
      ["va", "vb", "front", "oldS", "newS"].forEach((name, unit) => gl.uniform1i(u(name), unit));
      const values = { flip: 0, p: sun.place, sunI: sun.strength, night: 1 - sun.strength, low: sun.evening, m: mix, ta: a, tb: b, clock: t };
      for (const [name, value] of Object.entries(values)) gl.uniform1f(u(name), value);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    // Wave i plays in video i % 2. The film clock leads; each video runs a little faster or slower to stay with it.
    const follow = (v: HTMLVideoElement, want: number, speed: number) => {
      if (want >= FILM.clipEnd - 0.02) return v.pause();
      const off = want - v.currentTime;
      if (Math.abs(off) > 0.35 && !v.seeking) v.currentTime = want;
      v.playbackRate = Math.max(0.1, Math.min(3, speed + off * 0.8));
      if (v.paused) v.play().catch(() => {});
    };
    const rate = (from: number, to: number) => Math.max(0.1, Math.min(1.5, (to - from) / 0.05));

    let t = OPENING;
    let last = performance.now();
    let asked = false;
    const frame = (now: number) => {
      if (stopped) return;
      t = (t + Math.min(0.1, Math.max(0, now - last) / 1000)) % FILM.loop;
      last = now;
      const a = waveAt(t);
      const next = waveAt((t + 0.05) % FILM.loop);
      const now1 = videos[a.i % 2];
      const other = videos[1 - (a.i % 2)];
      if (a.mix) {
        follow(now1, a.b, rate(a.b, next.mix ? next.b : next.a));
        follow(other, a.a, next.mix ? rate(a.a, next.a) : 0.5);
      } else {
        follow(now1, a.a, next.i === a.i ? rate(a.a, next.a) : 0.5);
        if (!other.paused) other.pause();
        if (other.currentTime > 0.01 && !other.seeking) other.currentTime = 0;
      }
      const [under, over] = a.mix ? [other, now1] : [now1, other];
      if (under.readyState > 1) picture(0, wave[0], under);
      if (over.readyState > 1) picture(1, wave[1], over);
      paint(t, under.currentTime, a.mix ? over.currentTime : 0, a.mix, a.i);
      if (!asked && t >= QUESTION_AT) {
        asked = true;
        on.question();
      }
      raf = requestAnimationFrame(frame);
    };
    videos[0].currentTime = waveAt(t).a;
    await new Promise<void>((done) => {
      videos[0].onseeked = () => done();
      setTimeout(done, 3000);
    });
    if (stopped) return;
    box.append(canvas);
    last = performance.now();
    on.ready();
    raf = requestAnimationFrame(frame);
  };
  start().catch(fail);

  return { write: (lang, sentences) => write(lang, sentences).catch(fail), stop };
}
