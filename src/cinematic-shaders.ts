// Screen coordinates use WebGL's lower-left origin. World Y increases down.
export const screenVertex = `#version 300 es
precision highp float;
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = corner;
  gl_Position = vec4(corner * 2. - 1.,0.,1.);
}`

const common = `
precision highp float;
precision highp int;
in vec2 uv;
uniform vec2 size, view, origin, jitter, lastOrigin, lastView;
uniform vec3 water, keyColor;
uniform vec2 lightWorld,opening;
uniform float clockTime;
vec2 worldAt(vec2 p) {return origin + vec2(p.x,1.-p.y)*view;}
vec2 previousUV(vec2 w) {vec2 q=(w-lastOrigin)/lastView; return vec2(q.x,1.-q.y);}
vec2 packVelocity(vec2 v) {return clamp(v*size/40.+.5,0.,1.);}
vec2 unpackVelocity(vec2 v) {return (v*255.-128.)*(40./255.)/size;}
float lum(vec3 c) {return dot(c,vec3(.2126,.7152,.0722));}
vec3 linearize(vec3 c){return c*(c*(c*.305306+.682171)+.012523);}
vec3 packHDR(vec3 v){return v/(1.+v);}
vec3 unpackHDR(vec3 v){return v/max(vec3(.003),1.-v);}
`

export const terrainFragment = `#version 300 es
${common}
uniform sampler2D sceneColor, tiles, relief;
uniform vec2 worldExtent;
uniform float useTiles, useRelief, scrollFactor;
layout(location=0) out vec4 materialOut;
layout(location=1) out vec4 movementOut;
layout(location=2) out vec4 pigmentOut;
float stoneDistance(vec2 w){return (texture(tiles,w/worldExtent).r*255.-128.)/8.;}
void main(){
  vec2 q=uv+jitter/size, w=worldAt(q);
  vec2 pixel=1./size;
  vec3 c=texture(sceneColor,q).rgb;
  float l=lum(c);
  float gx=lum(texture(sceneColor,q+vec2(pixel.x,0.)).rgb)-lum(texture(sceneColor,q-vec2(pixel.x,0.)).rgb);
  float gy=lum(texture(sceneColor,q+vec2(0.,pixel.y)).rgb)-lum(texture(sceneColor,q-vec2(0.,pixel.y)).rgb);
  float distanceIn=stoneDistance(w);
  float stone = useTiles>.5 ? smoothstep(-1.4,1.4,distanceIn) : smoothstep(.025,.12,l);
  vec4 tileMat=texture(relief,fract(w/768.));
  vec2 Nxy=mix(vec2(0.),tileMat.rg*2.-1.,useRelief)*mix(.0,.61,stone);
  float rough=mix(.69,mix(.64,tileMat.b,useRelief),stone);
  float h=mix(.16,.60,stone);
  if(stone>.5 && useTiles>.5) {
    vec2 slope=vec2(stoneDistance(w+vec2(3.,0.))-stoneDistance(w-vec2(3.,0.)),
                    stoneDistance(w+vec2(0.,3.))-stoneDistance(w-vec2(0.,3.)))/6.;
    float edge=exp(-max(0.,distanceIn)/5.4);
    Nxy+=edge*.55*slope*vec2(-1.,1.);
    h-=edge*.14;

  }
  // Trim, markers, text and fittings painted in the scene retain a relief response.
  float hardware=smoothstep(.12,.43,c.r-c.b)*smoothstep(.19,.45,l);
  Nxy=clamp(Nxy+vec2(-gx,-gy)*1.5,-.94,.94);
  float metallic=hardware*.83;
  rough=mix(rough,.29,hardware);
  h=mix(h+min(.06,l*.075),.74,hardware);
  materialOut=vec4(Nxy*.5+.5,rough,h);
  pigmentOut=vec4(0.);
  movementOut=vec4(packVelocity((uv-previousUV(worldAt(uv)))*mix(scrollFactor,1.,stone)),metallic,max(hardware,stone*.28));
}`

