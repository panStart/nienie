import { pouchVS } from './pouchSpace.js'
export const gelVS =
  pouchVS +
  `
uniform vec4 viewport;
attribute vec3 surface;
varying vec3 lightNormal;
void main(){
 lightNormal=surface;
 gl_Position=vec4(viewport.xy+enclosed(position.xy)*viewport.zw,-.82-position.z*.1,1.);
}`
export const gelFS = `
precision highp float;
uniform vec3 jamColor;
varying vec3 lightNormal;
void main(){
 vec3 n=normalize(lightNormal);
 float gl=max(0.,dot(n,normalize(vec3(-.37,-.62,1.))));
 float shine=pow(gl,16.)*.62+pow(gl,65.)*.43;
 float rim=pow(1.-max(0.,n.z),2.);
 vec3 c=jamColor*(.68+.28*gl+.15*n.z)+vec3(shine+rim*.18);
 gl_FragColor=vec4(c,1.);
}`
