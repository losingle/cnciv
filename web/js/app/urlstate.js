// URL hash serializer/deserializer so shared links reopen exact view, lens & entity.

export function readUrlState() {
  const h = (location.hash || "").replace(/^#/, "");
  if (!h) return {};
  const out = {};
  for (const part of h.split("&")) {
    const [k, v] = part.split("=");
    if (k && v != null) out[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  return out;
}

export function writeUrlState(state, cam) {
  const params = new URLSearchParams();
  if (state.lensId) params.set("lens", state.lensId);
  if (state.selected?.kind && state.selected?.id) {
    params.set("sel", `${state.selected.kind}:${state.selected.id}`);
  }
  if (cam) {
    params.set("x", cam.x.toFixed(0));
    params.set("y", cam.y.toFixed(0));
    params.set("z", cam.scale.toFixed(3));
  }
  const s = params.toString();
  if (s && location.hash !== `#${s}`) {
    history.replaceState(null, "", `#${s}`);
  }
}
