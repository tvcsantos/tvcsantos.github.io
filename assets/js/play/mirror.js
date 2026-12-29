// Reflections on the river: the scene drawn upside down about the water level.
import * as T from '../../lib/three.min.js';
import { U } from './materials.js';

export function createMirror(renderer, level) {
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
  const cam = new T.PerspectiveCamera(), flip = new T.Object3D();
  cam.matrixWorldAutoUpdate = false;
  flip.position.y = level * 2;
  flip.scale.y = -1;
  flip.updateMatrix();
  U.mirror.value = target.texture;

  return {
    // `size`: the main render target. The water itself must be hidden.
    render(scene, camera, size) {
      U.screen.value.set(size.width, size.height);
      const w = Math.ceil(size.width / 3), h = Math.ceil(size.height / 3);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      camera.updateMatrixWorld();
      cam.near = camera.near; cam.far = camera.far;
      cam.matrixWorldInverse.copy(camera.matrixWorldInverse).multiply(flip.matrix);
      cam.matrixWorld.copy(cam.matrixWorldInverse).invert();
      // Mirroring also left to right keeps triangles facing the right way;
      // the water shader undoes it when it looks the picture up
      cam.projectionMatrix.copy(camera.projectionMatrix);
      for (const i of [0, 4, 8, 12]) cam.projectionMatrix.elements[i] *= -1;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
    },
  };
}
