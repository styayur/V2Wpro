import { inspectRoutes, realize } from "../src/morph.js";
import { exportExchange, flightStudy } from "../src/exchange.js";
import { inspectMovement } from "../src/movement.js";
import profile from "../examples/profiles/skimmer-cruise.json" with { type: "json" };
import { refreshKineticPorts } from "../src/kinetic-world.js";
import { readDiagnostic } from "../src/flight-diagnostic.js";
import { label as localizedLabel, local } from "./locale.js";

const partnerWorlds=new Map([
  ["a707d463ce3279c9517d51b3dccde296c461eea2131b214315923b58b4f383d0","relay-district"],
  ["243949bbceae959ee58da971859bd5f614bf4b2f30ae7e5cf711fb3f597d89f3","contact-deck"],
  ["7227e0cfe7d9c4051ea509e298028c7ae7eece2cde0e1d54b324f7f09197a348","switchyard"],
]);

const el = (id) => document.getElementById(id);
export function setupPanel(w, id, url, scene) {
  el("version").textContent = "WORLDIR " + w.version;
  el("title").textContent = w.name;
  el("document").href = url;
  if (id === "custom") el("world").add(new Option(w.name, id));
  el("world").value = id;
  el("seed").value = w.seed;
  el("world").onchange = () =>
    (location.search = new URLSearchParams({ world: el('world').value,lang:document.documentElement.lang }));
  el("selection").onsubmit = (event) => {
    event.preventDefault();
    location.search = new URLSearchParams({
      world: id,
      seed: el("seed").value,lang:document.documentElement.lang,
    });
  };
  const spatial = w.version === "2.0";
  if (spatial) {
    el("exchange-panel").hidden = false;
    const editor = el("edit-prototypes");
    const kinetic=w.extensions.kineticRecipe;
    editor.value = JSON.stringify(kinetic ?? w.prototypes,null,2);
    if (kinetic) el("rules-label").textContent=local("Kinetic region recipe","区域运动配方");
    const selected = w.extensions.movementProfile ?? profile;
    const report = inspectMovement(w,scene,selected);
    const blocked = report.edges.filter(edge => !edge.clear);
    el("movement-envelope").textContent = selected.id + ' · ' + selected.speed + local(' m/s · turn radius ',' m/s · 转弯半径 ') +
      report.turnRadius.toFixed(1) + local(' m · braking ',' 米 · 制动距离 ') + report.brakingDistance.toFixed(1) +
      local(' m · clearance conflicts · ',' 米 · 净空冲突 · ') + (blocked.map(edge => edge.from + " → " + edge.to).join(", ") || local("none","无"));
    const key = (kinetic ? "kinetic:":"rules:") + url.href;
    el("apply-rules").onclick = () => {
      try {
        const rules=JSON.parse(editor.value);
        const candidate = kinetic ? refreshKineticPorts({...w,extensions:{...w.extensions,kineticRecipe:rules}}) : {...w,prototypes:rules};
        const routes = inspectRoutes(candidate,realize(candidate));
        if (!routes.connected || routes.blockedEdges.length) throw Error("Rules obstruct the WorldIR route");
        exportExchange(candidate);
        sessionStorage.setItem(key,JSON.stringify(rules));
        location.reload();
      } catch (err) { el("exchange-status").textContent = err.message; }
    };
    el("reset-rules").onclick = () => { sessionStorage.removeItem(key); location.reload(); };
    function download(extension, encode) {
      try {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([encode()]));
        link.download = id + "-" + w.seed + "." + extension;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href),1000);
      } catch (err) { el("exchange-status").textContent = err.message; }
    }
    el("save-glb").onclick = () => download("glb",() => exportExchange(flightStudy(w)));
    if(w.topology.nodes?.some(n=>n.rule==='district'&&n.id==='approach')){
      const original=document.createElement('button');
      original.id='original-glb';original.type='button';
      original.textContent=local('Archive GLB · original approach risks impact','历史 GLB · 旧入口可能撞击');
      original.onclick=()=>download("glb",()=>exportExchange(w));
      el('save-glb').after(original);
    }
    el("save-ir").onclick = () => download("json",() => JSON.stringify(w,null,2));
    const identities=new Map();
    function assetIdentity(archive=false) {
      if(!identities.has(archive))identities.set(archive,(async()=>{
        const bytes=exportExchange(archive?w:flightStudy(w)),hash=await crypto.subtle.digest("SHA-256",bytes);
        const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
        return {digest,bytes:bytes.byteLength};
      })());
      return identities.get(archive);
    }
    const game="https://styayur.github.io/Skimmer-Scraper/";
    const fly=el("fly-skimmer");
    fly.href=game;
    el("exchange-panel").addEventListener("toggle",async()=>{
      if (!el("exchange-panel").open) return;
      try {
        const {digest}=await assetIdentity(), id=partnerWorlds.get(digest);
        fly.href=id ? game+"?catalog="+id : game;
        el("fly-instructions").hidden=Boolean(id);
      } catch(err) {el("exchange-status").textContent=err.message;}
    });
    el("flight-report").onchange=async event=>{
      const result=el("report-result"),file=event.target.files[0];
      if (!file) return;
      try {
        if (file.size>8*1024*1024) throw Error("Flight report exceeds 8 MiB.");
        const report=JSON.parse(await file.text());
        let source=await assetIdentity();
        if(report.sha256!==source.digest&&el('original-glb'))source=await assetIdentity(true);
        const r=readDiagnostic(report,source.digest,source.bytes);
        result.textContent=r.outcome+" · "+r.longestContinuousMeters.toFixed(1)+local(" m continuous glide · "," m 连续滑行 · ")+
          (r.minimumGlideClearance===null ? local("no glide samples","无滑行采样"):r.minimumGlideClearance.toFixed(2)+local(" m minimum glide clearance"," m 最小滑行净空"))+
          " · "+r.impacts+local(" impacts"," 次撞击")+(r.truncated ? local(" · first two minutes recorded"," · 已记录前两分钟") : "")+
          (r.consumer ? " · "+r.consumer.slice(0,12) : "");
      } catch(err) {result.textContent=err.message;}
    };
  }
  el("rules").textContent = JSON.stringify(
    spatial ? w.extensions.kineticRecipe ?? w.prototypes : w.rules,
    null,
    2,
  );
  el("summary").textContent = spatial
    ? w.topology.nodes.length +
      local(" nodes · "," 个节点 · ") +
      w.topology.edges.length +
      local(" edges · "," 条边 · ") +
      Object.keys(w.prototypes).length +
      local(" prototypes"," 组原型")
    : w.prototype + " · " + w.streaming.count + local(" chunks"," 个区块");
  for (const record of w.evidence) {
    const details = document.createElement("details"),
      title = document.createElement("summary"),
      source = document.createElement("p");
    title.textContent = (record.id || record.kind) + " · " + record.claim;
    source.textContent = [
      record.kind,
      record.source,
      "confidence " + record.confidence,
    ].join(" · ");
    if (
      /^examples\/[a-zA-Z0-9_/-]+\.(mp4|md|png|json)(#t=[\d.,]+)?$/.test(
        record.source,
      )
    ) {
      const link = document.createElement("a");
      link.href = "./" + record.source;
      link.textContent = record.source;
      source.replaceChildren(
        record.kind + " · ",
        link,
        " · confidence " + record.confidence,
      );
    }
    details.append(title, source);
    el("sources").append(details);
  }
  const film = w.evidence.find((record) =>
    /^examples\/[a-zA-Z0-9_-]+\.mp4(?:#t=[0-9]+(?:\.[0-9]+)?(?:,[0-9]+(?:\.[0-9]+)?)?)?$/.test(
      record.source,
    ),
  );
  const reference = w.extensions?.reference;
  const localFilm =
    typeof reference === "string" && /^[A-Za-z0-9_-]+\.mp4$/.test(reference)
      ? "./examples/" + reference
      : film && "./" + film.source;
  if (localFilm) {
    el("reference").hidden = false;
    el("reference").querySelector("video").src = localFilm;
    el("filmTitle").textContent = local("Reference film","参考影片");
    el("filmNotes").textContent = film?.claim ?? "";
  } else if (id === "arcade" || id === "gate") {
    el("reference").hidden = false;
    el("reference").querySelector("video").src =
      "./examples/" + (id === "arcade" ? "reference.mp4" : "dash.mp4");
    el("filmTitle").textContent =
      id === "arcade" ? "Arcade motion study" : "Ring acceleration study";
    el("filmNotes").textContent =
      id === "arcade"
        ? "The reference animation informed the arches, palette and forward flight."
        : "The reference animation informed the dash through repeated rings.";
  }
  el("instructions").textContent =
    local("W/S travel · A/D strafe · ↑/↓ altitude · Space ","W/S 前后 · A/D 横移 · ↑/↓ 高度 · 空格 ")+
    localizedLabel(w.motion.action)+
    (spatial ? local(" · Drag to look or use ←/→ to turn and I/K to pitch"," · 拖动环视，或用 ←/→ 转向、I/K 俯仰") : "");
  const buttons = [
    ["KeyW", "Forward"],
    ["KeyS", "Back"],
    ["KeyA", "Left"],
    ["KeyD", "Right"],
    ["ArrowUp", "Rise"],
    ["ArrowDown", "Lower"],
    ["Space", w.motion.action],
  ];
  for (const [key, label] of buttons) {
    const button = document.createElement("button");
    button.dataset.key = key;
    button.textContent = localizedLabel(label);
    el("buttons").append(button);
  }
  const reset = document.createElement("button");
  reset.id = "reset";
  reset.textContent = local("Restart","重新开始");
  el("buttons").append(reset);
}
