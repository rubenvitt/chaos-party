/**
 * Lebendige Oberflächen des Natur-Looks (CHAOS-253): Meer mit Brandung, Wiese mit gemalten
 * Farbflecken und Halme, die sich im Wind wiegen. Alles Zusätze (`MaterialPluginBase`) zum
 * PBR-Material: Sonne, Schatten, Umgebungslicht, Dunst und Farbabstimmung der Stimmung wirken
 * unverändert weiter, es gibt keine Texturen und keine zusätzlichen Durchgänge.
 *
 * Wiese und Halme rechnen ihre Farbe aus derselben Funktion der Weltposition. Darum wachsen die
 * Halme optisch aus dem Boden, statt als dunkle Striche darauf zu liegen.
 */
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import { ShaderLanguage } from '@babylonjs/core/Materials/shaderLanguage.js';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import type { Scene } from '@babylonjs/core/scene.js';
import type { IslandShape } from './terrain.ts';

/** Uhr der Szene (Sekunden), gemeinsam für Wellen und Wind. Im Testmodus deterministisch. */
export interface SurfaceClock {
  seconds: number;
}

const linear = (hex: string): Color3 => Color3.FromHexString(hex).toLinearSpace();

/** Wertrauschen in 2D (GLSL), billig genug für jedes Pixel. */
const NOISE = `
float cpHash(vec2 p){p=fract(p*vec2(0.1031,0.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float cpNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);
return mix(mix(cpHash(i),cpHash(i+vec2(1.0,0.0)),f.x),mix(cpHash(i+vec2(0.0,1.0)),cpHash(i+vec2(1.0,1.0)),f.x),f.y);}
`;

// ---------------------------------------------------------------------------------------------
// Wiese und Halme
// ---------------------------------------------------------------------------------------------

/** Grundfarben der Wiese (Hex, sRGB). */
export interface MeadowColors {
  readonly base: string;
  readonly light: string;
  readonly dark: string;
}

export const MEADOW: MeadowColors = { base: '#6fae3c', light: '#a5cf55', dark: '#458f3a' };

const MEADOW_COLOR = `
vec3 cpMeadow(vec2 p){
float large=cpNoise(p*0.16+7.0);float mid=cpNoise(p*0.55+31.0);
vec3 c=mix(wiesenBasis,wiesenHell,smoothstep(0.45,0.85,large*0.7+mid*0.3));
return mix(c,wiesenDunkel,0.75*smoothstep(0.5,0.9,(1.0-large)*0.65+mid*0.35));}
`;

const smoothstep = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Wertrauschen wie `cpNoise` im Shader (Bits dürfen abweichen, das Muster zählt). */
function valueNoise(x: number, y: number): number {
  const fract = (v: number): number => v - Math.floor(v);
  const hash = (hx: number, hy: number): number => {
    let px = fract(hx * 0.1031);
    let py = fract(hy * 0.103);
    const d = px * (py + 33.33) + py * (px + 33.33);
    px += d;
    py += d;
    return fract((px + py) * px);
  };
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(0, 1, x - ix);
  const fy = smoothstep(0, 1, y - iy);
  const low = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
  const high = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
  return low * (1 - fy) + high * fy;
}

/**
 * Wiesenfarbe (linear) an einer Stelle, dieselbe Formel wie `cpMeadow` im Shader. Für den
 * Brett-Export (CHAOS-255): RealityKit bekommt sie als Vertexfarbe des Bodens.
 */
export function meadowColorAt(x: number, z: number, colors: MeadowColors = MEADOW): Color3 {
  const large = valueNoise(x * 0.16 + 7, z * 0.16 + 7);
  const mid = valueNoise(x * 0.55 + 31, z * 0.55 + 31);
  const lit = Color3.Lerp(
    linear(colors.base),
    linear(colors.light),
    smoothstep(0.45, 0.85, large * 0.7 + mid * 0.3),
  );
  return Color3.Lerp(
    lit,
    linear(colors.dark),
    0.75 * smoothstep(0.5, 0.9, (1 - large) * 0.65 + mid * 0.35),
  );
}

/** Helligkeit der Halme an Wurzel und Spitze gegenüber der Wiese (Shader und Vertexfarben). */
export const BLADE_SHADE = { root: 0.7, tip: 1.32 } as const;

