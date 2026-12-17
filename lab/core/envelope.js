// Stock motion envelope of the Jielliuq 0.6.0-alpha.1 kernel, restated as
// generator-facing limits. The constants mirror src/config.ts, src/flight/
// flightModel.ts and src/flight/surfaceTrajectory.ts; Jielliuq verification/lab-flight.mjs
// cross-checks them against a checked-out solver so drift is visible.
const SECOND = 1;
const fixedHz = 120;

export const STOCK_ENVELOPE = Object.freeze({
  profile: "stock",
  fixedHz,
  bodyRadiusM: 3.2,
  glideClearanceM: 6,
  speed: Object.freeze({ min: 34, cruise: 66, boost: 102, max: 116 }),
  rate: Object.freeze({
    pitch: 1.18,
    roll: 2.55,
    yaw: 0.56,
    bankTurn: 1.02,
    pitchLimit: 1.18,
    rollLimit: 1.36,
  }),
  control: Object.freeze({
    attack: 7.5,
    release: 5.2,
    autoLevel: 1.55,
    speedResponse: 1.35,
    gravityAlongNose: 6.8,
  }),
  glide: Object.freeze({
    planningHz: 15,
    attitudeRate: 4.2,
    captureSeconds: 2,
    reacquireSeconds: 0.36,
    captureAcceleration: 260,
    emergencyAcceleration: 560,
    followingAcceleration: 230,
    followingJerk: 2400,
    releaseAcceleration: 110,
    glideRangeM: 11,
    handoffSeconds: 0.25,
  }),
});

// Host import profile. These are stricter than the producer verifier and are
// the binding limits for any world that must load in Skimmer-Scraper.
export const HOST_PROFILE = Object.freeze({
  maxRoutes: 64,
  minRoutePoints: 2,
  maxRoutePoints: 512,
  maxAnchors: 256,
  structureDistricts: 1,
  maxBuildingsPerDistrict: 256,
  maxAssetBytes: 16 * 1024 * 1024,
  maxPackageBytes: 128 * 1024 * 1024,
  maxCoordinateM: 12000,
  requiredRoles: Object.freeze(["mesh", "collision", "motion", "semantic", "structure"]),
});

// clearChord uses the actual plan interval. One fixed tick is just one case.
export const sweptRadius = (envelope = STOCK_ENVELOPE, dt = SECOND/envelope.fixedHz,
  acceleration = envelope.glide.captureAcceleration) =>
  envelope.bodyRadiusM + 0.12 + acceleration * dt * dt / 8;

// Local horizontal turn at a specified bank and already applied yaw input.
// No allowance here for roll-in, attack, pitch or gliding contact dynamics.
export function turnEnvelope(speed, {bank = 1.36, yaw = 0, precision = true, coordinated = true} = {}, e = STOCK_ENVELOPE) {
  const gain = precision ? Math.max(.72, Math.min(1.05, e.speed.cruise/speed)) : 1;
  const ratio = Math.max(.45, Math.min(1.35, speed/e.speed.cruise));
  const rate = yaw * e.rate.yaw * gain + (coordinated || !precision ? Math.sin(bank)*e.rate.bankTurn*ratio : 0);
  return { rate, radiusM: rate ? speed/Math.abs(rate) : Infinity,
    followingRadiusM: speed**2/e.glide.followingAcceleration };
}

// Historical design proxy kept for reproducible Silk exports.
export const turnRadius = (speed, envelope = STOCK_ENVELOPE) =>
  speed / envelope.rate.bankTurn;

export function deriveLimits(envelope = STOCK_ENVELOPE, options = {}) {
  const safety = options.turnSafety ?? 1.25;
  const spare = options.spareClearanceM ?? 1.28;
  const designRadius = Math.ceil(turnRadius(envelope.speed.cruise, envelope) * safety);
  return {
    sweptRadiusM: sweptRadius(envelope),
    // Historical cruise design target. It cannot certify a flight.
    designTurnRadiusM: designRadius,
    maxCurvature: 1 / designRadius,
    // Every solid stays this far from a route chord.
    obstacleClearanceM: sweptRadius(envelope) + spare,
    // Support surfaces sit exactly one glide clearance below the route.
    supportDropM: envelope.glideClearanceM,
    // Thickest support sheet a theme may hang below a route, and the narrowest
    // half-width it may fall back to. The skeleton reserves both when it keeps
    // two corridors from passing through each other's sheets.
    sheetThicknessM: 1.4,
    sheetFloorHalfM: 3,
    // Distance needed to turn away from a route end at boost speed.
    escapeRunoutM: Math.ceil((Math.PI / 2) * turnRadius(envelope.speed.boost, envelope) + 40),
    // Vertical relief a route may take per horizontal metre at cruise.
    maxPitchRad: 0.4,
    maxSlope: Math.tan(0.4),
    // Two unrelated corridors must stay this far apart to read as separate spaces.
    corridorSeparationM: 2 * (envelope.glideClearanceM + envelope.bodyRadiusM) + 12,
  };
}

export const STOCK_LIMITS = Object.freeze(deriveLimits());
