import type * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Exports a Three.js object hierarchy as a binary glTF 2.0 (.glb) file
 * compatible with Unreal Engine 5, Unity, Godot, and Blender (1 unit = 1m, Y-up).
 */
export async function exportObjectToGLB(
  object: THREE.Object3D,
  filename: string,
  animations?: THREE.AnimationClip[]
): Promise<number> {
  const exporter = new GLTFExporter();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      object,
      (res) => {
        if (res instanceof ArrayBuffer) resolve(res);
        else reject(new Error('Expected binary ArrayBuffer from GLTFExporter'));
      },
      (err) => reject(err),
      {
        binary: true,
        onlyVisible: !(animations && animations.length > 0),
        trs: Boolean(animations && animations.length > 0),
        ...(animations && animations.length > 0 ? { animations } : {}),
      }
    );
  });
  const blob = new Blob([buffer], { type: 'model/gltf-binary' });
  triggerDownload(blob, filename.endsWith('.glb') ? filename : `${filename}.glb`);
  return buffer.byteLength;
}

/**
 * Exports a Three.js object hierarchy as a Wavefront .obj mesh.
 */
export function exportObjectToOBJ(object: THREE.Object3D, filename: string): number {
  const exporter = new OBJExporter();
  const text = exporter.parse(object);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, filename.endsWith('.obj') ? filename : `${filename}.obj`);
  return blob.size;
}