abstract class MeadowPlugin extends MaterialPluginBase {
  private readonly base: Color3;
  private readonly light: Color3;
  private readonly dark: Color3;

  constructor(material: PBRMaterial, name: string, define: string, colors: MeadowColors) {
    super(material, name, 210, { [define]: false });
    this.base = linear(colors.base);
    this.light = linear(colors.light);
    this.dark = linear(colors.dark);
    this.doNotSerialize = true;
    this._enable(true);
  }

  override getUniforms(): {
    ubo: { name: string; size: number; type: string }[];
    vertex: string;
    fragment: string;
  } {
    return {
      ubo: [
        { name: 'wiesenBasis', size: 3, type: 'vec3' },
        { name: 'wiesenHell', size: 3, type: 'vec3' },
        { name: 'wiesenDunkel', size: 3, type: 'vec3' },
        // Sekunden, Halmhöhe, Helligkeit der Spitzen. Als Uniform statt als Zahl im Shadertext,
        // weil Babylon Shader nur nach ihren Defines unterscheidet.
        { name: 'wiesenWerte', size: 4, type: 'vec4' },
      ],
      vertex: 'uniform vec4 wiesenWerte;',
      fragment:
        'uniform vec3 wiesenBasis;uniform vec3 wiesenHell;uniform vec3 wiesenDunkel;uniform vec4 wiesenWerte;',
    };
  }

  override bindForSubMesh(ubo: UniformBuffer): void {
    ubo.updateColor3('wiesenBasis', this.base);
    ubo.updateColor3('wiesenHell', this.light);
    ubo.updateColor3('wiesenDunkel', this.dark);
    const [seconds, height, shade] = this.values();
    ubo.updateFloat4('wiesenWerte', seconds, height, shade, 0);
  }

  protected values(): readonly [seconds: number, height: number, shade: number] {
    return [0, 1, 1];
  }
}

