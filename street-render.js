(() => {
  'use strict';
  const T = window.THREE;
  const D = window.Tideline;

  const hdrProbes = Object.create(null);

  let floatLinearSupported = null;
  function createHDRSkyTexture(kind, renderer, cache = false) {
    if (renderer && floatLinearSupported === null) {
      floatLinearSupported = Boolean(renderer.capabilities.isWebGL2 && renderer.extensions.get('OES_texture_float_linear'));
    }
    const useFloat = Boolean(floatLinearSupported && typeof Float32Array !== 'undefined');
    const cacheKey = kind + (useFloat ? ':hdr' : ':ldr');
    if (cache && hdrProbes[cacheKey]) return hdrProbes[cacheKey];
    const width = 512;
    const height = 256;
    const pixels = useFloat ? new Float32Array(width * height * 4) : new Uint8Array(width * height * 4);
    const random = D.rng(428113);
    const roofs = Array.from({ length: 84 }, () => .012 + random() * .098);
    const roofStyles = roofs.map(() => random());

    const presets = {
      day: {
        zenith: [.10, .38, 1.06], midSky: [.42, .72, 1.18], horizon: [1.14, 1.26, 1.38],
        ground: [.22, .24, .23], waterBounce: [.18, .34, .40],
        sunColor: [14.5, 11.8, 8.6], mieTint: [1.55, 1.28, .88], sunLon: .68, sunLat: .24, sunSharp: 175,
        cloudTop: [2.65, 2.52, 2.34], cloudBase: [.48, .62, .80], cloudGain: 1.05,
        facade: [.70, .65, .58], eaveCol: [.22, .25, .29], windowCol: [.42, .72, 1.12], windowBoost: 1.25,
        lanternCol: [1.2, .82, .45], lanternBoost: 0.15,
      },
      dusk: {
        zenith: [.11, .22, .58], midSky: [.42, .38, .62], horizon: [2.15, .94, .42],
        ground: [.14, .14, .18], waterBounce: [.32, .24, .26],
        sunColor: [18.0, 6.8, 2.1], mieTint: [2.35, 1.02, .38], sunLon: .68, sunLat: .075, sunSharp: 120,
        cloudTop: [2.85, 1.42, .68], cloudBase: [.28, .25, .42], cloudGain: 1.0,
        facade: [.40, .33, .31], eaveCol: [.15, .15, .20], windowCol: [4.2, 2.35, .86], windowBoost: 2.35,
        lanternCol: [5.4, 2.15, .62], lanternBoost: 1.45,
      },
      night: {
        zenith: [.018, .050, .155], midSky: [.048, .098, .23], horizon: [.12, .20, .35],
        ground: [.042, .058, .092], waterBounce: [.065, .11, .17],
        sunColor: [1.45, 1.75, 2.55], mieTint: [.32, .44, .72], sunLon: .25, sunLat: .28, sunSharp: 160,
        cloudTop: [.16, .24, .40], cloudBase: [.032, .058, .115], cloudGain: .45,
        facade: [.09, .12, .18], eaveCol: [.04, .06, .10], windowCol: [4.6, 2.55, .95], windowBoost: 2.8,
        lanternCol: [6.2, 2.45, .72], lanternBoost: 2.2,
      },
    };
    const P = presets[kind] || presets.day;

    function cloudFbm(u, v) {
      const a = Math.sin(u * 12.566 + 1.1) * Math.cos(v * 9.42 + .5);
      const b = Math.sin(u * 25.132 - v * 18.85 + 2.3) * .5;
      const c = Math.cos(u * 50.265 + v * 31.41 - .7) * .25;
      const d = Math.sin(u * 87.96 - v * 56.5 + 1.7) * .12;
      const e = Math.cos(u * 150.8 + v * 94.2 - 1.9) * .06;
      return (a + b + c + d + e) * .5 + .5;
    }

    for (let y = 0; y < height; y++) {
      const latitude = (y + .5) / height - .5;
      const elev = D.clamp(latitude * 2.0, 0, 1);
      const rayleighMid = Math.pow(elev, .48);
      const rayleighTop = Math.pow(elev, 1.35);
      const cloudBand = latitude > .032 && latitude < .46
        ? Math.sin(D.clamp((latitude - .032) / .428, 0, 1) * Math.PI)
        : 0;
      const dLat = latitude - P.sunLat;
      const dLat2 = dLat * dLat * 4.0;
      const horizonGlow = Math.exp(-22.0 * Math.abs(latitude - .006)) * (kind === 'dusk' ? .88 : kind === 'day' ? .34 : .26);
      const groundFactor = latitude < -.044 ? (.58 + .95 * Math.exp(9.5 * (latitude + .044))) : 0;
      for (let x = 0; x < width; x++) {
        const longitude = (x + .5) / width;
        const dLon = Math.min(Math.abs(longitude - P.sunLon), 1 - Math.abs(longitude - P.sunLon));
        const sunDist2 = dLon * dLon * 9.0 + dLat2;
        const sunDisk = Math.exp(-P.sunSharp * sunDist2);
        const sunHalo = Math.exp(-13.0 * sunDist2) * .42;
        const mieScatter = Math.exp(-3.4 * sunDist2) * (kind === 'dusk' ? .55 : .24);
        const block = Math.floor(longitude * roofs.length);
        const lot = longitude * roofs.length - block;
        const terrace = .046 * Math.sin(longitude * Math.PI * 6 + 1.2) + .018 * Math.cos(longitude * Math.PI * 14 - .6);
        const landward = .5 - .5 * Math.cos((longitude - .5) * Math.PI * 2);
        const roof = (roofs[block] + Math.max(0, terrace)) * (.16 + landward * 1.58);
        const street = latitude > -.062 && latitude < roof && lot > .06 && lot < .95;
        const isEave = street && latitude > roof - .014;
        const windows = street && !isEave && latitude > -.024 && Math.floor((latitude + .024) * 360) % 5 < 2
          && Math.floor(longitude * 540) % 4 < 2 && roofStyles[block] > .40;
        const lanternRow = street && !isEave && latitude > -.036 && latitude < -.018
          && Math.floor(longitude * 420) % 6 === 2 && roofStyles[block] > .28;
        let cloudCov = 0;
        let cloudLit = .5;
        let silverLining = 0;
        if (!street && cloudBand > .01) {
          const n = cloudFbm(longitude, latitude * 2.25);
          cloudCov = D.clamp((n - .52) * 3.25, 0, 1) * cloudBand * P.cloudGain;
          if (cloudCov > .005) {
            const sunProx = Math.exp(-4.5 * sunDist2);
            cloudLit = D.clamp(.30 + sunProx * .72 + (latitude - .07) * 1.45, 0, 1);
            silverLining = sunProx * (1.0 - cloudCov * .65) * cloudCov * 1.45;
          }
        }
        const waterSide = D.clamp(1.0 - landward * 1.35, 0, 1);
        const offset = (y * width + x) * 4;
        for (let channel = 0; channel < 3; channel++) {
          let value;
          if (latitude < -.044) {
            const baseG = P.ground[channel] * (1 - waterSide * .55) + P.waterBounce[channel] * waterSide * .55;
            const cityBounce = P.lanternCol[channel] * P.lanternBoost * .035 * (1 - waterSide) * Math.exp(6.0 * (latitude + .044));
            value = baseG * groundFactor + cityBounce;
          } else {
            const lowToMid = P.horizon[channel] + (P.midSky[channel] - P.horizon[channel]) * rayleighMid;
            value = lowToMid + (P.zenith[channel] - lowToMid) * rayleighTop;
          }
          if (!street) {
            value += mieScatter * P.mieTint[channel];
            if (cloudCov > .005) {
              const cCol = P.cloudBase[channel] + (P.cloudTop[channel] - P.cloudBase[channel]) * cloudLit;
              value = value * (1 - cloudCov * .80) + (cCol + silverLining * P.mieTint[channel]) * cloudCov * .80;
            }
            value += (sunDisk + sunHalo) * P.sunColor[channel] + horizonGlow * P.horizon[channel] * .44;
          } else if (lanternRow && P.lanternBoost > .2) {
            value = P.lanternCol[channel] * (.75 + .5 * roofStyles[block]) * P.lanternBoost;
          } else if (windows) {
            value = P.windowCol[channel] * (.68 + .55 * roofStyles[block]) * P.windowBoost;
          } else if (isEave) {
            value = P.eaveCol[channel] * (.85 + roofStyles[block] * .25);
          } else {
            value = P.facade[channel] * (.76 + roofStyles[block] * .32);
          }
          pixels[offset + channel] = useFloat ? Math.max(0, value) : Math.round(D.clamp(value, 0, 1) * 255);
        }
        pixels[offset + 3] = useFloat ? 1.0 : 255;
      }
    }
    const sky = new T.DataTexture(pixels, width, height, T.RGBAFormat, useFloat ? T.FloatType : T.UnsignedByteType);
    sky.colorSpace = useFloat ? T.LinearSRGBColorSpace : T.SRGBColorSpace;
    sky.mapping = T.EquirectangularReflectionMapping;
    sky.wrapS = T.RepeatWrapping;
    sky.generateMipmaps = !useFloat;
    sky.magFilter = T.LinearFilter;
    sky.minFilter = useFloat ? T.LinearFilter : T.LinearMipmapLinearFilter;
    sky.needsUpdate = true;
    if (cache) hdrProbes[cacheKey] = sky;
    return sky;
  }
  function harborReflectionTexture() {
    return createHDRSkyTexture('dusk', null, true);
  }
  function bakeEnvironmentPreset(renderer, kind) {
    if (!renderer.capabilities.isWebGL2 || !renderer.extensions.has('EXT_color_buffer_float')) return null;
    const generator = new T.PMREMGenerator(renderer);
    generator.compileEquirectangularShader();
    const source = createHDRSkyTexture(kind, renderer, false);
    try {
      return generator.fromEquirectangular(source);
    } finally {
      source.dispose();
      generator.dispose();
    }
  }

  function makeStreetEffects(renderer, scene, world, mode, compact = false) {
    const resetShadows = () => {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
    };
    resetShadows();

    const reflection = world.roadReflection;
    const target = new T.WebGLRenderTarget(2, 2, {
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: renderer.capabilities.isWebGL2 ? T.LinearMipmapLinearFilter : T.LinearFilter,
      magFilter: T.LinearFilter,
    });
    target.texture.generateMipmaps = renderer.capabilities.isWebGL2;
    target.texture.name = 'Baixi planar reflection';
    const blankReflection = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat);
    blankReflection.name = 'Baixi blank reflection';
    blankReflection.minFilter = T.LinearFilter;
    blankReflection.magFilter = T.LinearFilter;
    blankReflection.generateMipmaps = false;
    blankReflection.needsUpdate = true;
    reflection.image.value = target.texture;
    const mirror = new T.PerspectiveCamera();
    const vertical = new T.Vector3(0, 1, 0);
    const surface = new T.Plane(vertical, 0);
    const tilted = new T.Plane();
    const forward = new T.Vector3();
    const reflectedDirection = new T.Vector3();
    const worldUp = new T.Vector3();
    const clip = new T.Vector4();
    const farCorner = new T.Vector4();
    const bias = new T.Matrix4().set(
      .5, 0, 0, .5,
      0, .5, 0, .5,
      0, 0, .5, .5,
      0, 0, 0, 1,
    );
    const lastPosition = new T.Vector3();
    const lastDirection = new T.Vector3();
    let sampledAt = -100;
    let lastMode = '';
    let lastSurface = '';
    let lastAspect = 0;
    const canEnv = Boolean(renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float'));
    let envSuite = Object.create(null);

    function getEnvironment(key) {
      if (!canEnv) return null;
      if (!envSuite[key]) envSuite[key] = bakeEnvironmentPreset(renderer, key);
      return envSuite[key]?.texture ?? null;
    }

    function reflect(camera, kind) {
      const floor = kind === 'water' ? -.47 : .020;
      surface.constant = -floor - (kind === 'water' ? .09 : .032);
      mirror.position.copy(camera.position);
      mirror.position.y = 2 * floor - camera.position.y;
      worldUp.set(0, 1, 0).transformDirection(camera.matrixWorld).reflect(vertical);
      mirror.up.copy(worldUp);
      reflectedDirection.copy(forward).reflect(vertical).add(mirror.position);
      mirror.lookAt(reflectedDirection);
      mirror.far = camera.far;
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      reflection.projection.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

      // Clip the mirror at the road plane with an oblique near plane.
      tilted.copy(surface).applyMatrix4(mirror.matrixWorldInverse);
      clip.set(tilted.normal.x, tilted.normal.y, tilted.normal.z, tilted.constant);
      const matrix = mirror.projectionMatrix.elements;
      farCorner.set((Math.sign(clip.x) + matrix[8]) / matrix[0], (Math.sign(clip.y) + matrix[9]) / matrix[5],
        -1, (1 + matrix[10]) / matrix[14]);
      clip.multiplyScalar(2 / clip.dot(farCorner));
      matrix[2] = clip.x;
      matrix[6] = clip.y;
      matrix[10] = clip.z + 1 - .001;
      matrix[14] = clip.w;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();

      const isUltra = mode() === 'ultra';
      const pixelWidth = compact ? 380 : isUltra ? 768 : 640;
      const h = Math.min(compact ? 220 : isUltra ? 460 : 420, Math.max(110, Math.round(pixelWidth / camera.aspect)));
      const w = Math.max(200, Math.round(h * camera.aspect));
      if (w !== target.width || h !== target.height) target.setSize(w, h);
      const previousTarget = renderer.getRenderTarget();
      const recalculateShadows = renderer.shadowMap.needsUpdate;
      const waterMesh = world.water;
      const wasWaterVisible = waterMesh ? waterMesh.visible : false;
      renderer.shadowMap.needsUpdate = false;
      reflection.strength.value = 0;
      reflection.waterStrength.value = 0;
      reflection.image.value = blankReflection;
      if (waterMesh) waterMesh.visible = false;
      try {
        renderer.setRenderTarget(target);
        renderer.render(scene, mirror);
      } finally {
        renderer.setRenderTarget(previousTarget);
        reflection.image.value = target.texture;
        if (waterMesh) waterMesh.visible = wasWaterVisible;
        renderer.shadowMap.needsUpdate = recalculateShadows;
      }
    }

    function prepare(camera, state, surfaceKind, changingView = false) {
      const display = mode();
      const isUltra = display === 'ultra';
      const high = isUltra || display === 'high';
      if (high && canEnv) {
        const duskMix = world.skyUniforms?.duskMix?.value ?? 0;
        const key = state.night > .52 ? 'night' : (duskMix > .16 || state.night > .18) ? 'dusk' : 'day';
        scene.environment = getEnvironment(key);
      } else {
        scene.environment = null;
      }
      const roadSsr = surfaceKind === 'road' && D.roadScreenReflect(display, state, compact);
      const eligible = high && surfaceKind && !state.sheltered && camera.position.y > .1 &&
        (surfaceKind === 'water' || (state.wetness > .34 && !roadSsr));
      reflection.strength.value = 0;
      reflection.waterStrength.value = 0;
      if (!eligible) {
        lastSurface = '';
        return;
      }
      camera.updateMatrixWorld();
      camera.getWorldDirection(forward);
      const moved = lastPosition.distanceToSquared(camera.position) > (isUltra ? .16 : .35) || lastDirection.dot(forward) < (isUltra ? .9994 : .9987);
      const age = state.clock - sampledAt;
      const due = age >= (compact ? .60 : isUltra ? .22 : .34) || (moved && age >= (compact ? .24 : isUltra ? .10 : .15));
      // Keep the previous world-projected image while the lens moves to its new mount.
      if (surfaceKind !== lastSurface || display !== lastMode || lastAspect !== camera.aspect || age < 0 ||
        age >= .90 || (!changingView && due)) {
        reflect(camera, surfaceKind);
        sampledAt = state.clock;
        lastPosition.copy(camera.position);
        lastDirection.copy(forward);
      }
      lastMode = display;
      lastSurface = surfaceKind;
      lastAspect = camera.aspect;
      const strength = surfaceKind === 'water' ? reflection.waterStrength : reflection.strength;
      strength.value = 1;
    }
    prepare.warmup = () => {
      if (canEnv) getEnvironment('day');
      return envSuite;
    };
    prepare.reset = () => {
      if (envSuite) {
        for (const key of Object.keys(envSuite)) envSuite[key]?.dispose();
      }
      envSuite = Object.create(null);
      scene.environment = null;
      reflection.image.value = target.texture;
      reflection.strength.value = 0;
      reflection.waterStrength.value = 0;
      sampledAt = -100;
      lastSurface = '';
      resetShadows();
    };
    return prepare;
  }

  Object.assign(D, { makeStreetEffects, harborReflectionTexture });
})();
