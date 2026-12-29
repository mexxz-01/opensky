const { WhisperGateway } = require("./vercel");
const { validModel } = require("./providers");

const base = "https://integrate.api.nvidia.com/v1";
async function nvidiaModels(key, request = fetch) {
  if (!key) return [];
  const response = await request(base + "/models", {
    headers: { Authorization: "Bearer " + key },
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("NVIDIA model list unavailable.");
  const { data } = await response.json();
  return (Array.isArray(data) ? data : [])
    .filter((m) => validModel("nvidia", m?.id))
    .map(({ id }) => ({ id }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

class Nvidia extends WhisperGateway {
  static stream = true;
  static label = "NVIDIA";
  static endpoint = base + "/chat/completions";
}
module.exports = { Nvidia, nvidiaModels };
