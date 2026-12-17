import test from "node:test";
import assert from "node:assert/strict";
import { HOST_PROFILE, STOCK_ENVELOPE, STOCK_LIMITS, deriveLimits, sweptRadius, turnRadius } from "../lab/core/envelope.js";

test("the derived limits follow the stock motion envelope", () => {
  const dt = 1 / STOCK_ENVELOPE.fixedHz;
  const expected = STOCK_ENVELOPE.bodyRadiusM + 0.12 +
    (STOCK_ENVELOPE.glide.captureAcceleration * dt * dt) / 8;
  assert.ok(Math.abs(sweptRadius() - expected) < 1e-12);
  assert.equal(STOCK_LIMITS.supportDropM, STOCK_ENVELOPE.glideClearanceM);
  assert.ok(STOCK_LIMITS.obstacleClearanceM > STOCK_LIMITS.sweptRadiusM);
  assert.equal(STOCK_LIMITS.designTurnRadiusM, Math.ceil(turnRadius(STOCK_ENVELOPE.speed.cruise) * 1.25));
  assert.equal(STOCK_LIMITS.maxCurvature, 1 / STOCK_LIMITS.designTurnRadiusM);
  assert.ok(STOCK_LIMITS.escapeRunoutM > turnRadius(STOCK_ENVELOPE.speed.boost));
});

test("a support sheet leaves room for a coplanar neighbour", () => {
  const { supportDropM, sheetThicknessM, obstacleClearanceM } = STOCK_LIMITS;
  assert.ok(supportDropM - obstacleClearanceM > 0);
  assert.ok(supportDropM + sheetThicknessM + obstacleClearanceM > supportDropM + sheetThicknessM);
  assert.ok(STOCK_LIMITS.corridorSeparationM > 2 * (supportDropM + STOCK_ENVELOPE.bodyRadiusM));
});

test("loosening the envelope widens the limits it derives", () => {
  const wider = deriveLimits({
    ...STOCK_ENVELOPE,
    bodyRadiusM: STOCK_ENVELOPE.bodyRadiusM + 1,
  });
  assert.ok(wider.sweptRadiusM > STOCK_LIMITS.sweptRadiusM);
  assert.ok(wider.obstacleClearanceM > STOCK_LIMITS.obstacleClearanceM);
});

test("the host import profile is stricter than the producer verifier", () => {
  assert.ok(HOST_PROFILE.maxRoutes < 128);
  assert.ok(HOST_PROFILE.maxRoutePoints < 4096);
  assert.ok(HOST_PROFILE.maxAnchors <= 256);
  assert.ok(HOST_PROFILE.maxAssetBytes <= 16 * 1024 * 1024);
  assert.deepEqual([...HOST_PROFILE.requiredRoles], ["mesh", "collision", "motion", "semantic", "structure"]);
});
