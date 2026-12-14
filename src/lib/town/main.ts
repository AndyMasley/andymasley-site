import { chaseFraming } from './drive-framing';
import { DriveLens } from './drive-lens';
import { StreetRain } from './rain';
import { StreetLight, nextWeather, weatherFrom, rainfall, solarBearing, LATE_SUN } from './weather';
import { DriveOrbit } from './drive-orbit';
import { DriveBudget, StreetShadowCache, staticSunPass, compactRenderer, drivingFov } from './drive-budget';
import { alignAerialRoadNetwork } from './aerial-road-alignment';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { advanceRealTime, DriveEngine, LANDMARKS, MPH, RoadGraph, spawnAtLandmark, type NetworkData } from './engine';
import { validateManifest, type Quality, type V3 } from './contracts';
import { TownWorld } from './world';
import { explorationCameraOffset, explorationClipPlanes } from './exploration-view';
import { RegionalHorizon, type HorizonCatalog } from './regional-horizon';
import horizonCatalog from '../../../data/derived/town/horizon.json';
import { RegionalLandcover, type LandcoverCatalog } from './regional-landcover';
import { RegionalCanopy, type RegionalCanopyCatalog } from './regional-canopy';
import landcoverCatalog from '../../../data/derived/town/landcover.json';
import regionalCanopyCatalog from '../../../data/derived/town/regional-canopy.json';
import { geometricHorizon, observerHeightASL } from './horizon-math';
import { StreetDressing, updateDressingViewport, type StreetContext } from './street-dressing';
import type { HouseDressing } from './house-dressing';
import { RoadWear } from './road-wear';
import type { CurbParking } from './curb-parking';
import type { Traffic } from './traffic';
import { startupPosition } from './startup';
import { LIGHT_FRAME } from './summer-optics';
import { createSummerHaze, createSummerSky, createShadowAnchor, installAerialPerspective, SUMMER_LIGHT } from './atmosphere';
import { StreetMirror } from './street-reflections';
import type { TouringCar } from './vehicle';
import { applyMeasuredBridgeGrades } from './bridge-grade';
import release from '../../../data/derived/town/release.json';
import { displayRoadName, turnDistanceLabel, displayChoices } from './road-display';
import { updateChoiceControls } from './choice-controls';
import { qualityPixelRatio, readPreferences, writePreferences, readSnapshot, restoreSnapshot, saveSnapshot, snapshotDrive, type CameraMode, type ComfortMode } from './ux-state';
import { drawTownOverview } from './explore-map';
import { drawNavigationBase, drawNavigationFurniture, drawNavigationPlaces, navigationPoint, isMappedWater } from './navigation-map';
import placeDirectory from '../../../data/derived/town/place-directory.json';
import { readCriticalJson } from './critical-load';
import { CameraObstruction } from './camera-comfort';
import { RoadAudio } from './driving-audio';
import { checkTownUpdate } from './release-recovery';
import { TownWaterReflection } from './water-reflection';
import type { CinematicRenderer } from './cinematic';
import type { OnFootController } from './exploration';
import type { ExplorationSurface } from './exploration-surface';
import type { Pedestrians } from './pedestrians';
import type { createPlayerHumanoid } from './humanoid';

type CinematicModule = typeof import('./cinematic');
type RoadsideCommerce = import('./roadside-commerce').RoadsideCommerce;
const cinematicAllowed = (quality: Quality, mobile: boolean): boolean => !mobile && quality === 'high';
const ASSET_ROOT = `/town-assets/${release.directory}/`;
const WORLD_URL = `${ASSET_ROOT}manifest.json`;
const NETWORK_URL = `${ASSET_ROOT}network.json`;
const BASE_FOV = 55;
const SHADOW_MAP = LIGHT_FRAME.size;
const SHADOW_SPAN = LIGHT_FRAME.width;
// Keep the original light frame and texel snapping as the shadows lengthen.
const SHADOW_HEIGHT = LIGHT_FRAME.height;
const SHADOW_LEAD = 55;
const toWorld = (p: readonly number[]): V3 => [p[0], p[2], -p[1]];
type LandmarkKey = keyof typeof LANDMARKS;
type Session = { dispose(): void };