export const objectVertex = `#version 300 es
precision highp float;
uniform vec2 center, previousCenter, extent, pivot, origin,view,lastView,lastOrigin,size,jitter;
uniform float rotation, previousRotation;
out vec2 local, displacement;
mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
  local=vec2(float(gl_VertexID & 1),float(gl_VertexID >> 1));
  vec2 offset=(local-pivot)*extent;
  vec2 world=center+spin(rotation)*offset;
  vec2 prev=previousCenter+spin(previousRotation)*offset;
  vec2 screen=(world-origin)/view;
  displacement=(screen-(prev-lastOrigin)/lastView)*vec2(1.,-1.);
  gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.)-2.*jitter/size,0.,1.);
}`

export const objectFragment = `#version 300 es
precision highp float;
in vec2 local,displacement;
uniform sampler2D normalMap,pigmentMap;
uniform vec3 tint;
uniform float pigmentMode,featherFoot;
uniform vec2 atlasTile,size;
uniform float atlasSide,hasMap,metalness,roughness,depth,rotation,mode;
layout(location=0) out vec4 materialOut;
layout(location=1) out vec4 movementOut;
layout(location=2) out vec4 pigmentOut;
void main(){
  vec2 d=(local-.5)*2.;
  vec3 n;
  float r=roughness,h=depth;
  pigmentOut=vec4(0.);
  if(hasMap>.5){
    vec2 q=(atlasTile+clamp(local,.004,.996))/atlasSide;
    vec4 m=texture(normalMap,q);
    m.a*=1.-featherFoot*smoothstep(.59,.95,local.y);
    if(m.a<.35)discard;
    n=vec3(m.rg*2.-1.,0.);
    n.z=sqrt(max(.01,1.-dot(n.xy,n.xy)));
    r=m.b;
    if(pigmentMode>.5){
      vec4 albedo=texture(pigmentMap,q);
      float glow=clamp((albedo.a-.25)/.75,0.,1.);
      pigmentOut=vec4(albedo.rgb*tint,(pigmentMode>1.5?.60:.10)+.35*glow);
    }
  }else{
    if(dot(d,d)>1.)discard;
    n=normalize(vec3(d.x,-d.y,sqrt(max(.01,1.-dot(d,d)))));
  }
  float cs=cos(rotation),sn=sin(rotation);
  n.xy=mat2(cs,-sn,sn,cs)*n.xy;
  h+=n.z*.04;
  materialOut=vec4(n.xy*.5+.5,r,h);
  movementOut=vec4(clamp(displacement*size/40.+.5,0.,1.),metalness,1.);
}`

