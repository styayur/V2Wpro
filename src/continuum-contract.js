export function validateContinuumRecipe(recipe) {
  if (!recipe || recipe.version !== 1 || ![0,1,2,3,4,5,6,7].includes(recipe.ruleRevision))
    throw Error("Unsupported Continuum recipe");
  const limits = {ribbonRadius:[70,160], helixRadius:[65,140], bowlDepth:[8,35], branchSpread:[90,180]};
  const keys = ["version","ruleRevision","capabilities",...Object.keys(limits)];
  if (Object.keys(recipe).some(key=>!keys.includes(key))) throw Error("Unknown Continuum recipe field");
  for (const [key,[minimum,maximum]] of Object.entries(limits)) {
    if (!Number.isFinite(recipe[key]) || recipe[key]<minimum || recipe[key]>maximum)
      throw Error("Invalid Continuum " + key);
  }
  const capabilities=recipe.capabilities, flow=capabilities?.surfaceFlow;
  if (capabilities?.schema!=="jielliuq-host/1" || capabilities.geometry!=="finite-static" ||
      capabilities.coordinates!=="RH-Y-up-meters" || capabilities.fixedHz!==120 ||
      !/^[a-f0-9]{64}$/.test(capabilities.source ?? "") ||
      !/^\d+\.\d+\.\d+$/.test(capabilities.version ?? "") ||
      !(capabilities.bodyRadius>0 && capabilities.bodyRadius<=10) ||
      flow?.schema!=="jielliuq-surface-flow/1" || flow.dynamicGeometry!==false ||
      flow.requiresSweptClearance!==true) throw Error("Invalid Surface Flow capability identity");
  for (const key of ["clearanceM","minimumSpeedMps","maximumSpeedMps","followingAccelerationMps2",
    "designNormalAccelerationMps2","brakingDecelerationMps2","forwardAccelerationMps2",
    "releaseAccelerationMps2","followingJerkTargetMps3","releaseHandoffSeconds","planningHz"]) {
    if (!(Number.isFinite(flow[key]) && flow[key]>0 && flow[key]<=10000))
      throw Error("Invalid Surface Flow capability " + key);
  }
  if (flow.clearanceM<=capabilities.bodyRadius || flow.minimumSpeedMps>flow.maximumSpeedMps ||
      flow.designNormalAccelerationMps2>flow.followingAccelerationMps2)
    throw Error("Inconsistent Surface Flow envelope");
  return recipe;
}