/** Boden: gemalte Farbflecken, die Textur liefert nur noch feine Struktur. */
class MeadowGroundPlugin extends MeadowPlugin {
  constructor(material: PBRMaterial, colors: MeadowColors) {
    super(material, 'Wiese', 'CP_WIESE', colors);
  }
  override getClassName(): string {
    return 'MeadowGroundPlugin';
  }
  override prepareDefines(defines: MaterialDefines): void {
    defines.CP_WIESE = true;
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: NOISE + MEADOW_COLOR,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
float cpGrain=clamp(dot(surfaceAlbedo,vec3(0.3,0.6,0.1))*4.0,0.0,1.0);
surfaceAlbedo=cpMeadow(vPositionW.xz)*(0.72+0.4*cpGrain);`,
    };
  }
}

/** Halme: Bodenfarbe an der Wurzel, heller zur Spitze, Wind aus zwei wandernden Böen. */
export class GrassBladePlugin extends MeadowPlugin {
  constructor(
    material: PBRMaterial,
    readonly colors: MeadowColors,
    private readonly height: number,
    readonly shade: number,
    private readonly clock: SurfaceClock,
  ) {
    super(material, 'Halme', 'CP_HALME', colors);
  }
  override getClassName(): string {
    return 'GrassBladePlugin';
  }
  override prepareDefines(defines: MaterialDefines): void {
    defines.CP_HALME = true;
  }
  protected override values(): readonly [number, number, number] {
    return [this.clock.seconds, this.height, this.shade];
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: 'varying float vHalm;',
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `
vHalm=clamp(position.y/wiesenWerte.y,0.0,1.0);
{float cpBoe=sin(worldPos.x*0.32+worldPos.z*0.21-wiesenWerte.x*1.5);
float cpZittern=sin(worldPos.x*2.1+worldPos.z*1.7+wiesenWerte.x*3.4);
float cpBeugung=vHalm*vHalm*(0.05+0.075*cpBoe+0.02*cpZittern);
worldPos.x+=cpBeugung;worldPos.z+=cpBeugung*0.55;}`,
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying float vHalm;${NOISE}${MEADOW_COLOR}`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
surfaceAlbedo=cpMeadow(vPositionW.xz)*mix(${BLADE_SHADE.root.toFixed(2)},${BLADE_SHADE.tip.toFixed(2)}*wiesenWerte.z,vHalm);`,
    };
  }
}

/** Wiesenfarbe auf ein vorhandenes Bodenmaterial legen (einmal je Material). */
export function paintMeadow(material: PBRMaterial, colors: MeadowColors = MEADOW): void {
  // Unter WebGPU (`?gpu=webgpu`, Spike) übersetzt Babylon WGSL: dort bleibt die Textur allein.
  if (material.shaderLanguage !== ShaderLanguage.GLSL) return;
  if (material.pluginManager?.getPlugin('Wiese')) return;
  new MeadowGroundPlugin(material, colors);
}

/** Halme färben und im Wind wiegen. */
export function animateGrass(
  material: PBRMaterial,
  options: {
    readonly height: number;
    /** Helligkeit der Spitzen dieser Sorte (1 = wie die Wiese). */
    readonly shade: number;
    readonly clock: SurfaceClock;
    readonly colors?: MeadowColors;
  },
): void {
  new GrassBladePlugin(
    material,
    options.colors ?? MEADOW,
    options.height,
    options.shade,
    options.clock,
  );
}

// ---------------------------------------------------------------------------------------------
// Wasser
// ---------------------------------------------------------------------------------------------

export interface WaterColors {
  /** Am Ufer. */
  readonly shallow: string;
  /** Weit draußen. */
  readonly deep: string;
  readonly foam: string;
}

export const SEA_COLORS: WaterColors = { shallow: '#4fd0c4', deep: '#1577a8', foam: '#ffffff' };

/**
 * Wellen, Farbverlauf nach Uferabstand und Schaum. Der Uferabstand kommt aus derselben Formel
 * wie der Inselrand (`rimRadius` in `terrain.ts`), deshalb folgt die Brandung genau der Küste.
 */
class WaterPlugin extends MaterialPluginBase {
  private readonly shallow: Color3;
  private readonly deep: Color3;
  private readonly foam: Color3;

  constructor(
    material: PBRMaterial,
    private readonly clock: SurfaceClock,
    colors: WaterColors,
    private readonly shore: { readonly shape: IslandShape; readonly offset: number } | null,
  ) {
    super(material, 'Wasser', 210, { CP_WASSER: false, CP_KUESTE: false });
    this.shallow = linear(colors.shallow);
    this.deep = linear(colors.deep);
    this.foam = linear(colors.foam);
    this.doNotSerialize = true;
    this._enable(true);
  }
  override getClassName(): string {
    return 'WaterPlugin';
  }
  override prepareDefines(defines: MaterialDefines): void {
    defines.CP_WASSER = true;
    defines.CP_KUESTE = this.shore !== null;
  }
  override getUniforms(): {
    ubo: { name: string; size: number; type: string }[];
    fragment: string;
  } {
    return {
      ubo: [
        { name: 'wasserFlach', size: 3, type: 'vec3' },
        { name: 'wasserTief', size: 3, type: 'vec3' },
        { name: 'wasserSchaum', size: 3, type: 'vec3' },
        { name: 'wasserInsel', size: 4, type: 'vec4' },
        { name: 'wasserWerte', size: 4, type: 'vec4' },
      ],
      fragment: `uniform vec3 wasserFlach;uniform vec3 wasserTief;uniform vec3 wasserSchaum;
uniform vec4 wasserInsel;uniform vec4 wasserWerte;`,
    };
  }
  override bindForSubMesh(ubo: UniformBuffer): void {
    ubo.updateColor3('wasserFlach', this.shallow);
    ubo.updateColor3('wasserTief', this.deep);
    ubo.updateColor3('wasserSchaum', this.foam);
    const shape = this.shore?.shape;
    ubo.updateFloat4(
      'wasserInsel',
      shape?.centerX ?? 0,
      shape?.centerZ ?? 0,
      shape?.halfX ?? 1,
      shape?.halfZ ?? 1,
    );
    ubo.updateFloat4(
      'wasserWerte',
      this.clock.seconds,
      shape?.squareness ?? 2,
      this.shore?.offset ?? 0,
      0,
    );
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `${NOISE}
float cpKueste(vec2 p){vec2 d=p-wasserInsel.xy;float a=atan(d.y,d.x);
vec2 q=pow(abs(vec2(cos(a),sin(a)))/wasserInsel.zw,vec2(wasserWerte.y));
float r=pow(q.x+q.y,-1.0/wasserWerte.y);
r*=1.0+0.045*sin(3.0*a+0.5)+0.03*sin(5.0*a+2.1)+0.02*sin(9.0*a+1.0);
return length(d)-r-wasserWerte.z;}
vec2 cpWelle(vec2 p,vec2 dir,float k,float v,float amp){return dir*k*amp*cos(dot(p,dir)*k+wasserWerte.x*v);}`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
{vec2 cpP=vPositionW.xz;float cpT=wasserWerte.x;
float cpFern=exp(-0.018*length(vEyePosition.xyz-vPositionW));
vec2 cpWarp=cpP+1.4*vec2(cpNoise(cpP*0.35+cpT*0.11),cpNoise(cpP*0.35+19.0-cpT*0.09));
vec2 cpN=cpWelle(cpWarp,vec2(0.80,0.60),0.9,0.9,0.045)+cpWelle(cpWarp,vec2(-0.45,0.89),1.4,1.2,0.028)
+cpWelle(cpWarp,vec2(0.97,-0.24),2.3,1.7,0.015)+cpWelle(cpWarp,vec2(-0.72,-0.69),3.7,2.3,0.008);
normalW=normalize(vec3(-cpN.x*cpFern,1.0,-cpN.y*cpFern));
float cpFleck=cpNoise(cpP*0.09+3.0);
float cpNetz=1.0-abs(2.0*cpNoise(cpWarp*0.95+vec2(cpT*0.16,-cpT*0.12))-1.0);
cpNetz*=1.0-abs(2.0*cpNoise(cpWarp*1.15-vec2(cpT*0.13,cpT*0.1)+41.0)-1.0);
float cpGlitzer=smoothstep(0.62,0.86,cpNetz)*cpFern;
#ifdef CP_KUESTE
float cpD=cpKueste(cpP);float cpRau=cpNoise(cpP*0.8+cpT*0.15)-0.5;
float cpTiefe=smoothstep(0.0,15.0,cpD+cpFleck*5.0-2.0);
surfaceAlbedo=mix(wasserFlach,wasserTief,cpTiefe);
surfaceAlbedo=mix(surfaceAlbedo,wasserFlach*1.25,cpGlitzer*(0.55-0.4*cpTiefe));
float cpSaum=1.0-smoothstep(0.35,0.6,cpD+cpRau*0.7+0.25*sin(cpT*0.9+cpNoise(cpP*0.2)*6.0));
float cpPhase=fract((cpD+cpRau*1.5)/3.4+cpT*0.11);
float cpBand=smoothstep(0.0,0.05,cpPhase)*(1.0-smoothstep(0.07,0.17,cpPhase));
cpBand*=smoothstep(0.32,0.55,cpNoise(cpP*0.6-cpT*0.05))*(1.0-smoothstep(3.0,8.5,cpD));
float cpSchaum=clamp(cpSaum+cpBand*0.8,0.0,1.0);
#else
surfaceAlbedo=mix(wasserTief,wasserFlach,0.35+0.4*cpFleck);
surfaceAlbedo=mix(surfaceAlbedo,wasserFlach*1.3,cpGlitzer*0.6);
float cpSchaum=0.0;
#endif
surfaceAlbedo=mix(surfaceAlbedo,wasserSchaum,cpSchaum);
normalW=normalize(mix(normalW,vec3(0.0,1.0,0.0),cpSchaum*0.7));}`,
    };
  }
}

/** Wassermaterial; mit `shore` läuft Brandung um die Insel, sonst ruhiges Wasser (Teich, Bach). */
export function waterMaterial(
  scene: Scene,
  name: string,
  clock: SurfaceClock,
  options: {
    readonly colors?: WaterColors;
    readonly shore?: { readonly shape: IslandShape; readonly offset: number };
  } = {},
): PBRMaterial {
  // GLSL auch unter WebGPU (der Zusatz ist in GLSL geschrieben, Babylon übersetzt ihn).
  const material = new PBRMaterial(name, scene, true);
  const colors = options.colors ?? SEA_COLORS;
  material.albedoColor = linear(colors.shallow);
  material.metallic = 0;
  material.roughness = 0.16;
  new WaterPlugin(material, clock, colors, options.shore ?? null);
  return material;
}
