/**
 * Lays a texture on the ground along the three axes of the world.
 *
 * The voxels have no texture coordinates. Each point of a surface takes the texture from the front, from above and from
 * the side, and mixes the three as its surface faces each axis.
 */

import type * as THREE from "three";

/** What the program of a material reads at each picture. These values change without making the program again. */
export interface TriplanarUniforms {
  readonly triplanarMap: { value: THREE.Texture };
  readonly triplanarScale: { value: THREE.Vector2 };
  /** The texture that says how rough the material is, in its blue. */
  readonly packedMap: { value: THREE.Texture };
  /** 1 when the packed texture is used, else 0. */
  readonly usePackedRoughness: { value: number };
  /** The light on the edges that are seen at a low angle. */
  readonly rimColor: { value: THREE.Color };
  readonly rimStrength: { value: number };
  readonly rimPower: { value: number };
}

const VARYINGS = `
varying vec3 vTriplanarPosition;
varying vec3 vTriplanarNormal;`;

const UNIFORMS = `
uniform sampler2D triplanarMap;
uniform vec2 triplanarScale;
uniform sampler2D packedMap;
uniform float usePackedRoughness;
uniform vec3 rimColor;
uniform float rimStrength;
uniform float rimPower;`;

const PLACE_IN_WORLD = `
vTriplanarPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTriplanarNormal = mat3(modelMatrix) * objectNormal;`;

const COLOR = `
  vec3 triplanarWeights = pow(abs(normalize(vTriplanarNormal)), vec3(4.0));
  triplanarWeights /= triplanarWeights.x + triplanarWeights.y + triplanarWeights.z;
  vec3 triplanarAt = vTriplanarPosition;
  diffuseColor.rgb *= texture2D(triplanarMap, triplanarAt.zy * triplanarScale).rgb * triplanarWeights.x
    + texture2D(triplanarMap, triplanarAt.xz * triplanarScale).rgb * triplanarWeights.y
    + texture2D(triplanarMap, triplanarAt.xy * triplanarScale).rgb * triplanarWeights.z;
`;

const ROUGHNESS = `
  float roughnessFactor = roughness;
  if (usePackedRoughness > 0.5) {
    roughnessFactor *= texture2D(packedMap, triplanarAt.zy * triplanarScale).b * triplanarWeights.x
      + texture2D(packedMap, triplanarAt.xz * triplanarScale).b * triplanarWeights.y
      + texture2D(packedMap, triplanarAt.xy * triplanarScale).b * triplanarWeights.z;
  }
`;

const RIM_LIGHT = `
  totalEmissiveRadiance += rimColor * rimStrength * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), rimPower);`;

/** The program that the material already had, such as the one of the dither, stays in it. */
export function withTriplanar<M extends THREE.MeshStandardMaterial>(material: M, uniforms: TriplanarUniforms): M {
  const compileBefore = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    compileBefore.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>${VARYINGS}`)
      .replace("#include <fog_vertex>", `#include <fog_vertex>${PLACE_IN_WORLD}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${UNIFORMS}${VARYINGS}`)
      .replace("#include <map_fragment>", COLOR)
      .replace("#include <roughnessmap_fragment>", ROUGHNESS)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>${RIM_LIGHT}`);
  };
  material.customProgramCacheKey = () => `${keyBefore.call(material)}-triplanar`;
  return material;
}