export async function startTown(root: HTMLElement): Promise<Session> {
  const element = <T extends HTMLElement>(name: string): T => {
    const node = root.querySelector<T>(`[data-town-${name}]`);
    if (!node) throw new Error(`The game interface is missing ${name}. Reload the page to try again.`);
    return node;
  };
  const canvas = element<HTMLCanvasElement>('canvas');
  const intro = element('intro');
  const play = element<HTMLButtonElement>('play');
  const status = element('status');
  const loading = root.querySelector<HTMLElement>('[data-town-loading]');
  const loadingLabel = root.querySelector<HTMLElement>('[data-town-loading-label]') ?? loading;
  const loadingProgress = root.querySelector<HTMLProgressElement>('[data-town-loading-progress]');
  const qualitySelect = element<HTMLSelectElement>('quality');
  const locationSelect = element<HTMLSelectElement>('location');
  const pauseButton = element<HTMLButtonElement>('pause');
  const reverseButton = element<HTMLButtonElement>('reverse');
  const cameraButton = element<HTMLButtonElement>('camera');
  const weatherButton = element<HTMLButtonElement>('weather');
  const viewButton = element<HTMLButtonElement>('view');
  const orbit = new DriveOrbit();
  let lighting: StreetLight | undefined;
  const exitButton = element<HTMLButtonElement>('exit');
  const summonButton = element<HTMLButtonElement>('summon');
  const jetpackButton = element<HTMLButtonElement>('jetpack');
  const modeText = element('mode');
  const explorationHint = element('exploration-hint');
  const footControls = element('onfoot-controls');
  const soundButton = element<HTMLButtonElement>('sound');
  const fullscreenButton = element<HTMLButtonElement>('fullscreen');
  const speedText = element('speed');
  const limitText = element('limit');
  const limitLabel = element('limit-label');
  const roadText = element('road');
  const distanceText = element('distance');
  const turnText = element('turn');
  const choicesText = element('choices');
  const clearButton = element<HTMLButtonElement>('clear');
  const cruiseText = element('cruise');
  const comfortSelect = element<HTMLSelectElement>('comfort');
  const engineVolume = element<HTMLInputElement>('engine-volume');
  const explore = element<HTMLDetailsElement>('explore');
  const overview = element<HTMLCanvasElement>('overview');
  let selectedDirectoryPlace: string | undefined;
  const recovery = element('recovery');
  const recoveryMessage = element('recovery-message');
  const retryStreet = element<HTMLButtonElement>('retry-street');
  const restart = element<HTMLButtonElement>('restart');
  const minimap = element<HTMLCanvasElement>('minimap');
  const map = minimap.getContext('2d');
  const abort = new AbortController();
  const signal = abort.signal;
  let disposed = false;
  let frame = 0;
  let world: TownWorld | undefined;
  let dressing: StreetDressing | undefined;
  let houses: HouseDressing | undefined;
  let curbParking: CurbParking | undefined;
  let commerce: RoadsideCommerce | undefined;
  let traffic: Traffic | undefined;
  let onFoot: OnFootController | undefined;
  let explorationSurface: ExplorationSurface | undefined;
  let pedestrians: Pedestrians | undefined;
  let avatar: ReturnType<typeof createPlayerHumanoid> | undefined;
  let summoning = false;
  let peopleTime = 0;
  const footHeld = new Set<string>();
  root.dataset.mode = 'drive';
  let restoreFog: (() => void) | undefined;
  let releaseClouds: (() => void) | undefined;
  let renderer: THREE.WebGLRenderer | undefined;
  let resize: ResizeObserver | undefined;
  let environmentTarget: THREE.WebGLRenderTarget | undefined;
  let sky: Sky | undefined;
  let regionalHorizon: RegionalHorizon | undefined;
  let regionalLandcover: RegionalLandcover | undefined;
  let regionalCanopy: RegionalCanopy | undefined;
  let scene: THREE.Scene | undefined;
  let car: THREE.Group | undefined;
  let mirror: StreetMirror | undefined;
  let rain: StreetRain | undefined;
  let vehicle: TouringCar | undefined;
  const audio = new RoadAudio();
  const cameraObstruction = new CameraObstruction();
  let cameraIndex: import('./camera-raycast').CameraRaycastIndex | undefined;
  const waterReflection = new TownWaterReflection();
  let cinematic: CinematicRenderer | undefined;
  let lens: DriveLens | undefined;
  let lensUnavailable = false;
  let cinematicModule: Promise<CinematicModule | undefined> | undefined;
  let cinematicUnsupported = false;
  const cameraAnchor = new THREE.Vector3();
  const held = new Set<string>();
  const snapshots: number[] = [];
  const startedAt = performance.now();
  // A split desktop window still has a desktop GPU. Touch controls and
  // layout are handled by CSS independently of the rendering budget.
  const mobile = compactRenderer(matchMedia('(pointer: coarse)').matches,
    matchMedia('(pointer: fine)').matches, navigator.maxTouchPoints, innerWidth);
  let storage: Storage | undefined;
  try { storage = localStorage; } catch { /* Private/blocked storage is optional. */ }
  let weather = weatherFrom(null);
  try { weather = weatherFrom(storage?.getItem('webster-sky')); } catch { /* Storage is optional. */ }
  const SUN_OFFSET = solarBearing(weather).clone();
  const labelLight = ():void => {
    root.dataset.sky = weather;
    weatherButton.textContent = weather;
    weatherButton.title = 'Switch to ' + nextWeather(weather) + ' (T)';
    weatherButton.setAttribute('aria-label',weather+'. Change lighting to '+nextWeather(weather));
  };
  labelLight();
  const preferences = readPreferences(storage);
  comfortSelect.value = preferences.comfort;
  engineVolume.value = String(Math.round(preferences.engineVolume * 100));
  audio.volume = preferences.engineVolume;
  let graph: RoadGraph;
  let engine: DriveEngine;
  let cameraMode: CameraMode = preferences.camera;
  let quality: Quality = (qualitySelect.value as Quality) || 'auto';
  let streamPaused = false;
  let teleporting = false;
  let preparingGraphics = false;
  let firstFrame = true;
  // QA-only camera placement (screenshot harnesses); null in normal play.
  let debugCamera: { eye: number[]; target: number[] } | null = null;
  const bodyLean = { roll: 0, pitch: 0 };
  let pixelRatio = qualityPixelRatio(quality, mobile, devicePixelRatio);
  let last = performance.now();
  let hudAt = 0;
  let streamingAt = 0;
  const budget=new DriveBudget(), shadowCache=new StreetShadowCache();
  const resetBudget=():void=>{
    const box=canvas.getBoundingClientRect();
    budget.reset(performance.now(),qualityPixelRatio(quality,mobile,devicePixelRatio),box.width,box.height);
    pixelRatio=quality==='auto'?budget.ratio:qualityPixelRatio(quality,mobile,devicePixelRatio);
  };
  resetBudget();
  let drawCount = 0;
  let controlsReady = false;
  let lastEngineMessage = '';
  let lastAnnouncement = '';
  let savedAt = 0;
  let streamStartedAt = 0;
  let contextLost = false;
  let presentationTime = 0;
  let lastDraw = 0;
  let renderRequested = true;
  let updateAvailable = false;
  let pauseRevision = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const steady = (): boolean => preferences.comfort === 'steady' || (preferences.comfort === 'system' && reducedMotion.matches);
  const persist = (): void => { if (engine) saveSnapshot(snapshotDrive(engine, release.manifestSha256), storage); };
  const points = { car: new THREE.Vector3(), direction: new THREE.Vector3(), eye: new THREE.Vector3(), target: new THREE.Vector3(), wantedEye: new THREE.Vector3(), wantedTarget: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), right: new THREE.Vector3() };

  const loadCinematic = (): Promise<CinematicModule | undefined> => cinematicModule ??= import('./cinematic').catch(() => { cinematicModule = undefined; return undefined; });
  const setStatus = (message: string): void => {
    if (status.textContent !== message) status.textContent = message;
    if (loading && !loading.hidden && loadingLabel && loadingLabel.textContent !== message) loadingLabel.textContent = message;
  };
  const prepareStatus = (message: string, done?: number, total = 1): void => {
    setStatus(message);
    if (!loadingProgress) return;
    if (done === undefined) loadingProgress.removeAttribute('value');
    else { loadingProgress.max = Math.max(1, total); loadingProgress.value = done; }
  };
  const setPaused = (paused: boolean): void => {
    if (!engine) return;
    engine.paused = paused;
    pauseRevision++;
    renderRequested = true;
    held.clear();
    footHeld.clear();
    if (paused) { audio.silence(); persist(); }
    pauseButton.textContent = paused ? 'Resume' : 'Pause';
    pauseButton.setAttribute('aria-pressed', String(paused));
    root.dataset.paused = String(paused);
    if (paused) setStatus(onFoot?.active ? 'Paused. Press P or Resume to continue exploring.' : 'Paused. Press Space or Resume to continue.');
    else setStatus(onFoot?.active ? 'WASD to move, Shift to run. Drag to look around. J switches the jetpack.' : 'Up to cruise. Left and right choose your next turn.');
  };

  const session: Session = {
    dispose() {
      if (disposed) return;
      disposed = true;
      persist();
      abort.abort();
      cancelAnimationFrame(frame);
      resize?.disconnect();
      held.clear();
      footHeld.clear();
      audio.dispose();
      rain?.dispose();
      mirror?.dispose();
      lighting?.dispose();
      viewButton.disabled = weatherButton.disabled = true;
      viewButton.textContent = 'Hide HUD';
      viewButton.setAttribute('aria-pressed','false');
      delete root.dataset.clean;
      lens?.dispose();
      vehicle?.dispose();
      cinematic?.dispose();
      cinematic = undefined;
      waterReflection.dispose();
      cameraIndex?.dispose();
      world?.dispose();
      dressing?.dispose();
      houses?.dispose();
      curbParking?.dispose();
      commerce?.dispose();
      traffic?.dispose();
      pedestrians?.dispose();
      avatar?.dispose();
      explorationSurface?.dispose();
      restoreFog?.();
      restoreFog = undefined;
      releaseClouds?.();
      environmentTarget?.dispose();
      sky?.geometry.dispose();
      sky?.material.dispose();
      regionalHorizon?.dispose();
      regionalLandcover?.dispose();
      regionalCanopy?.dispose();
      renderer?.dispose();
      delete root.dataset.ready;
      delete root.dataset.mode;
      root.removeAttribute('aria-busy');
      const debug = (window as unknown as { __webster?: { root: HTMLElement } }).__webster;
      if (debug?.root === root) delete (window as unknown as { __webster?: unknown }).__webster;
    },
  };
  document.addEventListener('astro:before-swap', () => session.dispose(), { once: true, signal });
  play.disabled = true;
  root.setAttribute('aria-busy', 'true');
  if (loading) loading.hidden = false;
  locationSelect.disabled = qualitySelect.disabled = true;

  try {
    const opening = canvas.getBoundingClientRect();
    if (!mobile && opening.height <= innerHeight + 1 && (opening.top < 0 || opening.bottom > innerHeight)) {
      canvas.scrollIntoView({block:'center',behavior:'instant'});
    }
    prepareStatus('Loading the roads and the first streets…');
    const preparationModule = import('./startup-renderer');
    void preparationModule.catch(() => {});
    const transfer = { roads: 0, manifest: 0 };
    const manifestRequest = readCriticalJson<unknown>(WORLD_URL, signal, { label: 'Town manifest', onProgress: p => { transfer.manifest = p.receivedBytes; } });
    // What the street photographs decided (centre lines, pole sides) and the
    // yard dressing (planting, drives, fences, mailboxes, gutters) arrive as
    // their own chunks, alongside the road network.
    const streetContext = import('../../../data/derived/town/street-context.json').then(m => m.default as StreetContext, () => undefined);
    const houseDressing = import('./house-dressing').catch(error => { console.warn('House dressing unavailable:', error); return undefined; });
    const trafficModule = import('./traffic');
    const vehicleModules = Promise.all([import('./curb-parking'), import('./vehicle')]);
    const cloudModule = import('./sky-art');
    const explorationModules = Promise.all([import('./exploration'), import('./exploration-surface'), import('./pedestrians'), import('./humanoid')]);
    void explorationModules.catch(() => {});
    void cloudModule.catch(() => {});
    const networkRequest = readCriticalJson<NetworkData>(NETWORK_URL, signal, { label: 'Road network', onProgress: p => { transfer.roads = p.receivedBytes; if (!disposed) setStatus(`Loading roads… ${(transfer.roads / 1048576).toFixed(1)} MB received`); } });
    const initialRequests = Promise.all([manifestRequest, networkRequest, trafficModule, vehicleModules]);
    // A renderer failure can cancel requests before the later await attaches.
    void initialRequests.catch(() => {});
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = SUMMER_LIGHT.exposure;
    renderer.setPixelRatio(pixelRatio);
    // Counters are reset once per displayed frame so the camera finish's
    // fullscreen passes are included beside the scene's own draws.
    renderer.info.autoReset = false;
    renderer.shadowMap.enabled = !mobile && quality !== 'low';
    renderer.shadowMap.type = quality==='high'?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = quality!=='auto';
    renderer.shadowMap.needsUpdate = true;
    // The desktop camera finish is a separate optional chunk. Fetch it beside
    // the roads and first tiles so it is normally ready before the first frame.
    if (cinematicAllowed(quality, mobile)) void loadCinematic();
    scene = new THREE.Scene();
    // Dynamic children still update, without forcing every static transform.
    scene.matrixAutoUpdate = false;
    const haze = createSummerHaze();
    scene.fog = haze;
    restoreFog = installAerialPerspective(LATE_SUN);
    const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.08, explorationClipPlanes(0).far);
    const ambient = new THREE.HemisphereLight(SUMMER_LIGHT.skyFill, SUMMER_LIGHT.groundFill, SUMMER_LIGHT.fillIntensity);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight(SUMMER_LIGHT.sun, SUMMER_LIGHT.sunIntensity);
    sun.castShadow = true;
    // Shadows are desktop-only. A finer map over a wider frame keeps crisp
    // contact shadows while reaching further down the street ahead.
    const initialSize=quality==='high'?SHADOW_MAP:2048;
    sun.shadow.mapSize.set(initialSize,initialSize);
    sun.shadow.camera.left = -SHADOW_SPAN / 2;
    sun.shadow.camera.right = SHADOW_SPAN / 2;
    sun.shadow.camera.top = SHADOW_HEIGHT / 2;
    sun.shadow.camera.bottom = -SHADOW_HEIGHT / 2;
    sun.shadow.camera.near = LIGHT_FRAME.near;
    sun.shadow.camera.far = LIGHT_FRAME.far;
    sun.shadow.bias = -0.00012;
    sun.shadow.normalBias = 0.035;
    let shadowAnchor=createShadowAnchor(SUN_OFFSET,SHADOW_SPAN,sun.shadow.mapSize.x,SHADOW_HEIGHT);
    const shadowFocus = new THREE.Vector3();
    scene.add(sun, sun.target);
    const pmrem = new THREE.PMREMGenerator(renderer);
    sky = createSummerSky(SUN_OFFSET);
    scene.add(sky);
    lighting = new StreetLight(sun,ambient,haze,sky.material);
    lighting.set(weather,0,true);
    const skyScene = new THREE.Scene();
    const environmentSky = createSummerSky(SUN_OFFSET, { surroundings: true });
    skyScene.add(environmentSky);
    try { environmentTarget = pmrem.fromScene(skyScene, 0.04); }
    finally { pmrem.dispose(); environmentSky.geometry.dispose(); environmentSky.material.dispose(); }
    scene.environment = environmentTarget.texture;
    if (horizonCatalog.sourceManifestSha256 !== release.manifestSha256) throw new Error('Regional landscape belongs to a different town release.');
    if ([landcoverCatalog, regionalCanopyCatalog].some(catalog => catalog.sourceManifestSha256 !== release.manifestSha256)) throw new Error('Regional landcover belongs to a different town release.');
    regionalLandcover = new RegionalLandcover(landcoverCatalog as LandcoverCatalog);
    regionalCanopy = new RegionalCanopy(regionalCanopyCatalog as RegionalCanopyCatalog);
    scene.add(regionalCanopy.root);
    const landscapeBaseURL = new URL(WORLD_URL, location.href).href;
    const landcoverReady = Promise.all([regionalLandcover.initialize(landscapeBaseURL, signal), regionalCanopy.initialize(landscapeBaseURL, signal)]);
    void landcoverReady.catch(() => {});
    regionalHorizon = new RegionalHorizon(horizonCatalog as HorizonCatalog, regionalLandcover);
    scene.add(regionalHorizon.root);
    const horizonReady = regionalHorizon.initialize(new URL(WORLD_URL, location.href).href, signal);
    void horizonReady.catch(() => {});
    const cloudsReady = cloudModule.then(module => {
      if (disposed) return;
      const clouds = module.prepareSkyArt(renderer!, sky!, SUN_OFFSET, signal, target => {
        const previous = environmentTarget; environmentTarget = target; scene!.environment = target.texture;
        previous?.dispose(); renderRequested = true;
      });
      releaseClouds = clouds.dispose;
      return clouds.ready;
    }).catch(() => {});

    const manifest = await manifestRequest;
    validateManifest(manifest);
    if (disposed) return session;
    const startingLocation = (locationSelect.value || 'DOWNTOWN') as LandmarkKey;
    const requestedResume = root.dataset.resumeDrive === 'true' ? readSnapshot(release.manifestSha256, storage) : null;
    delete root.dataset.resumeDrive;
    world = new TownWorld(manifest, new URL(WORLD_URL, location.href).href, () => {});
    world.setQuality(quality, mobile);
    scene.add(world.root);
    const landscapeReady = world.initialize(requestedResume?.position ? toWorld(requestedResume.position) : startupPosition(startingLocation, manifest));
    void landscapeReady.catch(() => {});
    const network = alignAerialRoadNetwork(await networkRequest);
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (disposed) return session;
    graph = new RoadGraph(network);
    applyMeasuredBridgeGrades(graph);
    // Overhead utilities and hydrants follow the named street centrelines.
    dressing = new StreetDressing(network, await streetContext);
    const yards = await houseDressing;
    const [{ CurbParking }, { createTouringCar }] = await vehicleModules;
    if (disposed) return session;
    houses = yards ? new yards.HouseDressing(dressing) : undefined;
    curbParking = new CurbParking(network);
    world.setStreetDressing(dressing, houses, new RoadWear(network), curbParking);
    // Fuel stations and business signs arrive in their own chunk.
    const commerceReady = import('./roadside-commerce').then(module => {
      if (disposed || !world) return;
      commerce = new module.RoadsideCommerce(undefined, { low: quality === 'low' || mobile });
      world.setRoadsideCommerce(commerce);
    }).catch(error => console.warn('Roadside signs unavailable:', error));
    // A few cars share the mapped lanes; fewer on mobile and fewer still on Low.
    const { Traffic } = await trafficModule;
    if (disposed) return session;
    traffic = new Traffic(graph, quality === 'low' ? 4 : mobile ? 6 : 12);
    scene.add(traffic.root);
    engine = (requestedResume && restoreSnapshot(graph, requestedResume)) || spawnAtLandmark(graph, startingLocation);
    setStatus('Preparing the landscape and your car…');
    vehicle = createTouringCar();
    car = vehicle.root;
    await landscapeReady;
    if (disposed) return session;
    await world.prepareAt(toWorld(engine.pose()[0]));
    if (disposed) return session;
    car.name = 'Your car';
    if (!mobile) mirror = new StreetMirror(car,renderer);
    scene.add(car);
    rain = new StreetRain();
    scene.add(rain.mesh);
    await commerceReady;
    const neighborhood = await world.prepareNeighborhood(toWorld(engine.pose()[0]), toWorld(engine.pose(100)[0]), {
      signal,
      onProgress: ({ loaded, total }) => prepareStatus(`Preparing nearby streets… ${loaded} of ${total}`, loaded, total),
    });
    if (disposed) return session;
    prepareStatus('Preparing textures and the sky…');
    await Promise.all([world.prepareTextures(signal), cloudsReady, horizonReady, landcoverReady]);
    if (disposed) return session;
    const [{ OnFootController, nearestSummonRoad }, { ExplorationSurface }, { Pedestrians }, { createPlayerHumanoid }] = await explorationModules;
    if (disposed) return session;
    const residentGroups = function* () { for (const tile of world!.loaded.values()) yield tile.group; };
    explorationSurface = new ExplorationSurface({
      groups: residentGroups,
      fallbackGroups: () => world!.overview ? [world!.overview] : [],
      fallbackAllowed: position => !isMappedWater(position.x, -position.z),
      solids: (position, radius) => world!.cameraOccluders(position.toArray() as V3, radius),
      intersect: (ray, meshes) => cameraIndex ? cameraIndex.intersect(ray, meshes) : ray.intersectObjects([...meshes], false),
    });
    onFoot = new OnFootController();
    avatar = createPlayerHumanoid(); avatar.group.visible = false; scene.add(avatar.group);
    const peopleView = new THREE.Frustum(), peopleProjection = new THREE.Matrix4();
    pedestrians = new Pedestrians({
      groups: residentGroups,
      ground: (p, rise, drop) => explorationSurface!.ground(p, rise, drop),
      clear: (p, radius, height) => explorationSurface!.clear(p, radius, height),
      isVisible: p => controlsReady && intro.hidden && peopleView.containsPoint(p),
      low: mobile || quality === 'low',
    });
    scene.add(pedestrians.group);

    const actors=[car,traffic.root,pedestrians.group,avatar.group];
    // Use a single unmultisampled scene target for desktop Automatic. The
    // existing direct path remains available on unsupported GPUs and Low.
    const resizeLens=():void=>{
      const r=renderer!;
      if (quality!=='auto' || mobile || lensUnavailable || !r.capabilities.isWebGL2 || !r.extensions.has('EXT_color_buffer_float')) {
        lens?.dispose(); lens=undefined;
        return;
      }
      try {
        lens ??= new DriveLens(r,scene!,camera,SUN_OFFSET);
        if(lens.resize())return;
      } catch { /* GPU allocation failed. Keep the original direct draw. */ }
      lens?.dispose(); lens=undefined; lensUnavailable=true;
    };
    const drawStreet=():void=>{
      if(lens)lens.render(pixelRatio>.84);
      else renderer!.render(scene!,camera);
    };
    let lastWidth=0,lastHeight=0;
    let chase=chaseFraming(1.6);
    const fit = (): void => {
      renderRequested = true;
      const box = canvas.getBoundingClientRect();
      if(quality==='auto'&&(lastWidth!==box.width||lastHeight!==box.height)){
        lastWidth=box.width;lastHeight=box.height;
        resetBudget();
        renderer!.setPixelRatio(pixelRatio);
      }
      renderer!.setSize(Math.max(1, box.width), Math.max(1, box.height), false);
      cinematic?.setSize(box.width, box.height);
      resizeLens();
      camera.aspect = Math.max(1, box.width) / Math.max(1, box.height);
      chase=chaseFraming(camera.aspect);
      if(firstFrame)camera.fov=drivingFov(BASE_FOV,camera.aspect);
      camera.updateProjectionMatrix();
    };
    const createCinematic = (module: CinematicModule | undefined): void => {
      // The finish needs renderable WebGL2 half-float targets; otherwise the
      // direct render remains, exactly as on Low and mobile.
      if (cinematic || cinematicUnsupported || !module || disposed || contextLost || !cinematicAllowed(quality, mobile)) return;
      if (!renderer!.capabilities.isWebGL2 || !renderer!.extensions.has('EXT_color_buffer_float')) { cinematicUnsupported = true; return; }
      const previousAutoClear = renderer!.autoClear, previousExposure = renderer!.toneMappingExposure;
      try {
        cinematic = new module.CinematicRenderer(renderer!, scene!, camera, { halfResAO: quality !== 'high' });
        if (!cinematic.verify()) { cinematic.dispose(); cinematic = undefined; cinematicUnsupported = true; }
      } catch { cinematic?.dispose(); cinematic = undefined; cinematicUnsupported = true; }
      finally {
        // A constructor can change shared renderer state before returning an
        // instance. Failed optional HDR setup must leave direct rendering safe.
        if (!cinematic) { renderer!.autoClear = previousAutoClear; renderer!.toneMappingExposure = previousExposure; }
      }
      renderRequested = true;
    };
    const releaseCinematic = (): void => { cinematic?.dispose(); cinematic = undefined; renderRequested = true; };
    // Materials compile for the first frame's actual target, so the finish is
    // attached before that frame rather than swapped in once the street shows.
    if (cinematicAllowed(quality, mobile)) createCinematic(await Promise.race([loadCinematic(), new Promise<undefined>(resolve => setTimeout(resolve, 1500))]));
    if (disposed) return session;
    resize = new ResizeObserver(fit);
    resize.observe(canvas);
    fit();
    cameraButton.textContent = `Camera: ${cameraMode}`;
    lastEngineMessage = engine.lastMessage;

    const changeCamera = (): void => {
      if (onFoot!.active) return;
      cameraMode = cameraMode === 'hood' ? 'chase' : cameraMode === 'chase' ? 'wide' : 'hood';
      cameraButton.textContent = `Camera: ${cameraMode}`;
      preferences.camera = cameraMode; writePreferences(preferences, storage);
      firstFrame = true;
      renderRequested = true;
    };
    const reverseCar = (): void => {
      if (teleporting || contextLost || onFoot!.active) return;
      if (!engine.flipDirection()) { setStatus('The direction could not be changed here.'); return; }
      held.clear(); firstFrame = true; streamPaused = false;
      world!.update(toWorld(engine.pose()[0]), toWorld(engine.pose(100)[0]), true);
      refreshHud();
      setStatus(engine.lastMessage);
      persist();
    };
    const requestTurn = (turn: 'LEFT' | 'RIGHT' | null): void => {
      if (onFoot!.active) return;
      engine.queue(turn);
      refreshHud(); setStatus(engine.lastMessage);
    };
    const focusCanvas = (): void => canvas.focus({ preventScroll: true });
    const switchMode = (): void => {
      if (!controlsReady || teleporting || contextLost || summoning) return;
      const [p, tangent] = engine.pose(), parked = new THREE.Vector3().fromArray(toWorld(p));
      if (onFoot!.active) {
        if (onFoot!.position.distanceTo(parked) > 5 || Math.abs(onFoot!.position.y - parked.y) > 2) {
          setStatus('Move closer to the car to get in, or press F to summon it to a nearby street.'); focusCanvas(); return;
        }
        onFoot!.leave(); avatar!.group.visible = false; root.dataset.mode = 'drive';
        engine.speed = engine.cruise = 0; engine.cruiseAtLimit = false;
        setPaused(false); setStatus('Back in the car. Press Up to cruise.'); persist();
      } else {
        const heading = Math.atan2(-tangent[0], tangent[1]);
        engine.speed = engine.cruise = 0; engine.cruiseAtLimit = false; engine.acceleration = 0;
        if (!onFoot!.enter(parked, heading, explorationSurface!)) {
          setStatus('There is no clear ground beside the car here. Drive a little farther and try again.'); focusCanvas(); return;
        }
        root.dataset.mode = 'foot'; avatar!.group.visible = true;
        setPaused(false); audio.silence(); persist();
        setStatus('On foot. WASD to walk, Shift to run. Drag to look around; J switches the jetpack.');
      }
      held.clear(); footHeld.clear(); firstFrame = true; streamPaused = false;
      refreshHud(); focusCanvas();
    };
    const toggleJetpack = (): void => {
      if (!controlsReady || !onFoot!.active || summoning || teleporting || contextLost) return;
      onFoot!.setJetpack(!onFoot!.jetpack);
      setStatus(onFoot!.jetpack ? 'Jetpack on. Hold Space to rise, Q to descend. WASD steers; Shift boosts. Release thrust to hover.' : 'Jetpack off. You will settle back onto the ground; above water the pack keeps you safe until you reach shore.');
      refreshHud(); focusCanvas();
    };
    const summonCar = async (): Promise<void> => {
      if (!controlsReady || !onFoot!.active || summoning || teleporting || contextLost) return;
      const candidate = nearestSummonRoad(graph, onFoot!.position, undefined, 2000);
      if (!candidate) { setStatus('No accessible street is nearby. Move closer to a local road and try again.'); focusCanvas(); return; }
      const wasPaused = engine.paused;
      // Disabling a focused summon button otherwise moves focus to the page,
      // which looks like the player leaving the game and requests another pause.
      focusCanvas();
      summoning = true; setPaused(true); refreshHud(); setStatus('Finding a clear spot for your car…');
      const summonPauseRevision = pauseRevision;
      try {
        await world!.prepareAt(candidate.position.toArray() as V3);
        if (disposed) return;
        const target = nearestSummonRoad(graph, onFoot!.position, explorationSurface!, 2000);
        if (!target) { setStatus('That street has no clear spot yet. Move closer and try again.'); return; }
        const occupied = traffic?.vehicles.some(other => {
          const p = other.pose()[0]; return Math.hypot(p[0] - target.position.x, -p[1] - target.position.z) < 9;
        });
        if (occupied) { setStatus('A car is passing the nearest spot. Try summoning again in a moment.'); return; }
        const destination = new DriveEngine(graph, target.edgeId, target.s);
        destination.distance = engine.distance; destination.elapsed = engine.elapsed; destination.junctions = engine.junctions;
        destination.paused = true; engine = destination;
        persist(); setStatus(`Car summoned to ${displayRoadName(engine.edge.name)}, ${Math.round(target.distance)} metres away. Walk up and press E to get in.`);
      } catch {
        if (!disposed) setStatus('The nearby street could not load. Your car is still where you left it; try again.');
      } finally {
        summoning = false;
        if (!disposed) {
          const keepPaused = wasPaused || pauseRevision !== summonPauseRevision || contextLost || document.hidden || !root.contains(document.activeElement);
          engine.paused = keepPaused; pauseButton.textContent = keepPaused ? 'Resume' : 'Pause'; pauseButton.setAttribute('aria-pressed', String(keepPaused)); root.dataset.paused = String(keepPaused);
          world!.update(onFoot!.position.toArray() as V3, onFoot!.position.toArray() as V3, true);
          refreshHud(); renderRequested = true;
          if (root.contains(document.activeElement)) focusCanvas();
        }
      }
    };
    const teleport = async (key: LandmarkKey): Promise<void> => {
      if (teleporting || contextLost || summoning) return;
      teleporting = true;
      locationSelect.disabled = qualitySelect.disabled = true;
      if (loading) loading.hidden = false;
      intro.hidden = false;
      const previous = engine;
      previous.paused = true;
      held.clear();
      footHeld.clear();
      audio.silence();
      const destination = spawnAtLandmark(graph, key);
      prepareStatus(`Loading ${LANDMARKS[key].name}…`);
      try {
        await world!.prepareAt(toWorld(destination.pose()[0]));
        await world!.prepareNeighborhood(toWorld(destination.pose()[0]), toWorld(destination.pose(100)[0]), {
          signal,
          onProgress: ({ loaded, total }) => prepareStatus(`Preparing nearby streets… ${loaded} of ${total}`, loaded, total),
        });
        if (disposed) return;
        engine = destination;
        onFoot!.leave(); avatar!.group.visible = false; root.dataset.mode = 'drive';
        engine.paused = true;
        traffic?.clear(engine);
        firstFrame = true;
        await warmGraphics();
        if (disposed) return;
        firstFrame = true;
        setPaused(false);
        locationSelect.value = key;
        setStatus(`Ready near ${LANDMARKS[key].name}. This drive starts at zero miles.`);
        persist();
        if (explore.open) drawTownOverview(overview, engine, selectedDirectoryPlace);
      } catch (error) {
        engine = previous;
        firstFrame = true;
        setPaused(true);
        setStatus(error instanceof Error ? error.message : 'This location could not load. Try again.');
      } finally {
        teleporting = false;
        locationSelect.disabled = qualitySelect.disabled = false;
        if (loading) loading.hidden = true;
        intro.hidden = true;
      }
    };
    const activate = (input: string): void => {
      if (!controlsReady || teleporting || contextLost || onFoot!.active || summoning) return;
      if (input === 'left') requestTurn('LEFT');
      if (input === 'right') requestTurn('RIGHT');
      if (input === 'up' || input === 'down') {
        if (input === 'up' && engine.paused && !teleporting) setPaused(false);
        held.add(input);
        if (!streamPaused) engine.step(1 / 60, held.has('up') && !held.has('down'), held.has('down'));
      }
    };
    const footKeys: Record<string, string> = { w: 'forward', s: 'back', a: 'strafe-left', d: 'strafe-right', arrowup: 'forward', arrowdown: 'back', arrowleft: 'left', arrowright: 'right', shift: 'run', ' ': 'ascend', q: 'descend' };
    const activateFoot = (input: string): void => {
      if (!controlsReady || !onFoot!.active || teleporting || contextLost || summoning) return;
      if (engine.paused) setPaused(false);
      footHeld.add(input);
    };
    const eventOptions = { signal };
    const changeWeather = ():void => {
      if (!controlsReady || contextLost || teleporting || summoning) return;
      weather = nextWeather(weather);
      const nextSun = solarBearing(weather);
      if(!SUN_OFFSET.equals(nextSun)){
        // The sky, car, shadow camera and lens all use the same vector.
        // Snap only on an explicit light switch, never while steering.
        SUN_OFFSET.copy(nextSun);
        sky!.material.uniforms.sunPosition.value.copy(nextSun).normalize();
        shadowAnchor=createShadowAnchor(nextSun,SHADOW_SPAN,sun.shadow.mapSize.x,SHADOW_HEIGHT);
        shadowCache.invalidate();
        lighting!.set(weather,0,true);
      }
      try { storage?.setItem('webster-sky',weather); } catch { /* Optional preference. */ }
      labelLight();
      renderRequested = true;
      setStatus(weather+'. Press T to change the light.');
      focusCanvas();
    };
    const cleanView = (clean:boolean):void => {
      root.dataset.clean = String(clean);
      viewButton.textContent = clean ? 'Show HUD' : 'Hide HUD';
      viewButton.setAttribute('aria-pressed',String(clean));
      if (!clean) orbit.reset();
      setStatus(clean ? 'Clear view. Drag around the car. Press H to restore the instruments.' : 'Instruments visible.');
      renderRequested = true;
      focusCanvas();
    };
    weatherButton.addEventListener('click',changeWeather,eventOptions);
    viewButton.addEventListener('click',() => cleanView(root.dataset.clean !== 'true'),eventOptions);
    canvas.addEventListener('keydown', (event) => {
      if (!controlsReady || teleporting || contextLost || summoning) return;
      const key = event.key;
      const lower = key.toLowerCase();
      if (!event.metaKey && !event.ctrlKey && !event.altKey && (lower === 't' || lower === 'h')) {
        event.preventDefault();
        if (!event.repeat) {
          if (lower === 't') changeWeather();
          else cleanView(root.dataset.clean !== 'true');
        }
        return;
      }
      if (key === 'Escape' && root.dataset.clean === 'true') { cleanView(false); return; }
      if (['e', 'f', 'j', 'p'].includes(lower)) {
        event.preventDefault(); event.stopPropagation();
        if (event.repeat) return;
        if (lower === 'e') switchMode();
        if (lower === 'f') void summonCar();
        if (lower === 'j') toggleJetpack();
        if (lower === 'p') setPaused(!engine.paused);
        return;
      }
      if (onFoot!.active && footKeys[lower]) {
        event.preventDefault(); event.stopPropagation(); if (!event.repeat) activateFoot(footKeys[lower]); return;
      }
      const mapped: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (mapped[key]) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) activate(mapped[key]);
      } else if (key === ' ' || key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) setPaused(key === 'Escape' || !engine.paused);
      } else if (key.toLowerCase() === 'c') {
        event.preventDefault();
        if (!event.repeat) changeCamera();
      } else if (key.toLowerCase() === 'r') {
        event.preventDefault();
        if (!event.repeat) reverseCar();
      } else if (key.toLowerCase() === 's') {
        event.preventDefault();
        requestTurn(null);
      } else if (key.toLowerCase() === 'm') {
        event.preventDefault(); root.dispatchEvent(new Event('town:mute'));
      } else if (/^[1-6]$/.test(key)) {
        event.preventDefault();
        void teleport(Object.keys(LANDMARKS)[Number(key) - 1] as LandmarkKey);
      }
    }, eventOptions);
    window.addEventListener('keyup', (event) => {
      if (event.key === 'ArrowUp') held.delete('up');
      if (event.key === 'ArrowDown') held.delete('down');
      if (footKeys[event.key.toLowerCase()]) footHeld.delete(footKeys[event.key.toLowerCase()]);
    }, eventOptions);
    let drag: { id: number; x: number; y: number } | undefined;
    let footPitch = 0.24;
    canvas.addEventListener('pointerdown', event => {
      focusCanvas();
      if ((onFoot!.active || cameraMode!=='hood') && !summoning && event.isPrimary && event.button===0) { drag = { id: event.pointerId, x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId); }
    }, eventOptions);
    canvas.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      if (!onFoot!.active) {
        orbit.drag(event.clientX-drag.x,event.clientY-drag.y,canvas.clientWidth,canvas.clientHeight);
        drag.x=event.clientX;drag.y=event.clientY;renderRequested=true;return;
      }
      onFoot!.heading -= (event.clientX - drag.x) * .005;
      footPitch = Math.max(-.15, Math.min(1.1, footPitch + (event.clientY - drag.y) * .004));
      drag.x = event.clientX; drag.y = event.clientY; renderRequested = true;
    }, eventOptions);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(name, event => { if (event.pointerId === drag?.id) drag = undefined; }, eventOptions);
    canvas.addEventListener('blur', () => { held.clear(); footHeld.clear(); drag = undefined; }, eventOptions);
    root.addEventListener('focusout', (event) => {
      if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
      setTimeout(() => { if (!disposed && !root.contains(document.activeElement)) setPaused(true); }, 0);
    }, eventOptions);
    window.addEventListener('blur', () => setPaused(true), eventOptions);
    document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); }, eventOptions);
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      contextLost = true;
      // This session stays paused until Restart creates a new one. Cancel its
      // optional shader work immediately rather than polling a lost context.
      waterReflection.dispose();
      releaseCinematic();
      updateAvailable = false;
      element<HTMLButtonElement>('dismiss-update').hidden = true;
      const updateButton = recovery.querySelector<HTMLButtonElement>('[data-town-reload]'); if (updateButton) updateButton.hidden = true;
      setPaused(true);
      recovery.hidden = false; retryStreet.hidden = true; restart.hidden = false;
      element<HTMLButtonElement>('recovery-reverse').disabled = true;
      recoveryMessage.textContent = 'Graphics were interrupted. Your last safe road position is saved.';
      setStatus('Graphics were interrupted. Use Restart graphics to continue from a safe paused position.');
    }, eventOptions);
    restart.addEventListener('click', () => { persist(); root.dispatchEvent(new Event('town:restart')); }, eventOptions);
    retryStreet.addEventListener('click', () => {
      const retryPosition: V3 = onFoot!.active
        ? onFoot!.position.clone().add(new THREE.Vector3(-Math.sin(onFoot!.heading) * 5, 0, -Math.cos(onFoot!.heading) * 5)).toArray() as V3
        : toWorld(engine.pose(Math.max(12, engine.speed * 2))[0]);
      world!.retryAt(retryPosition); streamStartedAt = performance.now();
      setStatus(onFoot!.active ? 'Retrying the nearby scenery. Stay here while the ground loads.' : 'Retrying the next street. Your car stays safely paused while it loads.');
      void checkTownUpdate(signal).then(update => {
        if (disposed || update !== 'new') return;
        updateAvailable = true;
        recovery.hidden = false;
        const button = recovery.querySelector<HTMLButtonElement>('[data-town-reload]'); if (button) button.hidden = false;
        recoveryMessage.textContent = 'A newer version of the town is available. Reload to update; your safe road position is saved.';
        setStatus(recoveryMessage.textContent);
      });
    }, eventOptions);
    element<HTMLButtonElement>('dismiss-update').addEventListener('click', () => {
      updateAvailable = false;
      const button = recovery.querySelector<HTMLButtonElement>('[data-town-reload]'); if (button) button.hidden = true;
      refreshHud(); canvas.focus({ preventScroll: true });
      setStatus('Continuing this version. Reloading the page will update the game.');
    }, eventOptions);
    element<HTMLButtonElement>('recovery-reverse').addEventListener('click', () => { reverseCar(); canvas.focus({ preventScroll: true }); }, eventOptions);
    clearButton.addEventListener('click', (event) => {
      requestTurn(null);
      if (event.detail) canvas.focus({ preventScroll: true });
      else (choicesText.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? canvas).focus({ preventScroll: true });
    }, eventOptions);
    root.addEventListener('town:mute', () => { audio.turnOff(); soundButton.textContent = 'Engine sound off'; soundButton.setAttribute('aria-pressed', 'false'); setStatus('All sound is off. Driving sound and radio can be turned on separately.'); }, eventOptions);
    root.addEventListener('town:pause', () => setPaused(true), eventOptions);

    for (const button of root.querySelectorAll<HTMLElement>('[data-town-input]')) {
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        activate(button.dataset.townInput!);
      }, eventOptions);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => held.delete(button.dataset.townInput!), eventOptions);
      button.addEventListener('keydown', (event) => {
        if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); if (!event.repeat) activate(button.dataset.townInput!); }
      }, eventOptions);
      button.addEventListener('keyup', () => held.delete(button.dataset.townInput!), eventOptions);
    }
    for (const button of root.querySelectorAll<HTMLElement>('[data-town-foot-input]')) {
      const input = button.dataset.townFootInput!;
      button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); activateFoot(input); }, eventOptions);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => footHeld.delete(input), eventOptions);
      button.addEventListener('keydown', event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); if (!event.repeat) activateFoot(input); } }, eventOptions);
      button.addEventListener('keyup', () => footHeld.delete(input), eventOptions);
      button.addEventListener('blur', () => footHeld.delete(input), eventOptions);
    }
    exitButton.addEventListener('click', switchMode, eventOptions);
    summonButton.addEventListener('click', () => void summonCar(), eventOptions);
    jetpackButton.addEventListener('click', toggleJetpack, eventOptions);
    reverseButton.addEventListener('click', () => { reverseCar(); canvas.focus({ preventScroll: true }); }, eventOptions);
    choicesText.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-edge]') : null;
      if (button && !teleporting && engine.queueChoice(Number(button.dataset.edge))) {
        refreshHud(); setStatus(engine.lastMessage); if (event.detail) canvas.focus({ preventScroll: true });
      }
    }, eventOptions);
    pauseButton.addEventListener('click', () => { setPaused(!engine.paused); canvas.focus({ preventScroll: true }); }, eventOptions);
    cameraButton.addEventListener('click', () => { changeCamera(); canvas.focus({ preventScroll: true }); }, eventOptions);
    soundButton.addEventListener('click', async () => {
      try {
        const enabled = await audio.toggle();
        if (disposed) return;
        soundButton.setAttribute('aria-pressed', String(enabled));
        soundButton.textContent = enabled ? 'Engine sound on' : 'Engine sound off';
      } catch { setStatus('Sound is unavailable in this browser. Driving still works.'); }
    }, eventOptions);
    const syncFullscreen = (): void => {
      const expanded = document.fullscreenElement === root || root.classList.contains('town-expanded');
      fullscreenButton.textContent = expanded ? 'Exit full screen' : 'Full screen';
      fullscreenButton.setAttribute('aria-pressed', String(expanded));
      fit();
    };
    document.addEventListener('fullscreenchange', syncFullscreen, eventOptions);
    fullscreenButton.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (root.requestFullscreen) await root.requestFullscreen();
        else root.classList.toggle('town-expanded');
        canvas.focus({ preventScroll: true });
      } catch { root.classList.toggle('town-expanded'); }
      syncFullscreen();
    }, eventOptions);
    locationSelect.addEventListener('change', () => void teleport(locationSelect.value as LandmarkKey), eventOptions);
    comfortSelect.addEventListener('change', () => { preferences.comfort = comfortSelect.value as ComfortMode; writePreferences(preferences, storage); firstFrame = true; setStatus(steady() ? 'Steady camera enabled. Decorative motion is reduced.' : 'Standard camera enabled.'); }, eventOptions);
    engineVolume.addEventListener('input', () => { audio.volume = Number(engineVolume.value) / 100; preferences.engineVolume = audio.volume; writePreferences(preferences, storage); }, eventOptions);
    explore.addEventListener('toggle', () => { if (explore.open) { setPaused(true); drawTownOverview(overview, engine, selectedDirectoryPlace); } }, eventOptions);
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-town-place]')) button.addEventListener('click', () => { explore.open = false; void teleport(button.dataset.townPlace as LandmarkKey); }, eventOptions);
    const showDirectoryPlace = (id?: string): void => {
      const place = placeDirectory.places.find(row => row.id === id); selectedDirectoryPlace = place?.id;
      for (const button of root.querySelectorAll<HTMLButtonElement>('[data-town-directory-place]')) button.setAttribute('aria-pressed', String(button.dataset.townDirectoryPlace === place?.id));
      element('directory-info').textContent = place ? `${place.title}. Near ${place.nearRoad}. ${place.detail} The car stays where you left it.` : 'Whole-town view. Squares mark researched scenery; numbered circles are the six driving starts.';
      setPaused(true); drawTownOverview(overview, engine, selectedDirectoryPlace);
    };
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-town-directory-place]')) button.addEventListener('click', () => showDirectoryPlace(button.dataset.townDirectoryPlace), eventOptions);
    element<HTMLButtonElement>('directory-reset').addEventListener('click', () => showDirectoryPlace(), eventOptions);
    const reportOutput = element<HTMLTextAreaElement>('report-output');
    let reportPose: Record<string, unknown> = {};
    element<HTMLButtonElement>('report').addEventListener('click', () => {
      setPaused(true); element('report-panel').hidden = false;
      reportPose = { game: 'Webster', release: 'finished-webster-v8', source: release.directory, edge: engine.edgeId, road: engine.edge.name, s: engine.s, phase: engine.phase, pose: engine.pose(), camera: cameraMode, quality, url: location.href };
      reportOutput.value = JSON.stringify(reportPose, null, 2); element<HTMLTextAreaElement>('report-note').focus();
    }, eventOptions);
    element<HTMLButtonElement>('report-copy').addEventListener('click', async () => {
      reportOutput.value = JSON.stringify({ ...reportPose, note: element<HTMLTextAreaElement>('report-note').value.slice(0, 4000) }, null, 2);
      try { await navigator.clipboard.writeText(reportOutput.value); setStatus('Location and note copied. Nothing was sent.'); }
      catch { reportOutput.focus(); reportOutput.select(); setStatus('Select and copy the location report below. Nothing was sent.'); }
    }, eventOptions);
    qualitySelect.addEventListener('change', () => {
      quality = qualitySelect.value as Quality;
      world!.setQuality(quality, mobile);
      pedestrians?.setLow(mobile || quality === 'low');
      renderer!.shadowMap.enabled = quality !== 'low' && !mobile;
      renderer!.shadowMap.type=quality==='high'?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
      renderer!.shadowMap.autoUpdate=quality!=='auto';
      renderer!.shadowMap.needsUpdate=true;
      shadowCache.invalidate();
      const size=quality==='high'?SHADOW_MAP:2048;
      if(sun.shadow.mapSize.x!==size){
        sun.shadow.map?.dispose();sun.shadow.map=null;
        sun.shadow.mapSize.set(size,size);
        shadowAnchor=createShadowAnchor(SUN_OFFSET,SHADOW_SPAN,size,SHADOW_HEIGHT);
      }
      resetBudget();
      renderer!.setPixelRatio(pixelRatio);
      releaseCinematic();
      if (cinematicAllowed(quality, mobile)) void loadCinematic().then(module => { createCinematic(module); fit(); });
      const focus = onFoot!.active ? onFoot!.position.toArray() as V3 : toWorld(engine.pose()[0]);
      world!.update(focus, onFoot!.active ? focus : toWorld(engine.pose(100)[0]), true);
      fit();
      try { localStorage.setItem('webster-quality', quality); } catch {}
    }, eventOptions);

    function drawMap(): void {
      if (!map) return;
      const size = 180;
      if (minimap.width !== size * 2) { minimap.width = size * 2; minimap.height = size * 2; }
      map.setTransform(2, 0, 0, 2, 0, 0);
      map.clearRect(0, 0, size, size);
      const [carPosition, carDirection] = engine.pose();
      const position = onFoot!.active ? [onFoot!.position.x, -onFoot!.position.z, onFoot!.position.y] : carPosition;
      const direction = onFoot!.active ? [-Math.sin(onFoot!.heading), Math.cos(onFoot!.heading), 0] : carDirection;
      const scale = 0.19;
      const view = { width: size, height: size, center: position, scale };
      const project = (p: readonly number[]): [number, number] => navigationPoint(p, view);
      drawNavigationBase(map, graph, view);
      map.lineCap = 'round';
      const next = engine.nextJunction();
      const current = graph.paths.get(engine.edgeId)!;
      map.beginPath();
      current.points.forEach((p: readonly number[], index: number) => { const q = project(p); if (!index) map.moveTo(...q); else map.lineTo(...q); });
      map.strokeStyle = '#efe0ad';
      map.lineWidth = 2.8;
      map.stroke();
      if (next?.selected) {
        const selected = graph.paths.get(next.selected.edgeId);
        if (selected) {
          map.beginPath();
          selected.points.forEach((p: readonly number[], index: number) => { const q = project(p); if (!index) map.moveTo(...q); else map.lineTo(...q); });
          map.strokeStyle = '#efe0ad';
          map.lineWidth = 2;
          map.stroke();
        }
      }
      drawNavigationPlaces(map, view);
      if (onFoot!.active) {
        const parked = project(carPosition);
        map.fillStyle = '#68d2d2'; map.strokeStyle = '#132b2b'; map.lineWidth = 2;
        map.fillRect(parked[0] - 4, parked[1] - 4, 8, 8); map.strokeRect(parked[0] - 4, parked[1] - 4, 8, 8);
      }
      map.save();
      map.translate(size / 2, size / 2);
      map.rotate(Math.atan2(direction[0], direction[1]));
      map.beginPath(); map.moveTo(0, -7); map.lineTo(5, 5); map.lineTo(0, 3); map.lineTo(-5, 5); map.closePath();
      map.strokeStyle = '#172a23'; map.lineWidth = 2.5; map.stroke();
      map.fillStyle = '#fff5d3'; map.fill();
      map.restore();
      drawNavigationFurniture(map, view);
    }

    function refreshHud(): void {
      const exploring = onFoot!.active;
      exitButton.disabled = !controlsReady || teleporting || summoning || contextLost;
      summonButton.disabled = jetpackButton.disabled = !controlsReady || teleporting || summoning || contextLost;
      pauseButton.disabled = summoning;
      exitButton.textContent = exploring ? 'Enter car' : 'Get out';
      summonButton.hidden = jetpackButton.hidden = explorationHint.hidden = footControls.hidden = !exploring;
      summonButton.textContent = summoning ? 'Summoning…' : 'Summon car';
      jetpackButton.textContent = onFoot!.jetpack ? 'Jetpack on' : 'Jetpack off';
      jetpackButton.setAttribute('aria-pressed', String(onFoot!.jetpack));
      pauseButton.setAttribute('aria-keyshortcuts', exploring ? 'P Escape' : 'Space P Escape');
      modeText.textContent = exploring ? onFoot!.jetpack ? `Jetpack · ${Math.round(onFoot!.heightAboveGround)} m` : 'On foot' : 'Driving';
      element<HTMLButtonElement>('recovery-reverse').hidden = exploring;
      if (exploring) {
        const message = onFoot!.blocked === 'unloaded' ? 'Loading the ground ahead…' : onFoot!.blocked === 'water' ? onFoot!.jetpack ? 'Hovering above water. Fly to shore to land.' : 'Water ahead. Use the jetpack to fly over it.' : onFoot!.jetpack ? 'WASD fly · Shift boost · Space rise · Q descend · J land · F summon car' : 'WASD walk · Shift run · Drag to look · J jetpack · F summon car';
        if (explorationHint.textContent !== message) explorationHint.textContent = message;
        speedText.textContent = String(Math.round(onFoot!.speed / MPH));
        roadText.textContent = engine.paused ? 'Exploration paused' : onFoot!.grounded ? 'Exploring Webster' : 'Above Webster';
        if (onFoot!.blocked === 'unloaded' && !streamStartedAt) streamStartedAt = performance.now();
        else if (onFoot!.blocked !== 'unloaded') streamStartedAt = 0;
        const waiting = onFoot!.blocked === 'unloaded' && performance.now() - streamStartedAt > 8000;
        if (!contextLost) {
          recovery.hidden = !updateAvailable && !waiting;
          retryStreet.hidden = !waiting; restart.hidden = true;
          element<HTMLButtonElement>('dismiss-update').hidden = !updateAvailable;
          if (waiting && !updateAvailable) recoveryMessage.textContent = 'The ground ahead is taking longer to load. Retry nearby scenery or choose a starting place.';
        }
        drawMap(); return;
      }
      speedText.textContent = String(Math.round(engine.speed / MPH));
      roadText.textContent = displayRoadName(engine.edge.name);
      const rampTarget = engine.rampTarget();
      limitLabel.textContent = rampTarget === undefined ? 'Road limit' : 'Ramp target';
      limitText.textContent = `${Math.round((rampTarget ?? engine.roadLimit()) / MPH)} mph`;
      limitText.title = rampTarget !== undefined ? 'Modeled acceleration toward the highway limit' : engine.edge.speed_status === 'posted inventory mph converted to km/h' ? 'Posted limit from the road inventory' : 'Game estimate from the mapped road class';
      limitText.setAttribute('aria-label', `${limitText.textContent}. ${limitText.title}. Details in How to drive.`);
      const next = engine.nextJunction();
      const committing = engine.phase === 'TURN' ? engine.connection!.choice : null;
      distanceText.textContent = `${(engine.distance / 1609.344).toFixed(1)} mi`;
      const boundary = !!next && !next.choices.length;
      turnText.textContent = engine.paused ? 'Drive paused' : streamPaused ? 'Loading the next street' : committing
        ? `${committing.label === 'U-turn' ? 'Turning around' : `Turning ${committing.label.toLowerCase()}`} · next choices below`
        : boundary ? `${next.obstacle ? 'Mapped obstruction' : next.boundary ? 'Town boundary · stopping' : 'Mapped road ends'} ${turnDistanceLabel(next.distance)}`
        : next?.selected ? `${next.selected.label === 'U-turn' ? 'Automatic turn around' : next.selected.label} ${turnDistanceLabel(next.distance)}` : 'Follow the road';
      choicesText.setAttribute('aria-label', committing ? 'Choices for the junction after this turn' : 'Available turns');
      updateChoiceControls(choicesText, graph, next);
      clearButton.hidden = engine.queued === null && engine.queuedEdge === null;
      cruiseText.textContent = engine.paused ? 'Paused' : streamPaused ? 'Waiting for street' : held.has('down') ? 'Braking' : engine.endOfRoute ? next?.boundary ? 'Town boundary' : 'Road ends' : engine.speed < 0.05 && !engine.cruiseAtLimit ? 'Up to cruise' : engine.cruiseAtLimit ? 'Cruise at limit' : `Cruise ${Math.round(engine.cruise / MPH)} mph`;
      if (engine.lastMessage !== lastEngineMessage) { lastEngineMessage = engine.lastMessage; setStatus(engine.lastMessage); }
      if (!engine.paused && !streamPaused && next && next.distance < Math.max(40, engine.speed * 6)) {
        const announcement = `${next.edgeId}:${next.selected?.edgeId ?? 'end'}:${committing ? 'later' : 'now'}`;
        if (announcement !== lastAnnouncement) {
          lastAnnouncement = announcement;
          const selected = displayChoices(graph, next.choices).find(row => row.choice.edgeId === next.selected?.edgeId);
          setStatus(boundary ? `${next.obstacle ? 'A mapped obstruction' : next.boundary ? 'The mapped town boundary' : 'The mapped road ends'} ${turnDistanceLabel(next.distance)}. ${next.boundary ? 'The car will stop before the edge. ' : ''}Turn around or choose another starting place.` : `${committing ? 'After this turn: ' : ''}${next.selected?.label} ${turnDistanceLabel(next.distance)} onto ${selected?.name}. Choose another branch with the arrow keys or road buttons.`);
        }
      }
      if (!contextLost) {
        recovery.hidden = !updateAvailable && !engine.endOfRoute && !(streamPaused && performance.now() - streamStartedAt > 8000);
        restart.hidden = true; retryStreet.hidden = !streamPaused;
        element<HTMLButtonElement>('dismiss-update').hidden = !updateAvailable;
        if (!recovery.hidden) recoveryMessage.textContent = updateAvailable ? 'A newer version of the town is available. Reload to update; your safe road position is saved.' : streamPaused ? 'This street is taking longer to load. Retry, turn around or choose a starting place.' : engine.lastMessage;
      }
      drawMap();
    }

    const tick = (now: number, preparing = false): void => {
      if (disposed) return;
      if (!preparing) frame = requestAnimationFrame(tick);
      if (preparingGraphics && !preparing) return;
      const elapsed = preparing ? 0 : Math.min(0.5, Math.max(0, (now - last) / 1000));
      last = now;
      if (contextLost) return;
      if (!preparing && !document.hidden && !engine.paused) {
        snapshots.push(elapsed * 1000);
        if (snapshots.length > 1800) snapshots.shift();
      }
      const forwardPoint = toWorld(engine.pose(Math.max(12, engine.speed * 2))[0]);
      if (!preparing && !teleporting && !onFoot!.active) {
        const ready = world!.isReadyAt(forwardPoint);
        if (!ready && engine.speed > 0.2 && !streamPaused) { streamPaused = true; streamStartedAt = now; audio.silence(); setStatus('Loading the next street…'); }
        if (ready && streamPaused) { streamPaused = false; setStatus(engine.paused ? 'Street ready. Your drive remains paused.' : 'Street ready. Continuing your drive.'); }
        if (!streamPaused) advanceRealTime(engine, elapsed, held.has('up') && !held.has('down'), held.has('down'));
      }
      if (onFoot!.active && !preparing && !teleporting && !summoning && !engine.paused) {
        onFoot!.update(elapsed, {
          forward: Number(footHeld.has('forward')) - Number(footHeld.has('back')),
          right: Number(footHeld.has('strafe-right')) - Number(footHeld.has('strafe-left')),
          turn: Number(footHeld.has('right')) - Number(footHeld.has('left')),
          run: footHeld.has('run'), ascend: footHeld.has('ascend'), descend: footHeld.has('descend'),
        }, explorationSurface!);
      }
      if (lighting!.set(weather,elapsed,steady())) renderRequested=true;
      const [position, tangent] = engine.pose();
      let renderedPosition = toWorld(position);
      points.car.fromArray(renderedPosition);
      points.direction.fromArray(toWorld(tangent)).normalize();
      points.right.crossVectors(points.direction, points.up).normalize();
      car!.position.copy(points.car);
      car!.rotation.set(Math.asin(Math.max(-1, Math.min(1, points.direction.y))), Math.atan2(-points.direction.x, -points.direction.z), 0, 'YXZ');
      lighting!.follow(car!,held.has('down'),!onFoot!.active);
      if (onFoot!.active || cameraMode==='hood' || firstFrame) orbit.reset();
      const futureTangent = toWorld(engine.pose(3)[1]);
      const headingChange = Math.atan2(Math.sin(Math.atan2(-futureTangent[0], -futureTangent[2]) - car!.rotation.y), Math.cos(Math.atan2(-futureTangent[0], -futureTangent[2]) - car!.rotation.y));
      // Body lean from lateral and longitudinal acceleration, eased like a
      // damped suspension: outward roll in turns, dive under braking, squat
      // under power. The road pose, wheels and camera anchor are unchanged.
      const lateral = engine.speed * engine.speed * headingChange / 3, longitudinal = engine.paused ? 0 : engine.acceleration;
      const leanEase = 1 - Math.exp(-elapsed * 6);
      // Positive heading change is a left turn; the body rolls out to the right (negative Z).
      bodyLean.roll += (Math.max(-0.05, Math.min(0.05, -lateral * 0.009)) - bodyLean.roll) * leanEase;
      bodyLean.pitch += (Math.max(-0.035, Math.min(0.035, longitudinal * 0.006)) - bodyLean.pitch) * leanEase;
      vehicle!.update({ distanceM: engine.distance, steeringRadians: Math.max(-0.55, Math.min(0.55, Math.atan(2.6 * headingChange / 3))), braking: held.has('down') && !engine.paused, rollRadians: bodyLean.roll, pitchRadians: bodyLean.pitch });
      if (onFoot!.active) {
        renderedPosition = onFoot!.position.toArray() as V3;
        points.car.copy(onFoot!.position);
        points.direction.set(-Math.sin(onFoot!.heading), 0, -Math.cos(onFoot!.heading));
        points.right.crossVectors(points.direction, points.up).normalize();
        avatar!.group.position.copy(onFoot!.position); avatar!.group.rotation.y = onFoot!.heading;
        avatar!.update({ time: peopleTime, speed: engine.paused ? 0 : onFoot!.speed, flying: !onFoot!.grounded, jetpackEquipped: onFoot!.jetpack, jetpackActive: onFoot!.jetpack && (!onFoot!.grounded || footHeld.has('ascend')) && !engine.paused });
        points.wantedTarget.copy(points.car).addScaledVector(points.up, 1.35);
        // Keep the horizon in the default view while the longer flight boom
        // makes movement readable. Drag remains free to look down at the town.
        const offset = explorationCameraOffset(onFoot!.heightAboveGround, footPitch);
        points.wantedEye.copy(points.wantedTarget).addScaledVector(points.direction, -offset.back).addScaledVector(points.up, offset.up);
        points.wantedTarget.addScaledVector(points.direction, 2);
      } else if (cameraMode === 'hood') {
        points.wantedEye.copy(points.car).addScaledVector(points.direction, 0.95).addScaledVector(points.right, -0.28).addScaledVector(points.up, 1.42);
        points.wantedTarget.fromArray(toWorld(engine.pose(20)[0])).addScaledVector(points.up, 1.5);
      } else {
        const wide = cameraMode === 'wide';
        points.wantedEye.copy(points.car).addScaledVector(points.direction, wide ? -12 : -chase.back).addScaledVector(points.up, wide ? 6.4 : chase.up);
        points.wantedTarget.copy(points.car).addScaledVector(points.direction, wide ? 12 : 10.5).addScaledVector(points.up, wide ? 1.15 : chase.lookHeight);
      }
      if(!onFoot!.active && cameraMode!=='hood' && orbit.active) {
        if (!drag && !engine.paused && root.dataset.clean!=='true') orbit.release(elapsed);
        orbit.apply(points.car,points.direction,points.right,points.wantedEye,points.wantedTarget);
      }
      const smoothing = firstFrame ? 1 : 1 - Math.exp(-elapsed * (drag && orbit.active ? 22 : cameraMode === 'hood' ? 18 : steady() ? 12 : 7));
      points.eye.lerp(points.wantedEye, smoothing);
      points.target.lerp(points.wantedTarget, smoothing);
      car!.visible = onFoot!.active ? car!.position.distanceTo(onFoot!.position) < 420 : cameraMode !== 'hood';
      if (onFoot!.active || cameraMode !== 'hood') {
        cameraAnchor.copy(points.car).addScaledVector(points.up, 1.3);
        const clearance = cameraObstruction.resolve(cameraAnchor, points.eye, world!.cameraOccluders(renderedPosition, 24), now, firstFrame);
        if (clearance.close && !onFoot!.active) {
          // If even the short boom would enter the car, use its clear road-eye
          // view until the obstruction passes, rather than showing body interiors.
          points.eye.copy(points.car).addScaledVector(points.direction, 0.95).addScaledVector(points.up, 1.42);
          points.target.fromArray(toWorld(engine.pose(20)[0])).addScaledVector(points.up, 1.5);
          car!.visible = false;
        }
      }
      avatar!.group.visible = onFoot!.active && points.eye.distanceTo(onFoot!.position) > 1.25;
      camera.position.copy(points.eye);
      camera.lookAt(points.target);
      // The view widens a little with speed (55 to about 60 degrees at 25 m/s)
      // for a sense of pace; the steady camera and QA views keep a fixed lens.
      const wantedFov = (debugCamera ? BASE_FOV : drivingFov(BASE_FOV,camera.aspect)) + (steady() || debugCamera ? 0 : onFoot!.active ? Math.min(5, Math.max(0, onFoot!.speed - 3)) : Math.min(1, Math.max(0, engine.speed - 4) / 21) * 5);
      const fov = camera.fov + (wantedFov - camera.fov) * (firstFrame ? 1 : 1 - Math.exp(-elapsed * 2.5));
      const clips = explorationClipPlanes(debugCamera ? Math.max(0, debugCamera.eye[1] - points.car.y) : onFoot!.active ? onFoot!.heightAboveGround : 0);
      if (Math.abs(fov - camera.fov) > .005 || Math.abs(clips.near - camera.near) > .001 || camera.far !== clips.far) {
        camera.fov = fov; camera.near = clips.near; camera.far = clips.far; camera.updateProjectionMatrix();
      }
      if (debugCamera) { camera.position.set(debugCamera.eye[0], debugCamera.eye[1], debugCamera.eye[2]); camera.lookAt(debugCamera.target[0], debugCamera.target[1], debugCamera.target[2]); }
      if (firstFrame) renderRequested = true;
      firstFrame = false;
      const automaticSun=quality==='auto'&&renderer!.shadowMap.enabled;
      world!.vehicleSun.follow(car!,SUN_OFFSET,automaticSun && car!.visible);
      if(!automaticSun || preparing || shadowCache.refresh(points.car.x,points.car.z,now)){
        // Keep a margin on every side of the cached map for sharp turns.
        shadowAnchor(shadowFocus.copy(points.car).addScaledVector(points.direction,automaticSun?23:SHADOW_LEAD),sun.target.position);
        sun.position.copy(sun.target.position).add(SUN_OFFSET);
        renderer!.shadowMap.needsUpdate=renderer!.shadowMap.enabled;
      }
      world!.setExplorationView(onFoot!.active ? onFoot!.heightAboveGround : 0, onFoot!.active ? onFoot!.speed : 0);
      if(preparing)mirror?.update(world!,points.car,now,renderer!.shadowMap.enabled,quality==='auto');
      if (preparing) { world!.updatePresentation(presentationTime, renderedPosition); return; }
      const shore = Math.max(0, ...[LANDMARKS.LAKE, LANDMARKS.BEACH, LANDMARKS.RANCH].map(place => 1 - Math.hypot(position[0] - place.xy[0], position[1] - place.xy[1]) / 220));
      audio.update(engine.speed, engine.paused || streamPaused || teleporting || onFoot!.active, engine.acceleration, Number(engine.edge.surface_type ?? 6), shore, rainfall.value);
      if (drawCount >= 3 && now - streamingAt > (onFoot!.active ? 200 : 300) && !teleporting && !summoning) {
        const motion = onFoot!.velocity; motion.y = 0;
        const ahead = onFoot!.active
          ? points.car.clone().addScaledVector(motion.lengthSq() > 1 ? motion.normalize() : points.direction, Math.min(600, Math.max(90, onFoot!.speed * 6))).toArray() as V3
          : toWorld(engine.pose(Math.max(100, engine.speed * 10))[0]);
        world!.update(renderedPosition, ahead);
        streamingAt = now;
      }
      if (now - hudAt > 120) { refreshHud(); hudAt = now; }
      if (now - savedAt > 5000) { persist(); savedAt = now; }
      if(quality==='auto'&&!engine.paused&&!teleporting&&!document.hidden){
        const next=budget.sample(now,elapsed*1000);
        if(next!==undefined){
          pixelRatio=next;
          renderer!.setPixelRatio(next);
          resizeLens();
          renderRequested=true;
        }
      }
      if (!engine.paused && !steady()) presentationTime += elapsed;
      if (!engine.paused && !summoning && !teleporting) peopleTime += Math.min(elapsed, .1);
      // Keep controls, recovery and streaming responsive on the single RAF,
      // while a paused scene redraws at most ten times per second. Camera and
      // resize changes request an immediate frame; background tabs draw none.
      if (document.hidden || (engine.paused && !renderRequested && drawCount >= 3 && now - lastDraw < 100)) return;
      if (!teleporting) traffic?.update(elapsed, engine, camera, !engine.paused && !streamPaused && !summoning, onFoot!.active ? [onFoot!.position.x, -onFoot!.position.z, onFoot!.position.y] : undefined);
      camera.updateMatrixWorld();
      sky!.position.copy(camera.position); sky!.updateMatrixWorld();
      peopleView.setFromProjectionMatrix(peopleProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      pedestrians!.update(peopleTime, points.car, false, { suspendPlanning: onFoot!.active && (onFoot!.heightAboveGround > 35 || onFoot!.speed > 20) });
      world!.updatePresentation(presentationTime, renderedPosition);
      // Optional shore reflection starts after the first playable frames. It
      // owns a bounded offscreen pass; the following main render keeps the
      // regular world draw/triangle counters and never waits for new assets.
      if (drawCount >= 3) waterReflection.update(renderer!, scene!, camera, now, { quality, mobile });
      mirror?.update(world!, points.car, now, renderer!.shadowMap.enabled && (!onFoot!.active || onFoot!.heightAboveGround < 32), quality === 'auto');
      sky!.material.uniforms.townWindTime.value = presentationTime;
      rain!.update(car!,presentationTime,onFoot!.active ? 0 : engine.speed,canvas.height,
        mobile || quality==='low' || pixelRatio<.84,steady(),onFoot!.active ? onFoot!.heightAboveGround : 0);
      renderer!.info.reset();
      updateDressingViewport(dressing, renderer!);
      if (cinematic) {
        cinematic.motion(car, !onFoot!.active && !engine.paused && !steady() && !debugCamera && !teleporting);
        cinematic.render(elapsed);
      } else if(automaticSun && renderer!.shadowMap.needsUpdate){
        staticSunPass(actors,drawStreet);
      } else drawStreet();
      renderRequested = false; lastDraw = now;
      world!.metrics.triangles = renderer!.info.render.triangles;
      drawCount++;
      // Let the starting street draw before requesting surrounding blocks.
      if (drawCount === 3) streamingAt = performance.now();
    };
    const warmGraphics = async () => {
      shadowCache.invalidate();
      preparingGraphics = true;
      prepareStatus('Preparing lighting and shadows…');
      try {
        const { warmStartupRenderer, CameraRaycastIndex } = await preparationModule;
        cameraIndex ??= new CameraRaycastIndex();
        cameraObstruction.intersect = (ray, meshes) => cameraIndex!.intersect(ray, meshes);
        const startPosition = new THREE.Vector3().fromArray(toWorld(engine.pose()[0]));
        // Reserve acceleration for the ground the player and pedestrians use
        // before distant facades can consume the bounded geometry index.
        const preparationMeshes = [...explorationSurface!.preparationMeshes(startPosition), ...world!.cameraOccluders(startPosition.toArray() as V3, 180)];
        await cameraIndex.prepare(preparationMeshes, signal,
          (done, total) => prepareStatus('Preparing camera clearance…', done, total));
        prepareStatus('Preparing people and sidewalks…');
        await pedestrians!.prepare(peopleTime, startPosition, signal);
        tick(performance.now(), true);
        return await warmStartupRenderer({ renderer: renderer!, scene: scene!, camera, signal,
          compile: () => cinematic?.compile() ?? lens?.compile() ?? renderer!.compile(scene!, camera),
          render: () => {
            cinematic?.motion(car, false);
            if (cinematic) cinematic.render(0);
            else if (quality==='auto' && renderer!.shadowMap.enabled && renderer!.shadowMap.needsUpdate) staticSunPass(actors,drawStreet);
            else drawStreet();
          },
          onProgress: (done, total) => prepareStatus('Preparing lighting and shadows…', done, total),
        });
      } finally { preparingGraphics = false; last = performance.now(); }
    };
    const startup = { neighborhood, graphics: await warmGraphics() };
    if (disposed) return session;
    intro.hidden = true;
    if (loading) loading.hidden = true;
    root.dataset.ready = 'true';
    root.removeAttribute('aria-busy');
    canvas.tabIndex = 0;
    canvas.focus({ preventScroll: true });
    locationSelect.disabled = qualitySelect.disabled = false;
    for (const button of [pauseButton, reverseButton, cameraButton, soundButton, fullscreenButton, weatherButton, viewButton]) button.disabled = false;
    element<HTMLButtonElement>('recovery-reverse').disabled = false;
    controlsReady = true;
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-town-place], [data-town-report], [data-town-directory-place], [data-town-directory-reset]')) button.disabled = false;
    if (engine.paused) setPaused(true);
    setStatus(engine.paused ? `Resumed on ${displayRoadName(engine.edge.name)}, safely paused. Press Up or Resume when ready.` : `Ready near ${LANDMARKS[startingLocation].name}. Press Up to cruise.`);
    firstFrame = true;
    last = performance.now();
    streamingAt = last;
    const readyAt = last;
    frame = requestAnimationFrame(tick);
    (window as unknown as { __webster: unknown }).__webster = {
      root,
      startup,
      get engine() { return engine; },
      graph,
      world,
      get renderer() { return renderer; },
      get camera() { return camera; },
      get reflection() { return waterReflection; },
      reflectionResources() { return { ...waterReflection.metrics }; },
      get cinematic() { return cinematic?.metrics() ?? { enabled: false }; },
      get cameraMode() { return cameraMode; },
      get lights() { return { sun, ambient, scene }; },
      look(values: Parameters<NonNullable<typeof cinematic>['look']>[0]) { cinematic?.look(values); renderRequested = true; },
      redraw() { renderRequested = true; },
      get debugCamera() { return debugCamera; },
      set debugCamera(value: { eye: number[]; target: number[] } | null) { debugCamera = value; renderRequested = true; },
      get presentation() { return { version: 'finished-webster-v9', regionalLandcover: regionalLandcover?.resources(), regionalCanopy: regionalCanopy?.resources(), horizon: { ...regionalHorizon?.resources(), observerASL: observerHeightASL(camera.position.y), ...geometricHorizon(observerHeightASL(camera.position.y)) }, grass: world!.presentationResources(), vehicle: vehicle!.resources(), evidence: world!.evidenceResources(), finish: world!.finishResources(), research: world!.researchResources(), streaming: world!.streamingResources(), comfort: preferences.comfort, camera: { near: camera.near, far: camera.far, checks: cameraObstruction.checks, testedMeshes: cameraObstruction.testedMeshes, milliseconds: cameraObstruction.milliseconds, skippedCandidates: cameraObstruction.skippedCandidates, acceleration: cameraIndex?.metrics } }; },
      get ready() { return controlsReady && !disposed; },
      get metrics() {
        const samples = [...snapshots].sort((a, b) => a - b);
        const scenery = world!.residentResources(), carResources = vehicle!.resources();
        return { frames: drawCount, timeToReadyMs: readyAt - startedAt, frameMsMedian: samples[Math.floor(samples.length / 2)] ?? 0, frameMsP95: samples[Math.floor(samples.length * 0.95)] ?? 0, ...world!.metrics, ...scenery,
          estimatedGeometryBytes: scenery.estimatedGeometryBytes + carResources.geometryBytes,
          materialCount: scenery.materialCount + carResources.materials,
          geometries: renderer!.info.memory.geometries, textures: renderer!.info.memory.textures, calls: renderer!.info.render.calls };
      },
      get traffic() { return traffic ? { ...traffic.metrics } : undefined; },
      get exploration() { return { active: onFoot!.active, position: onFoot!.position.toArray(), heading: onFoot!.heading, speed: onFoot!.speed, heightAboveGround: onFoot!.heightAboveGround, velocity: onFoot!.velocity.toArray(), grounded: onFoot!.grounded, jetpack: onFoot!.jetpack, blocked: onFoot!.blocked, summoning, pedestrians: { ...pedestrians!.metrics }, people: pedestrians!.positions.map(p => p.toArray()), surface: { ...explorationSurface!.metrics } }; },
      /** QA: runs traffic for `seconds` of simulated time around the (unmoving) player. */
      advanceTraffic(seconds: number) { for (let t = 0; t < Math.min(600, seconds); t += 1 / 30) traffic?.update(1 / 30, engine, camera, true); renderRequested = true; },
      teleport,
      dispose: session.dispose,
    };
    return session;
  } catch (error) {
    session.dispose();
    locationSelect.disabled = qualitySelect.disabled = false;
    play.disabled = false;
    play.textContent = 'Try again';
    if (loading) loading.hidden = true;
    intro.hidden = false;
    throw error;
  }
}
