// The parts of three.js the 3D weapon models need, bundled into js/vendor/three-gltf.min.js: npm run vendor
// (three is MIT licensed, see js/vendor/three-LICENSE.txt). js/models.js loads the bundle only when a weapon has a model.
import {
  WebGLRenderer,
  OrthographicCamera,
  Scene,
  AmbientLight,
  DirectionalLight,
  Box3,
  Vector3,
  Quaternion,
  Group,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

globalThis.WT_THREE = {
  WebGLRenderer,
  OrthographicCamera,
  Scene,
  AmbientLight,
  DirectionalLight,
  Box3,
  Vector3,
  Quaternion,
  Group,
  GLTFLoader,
};
