// Rest-space texture moves with the food. The surface field carries work
// per particle so an untouched end can stay fibrous next to a mashed patch.
export const foodShader = `
uniform float food;
float hashFood(vec2 p){
 vec3 h=fract(p.xyx*vec3(.11369,.13787,.10993));
 h+=dot(h,h.yzx+19.19);
 return fract((h.x+h.y)*h.z);
}
float pulpNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hashFood(i),hashFood(i+vec2(1,0)),f.x),
            mix(hashFood(i+vec2(0,1)),hashFood(i+1.),f.x),f.y);
}
// Irregular cavities and embedded seeds. Filter the edge in screen pixels.
float kernel(vec2 p, float radius){
 vec2 i=floor(p);
 float seed=hashFood(i);
 vec2 centre=.28+.44*vec2(seed,hashFood(i+31.));
 float d=length(fract(p)-centre);
 float aa=clamp(.55*length(fwidth(p)),.035,.18);
 float r=radius*(.42+.58*hashFood(i+11.));
 return (1.-smoothstep(r-aa,r+aa,d)) * (1.-smoothstep(.32,.91,length(fwidth(p))));
}
void foodFinish(inout vec3 tint,inout vec3 n,inout float gloss,inout float rough,
                inout float transmission,inout float scatter,float crystal,float body){
 vec2 uv=rest;
 float work=smoothstep(.015,.91,hurt.x-1.);
 float fresh=1.-work;
 float patchiness=pulpNoise(uv*6.8);
 vec2 warp=uv+vec2(patchiness,pulpNoise(uv*8.2+4.))*.038;
 float pulp=pulpNoise(warp*24.);
 float fleck=pulpNoise(warp*58.);
 float relief=(pulp-.5)*.34+(fleck-.5)*.18;
 float wet=0.;
 if(food<1.5){
   // Long, slightly wavy bundles along the tuber with broken golden tips.
   float y=uv.y+.047*sin(uv.x*3.1)+.018*patchiness+.007*pulp;
   float vein=pulpNoise(vec2(uv.x*7.,y*71.));
   float streak=smoothstep(.37,.91,vein)*(.37+.63*pulp);
   float thread=smoothstep(.48,.87,pulpNoise(vec2(uv.x*14.,y*141.)));
   float fiber=(streak+.52*thread)*(1.-smoothstep(.009,.046,fwidth(y)))*(.34+.66*fresh);
   wet=smoothstep(.63,.86,patchiness+.13*pulp+.09*work);
   tint=mix(vec3(.86,.34,.039),vec3(1.,.665,.16),.18+.56*pulp+.24*patchiness);
   tint=mix(tint,vec3(1.,.876,.444),min(.79,fiber*.81));
   tint*=1.-.085*wet;
   relief=relief*(.38+.62*fresh)+fiber*.37;
   gloss=.054+.31*wet;rough=.44-.27*wet;transmission=0.;scatter=.055;
 }else if(food<2.5){
   // Ice facets survive in untouched flesh. Juice collects at low edges.
   wet=clamp(.12+.51*work+.38*(1.-body)-.47*crystal,0.,1.);
   float seed=kernel(warp*vec2(6.,4.),.096)*smoothstep(.5,.72,patchiness);
   tint=mix(vec3(.77,.052,.087),vec3(1.,.37,.32),.67*pulp+.29*patchiness);
   tint=mix(tint,vec3(1.,.88,.82),.64*crystal);
   tint=mix(tint,vec3(.17,.052,.036),seed*.94);
   relief*=fresh+.27;
   gloss=.128+.30*wet;rough=.32-.18*wet;transmission=.057+.57*wet;scatter=.12;
 }else if(food<3.5){
   float seed=kernel(warp*vec2(11.,8.),.143)*smoothstep(.27,.51,patchiness);
   float core=(1.-smoothstep(.0,.38,abs(uv.x+.09*(pulp-.5))))*fresh;
   tint=mix(vec3(.71,.025,.066),vec3(1.,.227,.255),.21+.57*pulp+.21*patchiness);
   tint=mix(tint,vec3(1.,.69,.54),.62*core);
   tint=mix(tint,vec3(1.,.804,.35),seed*.88);
   relief=relief*(.35+.65*fresh)+.18*seed;
   gloss=.18+.15*work;rough=.27-.11*work;transmission=.05+.17*work;scatter=.11;
 }else if(food<4.5){
   float holes=kernel(warp*13.,.275)+.54*kernel(warp*28.,.19);
   float butter=smoothstep(.37,.69,hurt.y+.17*pulp+.19*work);
   float crumb=holes*(1.-butter)*(.17+.83*fresh);
   tint=mix(vec3(.98,.76,.43),vec3(1.,.932,.726),pulp);
   tint=mix(tint,vec3(1.,.725,.13),butter);
   tint*=1.-.29*crumb;
   relief=relief*(1.-.76*butter)-.23*crumb;
   gloss=.037+.31*butter;rough=.53-.37*butter;transmission=0.;scatter=.057;
 }else if(food<5.5){
   float grit=kernel(warp*29.,.22)*fresh;
   tint=mix(vec3(.56,.044,.032),vec3(.997,.397,.217),.13+.47*pulp+.28*patchiness+.12*grit);
   tint=mix(tint,vec3(.96,.57,.316),.34*crystal);
   relief=relief*(.53+.47*fresh)+.19*grit;
   gloss=.067+.058*work;rough=.405-.103*work;transmission=.008;scatter=.055;
 }else{
   // 香甜奶浆：奶白黏稠，揉开后更润，带少量金黄酥屑
   wet=smoothstep(.34,.78,patchiness+.16*work);
   float crumb=kernel(warp*31.,.16)*fresh;
   tint=mix(vec3(1.,.94,.82),vec3(1.,.985,.93),.3+.55*pulp+.2*patchiness);
   tint=mix(tint,vec3(.94,.68,.30),.5*crumb);
   relief=relief*(.42+.58*fresh)-.12*crumb;
   gloss=.16+.26*wet;rough=.34-.18*wet;transmission=.02+.05*wet;scatter=.09;
 }
 vec2 slope=vec2(dFdx(relief),dFdy(relief));
 vec2 span=max(vec2(.006),vec2(length(dFdx(local)),length(dFdy(local))));
 n=normalize(n-vec3(clamp(.018*slope/span,vec2(-.24),vec2(.24))*smoothstep(.12,.64,n.z),0.));
 tint*=1.+relief*.41;
}
`