export const chainVertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 position;
layout(location=1) in vec2 historyPosition;
layout(location=2) in vec2 texcoord;
layout(location=3) in vec2 axis;
uniform vec2 origin,view,lastOrigin,lastView,size,jitter;
out vec2 coords,rot,displacement;
void main(){
  vec2 screen=(position-origin)/view;
  displacement=(screen-(historyPosition-lastOrigin)/lastView)*vec2(1.,-1.);
  coords=texcoord;rot=axis;
  gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.)-2.*jitter/size,0.,1.);
}`
export const chainFragment = `#version 300 es
precision highp float;
in vec2 coords,rot,displacement;
uniform sampler2D normalMap;
uniform vec2 size;
layout(location=0) out vec4 materialOut;
layout(location=1) out vec4 movementOut;
layout(location=2) out vec4 pigmentOut;
void main(){
  vec4 m=texture(normalMap,coords);
  if(m.a<.32)discard;
  vec2 nxy=mat2(rot,-rot.y,rot.x)*(m.rg*2.-1.);
  materialOut=vec4(nxy*.5+.5,m.b,.82);
  pigmentOut=vec4(0.);
  movementOut=vec4(clamp(displacement*size/40.+.5,0.,1.),.91,1.);
}`

// Lat-long RGBE is decoded before interpolation/convolution by the uploader.
export const lightingFragment = `#version 300 es
${common}
uniform sampler2D sceneColor, material, movement, environment, irradiance,pigments;
uniform float envLod,environmentScale,regionDepth;
out vec4 result;
const float PI=3.14159265;
vec2 sphere(vec3 d){return vec2(.5+atan(d.z,d.x)/(2.*PI),acos(clamp(d.y,-1.,1.))/PI);}
vec3 env(vec3 d,float lod){return textureLod(environment,sphere(d),min(lod,envLod)).rgb*environmentScale;}
vec3 fresnel(vec3 f0,float u){return f0+(1.-f0)*pow(1.-clamp(u,0.,1.),5.);}
vec3 direct(vec3 base, vec3 N, vec3 L, vec3 V, float rough, float metal, vec3 light) {
  vec3 H=normalize(L+V);
  float NoL=max(0.,dot(N,L)),NoV=max(.035,dot(N,V)),NoH=max(0.,dot(N,H)),VoH=max(0.,dot(V,H));
  float a2=max(.005,rough*rough*rough*rough),d=NoH*NoH*(a2-1.)+1.;
  float D=a2/(PI*d*d),G=.5/max(.001,NoL*sqrt(NoV*NoV*(1.-a2)+a2)+NoV*sqrt(NoL*NoL*(1.-a2)+a2));
  vec3 F=fresnel(mix(vec3(.016),base,metal),VoH);
  return ((1.-F)*base*(1.-metal)/PI+D*G*F)*light*NoL;
}
float depthAt(vec2 p){return texture(material,p).a;}
float caustic(vec2 w){
  vec2 q=w*.024;
  float f=sin(q.x+q.y*.51+clockTime*.21)+.50*sin(q.y*1.38-q.x*.81-clockTime*.18)+.32*sin(q.x*1.83+q.y*1.31+.7);
  return pow(max(0.,1.-abs(f)*1.82),4.);
}
void main(){
  vec2 p=uv+jitter/size,world=worldAt(p);
  vec4 m=texture(material,uv), motion=texture(movement,uv);
  vec3 srgb=texture(sceneColor,p).rgb;
  vec4 pigment=texture(pigments,uv);
  float live=step(.06,pigment.a), membrane=step(.54,pigment.a);
  float glow=clamp((pigment.a-mix(.10,.60,membrane))/.35,0.,1.);
  vec3 base=linearize(mix(srgb,pigment.rgb,live));
  vec2 xy=m.rg*2.-1.;
  vec3 N=normalize(vec3(xy,sqrt(max(.015,1.-dot(xy,xy)))));
  float rough=clamp(m.b,.11,1.), z=m.a, metal=motion.b;
  vec3 V=vec3(0.,0.,1.), lightVector=vec3((lightWorld-world)*vec2(1.,-1.),42.);
  float lampDistance2=dot(lightVector,lightVector);
  vec3 key=normalize(vec3(-.53,.78,.53)),lamp=normalize(lightVector);
  vec2 offset=vec2(-.54,.8)/view;
  float horizon=0.,ao=0.;
  float receiver=smoothstep(.27,.50,z);
  for(int i=1;i<=4;i++){
    float r=float(i)*3.1;
    horizon=max(horizon,receiver*smoothstep(.012,.11,depthAt(uv+offset*r)-z-r*.004)*(1.-float(i)*.12));
    vec2 a=vec2(cos(float(i)*2.4),sin(float(i)*2.4));
    ao+=receiver*smoothstep(.025,.25,depthAt(uv+a*r/view)-z)*.14;
  }
  // Mirror rays in the water volume: trace the height field, then use the
  // environment when the reflected ray leaves the available geometry.
  vec3 R=reflect(-V,N);
  vec3 reflected=env(R,rough*envLod);
  if(metal>.28 || (rough<.52 && z>.43)){
    float previousTravel=0.;
    for(int i=1;i<=6;i++){
      float travel=float(i*i)*1.8;
      vec2 q=uv+R.xy*travel/view;
      if(any(lessThan(q,vec2(.001)))||any(greaterThan(q,vec2(.999))))break;
      // Higher values are closer to the camera. A descending reflection
      // can strike either the rear wall or a raised surface beside the ray.
      float ray=z+.018+R.z*travel/110.;
      float surface=depthAt(q);
      if(abs(surface-z)>.032 && surface>=ray && surface-ray<.18){
        float low=previousTravel,high=travel;
        for(int j=0;j<3;j++){
          float mid=(low+high)*.5;
          float gap=z+.018+R.z*mid/110.-depthAt(uv+R.xy*mid/view);
          if(gap>0.)low=mid;else high=mid;
        }
        q=uv+R.xy*high/view;
        vec2 border=min(q,1.-q);
        float confidence=smoothstep(0.,.04,min(border.x,border.y))*(1.-rough);
        reflected=mix(reflected,linearize(texture(sceneColor,q).rgb)*2.1,confidence);
        break;
      }
      previousTravel=travel;
    }
  }
  float caust=caustic(world);
  vec3 F=fresnel(mix(vec3(.016),base,metal),max(.04,N.z));
  vec3 ambient=texture(irradiance,sphere(N)).rgb/PI*base*(1.-metal)*(1.-F);
  vec3 lit=ambient*.45*(1.-ao)+reflected*.51*F*(1.-rough*.36);
  lit+=direct(base,N,key,V,rough,metal,keyColor*(1.85+caust*.78)*(1.-horizon*.87));
  lit+=direct(base,N,lamp,V,rough,metal,vec3(1.,.68,.38)*exp(-vec3(.0035,.0018,.0009)*sqrt(lampDistance2))*9100./lampDistance2);
  lit+=base*(.22+.21*motion.a);
  // Submerged skin takes blue-green fill from the water on the unlit flank,
  // while the moving hook lamp picks out scales on its facing side.
  float skin=step(.71,z)*step(z,.77)*step(metal,.20)*motion.a;
  float facing=max(dot(N,lamp),0.);
  vec3 submerged=mix(vec3(.61,.85,.91),vec3(.91,.98,1.),facing);
  lit=mix(lit,lit*submerged+base*water*(.12+.32*(1.-facing)),skin);
  lit+=skin*vec3(.8,.48,.22)*pow(max(dot(N,normalize(lamp+V)),0.),18.)*93./lampDistance2;
  // Water-to-cuticle Fresnel. Filter the scale glint with the baked
  // roughness so polished plates and soft skin respond differently.
  if(live>.5){
    float coatF=.012+.988*pow(1.-max(0.,N.z),5.);
    float coatRough=max(.16,rough*.68);
    lit=lit*(1.-coatF)+env(R,coatRough*envLod)*coatF*(1.-ao);
  }
  // The thin bell transmits warm backlight strongest at its grazing rim.
  float rim=pow(1.-max(0.,N.z),1.6);
  lit+=membrane*base*(vec3(.12,.60,.62)*rim
      +vec3(1.,.59,.24)*max(0.,-dot(lamp,N))*5300./lampDistance2);
  lit+=live*glow*mix(base*1.4,vec3(.76,.27,.052),membrane*.89);
  if(live>.5){
    // The authored image retains cavity detail below atlas-normal resolution
    // (gill slits, sockets, seams). Recover only occlusion from that image;
    // direct and reflected light above still track the live lamp and camera.
    float cavity=clamp((lum(linearize(srgb))+.012)/(lum(base)+.045),.12,1.);
    float flank=smoothstep(-.25,.78,dot(N,key));
    lit*=mix(.29,1.,sqrt(cavity))*mix(.54,1.,flank);
    lit*=mix(.71,1.,membrane);
  }
  float back=clamp(1.-z,.04,1.);
  float shaftCoord=world.x*.033+world.y*.010;
  float shafts=pow(.5+.5*cos(shaftCoord+sin(world.y*.008+clockTime*.09)*.53),5.);
  float dispersion=exp(-max(0.,world.y)*.0018);
  float path=back*(.63+regionDepth*.18);
  vec3 extinction=vec3(.34,.16,.09);
  vec3 T=exp(-extinction*path);
  lit*=mix(.69,1.,smoothstep(.19,.60,z));
  lit=lit*T + water*(1.-T)*(.13+shafts*.19*dispersion);
  lit+=water*(.004+shafts*.019)*back*dispersion*(1.-horizon*.88);
  if(z<.29){
    // Shafts enter through the upper opening and broaden with path length.
    // Project their light through suspended silt on the far water plane.
    float reach=max(world.y-opening.y,0.);
    float shaftX=world.x+.36*reach-opening.x;
    float width=9.+.105*reach;
    float beam=exp(-shaftX*shaftX/(width*width))+.32*exp(-pow(abs(shaftX+38.)/(width*.45+4.),2.));
    float stripe=.68+.32*sin((shaftX+world.y*.023)*.58);
    float attenuation=exp(-reach*.0048);
    float lightPath=beam*stripe*attenuation;
    lit+=vec3(.028,.054,.048)*lightPath;
    vec2 dustWorld=world+origin*(regionDepth==0.?-.06:-.035)+vec2(clockTime*.9,-clockTime*.55);
    vec2 cellId=floor(dustWorld/21.);
    vec2 seed=fract(sin(vec2(dot(cellId,vec2(41.7,117.3)),dot(cellId,vec2(75.1,39.7))))*43758.545);
    vec2 speck=(fract(dustWorld/21.)-(.09+.82*seed))*21.;
    float mote=(1.-smoothstep(.20,.88,length(speck)))*step(.74,seed.y);
    lit+=mote*vec3(.08,.12,.10)*(.17+lightPath*.83+650./lampDistance2);
  }
  // Light is emitted by phospores and lamp cores over and above reflected light.
  float emission=smoothstep(.71,.97,max(srgb.r,max(srgb.g,srgb.b)))*(1.-metal*.72);
  lit+=base*emission*.37*(1.-live);
  result=vec4(packHDR(max(lit,vec3(0.))),z);
}`

export const temporalFragment = `#version 300 es
${common}
uniform sampler2D lit,history,movement;
uniform float historyWeight;
out vec4 result;
void main(){
  vec4 c=texture(lit,uv);
  vec2 vel=unpackVelocity(texture(movement,uv).rg);
  vec2 prev=uv-vel;
  vec4 hist=texture(history,prev);
  vec2 delta=1./size;
  vec3 lo=c.rgb,hi=c.rgb;
  vec3 a=texture(lit,uv+vec2(delta.x,0.)).rgb, b=texture(lit,uv-vec2(delta.x,0.)).rgb;
  vec3 d=texture(lit,uv+vec2(0.,delta.y)).rgb, e=texture(lit,uv-vec2(0.,delta.y)).rgb;
  lo=min(min(min(a,b),min(d,e)),lo); hi=max(max(max(a,b),max(d,e)),hi);
  float accept=step(abs(hist.a-c.a),.036)*float(all(greaterThan(prev,vec2(0.)))&&all(lessThan(prev,vec2(1.))));
  float w=historyWeight*accept*exp(-length(vel*size)*.11);
  result=vec4(mix(c.rgb,clamp(hist.rgb,lo-.006,hi+.006),w),c.a);
}`

export const bloomFragment = `#version 300 es
${common}
uniform sampler2D source;
uniform vec2 direction;
uniform float extractBright;
out vec4 result;
vec3 sampleLight(vec2 p){
  vec3 c=unpackHDR(texture(source,p).rgb);
  return extractBright>.5?c*smoothstep(.45,1.55,max(c.r,max(c.g,c.b))):c;
}
void main(){
  vec3 c=sampleLight(uv)*.227027;
  c+=(sampleLight(uv+direction*1.3846)+sampleLight(uv-direction*1.3846))*.316216;
  c+=(sampleLight(uv+direction*3.2308)+sampleLight(uv-direction*3.2308))*.070270;
  result=vec4(packHDR(c),1.);
}`

export const outputFragment = `#version 300 es
${common}
uniform sampler2D resolved,bloom,movement,sourceColor;
uniform float shutter,shaftSignals;
out vec4 result;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec4 c=texture(resolved,uv);
  vec2 v=unpackVelocity(texture(movement,uv).rg);
  vec3 hdr=unpackHDR(c.rgb);
  if(shutter>0. && dot(v*size,v*size)>1.){
    float wt=1.;
    vec2 sweep=v*min(shutter,3./max(1.,length(v*size)));
    for(int i=1;i<=3;i++){
      vec4 s=texture(resolved,uv+sweep*(float(i)/3.-.5));
      float ok=step(abs(s.a-c.a),.025)*.48;
      hdr+=unpackHDR(s.rgb)*ok;wt+=ok;
    }
    hdr/=wt;
  }
  hdr+=unpackHDR(texture(bloom,uv).rgb)*.105;
  float vignette=1.-.15*smoothstep(.10,.87,dot(uv-.5,uv-.5)*1.8);
  vec3 mapped=aces(hdr*vignette*.85);
  vec3 rgb=1.055*pow(mapped,vec3(1./2.4))-.055;
  if(shaftSignals>.5){
    vec3 signal=texture(sourceColor,uv).rgb;
    float amber=smoothstep(.055,.11,signal.r-signal.g)*smoothstep(.07,.14,signal.g-signal.b);
    rgb=mix(rgb,signal,amber);
  }
  float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  result=vec4(clamp(rgb+(noise-.5)/255.,0.,1.),1.);
}`
